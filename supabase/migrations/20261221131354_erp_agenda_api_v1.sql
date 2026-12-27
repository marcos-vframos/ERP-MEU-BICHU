-- ERP Meu Bichu — migração versionada 20261221131354_erp_agenda_api_v1.sql; aplicar somente em homologação autorizada.
begin;
alter table public.erp_units add column timezone_name text not null default 'America/Sao_Paulo';
alter table public.erp_tutors add column phone text not null default '';
create unique index erp_active_service_type_per_unit on public.erp_services(company_id,unit_id,service_type) where active;

create function erp_private.validate_unit_timezone() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone_name) then raise exception using errcode='22023',message='Fuso horário inválido'; end if;
 if tg_op='UPDATE' and new.timezone_name<>old.timezone_name and exists(select 1 from public.erp_appointments a where a.company_id=old.company_id and a.unit_id=old.id) then raise exception using errcode='22023',message='Fuso de unidade com agenda existente requer migração auditada'; end if;
 return new;
end $$;
revoke all on function erp_private.validate_unit_timezone() from public,anon,authenticated,service_role;
create trigger erp_units_timezone_guard before insert or update of timezone_name on public.erp_units for each row execute function erp_private.validate_unit_timezone();

insert into erp_private.role_permissions(role,module,action) select r,'agenda','status' from unnest(array['owner','admin','manager','reception']) r;
insert into erp_private.role_permissions(role,module,action) select r,'agenda','status_own' from unnest(array['vet','vet_assistant','bather','groomer','trainer','monitor','caregiver','delivery','driver']) r;
alter table erp_private.appointment_commands drop constraint appointment_commands_action_check;
alter table erp_private.appointment_commands add constraint appointment_commands_action_check check(action in ('reserve','reschedule','start','complete','cancel','no_show'));
create table erp_private.appointment_command_reasons (
 company_id uuid not null,command_id uuid not null,reason text not null check(length(reason)<=500),
 primary key(company_id,command_id),foreign key(company_id,command_id) references erp_private.appointment_commands(company_id,command_id)
);
alter table erp_private.appointment_command_reasons enable row level security;
revoke all on erp_private.appointment_command_reasons from public,anon,authenticated,service_role;
grant select on erp_private.appointment_command_reasons to service_role;

-- Local date + HH:mm interpreted in the authorized unit timezone, not browser time.
create function erp_private.local_start(p_date date,p_time text,p_tz text) returns timestamptz
language plpgsql stable security invoker set search_path='' as $$
declare ts timestamp; result timestamptz;
begin
 if p_date is null or not isfinite(p_date) or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception using errcode='22023',message='Data ou horário inválido'; end if;
 ts:=p_date+p_time::time;result:=ts at time zone p_tz;
 if result at time zone p_tz<>ts then raise exception using errcode='22023',message='Horário local inexistente'; end if;
 -- Política explícita: em relógio ambíguo (repetição de hora), rejeitar em vez de escolher silenciosamente.
 if (result-interval '1 hour') at time zone p_tz=ts or (result+interval '1 hour') at time zone p_tz=ts or (result-interval '30 minutes') at time zone p_tz=ts or (result+interval '30 minutes') at time zone p_tz=ts then raise exception using errcode='22023',message='Horário local ambíguo'; end if;
 return result;
end $$;
revoke all on function erp_private.local_start(date,text,text) from public,anon,authenticated,service_role;

create function erp_private.agenda_read_allowed(p_company uuid,p_unit uuid,p_staff uuid) returns boolean language sql stable security definer set search_path='' as $$
 select erp_private.can_action(p_company,p_unit,'agenda','read') or erp_private.can_read_own_appointment(p_company,p_unit,p_staff)
$$;
revoke all on function erp_private.agenda_read_allowed(uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Private projection of the exact frontend AppointmentRecord. Only call after permission check.
create function erp_private.appointment_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'companyId',a.company_id,'unitId',a.unit_id,'tutorId',a.tutor_id,'tutorName',t.name,'tutorPhone',t.phone,
 'petId',a.pet_id,'petName',p.name,'service',s.service_type,'serviceLabel',s.name,'staffId',a.staff_id,'staffName',f.name,
 'date',to_char(a.start_at at time zone u.timezone_name,'YYYY-MM-DD'),'timeSlot',to_char(a.start_at at time zone u.timezone_name,'HH24:MI'),
 'durationMinutes',a.duration_minutes,'status',a.status,'notes',a.notes,'price',a.price_cents::numeric/100,
 'historyLog',coalesce((select jsonb_agg(to_char(x.recorded_at at time zone u.timezone_name,'YYYY-MM-DD HH24:MI')||' — '||x.action||case when coalesce(r.reason,'')<>'' then ': '||r.reason else '' end order by x.recorded_at,x.command_id)
 from erp_private.appointment_commands x left join erp_private.appointment_command_reasons r on r.company_id=x.company_id and r.command_id=x.command_id where x.appointment_id=a.id),'[]'::jsonb))
 from public.erp_appointments a join public.erp_units u on u.company_id=a.company_id and u.id=a.unit_id
 join public.erp_tutors t on t.company_id=a.company_id and t.unit_id=a.unit_id and t.id=a.tutor_id
 join public.erp_pets p on p.company_id=a.company_id and p.unit_id=a.unit_id and p.id=a.pet_id and p.tutor_id=a.tutor_id
 join public.erp_services s on s.company_id=a.company_id and s.unit_id=a.unit_id and s.id=a.service_id
 join public.erp_staff f on f.company_id=a.company_id and f.id=a.staff_id where a.id=p_id
 and erp_private.agenda_read_allowed(a.company_id,a.unit_id,a.staff_id);
$$;
revoke all on function erp_private.appointment_json(uuid) from public,anon,authenticated,service_role;

create function erp_private.agenda_list(p_company uuid,p_unit uuid,p_date date,p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; n integer;
begin
 if not erp_private.session_is_active() then raise exception using errcode='42501',message='Acesso negado'; end if;
 if p_date is not null and not isfinite(p_date) then raise exception using errcode='22023',message='Data inválida'; end if;
 select count(*),jsonb_agg(x.item order by x.start_at,x.id) into n,result from (
 select a.id,a.start_at,erp_private.appointment_json(a.id) item from public.erp_appointments a join public.erp_units u on u.company_id=a.company_id and u.id=a.unit_id
 where (p_company is null or a.company_id=p_company) and (p_unit is null or a.unit_id=p_unit) and (p_staff is null or a.staff_id=p_staff)
 and (p_date is null or (a.start_at at time zone u.timezone_name)::date=p_date) and erp_private.agenda_read_allowed(a.company_id,a.unit_id,a.staff_id)
 order by a.start_at,a.id limit 501) x;
 if n>500 then return jsonb_build_object('success',false,'message','Mais de 500 agendamentos. Restrinja por unidade, data ou profissional.'); end if;
 return jsonb_build_object('success',true,'message','ok','data',coalesce(result,'[]'::jsonb));
end $$;
revoke all on function erp_private.agenda_list(uuid,uuid,date,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_list(uuid,uuid,date,uuid) to authenticated;
create function public.erp_agenda_list_v1(p_company uuid default null,p_unit uuid default null,p_date date default null,p_staff uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$ select erp_private.agenda_list(p_company,p_unit,p_date,p_staff) $$;
revoke all on function public.erp_agenda_list_v1(uuid,uuid,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_agenda_list_v1(uuid,uuid,date,uuid) to authenticated;

-- A free/occupied slot is a professional-time estimate, not a service/resource guarantee.
create function erp_private.agenda_availability(p_unit uuid,p_staff uuid,p_date date,p_duration integer,p_opens text,p_closes text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u public.erp_units; begin_min integer; close_min integer; cursor_min integer; label text; start_ts timestamptz; finish timestamptz; busy boolean; slots jsonb:='[]'::jsonb;
begin
 select * into u from public.erp_units where id=p_unit and active;
 if not found or not erp_private.agenda_read_allowed(u.company_id,p_unit,p_staff) or not exists(select 1 from public.erp_staff_units su join public.erp_staff s on s.company_id=su.company_id and s.id=su.staff_id and s.active where su.company_id=u.company_id and su.unit_id=p_unit and su.staff_id=p_staff and su.active) then raise exception using errcode='42501',message='Acesso negado'; end if;
 if p_duration is null or p_duration<1 or p_duration>1440 or p_date is null or not isfinite(p_date) or p_opens is null or p_opens !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_closes is null or p_closes !~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' then raise exception using errcode='22023',message='Janela inválida'; end if;
 begin_min:=split_part(p_opens,':',1)::int*60+split_part(p_opens,':',2)::int;close_min:=split_part(p_closes,':',1)::int*60+split_part(p_closes,':',2)::int;
 if close_min<=begin_min then raise exception using errcode='22023',message='Janela inválida';end if;
 cursor_min:=begin_min;
 while cursor_min+p_duration<=close_min loop
  label:=lpad((cursor_min/60)::text,2,'0')||':'||lpad((cursor_min%60)::text,2,'0');
  begin start_ts:=erp_private.local_start(p_date,label,u.timezone_name);finish:=start_ts+make_interval(mins=>p_duration);
   busy:=exists(select 1 from public.erp_appointments a where a.company_id=u.company_id and a.staff_id=p_staff and a.status not in ('cancelled','no_show') and a.start_at<finish and a.end_at>start_ts);
  exception when sqlstate '22023' then busy:=true; end;
  slots:=slots||jsonb_build_array(jsonb_build_object('date',p_date,'startTime',label,'durationMinutes',p_duration,'staffId',p_staff,'unitId',p_unit,'status',case when busy then 'ocupado' else 'livre' end));
  cursor_min:=cursor_min+p_duration;
 end loop;
 return jsonb_build_object('success',true,'message','ok','data',jsonb_build_object('staffId',p_staff,'unitId',p_unit,'date',p_date,'slots',slots));
end $$;
revoke all on function erp_private.agenda_availability(uuid,uuid,date,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_availability(uuid,uuid,date,integer,text,text) to authenticated;
create function public.erp_agenda_availability_v1(p_unit uuid,p_staff uuid,p_date date,p_duration integer,p_opens text,p_closes text) returns jsonb language sql stable security invoker set search_path='' as $$ select erp_private.agenda_availability(p_unit,p_staff,p_date,p_duration,p_opens,p_closes) $$;
revoke all on function public.erp_agenda_availability_v1(uuid,uuid,date,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_agenda_availability_v1(uuid,uuid,date,integer,text,text) to authenticated;

create function erp_private.agenda_conflicts(p_company uuid,p_unit uuid,p_staff uuid,p_date date,p_time text,p_duration integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u public.erp_units; start_ts timestamptz; finish timestamptz; start_min integer; conflicts jsonb;
begin
 select * into u from public.erp_units where id=p_unit and company_id=p_company and active;
 if not found or not erp_private.agenda_read_allowed(p_company,p_unit,p_staff) or not exists(select 1 from public.erp_staff_units su join public.erp_staff s on s.company_id=su.company_id and s.id=su.staff_id and s.active where su.company_id=p_company and su.unit_id=p_unit and su.staff_id=p_staff and su.active) then raise exception using errcode='42501',message='Acesso negado';end if;
 if p_duration is null or p_duration<1 or p_duration>525600 then raise exception using errcode='22023',message='Duração inválida';end if;
 start_ts:=erp_private.local_start(p_date,p_time,u.timezone_name);finish:=start_ts+make_interval(mins=>p_duration);start_min:=split_part(p_time,':',1)::int*60+split_part(p_time,':',2)::int;
 -- Protect the privacy of units the caller cannot read: reveal only that the requested professional is busy.
 if exists(select 1 from public.erp_appointments a where a.company_id=p_company and a.staff_id=p_staff and a.status not in ('cancelled','no_show') and a.start_at<finish and a.end_at>start_ts and not erp_private.agenda_read_allowed(a.company_id,a.unit_id,a.staff_id)) then
  return jsonb_build_object('success',false,'message','Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.');end if;
 select coalesce(jsonb_agg(jsonb_build_object('agendamento',erp_private.appointment_json(a.id),'janela',jsonb_build_object('inicioMin',start_min,'fimMin',start_min+p_duration)) order by a.start_at,a.id),'[]'::jsonb) into conflicts
 from public.erp_appointments a where a.company_id=p_company and a.staff_id=p_staff and a.status not in ('cancelled','no_show') and a.start_at<finish and a.end_at>start_ts and erp_private.agenda_read_allowed(a.company_id,a.unit_id,a.staff_id);
 return jsonb_build_object('success',true,'message','ok','data',conflicts);
end $$;
revoke all on function erp_private.agenda_conflicts(uuid,uuid,uuid,date,text,integer) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_conflicts(uuid,uuid,uuid,date,text,integer) to authenticated;
create function public.erp_agenda_conflicts_v1(p_company uuid,p_unit uuid,p_staff uuid,p_date date,p_time text,p_duration integer) returns jsonb language sql stable security invoker set search_path='' as $$ select erp_private.agenda_conflicts(p_company,p_unit,p_staff,p_date,p_time,p_duration) $$;
revoke all on function public.erp_agenda_conflicts_v1(uuid,uuid,uuid,date,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.erp_agenda_conflicts_v1(uuid,uuid,uuid,date,text,integer) to authenticated;

create function erp_private.agenda_create(p_unit uuid,p_tutor uuid,p_pet uuid,p_staff uuid,p_service_type text,p_date date,p_time text,p_duration integer,p_notes text,p_key text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u public.erp_units; svc public.erp_services; a public.erp_appointments; cmd erp_private.appointment_commands; command uuid; resource uuid; start_ts timestamptz; finish timestamptz;
begin
 select * into u from public.erp_units where id=p_unit and active;
 if not found or not erp_private.can_action(u.company_id,p_unit,'agenda','reserve') then raise exception using errcode='42501',message='Acesso negado';end if;
 if p_duration is null or p_duration<1 or p_duration>525600 or p_service_type is null or length(coalesce(p_notes,''))>2000 or (p_key is not null and (btrim(p_key)='' or length(p_key)>200)) then raise exception using errcode='22023',message='Parâmetros inválidos';end if;
 start_ts:=erp_private.local_start(p_date,p_time,u.timezone_name);finish:=start_ts+make_interval(mins=>p_duration);
 command:=case when p_key is null then gen_random_uuid() else substr(encode(sha256(convert_to(u.company_id::text||':'||auth.uid()::text||':'||p_key,'UTF8')),'hex'),1,32)::uuid end;
 perform pg_advisory_xact_lock(hashtextextended(u.company_id::text||':'||command::text,0));
 select * into cmd from erp_private.appointment_commands where company_id=u.company_id and command_id=command;
 if found then
  if cmd.actor<>auth.uid() or cmd.unit_id<>p_unit or cmd.action<>'reserve' then raise exception using errcode='23505',message='Comando já utilizado';end if;
  select * into svc from public.erp_services where id=(cmd.payload->>'service')::uuid and company_id=u.company_id and unit_id=p_unit and service_type=p_service_type;
  if not found then raise exception using errcode='23505',message='Comando já utilizado';end if;
  resource:=(cmd.payload->>'resource')::uuid;
 else
  select * into svc from public.erp_services where company_id=u.company_id and unit_id=p_unit and service_type=p_service_type and active for update;
  if not found or p_duration>svc.max_duration_minutes then raise exception using errcode='22023',message='Serviço ou duração indisponível';end if;
  if svc.requires_resource then
   select r.id into resource from public.erp_service_resources sr join public.erp_resources r on r.company_id=sr.company_id and r.unit_id=sr.unit_id and r.id=sr.resource_id and r.active
   where sr.company_id=u.company_id and sr.unit_id=p_unit and sr.service_id=svc.id and not exists(select 1 from public.erp_appointments occupied where occupied.company_id=u.company_id and occupied.unit_id=p_unit and occupied.resource_id=r.id and occupied.status not in ('cancelled','no_show') and occupied.start_at<finish and occupied.end_at>start_ts) order by r.id limit 1;
   if not found then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';end if;
  end if;
 end if;
 a:=erp_private.reserve_v1(u.company_id,p_unit,p_tutor,p_pet,p_staff,svc.id,resource,start_ts,p_duration,command,p_notes);
 return jsonb_build_object('success',true,'message',case when a.status='confirmed' then 'Agendamento confirmado com sucesso!' else 'Agendamento já registrado; consulte o status atual.' end,'data',erp_private.appointment_json(a.id));
 exception when exclusion_violation then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';
end $$;
revoke all on function erp_private.agenda_create(uuid,uuid,uuid,uuid,text,date,text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_create(uuid,uuid,uuid,uuid,text,date,text,integer,text,text) to authenticated;
create function public.erp_agenda_create_v1(p_unit uuid,p_tutor uuid,p_pet uuid,p_staff uuid,p_service_type text,p_date date,p_time text,p_duration integer,p_notes text default '',p_key text default null) returns jsonb language sql volatile security invoker set search_path='' as $$ select erp_private.agenda_create(p_unit,p_tutor,p_pet,p_staff,p_service_type,p_date,p_time,p_duration,p_notes,p_key) $$;
revoke all on function public.erp_agenda_create_v1(uuid,uuid,uuid,uuid,text,date,text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_agenda_create_v1(uuid,uuid,uuid,uuid,text,date,text,integer,text,text) to authenticated;

create function erp_private.agenda_status(p_appointment uuid,p_action text,p_date date,p_time text,p_reason text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare a public.erp_appointments; old public.erp_appointments; u public.erp_units; target text; msg text; start_ts timestamptz; command uuid:=gen_random_uuid(); own boolean; full_access boolean;
begin
 if p_action is null or p_action not in ('start','complete','cancel','no_show','reschedule') or length(coalesce(p_reason,''))>500 then raise exception using errcode='22023',message='Ação inválida';end if;
 select * into old from public.erp_appointments where id=p_appointment;
 if not found then raise exception using errcode='42501',message='Acesso negado';end if;
 if p_action='reschedule' then
  if not erp_private.can_action(old.company_id,old.unit_id,'agenda','reschedule') then raise exception using errcode='42501',message='Acesso negado';end if;
  perform pg_advisory_xact_lock(hashtextextended('erp:agenda-status:'||p_appointment::text,0));
  select * into old from public.erp_appointments where id=p_appointment;
  select * into u from public.erp_units where id=old.unit_id and company_id=old.company_id;
  start_ts:=erp_private.local_start(p_date,p_time,u.timezone_name);
  if old.status='rescheduled' and old.start_at=start_ts then return jsonb_build_object('success',true,'message','Agendamento reagendado com sucesso.');end if;
  a:=erp_private.reschedule_v1(old.company_id,old.unit_id,p_appointment,start_ts,command);
  msg:='Agendamento reagendado com sucesso.';
 else
  full_access:=erp_private.can_action(old.company_id,old.unit_id,'agenda','status');
  own:=erp_private.can_action(old.company_id,old.unit_id,'agenda','status_own') and erp_private.can_read_own_appointment(old.company_id,old.unit_id,old.staff_id);
  if not(full_access or (own and p_action in ('start','complete'))) then raise exception using errcode='42501',message='Acesso negado';end if;
  perform pg_advisory_xact_lock(hashtextextended('erp:agenda-status:'||p_appointment::text,0));
  select * into old from public.erp_appointments where id=p_appointment for update;
  target:=case p_action when 'start' then 'in_progress' when 'complete' then 'completed' when 'cancel' then 'cancelled' else 'no_show' end;
  msg:=case p_action when 'start' then 'Atendimento iniciado.' when 'complete' then 'Atendimento concluído.' when 'cancel' then 'Agendamento cancelado.' else 'Falta registrada.' end;
  -- State transitions, and terminal retries are no-ops; do not create a second audit event.
  if old.status=target then return jsonb_build_object('success',true,'message',msg);end if;
  if not ((p_action='start' and old.status in ('confirmed','rescheduled')) or (p_action='complete' and old.status in ('confirmed','rescheduled','in_progress')) or (p_action='cancel' and old.status in ('confirmed','rescheduled','in_progress')) or (p_action='no_show' and old.status in ('confirmed','rescheduled'))) then raise exception using errcode='22023',message='Status incompatível para a ação';end if;
  update public.erp_appointments set status=target where id=p_appointment returning * into a;
  insert into erp_private.appointment_commands values(old.company_id,command,old.unit_id,auth.uid(),p_action,jsonb_build_object('appointment',p_appointment),a.id,to_jsonb(old)-'notes',to_jsonb(a)-'notes',default);
 end if;
 if coalesce(btrim(p_reason),'')<>'' then insert into erp_private.appointment_command_reasons values(old.company_id,command,btrim(p_reason));end if;
 return jsonb_build_object('success',true,'message',msg);
 exception when exclusion_violation then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';
end $$;
revoke all on function erp_private.agenda_status(uuid,text,date,text,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.agenda_status(uuid,text,date,text,text) to authenticated;
create function public.erp_agenda_update_status_v1(p_appointment uuid,p_action text,p_date date default null,p_time text default null,p_reason text default null) returns jsonb language sql volatile security invoker set search_path='' as $$ select erp_private.agenda_status(p_appointment,p_action,p_date,p_time,p_reason) $$;
revoke all on function public.erp_agenda_update_status_v1(uuid,text,date,text,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_agenda_update_status_v1(uuid,text,date,text,text) to authenticated;
-- The two kernel RPCs from migration 03 are internal after the stable contract is installed.
revoke execute on function public.erp_reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) from authenticated;
revoke execute on function public.erp_reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) from authenticated;
revoke execute on function erp_private.reserve_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,integer,uuid,text) from authenticated;
revoke execute on function erp_private.reschedule_v1(uuid,uuid,uuid,timestamptz,uuid) from authenticated;
commit;
