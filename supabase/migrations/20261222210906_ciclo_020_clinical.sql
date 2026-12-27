-- Ciclo 020: prontuário e internação persistentes, somente ambiente de homologação.
-- Administração efetiva é um registro imutável; não deriva medicamentos de prescrições.
begin;

insert into erp_private.role_permissions(role,module,action) values
 ('vet','clinical','read'),('vet','clinical','note'),('vet','clinical','admission'),
 ('vet','clinical','evolution'),('vet','clinical','medication'),('vet','clinical','discharge'),
 ('vet_assistant','clinical','read'),('vet_assistant','clinical','evolution'),
 ('vet_assistant','clinical','medication');

create table erp_private.clinical_notes (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null,
 category text not null check(category in ('anamnese','exame_fisico','prescricao','evolucao','rotina')),
 title text not null check(length(btrim(title)) between 1 and 200),
 body text not null check(length(btrim(body)) between 1 and 12000),
 occurred_at timestamptz not null check(isfinite(occurred_at)), actor_id uuid not null,
 recorded_at timestamptz not null default now(),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id)
);
create index clinical_notes_history_idx on erp_private.clinical_notes(company_id,unit_id,pet_id,occurred_at desc,id);
create table erp_private.clinical_stays (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null,
 reason text not null check(length(btrim(reason)) between 1 and 2000),
 therapeutic_plan text not null check(length(btrim(therapeutic_plan)) between 1 and 12000),
 timezone_name text not null, admitted_at timestamptz not null check(isfinite(admitted_at)),
 discharged_at timestamptz check(isfinite(discharged_at) and discharged_at>=admitted_at),
 admitted_by uuid not null, discharged_by uuid,
 recorded_at timestamptz not null default now(),
 check((discharged_at is null)=(discharged_by is null)),
 unique(company_id,unit_id,tutor_id,pet_id,id),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id)
);
create unique index clinical_stays_one_open_idx on erp_private.clinical_stays(company_id,unit_id,pet_id) where discharged_at is null;
create index clinical_stays_history_idx on erp_private.clinical_stays(company_id,unit_id,pet_id,admitted_at desc,id);
create table erp_private.clinical_evolutions (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null, stay_id uuid not null,
 shift_date date not null check(isfinite(shift_date)), shift text not null check(shift in ('manha','tarde','noite')),
 observation text not null check(length(btrim(observation)) between 1 and 12000),
 appetite boolean not null, hydration boolean not null,
 actor_id uuid not null, recorded_at timestamptz not null default now(),
 foreign key(company_id,unit_id,tutor_id,pet_id,stay_id) references erp_private.clinical_stays(company_id,unit_id,tutor_id,pet_id,id)
);
create index clinical_evolution_shift_idx on erp_private.clinical_evolutions(company_id,unit_id,tutor_id,pet_id,stay_id,shift_date,shift,recorded_at,id);
create table erp_private.clinical_medications (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null, stay_id uuid not null,
 medication text not null check(length(btrim(medication)) between 1 and 200),
 dose text not null check(length(btrim(dose)) between 1 and 100),
 route text not null check(length(btrim(route)) between 1 and 100),
 notes text not null check(length(notes)<=2000),
 administered_at timestamptz not null check(isfinite(administered_at)),
 shift_date date not null check(isfinite(shift_date)), shift text not null check(shift in ('manha','tarde','noite')),
 actor_id uuid not null, recorded_at timestamptz not null default now(),
 foreign key(company_id,unit_id,tutor_id,pet_id,stay_id) references erp_private.clinical_stays(company_id,unit_id,tutor_id,pet_id,id)
);
create index clinical_medications_shift_idx on erp_private.clinical_medications(company_id,unit_id,tutor_id,pet_id,stay_id,shift_date,shift,administered_at,id);
create table erp_private.clinical_commands (
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, pet_id uuid not null, command_id uuid not null,
 actor_id uuid not null, kind text not null check(kind in ('note','admission','evolution','medication','discharge')),
 result_id uuid not null, payload_hash bytea not null, recorded_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_id),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id)
);
-- Todas as tabelas são privadas, sem políticas de acesso direto. Somente as RPCs
-- autorizam registros. O auditor privilegiado pode ler a trilha de comandos sem conteúdo clínico.
do $$ declare t text; begin
 foreach t in array array['clinical_notes','clinical_stays','clinical_evolutions','clinical_medications','clinical_commands'] loop
   execute format('alter table erp_private.%I enable row level security',t);
   execute format('revoke all on erp_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select on erp_private.clinical_commands to service_role;

-- Busca literal case-insensitive, sem operadores de padrão vindos do cliente.
create function erp_private.clinical_search(p_company uuid,p_unit uuid,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare term text:=lower(btrim(coalesce(p_query,'')));
begin
 if not erp_private.can_action(p_company,p_unit,'clinical','read') then
   raise exception using errcode='42501',message='Sem acesso clínico à unidade';
 end if;
 if length(term)>120 then raise exception using errcode='22023',message='Pesquisa inválida'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'tutorId',x.tutor_id,'tutorName',x.tutor_name,'species',x.species) order by x.name,x.id),'[]'::jsonb)
   from (select p.id,p.name,p.tutor_id,t.name as tutor_name,p.species
     from public.erp_pets p join public.erp_tutors t on (p.company_id,p.unit_id,p.tutor_id)=(t.company_id,t.unit_id,t.id)
     where p.company_id=p_company and p.unit_id=p_unit and p.active and t.active
     and (term='' or strpos(lower(p.name),term)>0 or strpos(lower(t.name),term)>0)
     order by p.name,p.id limit 100) x);
end $$;
create function erp_private.clinical_history(p_company uuid,p_unit uuid,p_pet uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare patient jsonb;
begin
 if not erp_private.can_action(p_company,p_unit,'clinical','read') then
   raise exception using errcode='42501',message='Sem acesso clínico à unidade';
 end if;
 select jsonb_build_object('id',p.id,'name',p.name,'tutorId',p.tutor_id,'tutorName',t.name,'species',p.species)
 into patient from public.erp_pets p join public.erp_tutors t on (p.company_id,p.unit_id,p.tutor_id)=(t.company_id,t.unit_id,t.id)
 where p.company_id=p_company and p.unit_id=p_unit and p.id=p_pet;
 if patient is null then raise exception using errcode='42501',message='Animal indisponível nesta unidade'; end if;
 return jsonb_build_object('patient',patient,
 'notes',(select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'category',n.category,'title',n.title,
    'body',n.body,'occurredAt',n.occurred_at,'actorId',n.actor_id,'recordedAt',n.recorded_at) order by n.occurred_at desc,n.id),'[]'::jsonb)
    from erp_private.clinical_notes n where n.company_id=p_company and n.unit_id=p_unit and n.pet_id=p_pet),
 'stays',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'reason',s.reason,'therapeuticPlan',s.therapeutic_plan,
    'admittedAt',s.admitted_at,'dischargedAt',s.discharged_at,'admittedBy',s.admitted_by,'dischargedBy',s.discharged_by,
    'timezone',s.timezone_name,'status',case when s.discharged_at is null then 'internado' else 'alta_concedida' end,
    'evolutions',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'shiftDate',e.shift_date,'shift',e.shift,
      'observation',e.observation,'appetite',e.appetite,'hydration',e.hydration,'recordedAt',e.recorded_at,'actorId',e.actor_id)
       order by e.shift_date,e.recorded_at,e.id),'[]'::jsonb)
      from erp_private.clinical_evolutions e where (e.company_id,e.unit_id,e.tutor_id,e.pet_id,e.stay_id)=(s.company_id,s.unit_id,s.tutor_id,s.pet_id,s.id)),
    'medications',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'medication',m.medication,'dose',m.dose,'route',m.route,
      'administeredAt',m.administered_at,'shiftDate',m.shift_date,'shift',m.shift,'actorId',m.actor_id,'notes',m.notes,'recordedAt',m.recorded_at)
       order by m.administered_at,m.id),'[]'::jsonb)
      from erp_private.clinical_medications m where (m.company_id,m.unit_id,m.tutor_id,m.pet_id,m.stay_id)=(s.company_id,s.unit_id,s.tutor_id,s.pet_id,s.id))
   ) order by s.admitted_at desc,s.id),'[]'::jsonb)
   from erp_private.clinical_stays s where s.company_id=p_company and s.unit_id=p_unit and s.pet_id=p_pet));
end $$;

-- As chaves são fechadas por tipo de evento: cliente não pode forjar autor, horário
-- de gravação, turno de administração, vínculo, status ou alterar evento prévio.
create function erp_private.clinical_append(p_company uuid,p_unit uuid,p_pet uuid,p_kind text,p_stay uuid,p_payload jsonb,p_command uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid(); tutor uuid; z text; s erp_private.clinical_stays; previous erp_private.clinical_commands;
 fingerprint bytea; target uuid; stamp timestamptz; local_stamp timestamp; shift_start timestamptz; shift_end timestamptz;
 day_key date; shift_key text; allowed text[]; k text; value_type text;
begin
 if p_kind is null or p_kind not in ('note','admission','evolution','medication','discharge') then
   raise exception using errcode='22023',message='Tipo de registro inválido';
 end if;
 if not erp_private.can_action(p_company,p_unit,'clinical',p_kind) then
   raise exception using errcode='42501',message='Sem permissão clínica para esta operação';
 end if;
 if p_pet is null or p_command is null or p_payload is null or jsonb_typeof(p_payload)<>'object'
   or octet_length(p_payload::text)>65000 or ((p_stay is null)<>(p_kind in ('note','admission'))) then
   raise exception using errcode='22023',message='Registro clínico inválido';
 end if;
 allowed:=case p_kind
  when 'note' then array['category','title','body','occurredAt']
  when 'admission' then array['reason','therapeuticPlan','admittedAt']
  when 'evolution' then array['shiftDate','shift','observation','appetite','hydration']
  when 'medication' then array['medication','dose','route','administeredAt','notes']
  when 'discharge' then array['dischargedAt'] end;
 if not (p_payload ?& allowed) or exists(select 1 from jsonb_object_keys(p_payload) as key where not(key=any(allowed))) then
   raise exception using errcode='22023',message='Campos clínicos inválidos';
 end if;
 foreach k in array allowed loop
   value_type:=case when k in ('appetite','hydration') then 'boolean' else 'string' end;
   if jsonb_typeof(p_payload->k)<>value_type then raise exception using errcode='22023',message='Valor clínico inválido'; end if;
 end loop;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_pet,p_kind,p_stay,p_payload)::text,'UTF8'));
 -- Comando antes do paciente: repetições concorrentes em pacientes distintos
 -- também são serializadas. Trava do paciente impede corrida entre alta e aplicação.
 perform pg_advisory_xact_lock(hashtextextended('erp:clinical-command:'||p_company::text||':'||p_unit::text||':'||p_command::text,0));
 select * into previous from erp_private.clinical_commands where company_id=p_company and unit_id=p_unit and command_id=p_command;
 if found then
   if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
      raise exception using errcode='23505',message='Comando clínico já utilizado';
   end if;
   return jsonb_build_object('id',previous.result_id,'kind',previous.kind);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('erp:clinical-patient:'||p_company::text||':'||p_unit::text||':'||p_pet::text,0));
 select p.tutor_id,u.timezone_name into tutor,z from public.erp_pets p
 join public.erp_tutors t on (p.company_id,p.unit_id,p.tutor_id)=(t.company_id,t.unit_id,t.id)
 join public.erp_units u on (u.company_id,u.id)=(p.company_id,p.unit_id)
 where p.company_id=p_company and p.unit_id=p_unit and p.id=p_pet and p.active and t.active;
 if not found then raise exception using errcode='42501',message='Animal indisponível nesta unidade'; end if;
 if p_stay is not null then
    select * into s from erp_private.clinical_stays x where
      (x.company_id,x.unit_id,x.tutor_id,x.pet_id,x.id)=(p_company,p_unit,tutor,p_pet,p_stay) for update;
    if not found then raise exception using errcode='42501',message='Internação indisponível para este animal'; end if;
    if s.discharged_at is not null then raise exception using errcode='22023',message='Internação encerrada'; end if;
    z:=s.timezone_name;
 end if;
 if p_kind<>'evolution' then
   k:=case p_kind when 'note' then 'occurredAt' when 'admission' then 'admittedAt' when 'medication' then 'administeredAt' else 'dischargedAt' end;
   -- Exigir ISO com offset, sem horário local ambíguo nem infinity.
   if (p_payload->>k)!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then
     raise exception using errcode='22023',message='Data/hora com fuso explícito é obrigatória';
   end if;
   begin stamp:=(p_payload->>k)::timestamptz;
   exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
      raise exception using errcode='22023',message='Data/hora inválida'; end;
   if not isfinite(stamp) or stamp>clock_timestamp() or (p_stay is not null and stamp<s.admitted_at) then
      raise exception using errcode='22023',message='Data/hora fora da internação ou futura';
   end if;
 end if;
 if p_kind='note' then
   if (p_payload->>'category') not in ('anamnese','exame_fisico','prescricao','evolucao','rotina')
     or length(btrim(p_payload->>'title')) not between 1 and 200 or length(btrim(p_payload->>'body')) not between 1 and 12000 then
       raise exception using errcode='22023',message='Nota clínica inválida';
   end if;
   insert into erp_private.clinical_notes(company_id,unit_id,tutor_id,pet_id,category,title,body,occurred_at,actor_id)
   values(p_company,p_unit,tutor,p_pet,p_payload->>'category',btrim(p_payload->>'title'),btrim(p_payload->>'body'),stamp,actor) returning id into target;
 elsif p_kind='admission' then
   if length(btrim(p_payload->>'reason')) not between 1 and 2000 or length(btrim(p_payload->>'therapeuticPlan')) not between 1 and 12000 then
     raise exception using errcode='22023',message='Motivo e plano registrados são obrigatórios';
   end if;
   if exists(select 1 from erp_private.clinical_stays x where x.company_id=p_company and x.unit_id=p_unit and x.pet_id=p_pet and (x.discharged_at is null or x.discharged_at>stamp)) then
      raise exception using errcode='23505',message='Já existe internação aberta ou sobreposta';
   end if;
   insert into erp_private.clinical_stays(company_id,unit_id,tutor_id,pet_id,reason,therapeutic_plan,timezone_name,admitted_at,admitted_by)
   values(p_company,p_unit,tutor,p_pet,btrim(p_payload->>'reason'),btrim(p_payload->>'therapeuticPlan'),z,stamp,actor) returning id into target;
 elsif p_kind='evolution' then
   shift_key:=p_payload->>'shift';
   if shift_key not in ('manha','tarde','noite') or (p_payload->>'shiftDate')!~'^\d{4}-\d{2}-\d{2}$'
      or length(btrim(p_payload->>'observation')) not between 1 and 12000 then raise exception using errcode='22023',message='Evolução inválida'; end if;
   begin day_key:=(p_payload->>'shiftDate')::date;
   exception when invalid_datetime_format or datetime_field_overflow then raise exception using errcode='22023',message='Data de turno inválida'; end;
   shift_start:=(day_key+case shift_key when 'manha' then time '06:00' when 'tarde' then time '12:00' else time '18:00' end) at time zone z;
   shift_end:=(case shift_key when 'manha' then day_key+time '12:00' when 'tarde' then day_key+time '18:00' else day_key+1+time '06:00' end) at time zone z;
   if shift_start>clock_timestamp() or shift_end<=s.admitted_at then raise exception using errcode='22023',message='Turno fora da internação ou futuro'; end if;
   insert into erp_private.clinical_evolutions(company_id,unit_id,tutor_id,pet_id,stay_id,shift_date,shift,observation,appetite,hydration,actor_id)
   values(p_company,p_unit,tutor,p_pet,p_stay,day_key,shift_key,btrim(p_payload->>'observation'),(p_payload->>'appetite')::boolean,(p_payload->>'hydration')::boolean,actor)
   returning id into target;
 elsif p_kind='medication' then
   if length(btrim(p_payload->>'medication')) not between 1 and 200 or length(btrim(p_payload->>'dose')) not between 1 and 100
     or length(btrim(p_payload->>'route')) not between 1 and 100 or length(p_payload->>'notes')>2000 then
      raise exception using errcode='22023',message='Medicamento, dose e via administrados são obrigatórios';
   end if;
   local_stamp:=stamp at time zone z;
   day_key:=local_stamp::date; shift_key:=case when local_stamp::time>=time '06:00' and local_stamp::time<time '12:00' then 'manha'
     when local_stamp::time>=time '12:00' and local_stamp::time<time '18:00' then 'tarde' else 'noite' end;
   if local_stamp::time<time '06:00' then day_key:=day_key-1; end if;
   insert into erp_private.clinical_medications(company_id,unit_id,tutor_id,pet_id,stay_id,medication,dose,route,notes,administered_at,shift_date,shift,actor_id)
   values(p_company,p_unit,tutor,p_pet,p_stay,btrim(p_payload->>'medication'),btrim(p_payload->>'dose'),btrim(p_payload->>'route'),
     btrim(p_payload->>'notes'),stamp,day_key,shift_key,actor) returning id into target;
 elsif p_kind='discharge' then
   if exists(select 1 from erp_private.clinical_medications m where (m.company_id,m.unit_id,m.tutor_id,m.pet_id,m.stay_id)=(p_company,p_unit,tutor,p_pet,p_stay) and m.administered_at>stamp)
     or exists(select 1 from erp_private.clinical_evolutions e where (e.company_id,e.unit_id,e.tutor_id,e.pet_id,e.stay_id)=(p_company,p_unit,tutor,p_pet,p_stay)
       and ((e.shift_date+case e.shift when 'manha' then time '06:00' when 'tarde' then time '12:00' else time '18:00' end) at time zone z)>stamp) then
      raise exception using errcode='22023',message='Alta anterior à administração ou evolução registrada';
   end if;
   update erp_private.clinical_stays set discharged_at=stamp,discharged_by=actor where id=p_stay and (company_id,unit_id,tutor_id,pet_id)=(p_company,p_unit,tutor,p_pet) returning id into target;
 end if;
 insert into erp_private.clinical_commands(company_id,unit_id,tutor_id,pet_id,command_id,actor_id,kind,result_id,payload_hash)
 values(p_company,p_unit,tutor,p_pet,p_command,actor,p_kind,target,fingerprint);
 return jsonb_build_object('id',target,'kind',p_kind);
end $$;
revoke all on function erp_private.clinical_search(uuid,uuid,text),erp_private.clinical_history(uuid,uuid,uuid),erp_private.clinical_append(uuid,uuid,uuid,text,uuid,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.clinical_search(uuid,uuid,text),erp_private.clinical_history(uuid,uuid,uuid),erp_private.clinical_append(uuid,uuid,uuid,text,uuid,jsonb,uuid) to authenticated;
create function public.erp_clinical_search_v1(p_company uuid,p_unit uuid,p_query text) returns jsonb
language sql stable security invoker set search_path='' as $$select erp_private.clinical_search(p_company,p_unit,p_query)$$;
create function public.erp_clinical_history_v1(p_company uuid,p_unit uuid,p_pet uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select erp_private.clinical_history(p_company,p_unit,p_pet)$$;
create function public.erp_clinical_append_v1(p_company uuid,p_unit uuid,p_pet uuid,p_kind text,p_stay uuid,p_payload jsonb,p_command uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$select erp_private.clinical_append(p_company,p_unit,p_pet,p_kind,p_stay,p_payload,p_command)$$;
revoke all on function public.erp_clinical_search_v1(uuid,uuid,text),public.erp_clinical_history_v1(uuid,uuid,uuid),public.erp_clinical_append_v1(uuid,uuid,uuid,text,uuid,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_clinical_search_v1(uuid,uuid,text),public.erp_clinical_history_v1(uuid,uuid,uuid),public.erp_clinical_append_v1(uuid,uuid,uuid,text,uuid,jsonb,uuid) to authenticated;
commit;
