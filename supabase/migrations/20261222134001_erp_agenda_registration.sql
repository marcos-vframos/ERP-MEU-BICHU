-- CICLO 018. Cadastro rápido transacional da agenda; somente homologação autorizada.
begin;
insert into erp_private.role_permissions(role,module,action)
select r,'agenda','register' from unnest(array['owner','admin','manager','reception']) r;

-- Auditoria e idempotência sem duplicar nome/telefone no log.
create table erp_private.agenda_registration_commands (
 company_id uuid not null, unit_id uuid not null, command_id uuid not null,
 actor_id uuid not null, payload_hash bytea not null,
 tutor_id uuid not null, pet_id uuid not null, created_tutor boolean not null,
 created_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_id),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id)
);
alter table erp_private.agenda_registration_commands enable row level security;
revoke all on erp_private.agenda_registration_commands from public,anon,authenticated,service_role;
grant select on erp_private.agenda_registration_commands to service_role;

create function erp_private.registration_phone(p_phone text) returns text
language sql immutable security invoker set search_path='' as $$
 select case when length(d) in (12,13) and left(d,2)='55' then substring(d from 3) else d end
 from (select regexp_replace(coalesce(p_phone,''),'[^0-9]','','g') d) n
$$;
revoke all on function erp_private.registration_phone(text) from public,anon,authenticated,service_role;

create function erp_private.agenda_register(p_company uuid,p_unit uuid,p_tutor uuid,p_tutor_name text,p_phone text,p_pet_name text,p_species text,p_command uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); tutor_name text:=btrim(regexp_replace(coalesce(p_tutor_name,''),'[[:space:]]+',' ','g'));
 pet_name text:=btrim(regexp_replace(coalesce(p_pet_name,''),'[[:space:]]+',' ','g'));
 normalized_phone text:=erp_private.registration_phone(p_phone); fingerprint bytea;
 tutor uuid:=p_tutor; pet uuid; previous erp_private.agenda_registration_commands;
begin
 if not erp_private.can_action(p_company,p_unit,'agenda','register') then
  raise exception using errcode='42501',message='Acesso negado ao cadastro da unidade';
 end if;
 if p_command is null or length(pet_name) not between 1 and 120 or p_species is null or p_species not in ('canino','felino','outro')
 or (p_tutor is null and (length(tutor_name) not between 1 and 120 or length(normalized_phone) not between 10 and 15 or length(coalesce(p_phone,''))>40 or p_phone ~ '[^0-9+().[:space:]-]'))
 or (p_tutor is not null and (p_tutor_name is not null or p_phone is not null)) then
  raise exception using errcode='22023',message='Dados de cadastro inválidos';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_tutor,tutor_name,normalized_phone,pet_name,p_species)::text,'UTF8'));
 -- Serializa novos cadastros da mesma unidade: a checagem de duplicidade e os inserts são atômicos.
 perform pg_advisory_xact_lock(hashtextextended('erp:agenda-register:'||p_company::text||':'||p_unit::text,0));
 select * into previous from erp_private.agenda_registration_commands where company_id=p_company and unit_id=p_unit and command_id=p_command;
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
   raise exception using errcode='23505',message='Chave de cadastro já utilizada';
  end if;
  return jsonb_build_object('tutorId',previous.tutor_id,'petId',previous.pet_id);
 end if;
 if p_tutor is null then
  if exists(select 1 from public.erp_tutors t where t.company_id=p_company and t.unit_id=p_unit
    and lower(btrim(regexp_replace(t.name,'[[:space:]]+',' ','g')))=lower(tutor_name) and erp_private.registration_phone(t.phone)=normalized_phone) then
   raise exception using errcode='23505',message='Tutor com mesmo nome e telefone já cadastrado. Selecione o cadastro existente ou solicite revisão à gestão.';
  end if;
  insert into public.erp_tutors(company_id,unit_id,name,phone) values(p_company,p_unit,tutor_name,normalized_phone) returning id into tutor;
 else
  if not exists(select 1 from public.erp_tutors t where t.company_id=p_company and t.unit_id=p_unit and t.id=tutor and t.active) then
   raise exception using errcode='42501',message='Tutor indisponível nesta unidade';
  end if;
 end if;
 if exists(select 1 from public.erp_pets p where p.company_id=p_company and p.unit_id=p_unit and p.tutor_id=tutor and p.species=p_species
    and lower(btrim(regexp_replace(p.name,'[[:space:]]+',' ','g')))=lower(pet_name)) then
  raise exception using errcode='23505',message='Pet com mesmo nome e espécie já cadastrado para este tutor. Selecione o cadastro existente ou solicite revisão à gestão.';
 end if;
 insert into public.erp_pets(company_id,unit_id,tutor_id,name,species) values(p_company,p_unit,tutor,pet_name,p_species) returning id into pet;
 insert into erp_private.agenda_registration_commands(company_id,unit_id,command_id,actor_id,payload_hash,tutor_id,pet_id,created_tutor)
 values(p_company,p_unit,p_command,actor,fingerprint,tutor,pet,p_tutor is null);
 return jsonb_build_object('tutorId',tutor,'petId',pet);
end $$;
revoke all on function erp_private.agenda_register(uuid,uuid,uuid,text,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_register(uuid,uuid,uuid,text,text,text,text,uuid) to authenticated;
create function public.erp_register_tutor_pet_v1(p_company uuid,p_unit uuid,p_tutor uuid,p_tutor_name text,p_phone text,p_pet_name text,p_species text,p_command uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select erp_private.agenda_register(p_company,p_unit,p_tutor,p_tutor_name,p_phone,p_pet_name,p_species,p_command)
$$;
revoke all on function public.erp_register_tutor_pet_v1(uuid,uuid,uuid,text,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_register_tutor_pet_v1(uuid,uuid,uuid,text,text,text,text,uuid) to authenticated;
commit;
