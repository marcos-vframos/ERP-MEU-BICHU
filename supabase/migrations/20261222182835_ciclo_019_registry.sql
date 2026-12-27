-- Ciclo 019: cadastro independente e edição com escopo e concorrência.
begin;
create table erp_private.registry_tutor_details (
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null,
 details jsonb not null default '{}', revision integer not null default 0,
 primary key(company_id,unit_id,tutor_id),
 foreign key(company_id,unit_id,tutor_id) references public.erp_tutors(company_id,unit_id,id)
);
create table erp_private.registry_pet_details (
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null,
 details jsonb not null default '{}', revision integer not null default 0,
 primary key(company_id,unit_id,tutor_id,pet_id),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id)
);
create table erp_private.registry_commands (
 company_id uuid not null, unit_id uuid not null, command_id uuid not null,
 actor_id uuid not null, entity text not null check(entity in ('tutor','pet')),
 entity_id uuid not null, operation text not null check(operation in ('create','update')),
 payload_hash bytea not null, revision integer not null, created_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_id),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
alter table erp_private.registry_tutor_details enable row level security;
alter table erp_private.registry_pet_details enable row level security;
alter table erp_private.registry_commands enable row level security;
revoke all on erp_private.registry_tutor_details,erp_private.registry_pet_details,erp_private.registry_commands from public,anon,authenticated,service_role;
grant select on erp_private.registry_commands to service_role;

create function erp_private.registry_list(p_company uuid,p_unit uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not erp_private.can_action(p_company,p_unit,'agenda','register') then
   raise exception using errcode='42501',message='Sem acesso ao cadastro da unidade';
 end if;
 return jsonb_build_object(
 'tutors',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'phone',t.phone,'details',coalesce(d.details,'{}'::jsonb),'revision',coalesce(d.revision,0)) order by t.name,t.id),'[]'::jsonb)
 from public.erp_tutors t left join erp_private.registry_tutor_details d on (d.company_id,d.unit_id,d.tutor_id)=(t.company_id,t.unit_id,t.id)
 where t.company_id=p_company and t.unit_id=p_unit and t.active),
 'pets',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'tutorId',p.tutor_id,'species',p.species,'details',coalesce(d.details,'{}'::jsonb),'revision',coalesce(d.revision,0)) order by p.name,p.id),'[]'::jsonb)
 from public.erp_pets p join public.erp_tutors t on (t.company_id,t.unit_id,t.id)=(p.company_id,p.unit_id,p.tutor_id) and t.active
 left join erp_private.registry_pet_details d on (d.company_id,d.unit_id,d.tutor_id,d.pet_id)=(p.company_id,p.unit_id,p.tutor_id,p.id)
 where p.company_id=p_company and p.unit_id=p_unit and p.active));
end $$;

create function erp_private.registry_save(p_company uuid,p_unit uuid,p_entity text,p_id uuid,p_tutor uuid,p_name text,p_phone text,p_species text,p_details jsonb,p_revision integer,p_command uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); normalized_name text:=btrim(regexp_replace(coalesce(p_name,''),'[[:space:]]+',' ','g'));
 normalized_phone text:=erp_private.registration_phone(p_phone); fingerprint bytea;
 target uuid:=p_id; old_revision integer; next_revision integer; previous erp_private.registry_commands; item record;
begin
 if not erp_private.can_action(p_company,p_unit,'agenda','register') then
  raise exception using errcode='42501',message='Sem acesso ao cadastro da unidade';
 end if;
 if p_entity is null or p_entity not in ('tutor','pet') or p_command is null or length(normalized_name) not between 1 and 120
 or (p_id is null and p_revision is not null) or (p_id is not null and (p_revision is null or p_revision<0))
 or p_details is null or jsonb_typeof(p_details)<>'object' or octet_length(p_details::text)>4096 then
  raise exception using errcode='22023',message='Dados de cadastro inválidos';
 end if;
 for item in select key,value from jsonb_each(p_details) loop
  if jsonb_typeof(item.value)<>'string' or length(item.value #>> '{}')>300
   or (p_entity='tutor' and item.key not in ('email','document','address'))
   or (p_entity='pet' and item.key not in ('breed','sex','birthDate')) then
   raise exception using errcode='22023',message='Campo de cadastro inválido';
  end if;
 end loop;
 if p_entity='tutor' then
  if p_tutor is not null or p_species is not null or length(normalized_phone) not between 10 and 15 or length(coalesce(p_phone,''))>40 or p_phone ~ '[^0-9+().[:space:]-]'
   or (coalesce(p_details->>'email','')<>'' and (p_details->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
   raise exception using errcode='22023',message='Dados de tutor inválidos';
  end if;
 else
  if p_tutor is null or p_phone is not null or p_species is null or p_species not in ('canino','felino','outro')
   or coalesce(p_details->>'sex','') not in ('','macho','femea') then
   raise exception using errcode='22023',message='Dados de animal inválidos';
  end if;
  if coalesce(p_details->>'birthDate','')<>'' then
   if (p_details->>'birthDate') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode='22023',message='Data inválida'; end if;
   begin
    if (p_details->>'birthDate')::date > current_date then raise exception using errcode='22023',message='Data de nascimento futura'; end if;
   exception when invalid_datetime_format or datetime_field_overflow then raise exception using errcode='22023',message='Data inválida'; end;
  end if;
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_entity,p_id,p_tutor,normalized_name,normalized_phone,p_species,p_details,p_revision)::text,'UTF8'));
 -- Mesma trava do cadastro rápido: duplicidade não pode surgir entre as duas APIs.
 perform pg_advisory_xact_lock(hashtextextended('erp:agenda-register:'||p_company::text||':'||p_unit::text,0));
 select * into previous from erp_private.registry_commands where company_id=p_company and unit_id=p_unit and command_id=p_command;
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then raise exception using errcode='23505',message='Chave de cadastro já utilizada'; end if;
  return jsonb_build_object('id',previous.entity_id,'revision',previous.revision);
 end if;
 if p_entity='tutor' then
  if p_id is not null then
   if not exists(select 1 from public.erp_tutors where company_id=p_company and unit_id=p_unit and id=p_id and active) then raise exception using errcode='42501',message='Tutor indisponível nesta unidade'; end if;
   select coalesce((select revision from erp_private.registry_tutor_details where company_id=p_company and unit_id=p_unit and tutor_id=p_id),0) into old_revision;
   if old_revision<>p_revision then raise exception using errcode='40001',message='Cadastro alterado; recarregue'; end if;
  end if;
  if exists(select 1 from public.erp_tutors t where t.company_id=p_company and t.unit_id=p_unit and t.id is distinct from p_id
    and lower(btrim(regexp_replace(t.name,'[[:space:]]+',' ','g')))=lower(normalized_name) and erp_private.registration_phone(t.phone)=normalized_phone) then
   raise exception using errcode='23505',message='Tutor com mesmo nome e telefone já cadastrado';
  end if;
  if p_id is null then insert into public.erp_tutors(company_id,unit_id,name,phone) values(p_company,p_unit,normalized_name,normalized_phone) returning id into target;
  else update public.erp_tutors set name=normalized_name,phone=normalized_phone where company_id=p_company and unit_id=p_unit and id=p_id; end if;
  next_revision:=coalesce(old_revision,-1)+1;
  insert into erp_private.registry_tutor_details(company_id,unit_id,tutor_id,details,revision) values(p_company,p_unit,target,p_details,next_revision)
  on conflict(company_id,unit_id,tutor_id) do update set details=excluded.details,revision=excluded.revision;
 else
  if not exists(select 1 from public.erp_tutors where company_id=p_company and unit_id=p_unit and id=p_tutor and active) then raise exception using errcode='42501',message='Tutor indisponível nesta unidade'; end if;
  if p_id is not null then
   if not exists(select 1 from public.erp_pets where company_id=p_company and unit_id=p_unit and id=p_id and tutor_id=p_tutor and active) then raise exception using errcode='42501',message='Animal indisponível para este tutor'; end if;
   select coalesce((select revision from erp_private.registry_pet_details where company_id=p_company and unit_id=p_unit and tutor_id=p_tutor and pet_id=p_id),0) into old_revision;
   if old_revision<>p_revision then raise exception using errcode='40001',message='Cadastro alterado; recarregue'; end if;
  end if;
  if exists(select 1 from public.erp_pets p where p.company_id=p_company and p.unit_id=p_unit and p.tutor_id=p_tutor and p.id is distinct from p_id
    and p.species=p_species and lower(btrim(regexp_replace(p.name,'[[:space:]]+',' ','g')))=lower(normalized_name)) then
   raise exception using errcode='23505',message='Pet com mesmo nome e espécie já cadastrado';
  end if;
  if p_id is null then insert into public.erp_pets(company_id,unit_id,tutor_id,name,species) values(p_company,p_unit,p_tutor,normalized_name,p_species) returning id into target;
  else update public.erp_pets set name=normalized_name,species=p_species where company_id=p_company and unit_id=p_unit and tutor_id=p_tutor and id=p_id; end if;
  next_revision:=coalesce(old_revision,-1)+1;
  insert into erp_private.registry_pet_details(company_id,unit_id,tutor_id,pet_id,details,revision) values(p_company,p_unit,p_tutor,target,p_details,next_revision)
  on conflict(company_id,unit_id,tutor_id,pet_id) do update set details=excluded.details,revision=excluded.revision;
 end if;
 insert into erp_private.registry_commands(company_id,unit_id,command_id,actor_id,entity,entity_id,operation,payload_hash,revision)
 values(p_company,p_unit,p_command,actor,p_entity,target,case when p_id is null then 'create' else 'update' end,fingerprint,next_revision);
 return jsonb_build_object('id',target,'revision',next_revision);
end $$;

revoke all on function erp_private.registry_list(uuid,uuid),erp_private.registry_save(uuid,uuid,text,uuid,uuid,text,text,text,jsonb,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.registry_list(uuid,uuid),erp_private.registry_save(uuid,uuid,text,uuid,uuid,text,text,text,jsonb,integer,uuid) to authenticated;
create function public.erp_registry_list_v1(p_company uuid,p_unit uuid) returns jsonb language sql stable security invoker set search_path='' as $$select erp_private.registry_list(p_company,p_unit)$$;
create function public.erp_registry_save_v1(p_company uuid,p_unit uuid,p_entity text,p_id uuid,p_tutor uuid,p_name text,p_phone text,p_species text,p_details jsonb,p_revision integer,p_command uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$select erp_private.registry_save(p_company,p_unit,p_entity,p_id,p_tutor,p_name,p_phone,p_species,p_details,p_revision,p_command)$$;
revoke all on function public.erp_registry_list_v1(uuid,uuid),public.erp_registry_save_v1(uuid,uuid,text,uuid,uuid,text,text,text,jsonb,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_registry_list_v1(uuid,uuid),public.erp_registry_save_v1(uuid,uuid,text,uuid,uuid,text,text,text,jsonb,integer,uuid) to authenticated;
commit;
