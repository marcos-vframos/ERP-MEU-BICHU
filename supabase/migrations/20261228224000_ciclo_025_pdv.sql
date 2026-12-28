-- Ciclo 025. Venda presencial com pagamento já conferido pelo operador.
begin;
insert into erp_private.role_permissions(role,module,action)
select role,'pdv',action from unnest(array['owner','admin','manager']) role
cross join unnest(array['read','sale.record']) action;

create table erp_private.pdv_sales(
 id uuid primary key, company_id uuid not null, unit_id uuid not null, actor_id uuid not null,
 tutor_id uuid not null, purchase_id uuid not null unique, title_id uuid unique, settlement_id uuid unique,
 method text not null check(method in ('cash','pix','card','transfer','other')),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
 created_at timestamptz not null default clock_timestamp(),
 unique(company_id,unit_id,id),
 foreign key(company_id,unit_id,tutor_id,purchase_id) references erp_private.crm_purchases(company_id,unit_id,tutor_id,id),
 foreign key(company_id,unit_id,title_id,settlement_id) references erp_private.finance_movements(company_id,unit_id,title_id,id),
 check((title_id is null)=(settlement_id is null))
);
create index pdv_sales_recent on erp_private.pdv_sales(company_id,unit_id,created_at desc,id desc);
-- sale_id nulo reserva definitivamente uma chave abandonada após perda de conexão.
create table erp_private.pdv_commands(
 company_id uuid not null, unit_id uuid not null, command_key text not null,
 actor_id uuid not null, sale_id uuid unique, payload_hash bytea, recorded_at timestamptz not null default clock_timestamp(),
 primary key(company_id,unit_id,command_key),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id),
 foreign key(company_id,unit_id,sale_id) references erp_private.pdv_sales(company_id,unit_id,id),
 check((sale_id is null)=(payload_hash is null))
);
alter table erp_private.pdv_sales enable row level security;
alter table erp_private.pdv_commands enable row level security;
revoke all on erp_private.pdv_sales,erp_private.pdv_commands from public,anon,authenticated,service_role;

create function erp_private.pdv_guard_reversal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from erp_private.pdv_sales where settlement_id=new.reversal_of) then
  raise exception using errcode='22023',message='A baixa do PDV não admite estorno financeiro isolado';
 end if;
 return new;
end $$;
revoke all on function erp_private.pdv_guard_reversal() from public,anon,authenticated,service_role;
create trigger pdv_guard_reversal before insert on erp_private.finance_movements
 for each row when (new.reversal_of is not null) execute function erp_private.pdv_guard_reversal();

create function erp_private.pdv_sale_json(s erp_private.pdv_sales) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',s.id,'kind','sale.record','tutorId',s.tutor_id,'purchaseId',s.purchase_id,
  'titleId',s.title_id,'settlementId',s.settlement_id,'paidCents',p.paid_cents,'grossCents',p.gross_cents,
  'method',s.method,'createdAt',s.created_at,'reference',p.external_ref,'cashbackAppliedCents',p.cashback_applied_cents,
  'cashbackEarnedCents',p.cashback_earned_cents,'voucherDiscountCents',p.voucher_discount_cents)
 from erp_private.crm_purchases p where p.id=s.purchase_id
$$;
revoke all on function erp_private.pdv_sale_json(erp_private.pdv_sales) from public,anon,authenticated,service_role;

-- Produtos e preços totais são reconstruídos a partir dos lotes e preços unitários.
create function erp_private.pdv_cart(c uuid,u uuid,p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare line jsonb; lot uuid; seen uuid[]:='{}'; qty numeric; price bigint; product_name text;
 available numeric; expiry date; today date; crm_items jsonb:='[]'; crm_payload jsonb; terms jsonb;
begin
 perform erp_private.crm_keys(p,array['tutorId','items'],array['voucherId']);
 if jsonb_typeof(p->'items') is distinct from 'array' or octet_length(p::text)>65536 then
  raise exception using errcode='22023',message='Carrinho inválido';
 end if;
 if jsonb_array_length(p->'items') not between 1 and 100 then
  raise exception using errcode='22023',message='Informe de 1 a 100 lotes';
 end if;
 select (statement_timestamp() at time zone timezone_name)::date into today from public.erp_units where id=u;
 for line in select value from jsonb_array_elements(p->'items') loop
  perform erp_private.crm_keys(line,array['lotId','quantity','unitPriceCents'],'{}');
  lot:=erp_private.crm_uuid(line,'lotId');
  if lot=any(seen) then raise exception using errcode='22023',message='Lote repetido no carrinho'; end if;
  seen:=array_append(seen,lot);
  qty:=erp_private.purchase_number(line,'quantity',3);
  price:=erp_private.crm_cents(line,'unitPriceCents');
  select x.name,l.quantity,l.expires_on into product_name,available,expiry
   from erp_private.stock_lots l join erp_private.purchase_products x on x.id=l.product_id
   where (l.company_id,l.unit_id,l.id)=(c,u,lot);
  if not found then raise exception using errcode='42501',message='Lote indisponível na unidade'; end if;
  if available<qty or expiry<=today then raise exception using errcode='22023',message='Saldo insuficiente ou lote vencido'; end if;
  crm_items:=crm_items||jsonb_build_array(jsonb_build_object('name',product_name,'amountCents',round(qty*price)));
 end loop;
 crm_payload:=p||jsonb_build_object('items',crm_items);
 terms:=erp_private.crm_query(u,'purchase.preview',crm_payload);
 -- Vincula a prévia também ao lote, à quantidade e ao preço, mesmo para subtotais idênticos.
 return jsonb_build_object('crmPayload',crm_payload,'crmToken',terms->>'previewToken',
  'preview',terms||jsonb_build_object('previewToken',encode(sha256(convert_to(jsonb_build_array(p,terms)::text,'UTF8')),'hex')));
end $$;
revoke all on function erp_private.pdv_cart(uuid,uuid,jsonb) from public,anon,authenticated,service_role;

create function erp_private.pdv_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; prior erp_private.pdv_commands;
begin
 select company_id into c from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'pdv','read') then
  raise exception using errcode='42501',message='Sem acesso ao PDV da unidade';
 end if;
 if p_action='workspace' and p_payload='{}'::jsonb then
  return jsonb_build_object('sales',(select coalesce(jsonb_agg(erp_private.pdv_sale_json(x.sale)
   order by x.created_at desc,x.id desc),'[]'::jsonb) from (select s as sale,s.created_at,s.id from erp_private.pdv_sales s
   where (s.company_id,s.unit_id)=(c,p_unit) order by s.created_at desc,s.id desc limit 100) x));
 elsif p_action='sale.preview' then
  return erp_private.pdv_cart(c,p_unit,p_payload)->'preview';
 elsif p_action='command.status' then
  perform erp_private.crm_keys(p_payload,array['key'],'{}');
  if erp_private.crm_text(p_payload,'key',128)<>(p_payload->>'key') or (p_payload->>'key')!~'^[A-Za-z0-9_.:-]{1,128}$' then
   raise exception using errcode='22023',message='Chave inválida';
  end if;
  select * into prior from erp_private.pdv_commands where (company_id,unit_id,actor_id,command_key)=(c,p_unit,auth.uid(),p_payload->>'key');
  if not found then return jsonb_build_object('found',false); end if;
  if prior.sale_id is null then return jsonb_build_object('found',false,'abandoned',true); end if;
  return jsonb_build_object('found',true,'id',prior.sale_id,'kind','sale.record');
 end if;
 raise exception using errcode='22023',message='Consulta PDV inválida';
end $$;

create function erp_private.pdv_lock(u uuid,k text) returns uuid language plpgsql volatile set search_path='' as $$
declare c uuid;
begin
 if k is null or k!~'^[A-Za-z0-9_.:-]{1,128}$' then raise exception using errcode='22023',message='Chave inválida'; end if;
 select company_id into c from public.erp_units where id=u and active;
 if c is null or not erp_private.can_action(c,u,'pdv','sale.record') then
  raise exception using errcode='42501',message='Sem permissão para venda';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('erp:pdv-unit:'||u::text,0));
 if not erp_private.can_action(c,u,'pdv','sale.record') then raise exception using errcode='42501',message='Permissão revogada'; end if;
 return c;
end $$;
revoke all on function erp_private.pdv_lock(uuid,text) from public,anon,authenticated,service_role;

create function erp_private.pdv_reconcile(u uuid,k text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c uuid; prior erp_private.pdv_commands;
begin
 c:=erp_private.pdv_lock(u,k);
 select * into prior from erp_private.pdv_commands where (company_id,unit_id,command_key)=(c,u,k);
 if not found then
  insert into erp_private.pdv_commands(company_id,unit_id,command_key,actor_id) values(c,u,k,auth.uid());
 elsif prior.actor_id<>auth.uid() then raise exception using errcode='42501',message='Chave indisponível';
 elsif prior.sale_id is not null then return jsonb_build_object('found',true,'id',prior.sale_id,'kind','sale.record');
 end if;
 return jsonb_build_object('found',false,'abandoned',true);
end $$;

create function erp_private.pdv_command(u uuid,a text,p jsonb,k text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c uuid; prior erp_private.pdv_commands; fingerprint bytea; sale erp_private.pdv_sales;
 sid uuid:=gen_random_uuid(); ref text:='PDV:'||sid::text; cart jsonb; paid bigint; method_v text;
 tutor uuid; customer text; purchase uuid; title uuid; settlement uuid; day_v date;
 line jsonb; movement jsonb; history jsonb:='[]'; product uuid; cost numeric; seq int:=0;
begin
 c:=erp_private.pdv_lock(u,k);
 if a is distinct from 'sale.record' or octet_length(p::text)>65536 then
  raise exception using errcode='22023',message='Comando PDV inválido';
 end if;
 perform erp_private.crm_keys(p,array['tutorId','items','paidCents','method','previewToken'],array['voucherId']);
 fingerprint:=sha256(convert_to(p::text,'UTF8'));
 select * into prior from erp_private.pdv_commands where (company_id,unit_id,command_key)=(c,u,k);
 if found then
  if prior.actor_id<>auth.uid() then raise exception using errcode='42501',message='Chave indisponível'; end if;
  if prior.payload_hash is distinct from fingerprint then raise exception using errcode='22023',message='Chave já utilizada ou abandonada'; end if;
  select * into strict sale from erp_private.pdv_sales where id=prior.sale_id;
  return erp_private.pdv_sale_json(sale);
 end if;
 paid:=erp_private.crm_cents(p,'paidCents',true);
 method_v:=erp_private.crm_text(p,'method',12);
 if method_v not in ('cash','pix','card','transfer','other') then raise exception using errcode='22023',message='Forma de pagamento inválida'; end if;
 tutor:=erp_private.crm_uuid(p,'tutorId');

 -- Ordem fixa das travas compartilhadas com recebimentos, CRM e financeiro.
 perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||u::text,0));
 perform pg_advisory_xact_lock(hashtextextended('erp:crm-unit:'||u::text,0));
 perform erp_private.finance_lock(u,ref,'title.settle');
 select left(name,200) into customer from public.erp_tutors where (company_id,unit_id,id)=(c,u,tutor) and active for share;
 if not found then raise exception using errcode='42501',message='Tutor indisponível nesta unidade'; end if;
 cart:=erp_private.pdv_cart(c,u,p-'paidCents'-'method'-'previewToken');
 if erp_private.crm_text(p,'previewToken',64)<>(cart#>>'{preview,previewToken}') or paid<>(cart#>>'{preview,paidCents}')::bigint then
  raise exception using errcode='22023',message='Prévia desatualizada ou valor divergente. Confira a venda.';
 end if;
 purchase:=(erp_private.crm_command(u,'purchase.record',(cart->'crmPayload')||
  jsonb_build_object('paidCents',paid,'previewToken',cart->>'crmToken','externalRef',ref),ref)->>'id')::uuid;
 for line in select value from jsonb_array_elements(p->'items') loop
  seq:=seq+1;
  movement:=erp_private.stock_command(u,'stock.out',(line-'unitPriceCents')||
   jsonb_build_object('reason',ref,'purpose','sale'),ref||':'||seq);
  select x.id,x.reference_cost into strict product,cost from erp_private.stock_lots l
   join erp_private.purchase_products x on x.id=l.product_id where l.id=(line->>'lotId')::uuid;
  history:=history||jsonb_build_array(line||jsonb_build_object('movementId',movement->>'id','productId',product,'referenceCost',cost));
 end loop;
 -- Venda integralmente coberta por benefícios não movimenta caixa.
 if paid>0 then
  select purchase_date into strict day_v from erp_private.crm_purchases where id=purchase;
  title:=(erp_private.finance_command(u,'title.create',jsonb_build_object('direction','receivable',
   'description','Venda no PDV','counterparty',customer,'reference',ref,'amountCents',paid,'dueDate',day_v),ref||':title')->>'id')::uuid;
  settlement:=(erp_private.finance_command(u,'title.settle',jsonb_build_object('titleId',title,
   'amountCents',paid,'paidOn',day_v,'method',method_v,'reference',ref),ref||':settle')->>'id')::uuid;
 end if;
 insert into erp_private.pdv_sales(id,company_id,unit_id,actor_id,tutor_id,purchase_id,title_id,settlement_id,method,items)
 values(sid,c,u,auth.uid(),tutor,purchase,title,settlement,method_v,history) returning * into sale;
 insert into erp_private.pdv_commands(company_id,unit_id,command_key,actor_id,sale_id,payload_hash)
 values(c,u,k,auth.uid(),sid,fingerprint);
 return erp_private.pdv_sale_json(sale);
end $$;

create function public.erp_pdv_query_v1(p_unit_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql stable security invoker set search_path='' as $$
 select erp_private.pdv_query(p_unit_id,p_action,p_payload)
$$;
create function public.erp_pdv_command_v1(p_unit_id uuid,p_action text,p_payload jsonb,p_idempotency_key text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.pdv_command(p_unit_id,p_action,p_payload,p_idempotency_key)
$$;
create function public.erp_pdv_reconcile_v1(p_unit_id uuid,p_key text)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select erp_private.pdv_reconcile(p_unit_id,p_key)
$$;
revoke all on function erp_private.pdv_query(uuid,text,jsonb),erp_private.pdv_command(uuid,text,jsonb,text),
 erp_private.pdv_reconcile(uuid,text),public.erp_pdv_query_v1(uuid,text,jsonb),
 public.erp_pdv_command_v1(uuid,text,jsonb,text),public.erp_pdv_reconcile_v1(uuid,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.pdv_query(uuid,text,jsonb),erp_private.pdv_command(uuid,text,jsonb,text),
 erp_private.pdv_reconcile(uuid,text),public.erp_pdv_query_v1(uuid,text,jsonb),
 public.erp_pdv_command_v1(uuid,text,jsonb,text),public.erp_pdv_reconcile_v1(uuid,text) to authenticated;
commit;
