begin;
create table erp_private.receiving_slots(
  id uuid primary key,
  company_id uuid not null,
  unit_id uuid not null,
  order_id uuid not null,
  start_at timestamptz not null,
  minutes integer not null check(minutes between 15 and 240),
  dock text not null,
  notes text not null,
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  state text not null default 'booked' check(state in ('booked','unloading','checked','cancelled')),
  unloading_at timestamptz,
  checked_at timestamptz,
  fiscal_reference text,
  unique(company_id,unit_id,id),
  foreign key(company_id,unit_id,order_id) references erp_private.purchase_orders(company_id,unit_id,id)
);
alter table erp_private.receiving_slots enable row level security;
revoke all on erp_private.receiving_slots from public,anon,authenticated,service_role;

create function erp_private.receiving_dock(p_unit uuid,p_action text,p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare company uuid; local_zone text; actor uuid:=auth.uid(); slot erp_private.receiving_slots; id_v uuid; order_v uuid;
 start_v timestamptz; duration_v integer; dock_v text; notes_v text; fiscal_v text;
begin
 if p_action is null or p_action not in ('list','book','unload','finish','cancel','documents')
    or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>8000 then
  raise exception using errcode='22023',message='Operação de recebimento inválida';
 end if;
 select company_id,timezone_name into company,local_zone from public.erp_units where id=p_unit and active;
 if company is null or actor is null or not erp_private.can_action(company,p_unit,'purchase','read') then
  raise exception using errcode='42501',message='Sem acesso a compras na filial';
 end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(x)-'actor_id'-'company_id'-'unit_id' order by x.start_at desc),'[]'::jsonb)
    from (select * from erp_private.receiving_slots r where (r.company_id,r.unit_id)=(company,p_unit) order by r.start_at desc limit 100) x);
 end if;
 if p_action='documents' then
  fiscal_v:=erp_private.purchase_text(p_data,'reference',44);
  if fiscal_v !~ '^[0-9]{1,44}$' then raise exception using errcode='22023',message='Informe o número ou a chave cadastrada'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
    select 'recebida' as direction,r.fiscal_reference as reference,r.checked_at as recorded_at,r.order_id as source_id
    from erp_private.receiving_slots r where (r.company_id,r.unit_id,r.fiscal_reference)=(company,p_unit,fiscal_v)
    union all
    select 'venda',s.fiscal_receipt,s.created_at,s.id from erp_private.pdv_sales s
    where (s.company_id,s.unit_id,s.fiscal_receipt)=(company,p_unit,fiscal_v)
      and erp_private.can_action(company,p_unit,'pdv','read')
  ) x);
 end if;

 perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||p_unit::text,0));
 if not erp_private.can_action(company,p_unit,'purchase','order.receive') then
  raise exception using errcode='42501',message='Sem permissão para receber pedidos';
 end if;
 id_v:=erp_private.purchase_uuid(p_data,'id');
 select * into slot from erp_private.receiving_slots r where (r.company_id,r.unit_id,r.id)=(company,p_unit,id_v);
 if p_action='book' then
  order_v:=erp_private.purchase_uuid(p_data,'orderId');
  if coalesce(p_data->>'startAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
   raise exception using errcode='22023',message='Horário da filial inválido';
  end if;
  start_v:=(p_data->>'startAt')::timestamp at time zone local_zone;
  duration_v:=(p_data->>'minutes')::integer;
  dock_v:=upper(erp_private.purchase_text(p_data,'dock',40));
  notes_v:=left(coalesce(p_data->>'notes',''),300);
  if slot.id is not null then
   if (slot.actor_id,slot.order_id,slot.start_at,slot.minutes,slot.dock,slot.notes)
      is distinct from (actor,order_v,start_v,duration_v,dock_v,notes_v) then
     raise exception using errcode='23505',message='Chave utilizada para outro agendamento';
   end if;
  else
   if start_v is null or not isfinite(start_v) or start_v<now() or duration_v is null or duration_v not between 15 and 240 then
    raise exception using errcode='22023',message='Informe um horário futuro e duração válida';
   end if;
   if not exists (select 1 from erp_private.purchase_orders o
    where (o.company_id,o.unit_id,o.id)=(company,p_unit,order_v) and o.status in ('approved','partially_received')) then
     raise exception using errcode='22023',message='Pedido indisponível para recebimento';
   end if;
   if exists (select 1 from erp_private.receiving_slots r where (r.company_id,r.unit_id)=(company,p_unit)
      and r.state in ('booked','unloading') and (r.order_id=order_v or (
        r.dock=dock_v and r.start_at<start_v+make_interval(mins=>duration_v)
        and r.start_at+make_interval(mins=>r.minutes)>start_v))) then
     raise exception using errcode='22023',message='Pedido já agendado ou doca ocupada';
   end if;
   insert into erp_private.receiving_slots(id,company_id,unit_id,order_id,start_at,minutes,dock,notes,actor_id)
     values(id_v,company,p_unit,order_v,start_v,duration_v,dock_v,notes_v,actor) returning * into slot;
  end if;
 elsif slot.id is null then
  raise exception using errcode='22023',message='Agendamento indisponível';
 elsif p_action='unload' and slot.state='booked' then
  update erp_private.receiving_slots set state='unloading',unloading_at=now() where id=slot.id returning * into slot;
 elsif p_action='finish' and slot.state='unloading' then
  fiscal_v:=nullif(btrim(p_data->>'fiscalReference'),'');
  if fiscal_v is not null and fiscal_v !~ '^[0-9]{1,44}$' then
   raise exception using errcode='22023',message='Referência fiscal deve conter de 1 a 44 dígitos';
  end if;
  if not exists(select 1 from erp_private.purchase_receipts r
    where (r.company_id,r.unit_id,r.order_id)=(company,p_unit,slot.order_id) and r.created_at>=slot.unloading_at) then
    raise exception using errcode='22023',message='Registre as quantidades recebidas antes de concluir a descarga';
  end if;
  update erp_private.receiving_slots set state='checked',checked_at=now(),fiscal_reference=fiscal_v where id=slot.id returning * into slot;
 elsif p_action='cancel' and slot.state='booked' then
  update erp_private.receiving_slots set state='cancelled' where id=slot.id returning * into slot;
 elsif not ((p_action='unload' and slot.state='unloading') or (p_action='finish' and slot.state='checked')
            or (p_action='cancel' and slot.state='cancelled')) then
  raise exception using errcode='22023',message='Ação incompatível com o estado do agendamento';
 end if;
 return to_jsonb(slot)-'actor_id'-'company_id'-'unit_id';
end $$;
revoke all on function erp_private.receiving_dock(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function erp_private.receiving_dock(uuid,text,jsonb) to authenticated;
create function public.erp_receiving_dock_v1(p_unit_id uuid,p_action text,p_payload jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select erp_private.receiving_dock(p_unit_id,p_action,p_payload)
$$;
revoke all on function public.erp_receiving_dock_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.erp_receiving_dock_v1(uuid,text,jsonb) to authenticated;
commit;
