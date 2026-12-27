-- Ciclo 022: CRM, consumo confirmado, cashback exigível e campanhas em rascunho.
-- Não há PDV, gateway, crédito concedido, mensagem enviada nem estoque de lotes integrado.
begin;
insert into erp_private.role_permissions(role,module,action)
select role,'crm',action from unnest(array['owner','admin','manager']) role
cross join unnest(array['read','consent.set','credit.set','purchase.record','voucher.create','voucher.cancel','campaign.create']) action;

create table erp_private.crm_consents (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null, tutor_id uuid not null,
 granted boolean not null, actor_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 foreign key(company_id,unit_id,tutor_id) references public.erp_tutors(company_id,unit_id,id)
);
create index crm_consents_tutor_idx on erp_private.crm_consents(company_id,unit_id,tutor_id,created_at desc,id);
create table erp_private.crm_credit_settings (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,
 enabled boolean not null, actor_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create index crm_credit_settings_unit_idx on erp_private.crm_credit_settings(company_id,unit_id,created_at desc,id);
create table erp_private.crm_vouchers (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,tutor_id uuid not null,
 tutor_name text not null,pet_names text[] not null default '{}',
 discount_percent integer not null check(discount_percent between 3 and 10),
 target_item text, reason text not null,score_days integer not null check(score_days>=0),
 score_item_cents bigint not null check(score_item_cents between 0 and 1000000000),
 created_at timestamptz not null default clock_timestamp(),expires_on date not null check(isfinite(expires_on)),
 cancelled_at timestamptz,cancelled_by uuid,actor_id uuid not null,
 check((cancelled_at is null)=(cancelled_by is null)),
 unique(company_id,unit_id,tutor_id,id),
 foreign key(company_id,unit_id,tutor_id) references public.erp_tutors(company_id,unit_id,id)
);
create index crm_vouchers_scope_idx on erp_private.crm_vouchers(company_id,unit_id,tutor_id,created_at desc,id);
create table erp_private.crm_purchases (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,tutor_id uuid not null,
 external_ref text not null check(length(btrim(external_ref)) between 1 and 120),
 created_at timestamptz not null default clock_timestamp(),purchase_date date not null check(isfinite(purchase_date)),
 voucher_id uuid,gross_cents bigint not null check(gross_cents between 1 and 1000000000),
 voucher_discount_cents bigint not null check(voucher_discount_cents>=0),
 cashback_applied_cents bigint not null check(cashback_applied_cents>=0),
 paid_cents bigint not null check(paid_cents>=0), cashback_earned_cents bigint not null check(cashback_earned_cents>=0),
 cashback_percent integer not null check(cashback_percent between 3 and 10),
 streak_start_date date not null check(isfinite(streak_start_date) and streak_start_date<=purchase_date),
 streak_purchase_count bigint not null check(streak_purchase_count>0),actor_id uuid not null,
 check(gross_cents=voucher_discount_cents+cashback_applied_cents+paid_cents),
 check(cashback_earned_cents=round(paid_cents::numeric*cashback_percent/100)),
 check(voucher_discount_cents=0 or voucher_id is not null),
 unique(company_id,unit_id,tutor_id,id),unique(company_id,unit_id,voucher_id),
 foreign key(company_id,unit_id,tutor_id) references public.erp_tutors(company_id,unit_id,id),
 foreign key(company_id,unit_id,tutor_id,voucher_id) references erp_private.crm_vouchers(company_id,unit_id,tutor_id,id)
);
create unique index crm_purchases_ref_unique on erp_private.crm_purchases(company_id,unit_id,lower(external_ref));
create index crm_purchases_tutor_idx on erp_private.crm_purchases(company_id,unit_id,tutor_id,purchase_date desc,created_at desc,id);
create table erp_private.crm_purchase_items (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,tutor_id uuid not null,purchase_id uuid not null,
 name text not null check(length(btrim(name)) between 1 and 200),
 amount_cents bigint not null check(amount_cents between 1 and 1000000000),
 line_no integer not null check(line_no between 1 and 100),
 unique(company_id,unit_id,tutor_id,purchase_id,line_no),
 foreign key(company_id,unit_id,tutor_id,purchase_id) references erp_private.crm_purchases(company_id,unit_id,tutor_id,id)
);
create table erp_private.crm_campaigns (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,tutor_id uuid not null,voucher_id uuid not null,
 tutor_name text not null,pet_names text[] not null default '{}',
 title text not null check(length(btrim(title)) between 1 and 120),message text not null,
 created_at timestamptz not null default clock_timestamp(),actor_id uuid not null,
 unique(company_id,unit_id,voucher_id),
 foreign key(company_id,unit_id,tutor_id,voucher_id) references erp_private.crm_vouchers(company_id,unit_id,tutor_id,id)
);
create table erp_private.crm_commands (
 company_id uuid not null,unit_id uuid not null,command_key text not null,actor_id uuid not null,
 kind text not null,result_id uuid not null,payload_hash bytea not null,recorded_at timestamptz not null default clock_timestamp(),
 primary key(company_id,unit_id,command_key),foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
do $$ declare t text; begin
 foreach t in array array['crm_consents','crm_credit_settings','crm_vouchers','crm_purchases','crm_purchase_items','crm_campaigns','crm_commands'] loop
  execute format('alter table erp_private.%I enable row level security',t);
  execute format('revoke all on erp_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select on erp_private.crm_commands to service_role;

-- Helpers privados, sem grants ao cliente.
create function erp_private.crm_keys(p jsonb,required text[],optional text[]) returns void
language plpgsql immutable set search_path='' as $$
begin
 if p is null or jsonb_typeof(p)<>'object' or not (p ?& required) or
 exists(select 1 from jsonb_object_keys(p) as k where not(k=any(required||optional))) then
  raise exception using errcode='22023',message='Campos da operação CRM inválidos';
 end if;
end $$;
create function erp_private.crm_text(p jsonb,k text,maxlen integer) returns text
language plpgsql immutable set search_path='' as $$
declare v text;
begin
 if jsonb_typeof(p->k) is distinct from 'string' then raise exception using errcode='22023',message='Texto inválido: '||k; end if;
 v:=btrim(p->>k);
 if length(v) not between 1 and maxlen then raise exception using errcode='22023',message='Texto inválido: '||k; end if;
 return v;
end $$;
create function erp_private.crm_uuid(p jsonb,k text) returns uuid
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p->k) is distinct from 'string' or (p->>k)!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception using errcode='22023',message='Identificador inválido: '||k;
 end if;
 return (p->>k)::uuid;
end $$;
create function erp_private.crm_cents(p jsonb,k text,allow_zero boolean default false) returns bigint
language plpgsql immutable set search_path='' as $$
declare v numeric;
begin
 if jsonb_typeof(p->k) is distinct from 'number' then raise exception using errcode='22023',message='Centavos inválidos: '||k; end if;
 v:=(p->>k)::numeric;
 if v<>trunc(v) or v>1000000000 or v<0 or (v=0 and not allow_zero) then
  raise exception using errcode='22023',message='Centavos fora do limite: '||k;
 end if;
 return v::bigint;
end $$;
create function erp_private.crm_expiry_discount(expires_on date,today date) returns integer
language sql immutable strict set search_path='' as $$
 select case when not isfinite(expires_on) or not isfinite(today) then 0
 when expires_on-today between 1 and 30 then 30 when expires_on-today between 31 and 60 then 20
 when expires_on-today between 61 and 90 then 10 else 0 end;
$$;
create function erp_private.crm_consent(c uuid,u uuid,t uuid) returns boolean
language sql stable set search_path='' as $$
 select coalesce((select x.granted from erp_private.crm_consents x where (x.company_id,x.unit_id,x.tutor_id)=(c,u,t)
 order by x.created_at desc,x.id desc limit 1),false);
$$;
create function erp_private.crm_credit(c uuid,u uuid) returns boolean
language sql stable set search_path='' as $$
 select coalesce((select x.enabled from erp_private.crm_credit_settings x where (x.company_id,x.unit_id)=(c,u)
 order by x.created_at desc,x.id desc limit 1),false);
$$;
create function erp_private.crm_active_tutor(c uuid,u uuid,t uuid) returns void
language plpgsql stable set search_path='' as $$
begin
 if not exists(select 1 from public.erp_tutors x where (x.company_id,x.unit_id,x.id)=(c,u,t) and x.active) then
   raise exception using errcode='42501',message='Tutor indisponível nesta unidade';
 end if;
end $$;
create function erp_private.crm_rate(c uuid,u uuid,t uuid,today date) returns jsonb
language plpgsql stable set search_path='' as $$
declare prev erp_private.crm_purchases; start_date date; streak_count bigint; pct integer:=3;
 month_start date; past_month date; month_count integer; low_ticket numeric;
begin
 select * into prev from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t)
  order by p.purchase_date desc,p.created_at desc,p.id desc limit 1;
 if found and prev.purchase_date>today then raise exception using errcode='22023',message='Data local anterior ao histórico CRM'; end if;
 if not found or today-prev.purchase_date>30 then start_date:=today;streak_count:=1;
 else start_date:=prev.streak_start_date;streak_count:=prev.streak_purchase_count+1;end if;
 pct:=least(7,3+(streak_count/1000))::integer;
 -- Premium apenas após 12 meses-calendário completos na mesma sequência.
 -- Ticket médio de cada mês = valor efetivamente pago / compras daquele mês.
 month_start:=date_trunc('month',today::timestamp)::date;
 past_month:=(month_start-interval '12 months')::date;
 if date_trunc('month',start_date::timestamp)::date<=past_month then
   select count(*)::integer,min(x.ticket) into month_count,low_ticket
   from (select date_trunc('month',p.purchase_date::timestamp),avg(p.paid_cents::numeric) ticket
     from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t)
     and p.streak_start_date=start_date and p.purchase_date>=past_month and p.purchase_date<month_start
     group by date_trunc('month',p.purchase_date::timestamp)) x;
   if month_count=12 then
     pct:=case when low_ticket>200000 then 10 when low_ticket>150000 then 9 when low_ticket>120000 then 8 else pct end;
   end if;
 end if;
 return jsonb_build_object('percent',pct,'streakStartDate',start_date,'streakPurchaseCount',streak_count);
end $$;
create function erp_private.crm_favorites(c uuid,u uuid,t uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',a.name,'count',a.n,'totalCents',a.total)
 order by a.n desc,a.total desc,a.name),'[]'::jsonb)
 from (select min(i.name) as name,count(*) as n,sum(i.amount_cents) as total
 from erp_private.crm_purchase_items i where (i.company_id,i.unit_id,i.tutor_id)=(c,u,t)
 group by lower(i.name) order by count(*) desc,sum(i.amount_cents) desc,min(i.name) limit 5) a;
$$;
create function erp_private.crm_purchase_terms(c uuid,u uuid,t uuid,today date,p_items jsonb,p_voucher uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare row_data jsonb; gross bigint:=0; eligible_subtotal bigint; voucher_discount bigint:=0; balance bigint; cashback bigint; paid bigint;
 rate_data jsonb; rate_pct integer; earned bigint; v erp_private.crm_vouchers; last_purchase_id uuid; count_v bigint;
begin
 perform erp_private.crm_active_tutor(c,u,t);
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception using errcode='22023',message='Itens do consumo inválidos';end if;
 if jsonb_array_length(p_items) not between 1 and 100 then raise exception using errcode='22023',message='Informe entre 1 e 100 itens de consumo';end if;
 if octet_length(p_items::text)>60000 then raise exception using errcode='22023',message='Itens do consumo acima do limite';end if;
 for row_data in select value from jsonb_array_elements(p_items) loop
  perform erp_private.crm_keys(row_data,array['name','amountCents'],'{}');
  perform erp_private.crm_text(row_data,'name',200);
  gross:=gross+erp_private.crm_cents(row_data,'amountCents');
  if gross>1000000000 then raise exception using errcode='22023',message='Total do consumo acima do limite';end if;
 end loop;
 if p_voucher is not null then
  select * into v from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.tutor_id,x.id)=(c,u,t,p_voucher);
  if not found then raise exception using errcode='42501',message='Voucher indisponível para este tutor';end if;
  if not erp_private.crm_consent(c,u,t) or v.cancelled_at is not null or v.expires_on<today
  or exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,u,v.id)) then
   raise exception using errcode='22023',message='Voucher vencido, cancelado, utilizado ou sem consentimento ativo';
  end if;
  if v.target_item is null then eligible_subtotal:=gross;
  else
   select coalesce(sum((x.value->>'amountCents')::bigint),0)::bigint into eligible_subtotal
   from jsonb_array_elements(p_items) x where lower(btrim(x.value->>'name'))=lower(v.target_item);
   if eligible_subtotal=0 then raise exception using errcode='22023',message='Voucher exige o produto ou serviço indicado';end if;
  end if;
  voucher_discount:=round(eligible_subtotal::numeric*v.discount_percent/100)::bigint;
 end if;
 select coalesce(sum(p.cashback_earned_cents-p.cashback_applied_cents),0)::bigint,count(*) into balance,count_v
  from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t);
 select p.id into last_purchase_id from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t)
 order by p.purchase_date desc,p.created_at desc,p.id desc limit 1;
 if balance<0 then raise exception using errcode='22023',message='Saldo CRM inconsistente';end if;
 cashback:=least(balance,gross-voucher_discount);paid:=gross-voucher_discount-cashback;
 rate_data:=erp_private.crm_rate(c,u,t,today);rate_pct:=(rate_data->>'percent')::integer;
 earned:=round(paid::numeric*rate_pct/100)::bigint;
 -- Hash vincula os termos ao contexto e ao estado; o servidor recalcula sob lock.
 return jsonb_build_object('grossCents',gross,'voucherDiscountCents',voucher_discount,
 'cashbackAppliedCents',cashback,'paidCents',paid,'cashbackEarnedCents',earned,'cashbackPercent',rate_pct,
 'previewToken',encode(sha256(convert_to(jsonb_build_array(c,u,t,auth.uid(),today,p_items,p_voucher,balance,count_v,last_purchase_id,
 rate_data,gross,voucher_discount,cashback,paid,earned)::text,'UTF8')),'hex'));
end $$;

create function erp_private.crm_create_voucher(c uuid,u uuid,t uuid,today date,actor uuid) returns uuid
language plpgsql volatile set search_path='' as $$
declare target uuid; tutor_name_v text; pet_names_v text[]; days_v integer; favorite jsonb; item_name text; item_value bigint; pct integer; reason_v text;
begin
 perform erp_private.crm_active_tutor(c,u,t);
 if not erp_private.crm_consent(c,u,t) then raise exception using errcode='42501',message='Consentimento comercial do tutor necessário';end if;
 if exists(select 1 from erp_private.crm_vouchers v where (v.company_id,v.unit_id,v.tutor_id)=(c,u,t)
 and v.cancelled_at is null and v.expires_on>=today and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,u,v.id))) then
   raise exception using errcode='23505',message='Tutor já possui voucher válido não utilizado';
 end if;
 select name into tutor_name_v from public.erp_tutors where (company_id,unit_id,id)=(c,u,t);
 select coalesce(array_agg(p.name order by p.name,p.id),'{}'::text[]) into pet_names_v from public.erp_pets p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t) and p.active;
 select coalesce(greatest(today-max(p.purchase_date),0),0) into days_v from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,u,t);
 favorite:=erp_private.crm_favorites(c,u,t)->0;
 item_name:=favorite->>'name';item_value:=coalesce(round((favorite->>'totalCents')::numeric/nullif((favorite->>'count')::numeric,0))::bigint,0);
 pct:=3+least(4,days_v/15)+least(3,item_value/20000)::integer;
 reason_v:='Base 3%; +1 p.p. por 15 dias desde a última compra (até 4 p.p.); +1 p.p. por R$ 200 no valor médio do item favorito (até 3 p.p.).';
 insert into erp_private.crm_vouchers(company_id,unit_id,tutor_id,tutor_name,pet_names,discount_percent,target_item,reason,
 score_days,score_item_cents,expires_on,actor_id) values(c,u,t,tutor_name_v,pet_names_v,pct,item_name,reason_v,days_v,item_value,today+30,actor)
 returning id into target;
 return target;
end $$;
create function erp_private.crm_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; z text; today date; tutor uuid; voucher uuid; previous erp_private.crm_commands;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'crm','read') then
   raise exception using errcode='42501',message='Sem acesso ao CRM nesta unidade';
 end if;
 today:=(statement_timestamp() at time zone z)::date;
 if p_action='command.status' then
   perform erp_private.crm_keys(p_payload,array['key'],'{}');
   if erp_private.crm_text(p_payload,'key',128)<>(p_payload->>'key') or (p_payload->>'key')!~'^[A-Za-z0-9_.:-]{1,128}$' then
     raise exception using errcode='22023',message='Chave de comando inválida';
   end if;
   select * into previous from erp_private.crm_commands x where x.company_id=c and x.unit_id=p_unit and x.command_key=p_payload->>'key' and x.actor_id=auth.uid();
   if not found then return jsonb_build_object('found',false);end if;
   return jsonb_build_object('found',true,'id',previous.result_id,'kind',previous.kind);
 elsif p_action='purchase.preview' then
   perform erp_private.crm_keys(p_payload,array['tutorId','items'],array['voucherId']);
   if not erp_private.can_action(c,p_unit,'crm','purchase.record') then raise exception using errcode='42501',message='Sem permissão para consumo CRM';end if;
   tutor:=erp_private.crm_uuid(p_payload,'tutorId');
   if p_payload ? 'voucherId' then voucher:=erp_private.crm_uuid(p_payload,'voucherId');end if;
   return erp_private.crm_purchase_terms(c,p_unit,tutor,today,p_payload->'items',voucher);
 elsif p_action is distinct from 'workspace' or p_payload is distinct from '{}'::jsonb then
   raise exception using errcode='22023',message='Consulta CRM inválida';
 end if;
 return jsonb_build_object(
 'creditEnabled',erp_private.crm_credit(c,p_unit),'expiryCampaignsAvailable',false,
 'historyTruncated',exists(select 1 from erp_private.crm_purchases x where (x.company_id,x.unit_id)=(c,p_unit) group by x.tutor_id having count(*)>200)
   or exists(select 1 from erp_private.crm_vouchers x where (x.company_id,x.unit_id)=(c,p_unit) group by x.tutor_id having count(*)>200)
   or exists(select 1 from erp_private.crm_campaigns x where (x.company_id,x.unit_id)=(c,p_unit) group by x.tutor_id having count(*)>200),
 'tutors',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,
  'pets',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name,p.id),'[]'::jsonb)
    from public.erp_pets p where (p.company_id,p.unit_id,p.tutor_id)=(c,p_unit,t.id) and p.active),
  'consent',erp_private.crm_consent(c,p_unit,t.id),
  'purchaseCount',stats.n,'avgTicketCents',stats.ticket,'avgVisitDays',stats.visit_gap,
  'lastPurchaseAt',stats.last_at,'cashbackBalanceCents',stats.balance,
  'cashbackPercent',(erp_private.crm_rate(c,p_unit,t.id,today)->>'percent')::integer,
  'favoriteItems',erp_private.crm_favorites(c,p_unit,t.id)) order by t.name,t.id),'[]'::jsonb)
  from public.erp_tutors t cross join lateral (
   select count(*) n,coalesce(round(avg(p.paid_cents::numeric)),0) ticket,
   round((max(p.purchase_date)-min(p.purchase_date))::numeric/nullif(count(distinct p.purchase_date)-1,0),2) visit_gap,
   max(p.created_at) last_at,coalesce(sum(p.cashback_earned_cents-p.cashback_applied_cents),0) balance
   from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.tutor_id)=(c,p_unit,t.id)
  ) stats where (t.company_id,t.unit_id)=(c,p_unit) and t.active),
 'purchases',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'tutorId',p.tutor_id,'externalRef',p.external_ref,
  'createdAt',p.created_at,'purchaseDate',p.purchase_date,
  'items',(select coalesce(jsonb_agg(jsonb_build_object('name',i.name,'amountCents',i.amount_cents) order by i.line_no),'[]'::jsonb)
    from erp_private.crm_purchase_items i where (i.company_id,i.unit_id,i.tutor_id,i.purchase_id)=(c,p_unit,p.tutor_id,p.id)),
  'grossCents',p.gross_cents,'voucherDiscountCents',p.voucher_discount_cents,'cashbackAppliedCents',p.cashback_applied_cents,
  'paidCents',p.paid_cents,'cashbackEarnedCents',p.cashback_earned_cents,'cashbackPercent',p.cashback_percent)
  order by p.created_at desc,p.id),'[]'::jsonb)
  from (select * from (select x.*,row_number() over(partition by x.tutor_id order by x.created_at desc,x.id) rn
    from erp_private.crm_purchases x where (x.company_id,x.unit_id)=(c,p_unit)) a where a.rn<=200) p),
 'vouchers',(select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'tutorId',v.tutor_id,'tutorName',v.tutor_name,'petNames',v.pet_names,
  'discountPercent',v.discount_percent,'createdAt',v.created_at,'expiresAt',v.expires_on,
  'targetItem',v.target_item,'reason',v.reason,'scoreDays',v.score_days,'scoreItemCents',v.score_item_cents,
  'status',case when exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,v.id)) then 'used'
  when v.cancelled_at is not null then 'cancelled' when v.expires_on<today then 'expired' else 'active' end)
  order by v.created_at desc,v.id),'[]'::jsonb)
  from (select * from (select x.*,row_number() over(partition by x.tutor_id order by x.created_at desc,x.id) rn
    from erp_private.crm_vouchers x where (x.company_id,x.unit_id)=(c,p_unit)) a
    where a.rn<=200 or (a.cancelled_at is null and a.expires_on>=today and not exists(
      select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,a.id)))) v),
 'campaigns',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'tutorId',x.tutor_id,'tutorName',x.tutor_name,'petNames',x.pet_names,
   'title',x.title,'message',x.message,'voucherId',x.voucher_id,'status','draft','createdAt',x.created_at) order by x.created_at desc,x.id),'[]'::jsonb)
  from (select * from (select a.*,row_number() over(partition by a.tutor_id order by a.created_at desc,a.id) rn
    from erp_private.crm_campaigns a where (a.company_id,a.unit_id)=(c,p_unit)) y where y.rn<=200) x));
end $$;

create function erp_private.crm_command(p_unit uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c uuid; z text; today date; actor uuid:=auth.uid(); fingerprint bytea; previous erp_private.crm_commands;
 tutor uuid; voucher uuid; target uuid; row_data jsonb; seq integer:=0; flag boolean; ext_ref text; terms jsonb; rate_data jsonb;
 v erp_private.crm_vouchers; heading text; body text;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if p_action is null or p_action not in ('consent.set','credit.set','purchase.record','voucher.create','voucher.cancel','campaign.create') then
   raise exception using errcode='22023',message='Operação CRM inválida';
 end if;
 if c is null or not erp_private.can_action(c,p_unit,'crm',p_action) then
   raise exception using errcode='42501',message='Sem permissão para esta operação CRM';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>65536
 or p_idempotency_key is null or p_idempotency_key!~'^[A-Za-z0-9_.:-]{1,128}$' then
   raise exception using errcode='22023',message='Comando CRM inválido';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_action,p_payload)::text,'UTF8'));
 -- Uma trava por unidade garante saldo, voucher e referência únicos entre comandos.
 perform pg_advisory_xact_lock(hashtextextended('erp:crm-unit:'||p_unit::text,0));
 if not erp_private.can_action(c,p_unit,'crm',p_action) then raise exception using errcode='42501',message='Permissão CRM revogada';end if;
 today:=(clock_timestamp() at time zone z)::date;
 select * into previous from erp_private.crm_commands x where x.company_id=c and x.unit_id=p_unit and x.command_key=p_idempotency_key;
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then raise exception using errcode='23505',message='Chave de comando já utilizada';end if;
  return jsonb_build_object('id',previous.result_id,'kind',previous.kind);
 end if;
 if p_action='credit.set' then
   perform erp_private.crm_keys(p_payload,array['enabled'],'{}');
   if jsonb_typeof(p_payload->'enabled') is distinct from 'boolean' then raise exception using errcode='22023',message='Configuração de crédito inválida';end if;
   insert into erp_private.crm_credit_settings(company_id,unit_id,enabled,actor_id) values(c,p_unit,(p_payload->>'enabled')::boolean,actor) returning id into target;
 elsif p_action='voucher.cancel' then
   perform erp_private.crm_keys(p_payload,array['voucherId'],'{}');voucher:=erp_private.crm_uuid(p_payload,'voucherId');
   select * into v from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.id)=(c,p_unit,voucher);
   if not found then raise exception using errcode='42501',message='Voucher indisponível nesta unidade';end if;
   if v.cancelled_at is not null or v.expires_on<today or exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,voucher)) then
    raise exception using errcode='22023',message='Voucher não pode ser cancelado';
   end if;
   update erp_private.crm_vouchers set cancelled_at=clock_timestamp(),cancelled_by=actor where id=v.id;
   target:=v.id;
 else
   if p_action='consent.set' then perform erp_private.crm_keys(p_payload,array['tutorId','granted'],'{}');
   elsif p_action='purchase.record' then perform erp_private.crm_keys(p_payload,array['tutorId','externalRef','items','paidCents','previewToken'],array['voucherId']);
   elsif p_action='voucher.create' then perform erp_private.crm_keys(p_payload,array['tutorId'],'{}');
   else perform erp_private.crm_keys(p_payload,array['tutorId'],array['voucherId','title']);
   end if;
   tutor:=erp_private.crm_uuid(p_payload,'tutorId');perform erp_private.crm_active_tutor(c,p_unit,tutor);
   if p_action='consent.set' then
     if jsonb_typeof(p_payload->'granted') is distinct from 'boolean' then raise exception using errcode='22023',message='Consentimento inválido';end if;
     flag:=(p_payload->>'granted')::boolean;
     insert into erp_private.crm_consents(company_id,unit_id,tutor_id,granted,actor_id) values(c,p_unit,tutor,flag,actor) returning id into target;
     if not flag then
       update erp_private.crm_vouchers x set cancelled_at=clock_timestamp(),cancelled_by=actor
       where (x.company_id,x.unit_id,x.tutor_id)=(c,p_unit,tutor) and x.cancelled_at is null and x.expires_on>=today
       and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,x.id));
     end if;
   elsif p_action='purchase.record' then
     ext_ref:=erp_private.crm_text(p_payload,'externalRef',120);
     if exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id)=(c,p_unit) and lower(p.external_ref)=lower(ext_ref)) then
       raise exception using errcode='23505',message='Referência externa já registrada';
     end if;
     if p_payload ? 'voucherId' then voucher:=erp_private.crm_uuid(p_payload,'voucherId');end if;
     terms:=erp_private.crm_purchase_terms(c,p_unit,tutor,today,p_payload->'items',voucher);
     if erp_private.crm_text(p_payload,'previewToken',64)<>(terms->>'previewToken')
     or erp_private.crm_cents(p_payload,'paidCents',true)<>(terms->>'paidCents')::bigint then
       raise exception using errcode='22023',message='Prévia desatualizada ou valor pago divergente; confira o comprovante';
     end if;
     if coalesce((select sum(p.gross_cents) from erp_private.crm_purchases p where (p.company_id,p.unit_id)=(c,p_unit)),0)+(terms->>'grossCents')::bigint>1000000000000 then
       raise exception using errcode='22023',message='Valor acumulado CRM acima do limite permitido';
     end if;
     rate_data:=erp_private.crm_rate(c,p_unit,tutor,today);
     insert into erp_private.crm_purchases(company_id,unit_id,tutor_id,external_ref,purchase_date,voucher_id,gross_cents,
       voucher_discount_cents,cashback_applied_cents,paid_cents,cashback_earned_cents,cashback_percent,streak_start_date,streak_purchase_count,actor_id)
     values(c,p_unit,tutor,ext_ref,today,voucher,(terms->>'grossCents')::bigint,(terms->>'voucherDiscountCents')::bigint,
       (terms->>'cashbackAppliedCents')::bigint,(terms->>'paidCents')::bigint,(terms->>'cashbackEarnedCents')::bigint,
       (terms->>'cashbackPercent')::integer,(rate_data->>'streakStartDate')::date,(rate_data->>'streakPurchaseCount')::bigint,actor) returning id into target;
     for row_data in select value from jsonb_array_elements(p_payload->'items') loop
       seq:=seq+1;insert into erp_private.crm_purchase_items(company_id,unit_id,tutor_id,purchase_id,name,amount_cents,line_no)
       values(c,p_unit,tutor,target,erp_private.crm_text(row_data,'name',200),erp_private.crm_cents(row_data,'amountCents'),seq);
     end loop;
   elsif p_action='voucher.create' then target:=erp_private.crm_create_voucher(c,p_unit,tutor,today,actor);
   elsif p_action='campaign.create' then
     if not erp_private.crm_consent(c,p_unit,tutor) then raise exception using errcode='42501',message='Consentimento comercial do tutor necessário';end if;
     if p_payload ? 'voucherId' then voucher:=erp_private.crm_uuid(p_payload,'voucherId');
     else
       select x.id into voucher from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.tutor_id)=(c,p_unit,tutor)
       and x.cancelled_at is null and x.expires_on>=today and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,x.id))
       order by x.created_at desc,x.id limit 1;
       if voucher is null then voucher:=erp_private.crm_create_voucher(c,p_unit,tutor,today,actor);end if;
     end if;
     select * into v from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.tutor_id,x.id)=(c,p_unit,tutor,voucher);
     if not found then raise exception using errcode='42501',message='Voucher indisponível para este tutor';end if;
     if v.cancelled_at is not null or v.expires_on<today or exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,v.id)) then
       raise exception using errcode='22023',message='Campanha exige voucher ativo não utilizado';
     end if;
     heading:=case when p_payload ? 'title' then erp_private.crm_text(p_payload,'title',120) else left('Oferta especial para '||v.tutor_name,120) end;
     body:='Olá, '||v.tutor_name||'! '||case when cardinality(v.pet_names)>0 then 'Pensamos em você e '||array_to_string(v.pet_names,', ')||'. ' else '' end
       ||'Seu voucher exclusivo oferece '||v.discount_percent::text||'% de desconto '
       ||case when v.target_item is null then 'sobre a compra' else 'nos itens '||v.target_item end
       ||', válido até '||to_char(v.expires_on,'DD/MM/YYYY')||'. Código: '||v.id::text||'. Uso único.';
     insert into erp_private.crm_campaigns(company_id,unit_id,tutor_id,voucher_id,tutor_name,pet_names,title,message,actor_id)
     values(c,p_unit,tutor,v.id,v.tutor_name,v.pet_names,heading,body,actor) returning id into target;
   end if;
 end if;
 insert into erp_private.crm_commands(company_id,unit_id,command_key,actor_id,kind,result_id,payload_hash)
 values(c,p_unit,p_idempotency_key,actor,p_action,target,fingerprint);
 return jsonb_build_object('id',target,'kind',p_action);
end $$;
revoke all on function erp_private.crm_keys(jsonb,text[],text[]),erp_private.crm_text(jsonb,text,integer),erp_private.crm_uuid(jsonb,text),
erp_private.crm_cents(jsonb,text,boolean),erp_private.crm_expiry_discount(date,date),erp_private.crm_consent(uuid,uuid,uuid),
erp_private.crm_credit(uuid,uuid),erp_private.crm_active_tutor(uuid,uuid,uuid),erp_private.crm_rate(uuid,uuid,uuid,date),
erp_private.crm_favorites(uuid,uuid,uuid),erp_private.crm_purchase_terms(uuid,uuid,uuid,date,jsonb,uuid),
erp_private.crm_create_voucher(uuid,uuid,uuid,date,uuid),erp_private.crm_query(uuid,text,jsonb),erp_private.crm_command(uuid,text,jsonb,text)
from public,anon,authenticated,service_role;
grant execute on function erp_private.crm_query(uuid,text,jsonb),erp_private.crm_command(uuid,text,jsonb,text) to authenticated;
create function public.erp_crm_query_v1(p_unit_id uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$select erp_private.crm_query(p_unit_id,p_action,p_payload)$$;
create function public.erp_crm_command_v1(p_unit_id uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language sql volatile security invoker set search_path='' as $$select erp_private.crm_command(p_unit_id,p_action,p_payload,p_idempotency_key)$$;
revoke all on function public.erp_crm_query_v1(uuid,text,jsonb),public.erp_crm_command_v1(uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_crm_query_v1(uuid,text,jsonb),public.erp_crm_command_v1(uuid,text,jsonb,text) to authenticated;
commit;
