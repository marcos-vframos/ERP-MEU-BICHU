-- Cadastro de profissional de agenda, sem provisionamento de credencial.
-- Aplicação remota somente após revisão e autorização explícita.
begin;

insert into erp_private.role_permissions(role,module,action)
select role,'staff_directory','create' from unnest(array['owner','admin','manager']) role;

create table erp_private.staff_registration_commands (
 company_id uuid not null,
 unit_id uuid not null,
 command_id uuid not null,
 actor_id uuid not null,
 payload_hash bytea not null check(octet_length(payload_hash)=32),
 staff_id uuid not null,
 recorded_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_id),
 foreign key(company_id,unit_id,staff_id) references public.erp_staff_units(company_id,unit_id,staff_id)
);
alter table erp_private.staff_registration_commands enable row level security;
revoke all on erp_private.staff_registration_commands from public,anon,authenticated,service_role;
grant select on erp_private.staff_registration_commands to service_role;

-- A operação inteira é transacional; cliente não recebe privilégios de escrita nas tabelas.
-- O comando é idempotente, associado à unidade, ao ator e ao conteúdo canônico.
create function erp_private.staff_register(p_company uuid,p_unit uuid,p_name text,p_services uuid[],p_command uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 normalized_name text;
 services uuid[];
 fingerprint bytea;
 previous erp_private.staff_registration_commands;
 staff uuid;
 locked_count integer;
begin
 if actor is null or not erp_private.can_action(p_company,p_unit,'staff_directory','create') then
  raise exception using errcode='42501',message='Acesso negado ao cadastro profissional';
 end if;
 if p_name is null or length(p_name)>500 or p_command is null or p_services is null
    or cardinality(p_services) not between 1 and 200 or coalesce(array_ndims(p_services),1)<>1
    or array_position(p_services,null) is not null or p_name ~ '[[:cntrl:]]' then
  raise exception using errcode='22023',message='Dados do profissional inválidos';
 end if;
 normalized_name:=btrim(regexp_replace(p_name,'[[:space:]]+',' ','g'));
 if length(normalized_name) not between 2 and 120 then
  raise exception using errcode='22023',message='Nome do profissional inválido';
 end if;
 select coalesce(array_agg(distinct s order by s),array[]::uuid[]) into services from unnest(p_services) s;
 fingerprint:=sha256(convert_to(jsonb_build_array(normalized_name,services)::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended('erp:staff-register:'||p_company::text||':'||p_unit::text||':'||p_command::text,0));
 select * into previous from erp_private.staff_registration_commands
 where company_id=p_company and unit_id=p_unit and command_id=p_command;
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
   raise exception using errcode='23505',message='Chave de cadastro já utilizada';
  end if;
  return jsonb_build_object('staffId',previous.staff_id);
 end if;
 -- Mantém os serviços ativos durante a associação e impede referências a outras unidades.
 perform s.id from public.erp_services s where s.company_id=p_company and s.unit_id=p_unit
   and s.id=any(services) and s.active order by s.id for share;
 get diagnostics locked_count=row_count;
 if locked_count<>cardinality(services) then
  raise exception using errcode='22023',message='Serviço indisponível na unidade';
 end if;
 -- Homônimos são permitidos: o identificador é o UUID, não o nome.
 insert into public.erp_staff(company_id,name) values(p_company,normalized_name) returning id into staff;
 insert into public.erp_staff_units(company_id,unit_id,staff_id) values(p_company,p_unit,staff);
 insert into public.erp_staff_services(company_id,unit_id,service_id,staff_id)
 select p_company,p_unit,s,staff from unnest(services) s;
 insert into erp_private.staff_registration_commands(company_id,unit_id,command_id,actor_id,payload_hash,staff_id)
 values(p_company,p_unit,p_command,actor,fingerprint,staff);
 return jsonb_build_object('staffId',staff);
end $$;
revoke all on function erp_private.staff_register(uuid,uuid,text,uuid[],uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.staff_register(uuid,uuid,text,uuid[],uuid) to authenticated;

create function public.erp_register_staff_v1(p_company uuid,p_unit uuid,p_name text,p_services uuid[],p_command uuid)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.staff_register(p_company,p_unit,p_name,p_services,p_command)
$$;
revoke all on function public.erp_register_staff_v1(uuid,uuid,text,uuid[],uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_register_staff_v1(uuid,uuid,text,uuid[],uuid) to authenticated;
commit;
