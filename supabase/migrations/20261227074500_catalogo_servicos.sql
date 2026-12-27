-- Catálogo de serviços da agenda, com capacidade simultânea explícita.
-- Não altera serviços existentes. Aplicar somente após revisão e autorização.
begin;

insert into erp_private.role_permissions(role,module,action)
select role,'service_catalog','create' from unnest(array['owner','admin','manager']) role;

create table erp_private.service_registration_commands (
 company_id uuid not null,
 unit_id uuid not null,
 command_id uuid not null,
 actor_id uuid not null,
 payload_hash bytea not null check(octet_length(payload_hash)=32),
 service_id uuid not null,
 recorded_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_id),
 foreign key(company_id,unit_id,service_id) references public.erp_services(company_id,unit_id,id)
);
alter table erp_private.service_registration_commands enable row level security;
revoke all on erp_private.service_registration_commands from public,anon,authenticated,service_role;
grant select on erp_private.service_registration_commands to service_role;

-- A escrita ocorre atomicamente com as vagas de capacidade e a trilha idempotente.
create function erp_private.service_register(
 p_company uuid,p_unit uuid,p_type text,p_name text,p_price_cents bigint,
 p_duration integer,p_capacity integer,p_command uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 normalized_name text;
 fingerprint bytea;
 previous erp_private.service_registration_commands;
 service uuid;
begin
 if actor is null or not erp_private.can_action(p_company,p_unit,'service_catalog','create') then
  raise exception using errcode='42501',message='Acesso negado ao cadastro de serviços';
 end if;
 if p_name is null or length(p_name)>500 or p_name ~ '[[:cntrl:]]'
    or p_command is null or p_type is null or p_type not in
    ('banho','tosa','banho_e_tosa','consulta','retorno','cirurgia','daycare','hospedagem','passeio','adestramento')
    or p_price_cents is null or p_price_cents not between 0 and 999999999999
    or p_duration is null or p_duration not between 1 and 600
    or p_capacity is null or p_capacity not between 1 and 200 then
  raise exception using errcode='22023',message='Dados do serviço inválidos';
 end if;
 normalized_name:=btrim(regexp_replace(p_name,'[[:space:]]+',' ','g'));
 if length(normalized_name) not between 2 and 120 then
  raise exception using errcode='22023',message='Nome do serviço inválido';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_type,normalized_name,p_price_cents,p_duration,p_capacity)::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended('erp:service-register:'||p_company::text||':'||p_unit::text||':'||p_command::text,0));
 select * into previous from erp_private.service_registration_commands
 where company_id=p_company and unit_id=p_unit and command_id=p_command;
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
   raise exception using errcode='23505',message='Chave de cadastro já utilizada';
  end if;
  return jsonb_build_object('serviceId',previous.service_id);
 end if;
 -- O contrato agenda v1 seleciona serviço por tipo; índice parcial impede dois ativos do mesmo tipo.
 insert into public.erp_services(company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents,requires_resource)
 values(p_company,p_unit,p_type,normalized_name,p_duration,600,p_price_cents,false) returning id into service;
 insert into public.erp_service_lanes(company_id,unit_id,service_id,lane_no)
 select p_company,p_unit,service,n from generate_series(1,p_capacity) n;
 insert into erp_private.service_registration_commands(company_id,unit_id,command_id,actor_id,payload_hash,service_id)
 values(p_company,p_unit,p_command,actor,fingerprint,service);
 return jsonb_build_object('serviceId',service);
end $$;
revoke all on function erp_private.service_register(uuid,uuid,text,text,bigint,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.service_register(uuid,uuid,text,text,bigint,integer,integer,uuid) to authenticated;

create function public.erp_register_service_v1(
 p_company uuid,p_unit uuid,p_type text,p_name text,p_price_cents bigint,
 p_duration integer,p_capacity integer,p_command uuid
) returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.service_register(p_company,p_unit,p_type,p_name,p_price_cents,p_duration,p_capacity,p_command)
$$;
revoke all on function public.erp_register_service_v1(uuid,uuid,text,text,bigint,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_register_service_v1(uuid,uuid,text,text,bigint,integer,integer,uuid) to authenticated;
commit;
