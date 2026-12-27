-- ERP Meu Bichu — migração versionada 20261221131346_erp_agenda_kernel.sql; aplicar somente em homologação autorizada.
-- Executar após foundation.sql e authorization.sql. Não aplicar em produção.
begin;
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set local search_path=public,extensions,pg_catalog;

create table public.erp_tutors (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 name text not null check (btrim(name)<>''), active boolean not null default true,
 unique(company_id,unit_id,id), foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create table public.erp_pets (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 tutor_id uuid not null, name text not null check(btrim(name)<>''),
 species text not null check(species in ('canino','felino','outro')), active boolean not null default true,
 unique(company_id,unit_id,tutor_id,id),
 foreign key(company_id,unit_id,tutor_id) references public.erp_tutors(company_id,unit_id,id)
);
create table public.erp_staff (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id),
 user_id uuid references auth.users(id) on delete set null, name text not null check(btrim(name)<>''),
 active boolean not null default true, unique(company_id,id), unique(company_id,user_id)
);
create table public.erp_staff_units (
 company_id uuid not null, unit_id uuid not null, staff_id uuid not null, active boolean not null default true,
 primary key(company_id,unit_id,staff_id), foreign key(company_id,unit_id) references public.erp_units(company_id,id),
 foreign key(company_id,staff_id) references public.erp_staff(company_id,id)
);
create table public.erp_services (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 service_type text not null check(service_type in ('banho','tosa','banho_e_tosa','consulta','retorno','cirurgia','daycare','hospedagem','passeio','adestramento')),
 name text not null check(btrim(name)<>''), duration_minutes integer not null check(duration_minutes>0),
 max_duration_minutes integer not null check(max_duration_minutes>=duration_minutes),
 price_cents bigint not null check(price_cents between 0 and 9007199254740991), requires_resource boolean not null default false,
 active boolean not null default true, unique(company_id,unit_id,id),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
-- Uma linha por vaga de capacidade simultânea. Profissional = capacidade 1 nesta fase.
create table public.erp_service_lanes (
 company_id uuid not null, unit_id uuid not null, service_id uuid not null, lane_no integer not null check(lane_no>0),
 active boolean not null default true, primary key(company_id,unit_id,service_id,lane_no),
 foreign key(company_id,unit_id,service_id) references public.erp_services(company_id,unit_id,id)
);
create table public.erp_staff_services (
 company_id uuid not null, unit_id uuid not null, service_id uuid not null, staff_id uuid not null,
 primary key(company_id,unit_id,service_id,staff_id),
 foreign key(company_id,unit_id,service_id) references public.erp_services(company_id,unit_id,id),
 foreign key(company_id,unit_id,staff_id) references public.erp_staff_units(company_id,unit_id,staff_id)
);
create table public.erp_resources (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 name text not null check(btrim(name)<>''), active boolean not null default true,
 unique(company_id,unit_id,id), foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create table public.erp_service_resources (
 company_id uuid not null, unit_id uuid not null, service_id uuid not null, resource_id uuid not null,
 primary key(company_id,unit_id,service_id,resource_id),
 foreign key(company_id,unit_id,service_id) references public.erp_services(company_id,unit_id,id),
 foreign key(company_id,unit_id,resource_id) references public.erp_resources(company_id,unit_id,id)
);
create table public.erp_appointments (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 tutor_id uuid not null, pet_id uuid not null, staff_id uuid not null, service_id uuid not null,
 resource_id uuid, lane_no integer not null, start_at timestamptz not null, end_at timestamptz not null,
 duration_minutes integer not null check(duration_minutes>0), price_cents bigint not null check(price_cents between 0 and 9007199254740991),
 status text not null default 'confirmed' check(status in ('confirmed','in_progress','completed','cancelled','no_show','rescheduled')),
 notes text not null default '', created_by uuid not null, created_at timestamptz not null default now(),
 check(isfinite(start_at) and isfinite(end_at) and end_at>start_at and end_at-start_at=make_interval(mins=>duration_minutes)),
 foreign key(company_id,unit_id,tutor_id,pet_id) references public.erp_pets(company_id,unit_id,tutor_id,id),
 foreign key(company_id,unit_id,service_id,staff_id) references public.erp_staff_services(company_id,unit_id,service_id,staff_id),
 foreign key(company_id,unit_id,service_id,lane_no) references public.erp_service_lanes(company_id,unit_id,service_id,lane_no),
 foreign key(company_id,unit_id,service_id,resource_id) references public.erp_service_resources(company_id,unit_id,service_id,resource_id),
 -- Intervalos [início,fim): 08–10 não conflita com 10–11.
 constraint erp_staff_no_overlap exclude using gist(company_id with =,staff_id with =,tstzrange(start_at,end_at,'[)') with &&)
 where(status not in ('cancelled','no_show')),
 constraint erp_lane_no_overlap exclude using gist(company_id with =,unit_id with =,service_id with =,lane_no with =,tstzrange(start_at,end_at,'[)') with &&)
 where(status not in ('cancelled','no_show')),
 constraint erp_resource_no_overlap exclude using gist(company_id with =,unit_id with =,resource_id with =,tstzrange(start_at,end_at,'[)') with &&)
 where(resource_id is not null and status not in ('cancelled','no_show'))
);
create index erp_appointments_unit_start_idx on public.erp_appointments(company_id,unit_id,start_at,id);
create index erp_appointments_pet_idx on public.erp_appointments(company_id,unit_id,pet_id,start_at);
create table erp_private.appointment_commands (
 company_id uuid not null, command_id uuid not null, unit_id uuid not null, actor uuid not null,
 action text not null check(action in ('reserve','reschedule')), payload jsonb not null,
 appointment_id uuid not null references public.erp_appointments(id), before_state jsonb, after_state jsonb not null,
 recorded_at timestamptz not null default now(), primary key(company_id,command_id)
);
alter table erp_private.appointment_commands enable row level security;
revoke all on erp_private.appointment_commands from public,anon,authenticated,service_role;
grant select on erp_private.appointment_commands to service_role;

-- Catálogos e cadastros são somente-leitura para a interface nesta entrega.
-- A administração ficará em APIs próprias, com autorização de módulo e auditoria.
do $$ declare t text; begin
 foreach t in array array['erp_tutors','erp_pets','erp_staff_units','erp_services','erp_service_lanes','erp_staff_services','erp_resources','erp_service_resources'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
   execute format('grant select on public.%I to authenticated',t);
   execute format('grant select,insert,update,delete on public.%I to service_role',t);
   execute format('create policy read_agenda on public.%I for select to authenticated using (erp_private.can_action(company_id,unit_id,''agenda'',''read''))',t);
 end loop;
end $$;
alter table public.erp_staff enable row level security;
revoke all on public.erp_staff from public,anon,authenticated,service_role;
grant select on public.erp_staff to authenticated;
grant select,insert,update,delete on public.erp_staff to service_role;
create policy read_staff on public.erp_staff for select to authenticated using (
 exists(select 1 from public.erp_staff_units su where su.company_id=erp_staff.company_id and su.staff_id=erp_staff.id and su.active)
);
create function erp_private.can_read_own_appointment(p_company uuid,p_unit uuid,p_staff uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select erp_private.can_action(p_company,p_unit,'agenda','read_own') and exists(
 select 1 from public.erp_staff s where s.company_id=p_company and s.id=p_staff and s.user_id=auth.uid() and s.active
 and exists(select 1 from public.erp_staff_units su where su.company_id=p_company and su.unit_id=p_unit and su.staff_id=p_staff and su.active));
$$;
revoke all on function erp_private.can_read_own_appointment(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.can_read_own_appointment(uuid,uuid,uuid) to authenticated;
alter table public.erp_appointments enable row level security;
revoke all on public.erp_appointments from public,anon,authenticated,service_role;
grant select on public.erp_appointments to authenticated,service_role;
create policy read_appointments on public.erp_appointments for select to authenticated using (
 erp_private.can_action(company_id,unit_id,'agenda','read') or erp_private.can_read_own_appointment(company_id,unit_id,staff_id));

-- Retorna uma vaga livre. A linha do serviço deve estar bloqueada FOR UPDATE pelo chamador.
create function erp_private.find_lane(p_company uuid,p_unit uuid,p_service uuid,p_start timestamptz,p_end timestamptz,p_ignore uuid)
returns integer language sql stable security invoker set search_path='' as $$
 select l.lane_no from public.erp_service_lanes l where l.company_id=p_company and l.unit_id=p_unit and l.service_id=p_service and l.active
 and not exists(select 1 from public.erp_appointments a where a.company_id=p_company and a.unit_id=p_unit and a.service_id=p_service and a.lane_no=l.lane_no
 and a.status not in ('cancelled','no_show') and a.id is distinct from p_ignore and tstzrange(a.start_at,a.end_at,'[)') && tstzrange(p_start,p_end,'[)'))
 order by l.lane_no limit 1;
$$;
revoke all on function erp_private.find_lane(uuid,uuid,uuid,timestamptz,timestamptz,uuid) from public,anon,authenticated,service_role;

create function erp_private.reserve_v1(p_company uuid,p_unit uuid,p_tutor uuid,p_pet uuid,p_staff uuid,p_service uuid,p_resource uuid,p_start timestamptz,p_duration integer,p_command uuid,p_notes text)
returns public.erp_appointments language plpgsql volatile security definer set search_path='' as $$
declare a public.erp_appointments; svc public.erp_services; cmd erp_private.appointment_commands; payload jsonb; lane integer; finish timestamptz;
begin
 if not erp_private.can_action(p_company,p_unit,'agenda','reserve') then raise exception using errcode='42501',message='Acesso negado'; end if;
 if p_command is null or p_start is null or not isfinite(p_start) or p_duration is null or p_duration<=0 or date_trunc('minute',p_start)<>p_start then raise exception using errcode='22023',message='Horário, duração ou comando inválido'; end if;
 finish:=p_start+make_interval(mins=>p_duration);
 payload:=jsonb_build_object('tutor',p_tutor,'pet',p_pet,'staff',p_staff,'service',p_service,'resource',p_resource,'start_epoch',extract(epoch from p_start),'duration',p_duration,'notes_sha256',encode(sha256(convert_to(coalesce(p_notes,''),'UTF8')),'hex'));
 perform pg_advisory_xact_lock(hashtextextended(p_company::text||':'||p_command::text,0));
 select * into cmd from erp_private.appointment_commands where company_id=p_company and command_id=p_command;
 if found then
   if cmd.actor<>auth.uid() or cmd.unit_id<>p_unit or cmd.action<>'reserve' or cmd.payload<>payload then raise exception using errcode='23505',message='Comando já utilizado'; end if;
   select * into a from public.erp_appointments where id=cmd.appointment_id; return a;
 end if;
 select * into svc from public.erp_services where id=p_service and company_id=p_company and unit_id=p_unit and active for update;
 if not found or p_duration>svc.max_duration_minutes then raise exception using errcode='22023',message='Serviço ou duração indisponível'; end if;
 if not exists(select 1 from public.erp_tutors t join public.erp_pets p on p.company_id=t.company_id and p.unit_id=t.unit_id and p.tutor_id=t.id where t.company_id=p_company and t.unit_id=p_unit and t.id=p_tutor and p.id=p_pet and t.active and p.active)
 or not exists(select 1 from public.erp_staff s join public.erp_staff_units u on u.company_id=s.company_id and u.staff_id=s.id join public.erp_staff_services ss on ss.company_id=u.company_id and ss.unit_id=u.unit_id and ss.staff_id=u.staff_id where s.company_id=p_company and u.unit_id=p_unit and s.id=p_staff and s.active and u.active and ss.service_id=p_service)
 then raise exception using errcode='22023',message='Tutor, pet ou profissional indisponível'; end if;
 if (svc.requires_resource and p_resource is null) or (p_resource is not null and not exists(select 1 from public.erp_service_resources sr join public.erp_resources r on r.company_id=sr.company_id and r.unit_id=sr.unit_id and r.id=sr.resource_id and r.active where sr.company_id=p_company and sr.unit_id=p_unit and sr.service_id=p_service and sr.resource_id=p_resource))
 then raise exception using errcode='22023',message='Recurso indisponível'; end if;
 lane:=erp_private.find_lane(p_company,p_unit,p_service,p_start,finish,null);
 if lane is null then raise exception using errcode='23P01',message='Capacidade indisponível'; end if;
 insert into public.erp_appointments(company_id,unit_id,tutor_id,pet_id,staff_id,service_id,resource_id,lane_no,start_at,end_at,duration_minutes,price_cents,notes,created_by)
 values(p_company,p_unit,p_tutor,p_pet,p_staff,p_service,p_resource,lane,p_start,finish,p_duration,svc.price_cents,coalesce(p_notes,''),auth.uid()) returning * into a;
 insert into erp_private.appointment_commands values(p_company,p_command,p_unit,auth.uid(),'reserve',payload,a.id,null,to_jsonb(a)-'notes',default);
 return a;
 exception when exclusion_violation then raise exception using errcode='23P01',message='Horário ou capacidade indisponível';
end $$;
revoke all on function erp_private.reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) to authenticated;
create function public.erp_reserve_v1(p_company uuid,p_unit uuid,p_tutor uuid,p_pet uuid,p_staff uuid,p_service uuid,p_resource uuid,p_start timestamptz,p_duration integer,p_command uuid,p_notes text default '')
returns public.erp_appointments language sql volatile security invoker set search_path='' as $$ select erp_private.reserve_v1(p_company,p_unit,p_tutor,p_pet,p_staff,p_service,p_resource,p_start,p_duration,p_command,p_notes) $$;
revoke all on function public.erp_reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) to authenticated;

create function erp_private.reschedule_v1(p_company uuid,p_unit uuid,p_appointment uuid,p_start timestamptz,p_command uuid)
returns public.erp_appointments language plpgsql volatile security definer set search_path='' as $$
declare a public.erp_appointments; old public.erp_appointments; svc public.erp_services; cmd erp_private.appointment_commands; payload jsonb; lane integer; finish timestamptz;
begin
 if not erp_private.can_action(p_company,p_unit,'agenda','reschedule') then raise exception using errcode='42501',message='Acesso negado'; end if;
 if p_command is null or p_start is null or not isfinite(p_start) or date_trunc('minute',p_start)<>p_start then raise exception using errcode='22023',message='Horário ou comando inválido'; end if;
 payload:=jsonb_build_object('appointment',p_appointment,'start_epoch',extract(epoch from p_start));
 perform pg_advisory_xact_lock(hashtextextended(p_company::text||':'||p_command::text,0));
 select * into cmd from erp_private.appointment_commands where company_id=p_company and command_id=p_command;
 if found then
   if cmd.actor<>auth.uid() or cmd.unit_id<>p_unit or cmd.action<>'reschedule' or cmd.payload<>payload then raise exception using errcode='23505',message='Comando já utilizado'; end if;
   select * into a from public.erp_appointments where id=cmd.appointment_id; return a;
 end if;
 select * into old from public.erp_appointments where id=p_appointment and company_id=p_company and unit_id=p_unit;
 if not found then raise exception using errcode='22023',message='Agendamento indisponível'; end if;
 select * into svc from public.erp_services where id=old.service_id and company_id=p_company and unit_id=p_unit and active for update;
 if not found then raise exception using errcode='22023',message='Serviço indisponível'; end if;
 select * into old from public.erp_appointments where id=p_appointment and company_id=p_company and unit_id=p_unit for update;
 if not found or old.status not in ('confirmed','rescheduled') then raise exception using errcode='22023',message='Situação incompatível'; end if;
 if old.duration_minutes>svc.max_duration_minutes or (svc.requires_resource and old.resource_id is null)
 or not exists(select 1 from public.erp_tutors t join public.erp_pets p on p.company_id=t.company_id and p.unit_id=t.unit_id and p.tutor_id=t.id where t.company_id=p_company and t.unit_id=p_unit and t.id=old.tutor_id and p.id=old.pet_id and t.active and p.active)
 or not exists(select 1 from public.erp_staff s join public.erp_staff_units u on u.company_id=s.company_id and u.staff_id=s.id join public.erp_staff_services ss on ss.company_id=u.company_id and ss.unit_id=u.unit_id and ss.staff_id=u.staff_id where s.company_id=p_company and u.unit_id=p_unit and s.id=old.staff_id and s.active and u.active and ss.service_id=old.service_id)
 or (old.resource_id is not null and not exists(select 1 from public.erp_resources r where r.company_id=p_company and r.unit_id=p_unit and r.id=old.resource_id and r.active)) then raise exception using errcode='22023',message='Agendamento ou recurso indisponível'; end if;
 finish:=p_start+make_interval(mins=>old.duration_minutes);
 lane:=erp_private.find_lane(p_company,p_unit,old.service_id,p_start,finish,old.id);
 if lane is null then raise exception using errcode='23P01',message='Capacidade indisponível'; end if;
 update public.erp_appointments set start_at=p_start,end_at=finish,lane_no=lane,status='rescheduled' where id=old.id returning * into a;
 insert into erp_private.appointment_commands values(p_company,p_command,p_unit,auth.uid(),'reschedule',payload,a.id,to_jsonb(old)-'notes',to_jsonb(a)-'notes',default);
 return a;
 exception when exclusion_violation then raise exception using errcode='23P01',message='Horário ou capacidade indisponível';
end $$;
revoke all on function erp_private.reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) to authenticated;
create function public.erp_reschedule_v1(p_company uuid,p_unit uuid,p_appointment uuid,p_start timestamptz,p_command uuid)
returns public.erp_appointments language sql volatile security invoker set search_path='' as $$ select erp_private.reschedule_v1(p_company,p_unit,p_appointment,p_start,p_command) $$;
revoke all on function public.erp_reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) to authenticated;
commit;
