begin;
insert into erp_private.role_permissions(role,module,action)
select role,'finance','cost.record' from unnest(array['owner','admin','manager','finance']) role;
create table erp_private.finance_cost_revisions (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null, unit_id uuid not null, tutor_id uuid not null, purchase_id uuid not null,
 revision integer not null check(revision>0),
 direct_cents bigint not null check(direct_cents between 0 and 1000000000),
 other_cents bigint not null check(other_cents between 0 and 1000000000),
 reason text not null check(length(btrim(reason)) between 1 and 300),
 actor_id uuid not null, recorded_at timestamptz not null default clock_timestamp(),
 command_key text not null, payload jsonb not null,
 foreign key(company_id,unit_id,tutor_id,purchase_id) references erp_private.crm_purchases(company_id,unit_id,tutor_id,id),
 unique(company_id,unit_id,purchase_id,revision), unique(company_id,unit_id,command_key)
);
alter table erp_private.finance_cost_revisions enable row level security;
revoke all on erp_private.finance_cost_revisions from public,anon,authenticated,service_role;
create function erp_private.finance_cost_record(p_unit_id uuid,p_payload jsonb,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid; v_actor uuid:=auth.uid(); v_purchase uuid; v_tutor uuid; target uuid;
 v_direct bigint; v_other bigint; expected integer; current_rev integer; v_reason text; prev erp_private.finance_cost_revisions;
begin
 select company_id into c from public.erp_units where id=p_unit_id and active;
 if c is null or not erp_private.can_action(c,p_unit_id,'finance','cost.record') then
   raise exception using errcode='42501',message='Acesso financeiro indisponível';
 end if;
 if p_idempotency_key is null or p_idempotency_key!~'^[A-Za-z0-9_.:-]{1,128}$' or octet_length(p_payload::text)>16384 then
  raise exception using errcode='22023',message='Comando inválido';
 end if;
 perform erp_private.crm_keys(p_payload,array['purchaseId','expectedRevision','directCents','otherCents','reason'],'{}');
 v_purchase:=erp_private.crm_uuid(p_payload,'purchaseId');
 v_direct:=erp_private.crm_cents(p_payload,'directCents',true);
 v_other:=erp_private.crm_cents(p_payload,'otherCents',true);
 expected:=erp_private.crm_cents(p_payload,'expectedRevision',true)::integer;
 v_reason:=erp_private.finance_text(p_payload,'reason',300);
 perform pg_advisory_xact_lock(hashtextextended('erp:finance-cost-unit:'||p_unit_id::text,0));
 if not erp_private.can_action(c,p_unit_id,'finance','cost.record') then
   raise exception using errcode='42501',message='Acesso financeiro indisponível';
 end if;
 select * into prev from erp_private.finance_cost_revisions r
 where (r.company_id,r.unit_id,r.command_key)=(c,p_unit_id,p_idempotency_key);
 if found then
   if prev.actor_id<>v_actor or prev.payload<>p_payload then
     raise exception using errcode='23505',message='Chave já usada';
   end if;
   return jsonb_build_object('id',prev.id,'revision',prev.revision);
 end if;
 select tutor_id into v_tutor from erp_private.crm_purchases p
 where (p.company_id,p.unit_id,p.id)=(c,p_unit_id,v_purchase);
 if not found then raise exception using errcode='42501',message='Comprovante indisponível'; end if;
 select coalesce(max(r.revision),0) into current_rev from erp_private.finance_cost_revisions r
 where (r.company_id,r.unit_id,r.purchase_id)=(c,p_unit_id,v_purchase);
 if expected<>current_rev then raise exception using errcode='40001',message='Custos alterados desde a consulta'; end if;
 insert into erp_private.finance_cost_revisions(company_id,unit_id,tutor_id,purchase_id,revision,
 direct_cents,other_cents,reason,actor_id,command_key,payload)
 values(c,p_unit_id,v_tutor,v_purchase,current_rev+1,v_direct,v_other,v_reason,v_actor,p_idempotency_key,p_payload)
 returning id into target;
 return jsonb_build_object('id',target,'revision',current_rev+1);
end $$;
create function erp_private.finance_discounts(p_unit_id uuid,p_from date,p_to date,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c uuid; result jsonb;
begin
 select company_id into c from public.erp_units where id=p_unit_id and active;
 if c is null or not erp_private.can_action(c,p_unit_id,'finance','read') then
   raise exception using errcode='42501',message='Acesso financeiro indisponível';
 end if;
 if (p_from is null)<>(p_to is null) or p_from>p_to or not isfinite(p_from) or not isfinite(p_to)
    or p_offset is null or p_offset<0 or p_offset>1000000000 then
   raise exception using errcode='22023',message='Período ou página inválida';
 end if;
 with receipts as materialized (
 select p.*,r.revision,r.direct_cents,r.other_cents,r.reason from erp_private.crm_purchases p
 left join lateral (select x.* from erp_private.finance_cost_revisions x
 where (x.company_id,x.unit_id,x.purchase_id)=(c,p_unit_id,p.id) order by x.revision desc limit 1) r on true
 where p.company_id=c and p.unit_id=p_unit_id and (p_from is null or p.purchase_date between p_from and p_to)
 ), page as (select * from receipts order by purchase_date desc,created_at desc,id limit 50 offset p_offset)
 select jsonb_build_object('total',count(*),'covered',count(revision),
 'grossCents',coalesce(sum(gross_cents),0),'paidCents',coalesce(sum(paid_cents),0),
 'voucherCents',coalesce(sum(voucher_discount_cents),0),'redeemedCents',coalesce(sum(cashback_applied_cents),0),
 'earnedCents',coalesce(sum(cashback_earned_cents),0),
 'contributionCents',case when count(*)=count(revision) then sum(paid_cents-direct_cents-other_cents) end,
 'entries',coalesce((select jsonb_agg(jsonb_build_object('id',id,'reference',external_ref,'date',purchase_date,
 'grossCents',gross_cents,'paidCents',paid_cents,'voucherCents',voucher_discount_cents,'redeemedCents',cashback_applied_cents,
 'earnedCents',cashback_earned_cents,'directCents',direct_cents,'otherCents',other_cents,'revision',coalesce(revision,0),
 'reason',reason) order by purchase_date desc,created_at desc,id) from page),'[]')) into result from receipts;
 return result;
end $$;
create function public.erp_finance_discounts_v1(p_unit_id uuid,p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select erp_private.finance_discounts(p_unit_id,p_from,p_to,p_offset)
$$;
create function public.erp_finance_cost_v1(p_unit_id uuid,p_payload jsonb,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $$
 select erp_private.finance_cost_record(p_unit_id,p_payload,p_idempotency_key)
$$;
revoke all on function erp_private.finance_discounts(uuid,date,date,integer),erp_private.finance_cost_record(uuid,jsonb,text),
 public.erp_finance_discounts_v1(uuid,date,date,integer),public.erp_finance_cost_v1(uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.finance_discounts(uuid,date,date,integer),erp_private.finance_cost_record(uuid,jsonb,text),
 public.erp_finance_discounts_v1(uuid,date,date,integer),public.erp_finance_cost_v1(uuid,jsonb,text) to authenticated;
commit;
