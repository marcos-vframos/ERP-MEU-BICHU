create or replace function erp_private.agenda_create(p_unit uuid,p_tutor uuid,p_pet uuid,p_staff uuid,p_service_type text,p_date date,p_time text,p_duration integer,p_notes text,p_key text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u public.erp_units; svc public.erp_services; a public.erp_appointments; cmd erp_private.appointment_commands; command uuid; resource uuid; start_ts timestamptz; finish timestamptz;
begin
 select * into u from public.erp_units where id=p_unit and active;
 if not found or not erp_private.can_action(u.company_id,p_unit,'agenda','reserve') then raise exception using errcode='42501',message='Acesso negado';end if;
 if p_duration is null or p_duration<1 or p_duration>600 or p_service_type is null or length(coalesce(p_notes,''))>2000 or (p_key is not null and (btrim(p_key)='' or length(p_key)>200)) then raise exception using errcode='22023',message='Parâmetros inválidos';end if;
 start_ts:=erp_private.local_start(p_date,p_time,u.timezone_name);finish:=start_ts+make_interval(mins=>p_duration);
 command:=case when p_key is null then gen_random_uuid() else substr(encode(sha256(convert_to(u.company_id::text||':'||auth.uid()::text||':'||p_key,'UTF8')),'hex'),1,32)::uuid end;
 perform pg_advisory_xact_lock(hashtextextended(u.company_id::text||':'||command::text,0));
 select * into cmd from erp_private.appointment_commands where company_id=u.company_id and command_id=command;
 if found then
  if cmd.actor<>auth.uid() or cmd.unit_id<>p_unit or cmd.action<>'reserve' then raise exception using errcode='23505',message='Comando já utilizado';end if;
  select * into svc from public.erp_services where id=(cmd.payload->>'service')::uuid and company_id=u.company_id and unit_id=p_unit and (id::text=p_service_type or service_type=p_service_type);
  if not found then raise exception using errcode='23505',message='Comando já utilizado';end if;
  resource:=(cmd.payload->>'resource')::uuid;
 else
  perform erp_private.require_agenda_window(p_time,p_duration);
  select * into strict svc from public.erp_services
   where company_id=u.company_id and unit_id=p_unit and active
   and (id::text=p_service_type or service_type=p_service_type) for update;
  if not found or p_duration>svc.max_duration_minutes then raise exception using errcode='22023',message='Serviço ou duração indisponível';end if;
  if svc.requires_resource then
   select r.id into resource from public.erp_service_resources sr join public.erp_resources r on r.company_id=sr.company_id and r.unit_id=sr.unit_id and r.id=sr.resource_id and r.active
   where sr.company_id=u.company_id and sr.unit_id=p_unit and sr.service_id=svc.id and not exists(select 1 from public.erp_appointments occupied where occupied.company_id=u.company_id and occupied.unit_id=p_unit and occupied.resource_id=r.id and occupied.status not in ('cancelled','no_show') and occupied.start_at<finish and occupied.end_at>start_ts) order by r.id limit 1;
   if not found then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';end if;
  end if;
 end if;
 a:=erp_private.reserve_v1(u.company_id,p_unit,p_tutor,p_pet,p_staff,svc.id,resource,start_ts,p_duration,command,p_notes);
 return jsonb_build_object('success',true,'message',case when a.status='confirmed' then 'Agendamento confirmado com sucesso!' else 'Agendamento já registrado; consulte o status atual.' end,'data',erp_private.appointment_json(a.id));
 exception
 when no_data_found or too_many_rows then raise exception using errcode='22023',message='Selecione um procedimento disponível pelo identificador';
 when exclusion_violation then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';
end $$;

create or replace function erp_private.agenda_edit_status(
 p_appointment uuid,p_action text,p_date date,p_time text,p_reason text,
 p_service_type text,p_staff uuid,p_duration integer
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare previous public.erp_appointments; edited public.erp_appointments;
 u public.erp_units; svc public.erp_services;
 staff uuid; duration integer; lane integer; resource uuid;
 start_ts timestamptz; finish timestamptz; command uuid:=gen_random_uuid();
begin
 if p_action is distinct from 'reschedule' then
  if p_service_type is not null or p_staff is not null or p_duration is not null then
   raise exception using errcode='22023',message='Parâmetros inválidos para a ação';end if;
  -- Preliminary check avoids taking a lock on records the caller cannot access.
  if p_action is null or p_action not in ('start','complete','cancel','no_show') then
   raise exception using errcode='22023',message='Ação inválida';end if;
  select * into previous from public.erp_appointments where id=p_appointment;
  if not found or not (erp_private.can_action(previous.company_id,previous.unit_id,'agenda','status')
   or (p_action in ('start','complete') and erp_private.can_read_own_appointment(previous.company_id,previous.unit_id,previous.staff_id))) then
   raise exception using errcode='42501',message='Acesso negado';end if;
  -- Re-check ownership inside agenda_status only after the shared lock.
  -- A concurrent reassignment may otherwise let the former professional finish the appointment.
  perform pg_advisory_xact_lock(hashtextextended('erp:agenda-status:'||p_appointment::text,0));
  return erp_private.agenda_status(p_appointment,p_action,p_date,p_time,p_reason);
 end if;
 if length(coalesce(p_reason,''))>500 or (p_duration is not null and (p_duration<1 or p_duration>600)) then
  raise exception using errcode='22023',message='Parâmetros inválidos';end if;
 select * into previous from public.erp_appointments where id=p_appointment;
 if not found or not erp_private.can_action(previous.company_id,previous.unit_id,'agenda','reschedule') then
  raise exception using errcode='42501',message='Acesso negado';end if;
 -- Same lock as all other lifecycle mutations; serialize updates of this record.
 perform pg_advisory_xact_lock(hashtextextended('erp:agenda-status:'||p_appointment::text,0));
 select * into previous from public.erp_appointments where id=p_appointment;
 if not found or not erp_private.can_action(previous.company_id,previous.unit_id,'agenda','reschedule') then
  raise exception using errcode='42501',message='Acesso negado';end if;
 if previous.status not in ('confirmed','rescheduled') then
  raise exception using errcode='22023',message='Situação incompatível';end if;
 select * into u from public.erp_units where id=previous.unit_id and company_id=previous.company_id and active;
 if not found then raise exception using errcode='22023',message='Unidade indisponível';end if;
 -- Lock the target catalog row before checking its capacity, just as reserve_v1 does.
 select * into strict svc from public.erp_services where company_id=previous.company_id and unit_id=previous.unit_id and active
  and ((p_service_type is null and id=previous.service_id) or id::text=p_service_type or service_type=p_service_type) for update;
 if not found then raise exception using errcode='22023',message='Serviço indisponível';end if;
 select * into previous from public.erp_appointments where id=p_appointment for update;
 staff:=coalesce(p_staff,previous.staff_id);
 duration:=coalesce(p_duration,previous.duration_minutes);
 if duration>600 or duration>svc.max_duration_minutes then
  raise exception using errcode='22023',message='Duração indisponível';end if;
 perform erp_private.require_agenda_window(p_time,duration);
 start_ts:=erp_private.local_start(p_date,p_time,u.timezone_name);
 finish:=start_ts+make_interval(mins=>duration);
 -- A retry of the same complete edit does not append duplicate history.
 if previous.status='rescheduled' and previous.start_at=start_ts and previous.service_id=svc.id
  and previous.staff_id=staff and previous.duration_minutes=duration then
  return jsonb_build_object('success',true,'message','Agendamento reagendado com sucesso.');end if;
 if not exists(select 1 from public.erp_tutors t join public.erp_pets p on p.company_id=t.company_id and p.unit_id=t.unit_id and p.tutor_id=t.id where t.company_id=previous.company_id and t.unit_id=previous.unit_id and t.id=previous.tutor_id and p.id=previous.pet_id and t.active and p.active)
  or not exists(select 1 from public.erp_staff s join public.erp_staff_units su on su.company_id=s.company_id and su.staff_id=s.id join public.erp_staff_services ss on ss.company_id=su.company_id and ss.unit_id=su.unit_id and ss.staff_id=su.staff_id where s.company_id=previous.company_id and su.unit_id=previous.unit_id and s.id=staff and s.active and su.active and ss.service_id=svc.id)
 then raise exception using errcode='22023',message='Tutor, pet ou profissional indisponível';end if;
 if svc.id=previous.service_id and previous.resource_id is not null then
  -- Preserve resource in an ordinary move; exclusion constraint catches collisions.
  resource:=previous.resource_id;
  if not exists(select 1 from public.erp_service_resources sr join public.erp_resources r on r.company_id=sr.company_id and r.unit_id=sr.unit_id and r.id=sr.resource_id and r.active where sr.company_id=previous.company_id and sr.unit_id=previous.unit_id and sr.service_id=svc.id and sr.resource_id=resource) then
   raise exception using errcode='22023',message='Recurso indisponível';end if;
 elsif svc.requires_resource then
  select r.id into resource from public.erp_service_resources sr join public.erp_resources r on r.company_id=sr.company_id and r.unit_id=sr.unit_id and r.id=sr.resource_id and r.active
  where sr.company_id=previous.company_id and sr.unit_id=previous.unit_id and sr.service_id=svc.id
   and not exists(select 1 from public.erp_appointments occupied where occupied.company_id=previous.company_id and occupied.unit_id=previous.unit_id and occupied.resource_id=r.id and occupied.id<>previous.id and occupied.status not in ('cancelled','no_show') and occupied.start_at<finish and occupied.end_at>start_ts)
  order by (r.id=previous.resource_id) desc nulls last,r.id limit 1;
  if not found then raise exception using errcode='23P01',message='Horário ou capacidade indisponível';end if;
 end if;
 lane:=erp_private.find_lane(previous.company_id,previous.unit_id,svc.id,start_ts,finish,previous.id);
 if lane is null then raise exception using errcode='23P01',message='Horário ou capacidade indisponível';end if;
 update public.erp_appointments set service_id=svc.id,staff_id=staff,start_at=start_ts,end_at=finish,duration_minutes=duration,
  resource_id=resource,lane_no=lane,status='rescheduled',
  price_cents=case when service_id=svc.id then price_cents else svc.price_cents end
 where id=previous.id returning * into edited;
 insert into erp_private.appointment_commands values(previous.company_id,command,previous.unit_id,auth.uid(),'reschedule',
  jsonb_build_object('appointment',previous.id,'service',svc.id,'staff',staff,'resource',resource,'start_epoch',extract(epoch from start_ts),'duration',duration),
  edited.id,to_jsonb(previous)-'notes',to_jsonb(edited)-'notes',default);
 if coalesce(btrim(p_reason),'')<>'' then insert into erp_private.appointment_command_reasons values(previous.company_id,command,btrim(p_reason));end if;
 return jsonb_build_object('success',true,'message','Agendamento reagendado com sucesso.');
 exception
 when no_data_found or too_many_rows then raise exception using errcode='22023',message='Selecione um procedimento disponível pelo identificador';
 when exclusion_violation then raise exception using errcode='23P01',message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';
end $$;

drop index public.erp_active_service_type_per_unit;
create index erp_active_services_by_type on public.erp_services(company_id,unit_id,service_type) where active;
