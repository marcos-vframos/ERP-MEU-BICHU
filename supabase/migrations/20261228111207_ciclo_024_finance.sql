-- CICLO 024. Contas por unidade, baixa e estorno auditáveis. Sem ordem de pagamento bancária.
begin;
insert into erp_private.role_permissions(role,module,action)
select role,'finance',action from unnest(array['owner','admin','manager','finance']) role
cross join unnest(array['read','title.create','title.cancel','title.settle','settlement.reverse']) action;

create table erp_private.finance_titles(
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 direction text not null check(direction in ('payable','receivable')),
 description text not null check(length(btrim(description)) between 1 and 200),
 counterparty text not null check(length(btrim(counterparty)) between 1 and 200),
 reference text not null check(length(btrim(reference)) between 1 and 120),
 amount_cents bigint not null check(amount_cents between 1 and 100000000000000),
 settled_cents bigint not null default 0 check(settled_cents between 0 and amount_cents),
 due_date date not null check(isfinite(due_date)),
 actor_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 cancelled_at timestamptz, cancelled_by uuid, cancel_reason text,
 order_id uuid, purchase_receipt_id uuid,
 unique(company_id,unit_id,id),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id),
 foreign key(company_id,unit_id,order_id,purchase_receipt_id)
  references erp_private.purchase_payables(company_id,unit_id,order_id,receipt_id),
 check((order_id is null)=(purchase_receipt_id is null)),
 check(purchase_receipt_id is null or direction='payable'),
 check((cancelled_at is null)=(cancelled_by is null) and (cancelled_at is null)=(cancel_reason is null)),
 check(cancelled_at is null or (purchase_receipt_id is null and settled_cents=0 and length(btrim(cancel_reason)) between 1 and 500))
);
create unique index finance_title_refs on erp_private.finance_titles(company_id,unit_id,lower(reference));
create index finance_title_dates on erp_private.finance_titles(company_id,unit_id,due_date);
create table erp_private.finance_movements(
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,title_id uuid not null,
 amount_cents bigint not null check(amount_cents between 1 and 1000000000),
 paid_on date not null check(isfinite(paid_on)), method text not null check(method in ('cash','pix','card','transfer','other')),
 reference text not null check(length(btrim(reference)) between 1 and 120),
 actor_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 reversal_of uuid unique, reason text,
 unique(company_id,unit_id,title_id,id),
 foreign key(company_id,unit_id,title_id) references erp_private.finance_titles(company_id,unit_id,id),
 foreign key(company_id,unit_id,title_id,reversal_of) references erp_private.finance_movements(company_id,unit_id,title_id,id),
 check((reversal_of is null)=(reason is null)),
 check(reversal_of is null or (reversal_of<>id and length(btrim(reason)) between 1 and 500))
);
create unique index finance_payment_refs on erp_private.finance_movements(company_id,unit_id,lower(reference)) where reversal_of is null;
create index finance_movement_dates on erp_private.finance_movements(company_id,unit_id,paid_on);
create table erp_private.finance_commands(
 company_id uuid not null, unit_id uuid not null, command_key text not null, actor_id uuid not null,
 kind text not null, result_id uuid, payload_hash bytea, recorded_at timestamptz not null default clock_timestamp(),
 primary key(company_id,unit_id,command_key),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id),
 check((kind='abandoned')=(result_id is null) and (kind='abandoned')=(payload_hash is null))
);
alter table erp_private.finance_titles enable row level security;
alter table erp_private.finance_movements enable row level security;
alter table erp_private.finance_commands enable row level security;
revoke all on erp_private.finance_titles,erp_private.finance_movements,erp_private.finance_commands from public,anon,authenticated,service_role;

-- Impede que recebimentos concorrentes escapem do preenchimento inicial.
lock table erp_private.purchase_payables in share row exclusive mode;
create function erp_private.finance_import(p erp_private.purchase_payables) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p.amount=0 then return; end if;
 insert into erp_private.finance_titles(id,company_id,unit_id,direction,description,counterparty,reference,
   amount_cents,due_date,actor_id,created_at,order_id,purchase_receipt_id)
 select p.id,p.company_id,p.unit_id,'payable','Compra · pedido '||left(p.order_id::text,8),
  s.name,'COMPRA:'||p.id::text,(p.amount*100)::bigint,p.due_date,r.actor_id,p.created_at,p.order_id,p.receipt_id
 from erp_private.purchase_receipts r join erp_private.purchase_orders o on o.id=r.order_id
 join erp_private.purchase_suppliers s on s.id=o.supplier_id
 where (r.company_id,r.unit_id,r.order_id,r.id)=(p.company_id,p.unit_id,p.order_id,p.receipt_id);
 if not found then raise exception using errcode='23503',message='Recebimento sem origem'; end if;
end $$;
create function erp_private.finance_from_purchase() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform erp_private.finance_import(new);
 return new;
end $$;
revoke all on function erp_private.finance_import(erp_private.purchase_payables),erp_private.finance_from_purchase() from public,anon,authenticated,service_role;
do $$ declare p erp_private.purchase_payables;
begin
 for p in select * from erp_private.purchase_payables where amount>0 loop
  perform erp_private.finance_import(p);
 end loop;
end $$;
create trigger finance_after_payable after insert on erp_private.purchase_payables
 for each row execute function erp_private.finance_from_purchase();

create function erp_private.finance_text(p jsonb,k text,max_length integer) returns text
language plpgsql immutable set search_path='' as $$
declare v text;
begin
 if jsonb_typeof(p->k) is distinct from 'string' then raise exception using errcode='22023',message='Texto inválido'; end if;
 v:=regexp_replace(p->>k,'^[[:space:]]+|[[:space:]]+$','','g');
 if length(v) not between 1 and max_length or (k='reference' and v~'[[:cntrl:]]') then
   raise exception using errcode='22023',message='Texto vazio ou inválido';
 end if;
 return v;
end $$;
revoke all on function erp_private.finance_text(jsonb,text,integer) from public,anon,authenticated,service_role;

create function erp_private.finance_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; z text; today date; since_date date; until_date date;
 result jsonb; prior erp_private.finance_commands;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'finance','read') then
  raise exception using errcode='42501',message='Sem autorização financeira na unidade';
 end if;
 if p_action='command.status' then
   perform erp_private.purchase_keys(p_payload,array['key'],'{}');
   if jsonb_typeof(p_payload->'key')<>'string' or (p_payload->>'key')!~'^[A-Za-z0-9_.:-]{1,128}$' then
    raise exception using errcode='22023',message='Chave inválida';
   end if;
   select * into prior from erp_private.finance_commands f
    where (f.company_id,f.unit_id,f.actor_id,f.command_key)=(c,p_unit,auth.uid(),p_payload->>'key');
   if not found then return jsonb_build_object('found',false); end if;
   if prior.kind='abandoned' then return jsonb_build_object('found',false,'abandoned',true); end if;
   return jsonb_build_object('found',true,'id',prior.result_id,'kind',prior.kind);
 end if;
 if p_action is distinct from 'workspace' then raise exception using errcode='22023',message='Consulta inválida'; end if;
 if p_payload is distinct from '{}'::jsonb then
   perform erp_private.purchase_keys(p_payload,array['from','to'],'{}');
   since_date:=erp_private.stock_date(p_payload,'from');
   until_date:=erp_private.stock_date(p_payload,'to');
   if since_date>until_date then raise exception using errcode='22023',message='Período inválido'; end if;
 end if;
 today:=(statement_timestamp() at time zone z)::date;
 with scoped as (
  select t.*,case when cancelled_at is null then amount_cents-settled_cents else 0 end outstanding
  from erp_private.finance_titles t where (company_id,unit_id)=(c,p_unit)
    and (since_date is null or due_date between since_date and until_date)
 ), titles as (
  select coalesce(sum(outstanding) filter(where direction='payable'),0) payable,
   coalesce(sum(outstanding) filter(where direction='receivable'),0) receivable,
   coalesce(sum(outstanding) filter(where direction='payable' and due_date<today),0) overdue_payable,
   coalesce(sum(outstanding) filter(where direction='receivable' and due_date<today),0) overdue_receivable,
   coalesce(jsonb_agg(jsonb_build_object('id',id,'direction',direction,'source',case when order_id is null then 'manual' else 'purchase' end,
    'description',description,'counterparty',counterparty,'reference',reference,'amountCents',amount_cents,
    'settledCents',settled_cents,'openCents',outstanding,'dueDate',due_date,'createdAt',created_at,'cancelReason',cancel_reason,
    'status',case when cancelled_at is not null then 'cancelled' when outstanding=0 then 'settled'
       when settled_cents=0 then 'open' else 'partial' end) order by due_date,created_at,id),'[]') entries
  from scoped
 ), movements as (
  select m.*,t.description,t.counterparty,(t.direction='receivable')=(m.reversal_of is null) incoming,
    exists(select from erp_private.finance_movements r where r.reversal_of=m.id) reversed
  from erp_private.finance_movements m join erp_private.finance_titles t on m.title_id=t.id
  where (m.company_id,m.unit_id)=(c,p_unit) and (since_date is null or m.paid_on between since_date and until_date)
 ), cash as (
  select coalesce(sum(amount_cents) filter(where incoming),0) inflow,coalesce(sum(amount_cents) filter(where not incoming),0) outflow,
   coalesce(jsonb_agg(jsonb_build_object('id',id,'titleId',title_id,'direction',case when incoming then 'in' else 'out' end,
    'kind',case when reversal_of is null then 'settlement' else 'reversal' end,'amountCents',amount_cents,
    'paidOn',paid_on,'method',method,'reference',reference,'description',description,'counterparty',counterparty,
    'reversalOf',reversal_of,'reversed',reversed,'reason',reason,'createdAt',created_at)
    order by paid_on desc,created_at desc,id),'[]') entries from movements
 )
 select jsonb_build_object('asOf',today,'from',since_date,'to',until_date,'titles',t.entries,'movements',m.entries,
  'totals',jsonb_build_object('payableCents',t.payable,'receivableCents',t.receivable,
   'overduePayableCents',t.overdue_payable,'overdueReceivableCents',t.overdue_receivable,
   'inflowCents',m.inflow,'outflowCents',m.outflow,'netCents',m.inflow-m.outflow))
 into result from titles t cross join cash m;
 return result;
end $$;

-- As duas escritas usam a mesma trava, inclusive quando uma requisição atrasada ainda não chegou.
create function erp_private.finance_lock(p_unit uuid,k text,a text) returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare c uuid;
begin
 if k is null or k!~'^[A-Za-z0-9_.:-]{1,128}$' then raise exception using errcode='22023',message='Chave inválida'; end if;
 select company_id into c from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'finance',a) then
   raise exception using errcode='42501',message='Sem autorização financeira na unidade';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('erp:finance-unit:'||p_unit::text,0));
 if not erp_private.can_action(c,p_unit,'finance',a) then
   raise exception using errcode='42501',message='Autorização financeira revogada';
 end if;
 return c;
end $$;
revoke all on function erp_private.finance_lock(uuid,text,text) from public,anon,authenticated,service_role;
create function erp_private.finance_reconcile(p_unit uuid,k text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c uuid; prior erp_private.finance_commands;
begin
 c:=erp_private.finance_lock(p_unit,k,'read');
 select * into prior from erp_private.finance_commands f where (f.company_id,f.unit_id,f.command_key)=(c,p_unit,k);
 if not found then
   insert into erp_private.finance_commands(company_id,unit_id,command_key,actor_id,kind) values(c,p_unit,k,auth.uid(),'abandoned');
 elsif prior.actor_id<>auth.uid() then raise exception using errcode='42501',message='Chave indisponível';
 elsif prior.kind<>'abandoned' then return jsonb_build_object('found',true,'id',prior.result_id,'kind',prior.kind);
 end if;
 return jsonb_build_object('found',false,'abandoned',true);
end $$;

create function erp_private.finance_command(p_unit uuid,p_action text,p_payload jsonb,p_idempotency_key text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c uuid; z text; actor uuid:=auth.uid(); today date; previous erp_private.finance_commands;
 fingerprint bytea; target uuid; title erp_private.finance_titles; original erp_private.finance_movements;
 title_id_v uuid; paid date; amount_v bigint; ref_v text; direction_v text; method_v text; reason_v text;
begin
 if p_action is null or p_action not in ('title.create','title.cancel','title.settle','settlement.reverse') or
    p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16384 then
  raise exception using errcode='22023',message='Operação financeira inválida';
 end if;
 c:=erp_private.finance_lock(p_unit,p_idempotency_key,p_action);
 fingerprint:=sha256(convert_to(jsonb_build_array(p_action,p_payload)::text,'UTF8'));
 select * into previous from erp_private.finance_commands x
  where (x.company_id,x.unit_id,x.command_key)=(c,p_unit,p_idempotency_key);
 if found then
  if previous.actor_id<>actor or previous.kind='abandoned' or previous.payload_hash is distinct from fingerprint then
   raise exception using errcode='23505',message='Chave de comando já utilizada';
  end if;
  return jsonb_build_object('id',previous.result_id,'kind',previous.kind);
 end if;
 select timezone_name into strict z from public.erp_units where id=p_unit and active;
 today:=(clock_timestamp() at time zone z)::date;
 if p_action='title.create' then
  perform erp_private.purchase_keys(p_payload,array['direction','description','counterparty','reference','amountCents','dueDate'],'{}');
  direction_v:=erp_private.finance_text(p_payload,'direction',10);
  ref_v:=erp_private.finance_text(p_payload,'reference',120);
  amount_v:=erp_private.crm_cents(p_payload,'amountCents');
  if direction_v not in ('payable','receivable') or lower(ref_v) like 'compra:%' then
   raise exception using errcode='22023',message='Tipo ou referência de título inválida';
  end if;
  if coalesce((select sum(t.amount_cents) from erp_private.finance_titles t
    where (t.company_id,t.unit_id)=(c,p_unit) and t.order_id is null),0)+amount_v>1000000000000000 then
   raise exception using errcode='22003',message='Limite acumulado de títulos atingido';
  end if;
  insert into erp_private.finance_titles(company_id,unit_id,direction,description,counterparty,reference,amount_cents,due_date,actor_id)
  values(c,p_unit,direction_v,erp_private.finance_text(p_payload,'description',200),
   erp_private.finance_text(p_payload,'counterparty',200),ref_v,amount_v,erp_private.stock_date(p_payload,'dueDate'),actor)
  returning id into target;
 else
  if p_action='settlement.reverse' then
   perform erp_private.purchase_keys(p_payload,array['settlementId','reason'],'{}');
   select * into original from erp_private.finance_movements m
    where (m.company_id,m.unit_id,m.id)=(c,p_unit,erp_private.purchase_uuid(p_payload,'settlementId'));
   if not found then raise exception using errcode='42501',message='Baixa indisponível na unidade'; end if;
   if original.reversal_of is not null or original.paid_on>today or exists(
    select from erp_private.finance_movements m where m.reversal_of=original.id
   ) then raise exception using errcode='23514',message='Estorno não permitido'; end if;
   title_id_v:=original.title_id;
  else
   if p_action='title.settle' then
    perform erp_private.purchase_keys(p_payload,array['titleId','amountCents','paidOn','method','reference'],'{}');
   else
    perform erp_private.purchase_keys(p_payload,array['titleId','reason'],'{}');
   end if;
   title_id_v:=erp_private.purchase_uuid(p_payload,'titleId');
  end if;
  select * into title from erp_private.finance_titles t where (t.company_id,t.unit_id,t.id)=(c,p_unit,title_id_v) for update;
  if not found then raise exception using errcode='42501',message='Conta indisponível nesta unidade'; end if;
  if title.cancelled_at is not null then raise exception using errcode='23514',message='Conta cancelada'; end if;
  if p_action='title.cancel' then
    if title.order_id is not null or title.settled_cents<>0 then
     raise exception using errcode='23514',message='Conta gerada por compra ou com baixa pendente de estorno';
    end if;
    update erp_private.finance_titles set cancelled_by=actor,cancelled_at=clock_timestamp(),
     cancel_reason=erp_private.finance_text(p_payload,'reason',500) where id=title_id_v returning id into target;
  else
    if p_action='title.settle' then
      amount_v:=erp_private.crm_cents(p_payload,'amountCents');
      paid:=erp_private.stock_date(p_payload,'paidOn');
      method_v:=erp_private.finance_text(p_payload,'method',12);
      ref_v:=erp_private.finance_text(p_payload,'reference',120);
      if paid>today or method_v not in ('cash','pix','card','transfer','other') then
        raise exception using errcode='22023',message='Data ou forma de pagamento inválida';
      end if;
      -- Uma baixa retroativa não pode produzir saldo negativo em nenhum fechamento diário posterior.
      if amount_v>title.amount_cents-title.settled_cents or (paid<today and exists(
       select from (
        select paid_on,sum(sum(case when reversal_of is null then amount_cents else -amount_cents end)) over(order by paid_on) running
        from erp_private.finance_movements where title_id=title_id_v group by paid_on
       ) history where paid_on>=paid and running+amount_v>title.amount_cents
      )) or (paid<today and coalesce((select sum(case when reversal_of is null then amount_cents else -amount_cents end)
        from erp_private.finance_movements where title_id=title_id_v and paid_on<=paid),0)+amount_v>title.amount_cents) then
        raise exception using errcode='23514',message='Baixa superior ao saldo disponível';
      end if;
    else
      paid:=today; amount_v:=original.amount_cents; method_v:=original.method; ref_v:=original.reference;
      reason_v:=erp_private.finance_text(p_payload,'reason',500);
    end if;
    if coalesce((select sum(m.amount_cents) from erp_private.finance_movements m where (m.company_id,m.unit_id)=(c,p_unit)),0)+amount_v>9007199254740991 then
      raise exception using errcode='22003',message='Limite acumulado de caixa atingido';
    end if;
    insert into erp_private.finance_movements(company_id,unit_id,title_id,amount_cents,paid_on,method,reference,actor_id,reversal_of,reason)
     values(c,p_unit,title_id_v,amount_v,paid,method_v,ref_v,actor,original.id,reason_v) returning id into target;
    update erp_private.finance_titles set settled_cents=settled_cents+case when original.id is null then amount_v else -amount_v end
      where id=title_id_v;
  end if;
 end if;
 insert into erp_private.finance_commands(company_id,unit_id,command_key,actor_id,kind,payload_hash,result_id)
  values(c,p_unit,p_idempotency_key,actor,p_action,fingerprint,target);
 return jsonb_build_object('id',target,'kind',p_action);
end $$;

create function public.erp_finance_query_v1(p_unit_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql stable security invoker set search_path='' as $$
 select erp_private.finance_query(p_unit_id,p_action,p_payload)
$$;
create function public.erp_finance_command_v1(p_unit_id uuid,p_action text,p_payload jsonb,p_idempotency_key text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.finance_command(p_unit_id,p_action,p_payload,p_idempotency_key)
$$;
create function public.erp_finance_reconcile_v1(p_unit_id uuid,p_key text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.finance_reconcile(p_unit_id,p_key)
$$;
revoke all on function erp_private.finance_query(uuid,text,jsonb),erp_private.finance_command(uuid,text,jsonb,text),
 erp_private.finance_reconcile(uuid,text),public.erp_finance_query_v1(uuid,text,jsonb),
 public.erp_finance_command_v1(uuid,text,jsonb,text),public.erp_finance_reconcile_v1(uuid,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.finance_query(uuid,text,jsonb),erp_private.finance_command(uuid,text,jsonb,text),
 erp_private.finance_reconcile(uuid,text),public.erp_finance_query_v1(uuid,text,jsonb),
 public.erp_finance_command_v1(uuid,text,jsonb,text),public.erp_finance_reconcile_v1(uuid,text) to authenticated;
commit;
