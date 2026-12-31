-- Identificador de consulta para uma baixa registrada no estoque.
begin;
alter table erp_private.stock_movements
  add column receipt_number bigint generated always as identity;
create unique index stock_movement_receipt_number
  on erp_private.stock_movements(company_id,unit_id,receipt_number)
  where kind='stock.out';

create function erp_private.stock_movement_receipt(p_unit uuid,p_reference text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare company uuid; branch_name text; movement_id uuid; receipt_no bigint;
begin
 select company_id,name into company,branch_name from public.erp_units where id=p_unit and active;
 if company is null or not erp_private.can_action(company,p_unit,'stock','read') then
  raise exception using errcode='42501',message='Sem acesso ao estoque nesta unidade';
 end if;
 if p_reference ~ '^[0-9]{1,18}$' then receipt_no:=p_reference::bigint;
 elsif p_reference ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then movement_id:=p_reference::uuid;
 else raise exception using errcode='22023',message='Número da baixa inválido';
 end if;

 return (
  select jsonb_build_object(
   'number',m.receipt_number::text,'branch',branch_name,'product',p.name,'sku',p.sku,'unit',p.unit,
   'lotCode',l.lot_code,'expiresOn',l.expires_on,'quantity',-m.quantity,
   'reason',m.reason,'purpose',m.purpose,'createdAt',m.created_at
  )
  from erp_private.stock_movements m
  join erp_private.purchase_products p on (p.company_id,p.unit_id,p.id)=(m.company_id,m.unit_id,m.product_id)
  join erp_private.stock_lots l on (l.company_id,l.unit_id,l.product_id,l.id)=(m.company_id,m.unit_id,m.product_id,m.lot_id)
  where (m.company_id,m.unit_id)=(company,p_unit) and m.kind='stock.out'
    and (m.id=movement_id or m.receipt_number=receipt_no)
 );
end $$;
revoke all on function erp_private.stock_movement_receipt(uuid,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.stock_movement_receipt(uuid,text) to authenticated;
create function public.erp_stock_movement_receipt_v1(p_unit_id uuid,p_reference text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select erp_private.stock_movement_receipt(p_unit_id,p_reference)
$$;
revoke all on function public.erp_stock_movement_receipt_v1(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_stock_movement_receipt_v1(uuid,text) to authenticated;
commit;
