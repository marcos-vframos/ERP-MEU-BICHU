begin;

alter table erp_private.pdv_sales add column fiscal_receipt text
  check (fiscal_receipt is null or fiscal_receipt ~ '^[0-9]{1,44}$');
create index pdv_fiscal_receipt_lookup
  on erp_private.pdv_sales(company_id,unit_id,fiscal_receipt)
  where fiscal_receipt is not null;

alter table erp_private.crm_vouchers alter column discount_percent drop not null;
alter table erp_private.crm_vouchers add column exchange_cents bigint;
alter table erp_private.crm_vouchers add constraint crm_voucher_benefit_shape
  check (
    (discount_percent is not null and exchange_cents is null)
    or (discount_percent is null and exchange_cents is not null and exchange_cents between 1 and 1000000000 and target_item is null)
  );

create table erp_private.pdv_exchanges (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  unit_id uuid not null,
  tutor_id uuid not null,
  sale_id uuid not null,
  line_no integer not null check(line_no between 1 and 100),
  quantity numeric(15,3) not null check(quantity > 0),
  amount_cents bigint not null check(amount_cents between 1 and 1000000000),
  voucher_id uuid not null unique,
  actor_id uuid not null,
  command_key uuid not null,
  reason text not null check(length(btrim(reason)) between 1 and 300),
  created_at timestamptz not null default clock_timestamp(),
  unique(company_id,unit_id,command_key),
  foreign key(company_id,unit_id,sale_id) references erp_private.pdv_sales(company_id,unit_id,id),
  foreign key(company_id,unit_id,tutor_id,voucher_id) references erp_private.crm_vouchers(company_id,unit_id,tutor_id,id)
);
create index pdv_exchanges_by_line on erp_private.pdv_exchanges(company_id,unit_id,sale_id,line_no);
alter table erp_private.pdv_exchanges enable row level security;
revoke all on erp_private.pdv_exchanges from public,anon,authenticated,service_role;

create function erp_private.pdv_exchange_payload(e erp_private.pdv_exchanges) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',e.id,'voucherId',e.voucher_id,'amountCents',e.amount_cents,
    'quantity',e.quantity,'lineNo',e.line_no)
$$;
revoke all on function erp_private.pdv_exchange_payload(erp_private.pdv_exchanges) from public,anon,authenticated,service_role;

create function erp_private.pdv_exchange_query(p_unit uuid,p_action text,p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; fiscal text; cpf text; sold_on date; paid bigint;
begin
  select company_id into c from public.erp_units where id=p_unit and active;
  if c is null or not erp_private.can_action(c,p_unit,'pdv','read') then
    raise exception using errcode='42501',message='Sem acesso ao PDV desta unidade';
  end if;
  if p_action='credits' then
    perform erp_private.crm_keys(p_filter,'{}','{}');
    return (
      select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'tutorId',v.tutor_id,'amountCents',v.exchange_cents,
        'exchangeId',e.id) order by e.created_at desc,e.id),'[]'::jsonb)
      from erp_private.pdv_exchanges e join erp_private.crm_vouchers v on v.id=e.voucher_id
      where (e.company_id,e.unit_id)=(c,p_unit) and v.cancelled_at is null
      and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,v.id))
    );
  elsif p_action is distinct from 'search' then
    raise exception using errcode='22023',message='Consulta inválida';
  end if;
  perform erp_private.crm_keys(p_filter,'{}',array['fiscalReceipt','date','cpf','paidCents']);
  if p_filter ? 'fiscalReceipt' then
    fiscal:=erp_private.crm_text(p_filter,'fiscalReceipt',44);
    if fiscal !~ '^[0-9]{1,44}$' then raise exception using errcode='22023',message='Cupom inválido';end if;
  end if;
  if p_filter ? 'date' then
    if erp_private.crm_text(p_filter,'date',10) !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception using errcode='22023',message='Data inválida';
    end if;
    sold_on:=(p_filter->>'date')::date;
  end if;
  if p_filter ? 'cpf' then
    cpf:=erp_private.crm_text(p_filter,'cpf',14);
    if cpf !~ '^[0-9]{11}$' and cpf !~ '^[0-9]{3}[.][0-9]{3}[.][0-9]{3}-[0-9]{2}$' then
      raise exception using errcode='22023',message='CPF inválido';
    end if;
    cpf:=regexp_replace(cpf,'[^0-9]','','g');
  end if;
  if p_filter ? 'paidCents' then paid:=erp_private.crm_cents(p_filter,'paidCents',true);end if;
  if fiscal is null and sold_on is null and cpf is null and paid is null then
    raise exception using errcode='22023',message='Informe ao menos um filtro';
  end if;
  return (
    with sales as (
      select s.*,p.external_ref,p.purchase_date,p.paid_cents,t.name customer
      from erp_private.pdv_sales s
      join erp_private.crm_purchases p on (p.company_id,p.unit_id,p.tutor_id,p.id)=(s.company_id,s.unit_id,s.tutor_id,s.purchase_id)
      join public.erp_tutors t on (t.company_id,t.unit_id,t.id)=(s.company_id,s.unit_id,s.tutor_id)
      left join erp_private.registry_tutor_details d on (d.company_id,d.unit_id,d.tutor_id)=(s.company_id,s.unit_id,s.tutor_id)
      where (s.company_id,s.unit_id)=(c,p_unit) and (fiscal is null or s.fiscal_receipt=fiscal)
        and (sold_on is null or p.purchase_date=sold_on) and (paid is null or p.paid_cents=paid)
        and (cpf is null or regexp_replace(coalesce(d.details->>'document',''),'[^0-9]','','g')=cpf)
      order by s.created_at desc,s.id limit 50
    )
    select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'reference',s.external_ref,'fiscalReceipt',s.fiscal_receipt,
      'date',s.purchase_date,'paidCents',s.paid_cents,'customer',s.customer,
      'lines',(select jsonb_agg(jsonb_build_object('lineNo',l.n,'name',i.name,'quantity',(l.line->>'quantity')::numeric,
        'remaining',(l.line->>'quantity')::numeric-coalesce((select sum(e.quantity) from erp_private.pdv_exchanges e
          where (e.company_id,e.unit_id,e.sale_id,e.line_no)=(s.company_id,s.unit_id,s.id,l.n)),0),
        'grossCents',i.amount_cents) order by l.n)
        from jsonb_array_elements(s.items) with ordinality l(line,n)
        join erp_private.crm_purchase_items i on (i.company_id,i.unit_id,i.tutor_id,i.purchase_id,i.line_no)=
          (s.company_id,s.unit_id,s.tutor_id,s.purchase_id,l.n)))
      order by s.created_at desc,s.id),'[]'::jsonb) from sales s
  );
end $$;

create function erp_private.pdv_exchange_issue(
 p_unit uuid,p_sale uuid,p_line integer,p_quantity numeric,p_reason text,p_key uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c uuid; s erp_private.pdv_sales; p erp_private.crm_purchases; e erp_private.pdv_exchanges;
  line_total bigint; previous_total bigint; totals bigint; line_paid bigint; already numeric; sold numeric;
  credit bigint; v uuid; customer text; normalized_reason text:=btrim(p_reason);
begin
  if p_key is null or p_sale is null or p_line is null or p_line not between 1 and 100
   or p_quantity is null or p_quantity<=0 or p_quantity>100000000 or scale(p_quantity)>3
   or normalized_reason is null or length(normalized_reason) not between 1 and 300 then
    raise exception using errcode='22023',message='Dados da troca inválidos';
  end if;
  c:=erp_private.pdv_lock(p_unit,p_key::text);
  perform pg_advisory_xact_lock(hashtextextended('erp:crm-unit:'||p_unit::text,0));
  select * into e from erp_private.pdv_exchanges where (company_id,unit_id,command_key)=(c,p_unit,p_key);
  if found then
    if e.actor_id<>auth.uid() then raise exception using errcode='42501',message='Operação indisponível';end if;
    if (e.sale_id,e.line_no,e.quantity,e.reason)<>(p_sale,p_line,p_quantity,normalized_reason) then
      raise exception using errcode='22023',message='Chave já utilizada com outra troca';
    end if;
    return erp_private.pdv_exchange_payload(e);
  end if;
  select * into s from erp_private.pdv_sales where (company_id,unit_id,id)=(c,p_unit,p_sale);
  if not found then raise exception using errcode='42501',message='Venda indisponível na unidade';end if;
  select * into strict p from erp_private.crm_purchases where (company_id,unit_id,tutor_id,id)=(c,p_unit,s.tutor_id,s.purchase_id);
  select name into customer from public.erp_tutors where (company_id,unit_id,id)=(c,p_unit,s.tutor_id) and active;
  if not found then raise exception using errcode='22023',message='Cliente indisponível para receber o vale';end if;
  sold:=(s.items->(p_line-1)->>'quantity')::numeric;
  select amount_cents into line_total from erp_private.crm_purchase_items
    where (company_id,unit_id,tutor_id,purchase_id,line_no)=(c,p_unit,s.tutor_id,s.purchase_id,p_line);
  select coalesce(sum(i.amount_cents) filter(where i.line_no<p_line),0),coalesce(sum(i.amount_cents),0)
  into previous_total,totals from erp_private.crm_purchase_items i
    where (i.company_id,i.unit_id,i.tutor_id,i.purchase_id)=(c,p_unit,s.tutor_id,s.purchase_id);
  if sold is null or line_total is null or sold<=0 or totals<>p.gross_cents then
    raise exception using errcode='22023',message='Item ou total da venda indisponível';
  end if;
  select coalesce(sum(quantity),0) into already from erp_private.pdv_exchanges
    where (company_id,unit_id,sale_id,line_no)=(c,p_unit,p_sale,p_line);
  if already+p_quantity>sold then raise exception using errcode='22023',message='Quantidade superior ao saldo da linha';end if;
  -- Divide a receita líquida em centavos sem exceder o efetivamente pago.
  line_paid:=floor((previous_total+line_total)::numeric*p.paid_cents/totals)
            -floor(previous_total::numeric*p.paid_cents/totals);
  credit:=floor(line_paid*(already+p_quantity)/sold)-floor(line_paid*already/sold);
  if credit<=0 then raise exception using errcode='22023',message='Item sem valor líquido suficiente para gerar vale';end if;
  insert into erp_private.crm_vouchers(company_id,unit_id,tutor_id,tutor_name,exchange_cents,reason,
    score_days,score_item_cents,expires_on,actor_id)
  values(c,p_unit,s.tutor_id,customer,credit,'Vale de troca do PDV',0,0,date '9999-12-31',auth.uid())
  returning id into v;
  insert into erp_private.pdv_exchanges(company_id,unit_id,tutor_id,sale_id,line_no,quantity,amount_cents,voucher_id,actor_id,command_key,reason)
  values(c,p_unit,s.tutor_id,p_sale,p_line,p_quantity,credit,v,auth.uid(),p_key,normalized_reason)
  returning * into e;
  return erp_private.pdv_exchange_payload(e);
end $$;

revoke all on function erp_private.pdv_exchange_query(uuid,text,jsonb),
  erp_private.pdv_exchange_issue(uuid,uuid,integer,numeric,text,uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.pdv_exchange_query(uuid,text,jsonb),
  erp_private.pdv_exchange_issue(uuid,uuid,integer,numeric,text,uuid) to authenticated;

create function public.erp_pdv_exchange_query_v1(p_unit_id uuid,p_action text,p_filter jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
 select erp_private.pdv_exchange_query(p_unit_id,p_action,p_filter)
$$;
create function public.erp_pdv_exchange_issue_v1(p_unit_id uuid,p_sale_id uuid,p_line_no integer,p_quantity numeric,p_reason text,p_key uuid) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select erp_private.pdv_exchange_issue(p_unit_id,p_sale_id,p_line_no,p_quantity,p_reason,p_key)
$$;
revoke all on function public.erp_pdv_exchange_query_v1(uuid,text,jsonb),
  public.erp_pdv_exchange_issue_v1(uuid,uuid,integer,numeric,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_pdv_exchange_query_v1(uuid,text,jsonb),
  public.erp_pdv_exchange_issue_v1(uuid,uuid,integer,numeric,text,uuid) to authenticated;

-- Registra um número comprovado externamente no PDV. Não gera documento fiscal.
create function erp_private.pdv_exchange_register_fiscal(p_unit uuid,p_sale uuid,p_number text) returns boolean
language plpgsql volatile security definer set search_path='' as $$
declare c uuid;
begin
  if p_sale is null or p_number is null or p_number !~ '^[0-9]{1,44}$' then
    raise exception using errcode='22023',message='Número de cupom inválido';
  end if;
  c:=erp_private.pdv_lock(p_unit,'fiscal:'||p_sale::text);
  update erp_private.pdv_sales set fiscal_receipt=p_number
   where (company_id,unit_id,id)=(c,p_unit,p_sale) and (fiscal_receipt is null or fiscal_receipt=p_number);
  if not found then raise exception using errcode='22023',message='Venda indisponível ou cupom já vinculado';end if;
  return true;
end $$;
revoke all on function erp_private.pdv_exchange_register_fiscal(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.pdv_exchange_register_fiscal(uuid,uuid,text) to authenticated;
create function public.erp_pdv_exchange_register_fiscal_v1(p_unit_id uuid,p_sale_id uuid,p_number text) returns boolean
language sql volatile security invoker set search_path='' as $$
 select erp_private.pdv_exchange_register_fiscal(p_unit_id,p_sale_id,p_number)
$$;
revoke all on function public.erp_pdv_exchange_register_fiscal_v1(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_pdv_exchange_register_fiscal_v1(uuid,uuid,text) to authenticated;

-- Preserva os vouchers promocionais e inclui o vale fixo na mesma transação de venda.
create or replace function erp_private.crm_purchase_terms(c uuid,u uuid,t uuid,today date,p_items jsonb,p_voucher uuid) returns jsonb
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
  if (v.exchange_cents is null and not erp_private.crm_consent(c,u,t)) or v.cancelled_at is not null or v.expires_on<today
  or exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,u,v.id)) then
   raise exception using errcode='22023',message='Voucher vencido, cancelado, utilizado ou sem consentimento ativo';
  end if;
  if v.target_item is null then eligible_subtotal:=gross;
  else
   select coalesce(sum((x.value->>'amountCents')::bigint),0)::bigint into eligible_subtotal
   from jsonb_array_elements(p_items) x where lower(btrim(x.value->>'name'))=lower(v.target_item);
   if eligible_subtotal=0 then raise exception using errcode='22023',message='Voucher exige o produto ou serviço indicado';end if;
  end if;
  if v.exchange_cents is null then
   voucher_discount:=round(eligible_subtotal::numeric*v.discount_percent/100)::bigint;
  else
   if gross<v.exchange_cents then raise exception using errcode='22023',message='Valor da nova compra inferior ao vale';end if;
   voucher_discount:=v.exchange_cents;
  end if;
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

create or replace function erp_private.crm_create_voucher(c uuid,u uuid,t uuid,today date,actor uuid) returns uuid
language plpgsql volatile set search_path='' as $$
declare target uuid; tutor_name_v text; pet_names_v text[]; days_v integer; favorite jsonb; item_name text; item_value bigint; pct integer; reason_v text;
begin
 perform erp_private.crm_active_tutor(c,u,t);
 if not erp_private.crm_consent(c,u,t) then raise exception using errcode='42501',message='Consentimento comercial do tutor necessário';end if;
 if exists(select 1 from erp_private.crm_vouchers v where (v.company_id,v.unit_id,v.tutor_id)=(c,u,t)
 and v.exchange_cents is null and v.cancelled_at is null and v.expires_on>=today and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,u,v.id))) then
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

create or replace function erp_private.crm_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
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
    from erp_private.crm_vouchers x where (x.company_id,x.unit_id)=(c,p_unit) and x.exchange_cents is null) a
    where a.rn<=200 or (a.cancelled_at is null and a.expires_on>=today and not exists(
      select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,a.id)))) v),
 'campaigns',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'tutorId',x.tutor_id,'tutorName',x.tutor_name,'petNames',x.pet_names,
   'title',x.title,'message',x.message,'voucherId',x.voucher_id,'status','draft','createdAt',x.created_at) order by x.created_at desc,x.id),'[]'::jsonb)
  from (select * from (select a.*,row_number() over(partition by a.tutor_id order by a.created_at desc,a.id) rn
    from erp_private.crm_campaigns a where (a.company_id,a.unit_id)=(c,p_unit)) y where y.rn<=200) x));
end $$;

create or replace function erp_private.crm_command(p_unit uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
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
   select * into v from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.id)=(c,p_unit,voucher) and x.exchange_cents is null;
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
       where (x.company_id,x.unit_id,x.tutor_id)=(c,p_unit,tutor) and x.exchange_cents is null and x.cancelled_at is null and x.expires_on>=today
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
       and x.exchange_cents is null and x.cancelled_at is null and x.expires_on>=today and not exists(select 1 from erp_private.crm_purchases p where (p.company_id,p.unit_id,p.voucher_id)=(c,p_unit,x.id))
       order by x.created_at desc,x.id limit 1;
       if voucher is null then voucher:=erp_private.crm_create_voucher(c,p_unit,tutor,today,actor);end if;
     end if;
     select * into v from erp_private.crm_vouchers x where (x.company_id,x.unit_id,x.tutor_id,x.id)=(c,p_unit,tutor,voucher) and x.exchange_cents is null;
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

commit;
