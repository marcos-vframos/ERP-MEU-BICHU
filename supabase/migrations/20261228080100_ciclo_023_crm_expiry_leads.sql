-- Ciclo 023: candidatos para campanha de validade, somente leitura.
-- O histórico CRM registra nomes (não SKU); coincidência exata e não ambígua
-- é uma sugestão para conferência, não prova de identidade do produto.
begin;
create index crm_purchase_items_expiry_match_idx
 on erp_private.crm_purchase_items(company_id,unit_id,lower(btrim(name)),tutor_id);

create function erp_private.crm_expiry_leads(p_unit_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; z text; today date; result jsonb;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit_id and active;
 if c is null or not erp_private.can_action(c,p_unit_id,'crm','read') then
   raise exception using errcode='42501',message='Sem acesso ao CRM nesta unidade';
 end if;
 today:=(statement_timestamp() at time zone z)::date;
 with products as (
   select p.*,count(*) over(partition by lower(btrim(p.name))) name_count
   from erp_private.purchase_products p where (p.company_id,p.unit_id)=(c,p_unit_id)
 ), candidates as (
   select l.id lot_id,l.product_id,p.name product_name,p.sku,l.lot_code,l.expires_on,l.quantity,
     erp_private.crm_expiry_discount(l.expires_on,today) discount_percent,
     t.id tutor_id,t.name tutor_name
   from erp_private.stock_lots l
   join products p on p.id=l.product_id and p.name_count=1
   join public.erp_tutors t on (t.company_id,t.unit_id)=(c,p_unit_id) and t.active
   where (l.company_id,l.unit_id)=(c,p_unit_id) and l.quantity>0
     and l.expires_on between today+1 and today+90 and l.lot_code is not null
     and exists(select 1 from erp_private.crm_purchase_items i
       where (i.company_id,i.unit_id,i.tutor_id)=(c,p_unit_id,t.id)
         and lower(btrim(i.name))=lower(btrim(p.name)))
     and erp_private.crm_consent(c,p_unit_id,t.id)
   order by l.expires_on,p.name,l.id,t.name,t.id
   limit 101
 ), numbered as (
   select *,row_number() over(order by expires_on,product_name,lot_id,tutor_name,tutor_id) rn from candidates
 )
 select jsonb_build_object('asOf',today,'truncated',count(*)>100,'leads',
   coalesce(jsonb_agg(jsonb_build_object(
   'lotId',lot_id,'productId',product_id,'productName',product_name,'sku',sku,'lotCode',lot_code,
   'expiresOn',expires_on,'quantity',quantity,'discountPercent',discount_percent,
   'tutorId',tutor_id,'tutorName',tutor_name,'petNames',
   (select coalesce(jsonb_agg(p.name order by p.name,p.id),'[]'::jsonb)
    from public.erp_pets p where (p.company_id,p.unit_id,p.tutor_id)=(c,p_unit_id,n.tutor_id) and p.active)
   ) order by rn) filter(where rn<=100),'[]'::jsonb))
 into result from numbered n;
 return result;
end $$;
revoke all on function erp_private.crm_expiry_leads(uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.crm_expiry_leads(uuid) to authenticated;
create function public.erp_crm_expiry_leads_v1(p_unit_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select erp_private.crm_expiry_leads(p_unit_id)$$;
revoke all on function public.erp_crm_expiry_leads_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_crm_expiry_leads_v1(uuid) to authenticated;
commit;
