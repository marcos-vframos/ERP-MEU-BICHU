begin;
create table erp_private.stock_branch_transfers (
  number bigint generated always as identity primary key,
  company_id uuid not null,
  source_unit uuid not null,
  destination_unit uuid not null,
  command_id uuid not null,
  actor_id uuid not null,
  input jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique(company_id,source_unit,command_id),
  foreign key(company_id,source_unit) references public.erp_units(company_id,id),
  foreign key(company_id,destination_unit) references public.erp_units(company_id,id)
);
alter table erp_private.stock_branch_transfers enable row level security;
revoke all on erp_private.stock_branch_transfers from public,anon,authenticated,service_role;

create function erp_private.reject_transfer_in_exchange_batch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from erp_private.stock_branch_transfers t
    where t.result->>'sourceMovement'=new.movement_id::text) then
    raise exception using errcode='22023',message='Transferência não pode ser estornada por lote de troca';
  end if;
  return new;
end $$;
revoke all on function erp_private.reject_transfer_in_exchange_batch() from public,anon,authenticated,service_role;
create trigger stock_exchange_excludes_transfer
  before insert on erp_private.stock_exchange_batch_lines for each row
  execute function erp_private.reject_transfer_in_exchange_batch();

create function erp_private.stock_transfer(p_source uuid,p_action text,p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  company uuid;
  destination uuid;
  source_name text;
  destination_name text;
  destination_tz text;
  command_id_v uuid;
  selected erp_private.stock_branch_transfers;
  source_lot record;
  target_product record;
  amount numeric;
  reason_v text;
  data_in jsonb;
  out_move uuid;
  new_lot uuid;
begin
  if p_action is null or p_action not in ('record','list') or jsonb_typeof(p_data) is distinct from 'object'
    or octet_length(p_data::text)>8000 then raise exception using errcode='22023',message='Operação inválida'; end if;
  select company_id,name into company,source_name from public.erp_units where id=p_source and active;
  if company is null or actor is null or not erp_private.can_action(company,p_source,'stock','read') then
    raise exception using errcode='42501',message='Sem acesso ao estoque da unidade';
  end if;
  if p_action='list' then
    return (select coalesce(jsonb_agg(x.result order by x.created_at desc,x.number desc),'[]'::jsonb)
      from (select t.result,t.created_at,t.number from erp_private.stock_branch_transfers t
      where t.company_id=company and p_source in (t.source_unit,t.destination_unit)
      order by t.created_at desc,t.number desc limit 50) x);
  end if;

  perform erp_private.purchase_keys(p_data,array['commandId','destinationUnitId','lotId','quantity','reason'],'{}');
  command_id_v:=erp_private.purchase_uuid(p_data,'commandId');
  destination:=erp_private.purchase_uuid(p_data,'destinationUnitId');
  amount:=erp_private.purchase_number(p_data,'quantity',3);
  reason_v:=erp_private.purchase_text(p_data,'reason',250);
  select name,timezone_name into destination_name,destination_tz from public.erp_units
    where id=destination and company_id=company and active;
  if destination=p_source or destination_name is null
    or not erp_private.can_action(company,p_source,'stock','stock.out')
    or not erp_private.can_action(company,destination,'stock','stock.in') then
    raise exception using errcode='42501',message='A transferência exige acesso às duas filiais da empresa';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||least(p_source,destination)::text,0));
  perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||greatest(p_source,destination)::text,0));
  if not erp_private.can_action(company,p_source,'stock','stock.out')
    or not erp_private.can_action(company,destination,'stock','stock.in') then
    raise exception using errcode='42501',message='Permissão de estoque revogada';
  end if;

  select * into selected from erp_private.stock_branch_transfers where (company_id,source_unit,command_id)=(company,p_source,command_id_v);
  if found then
    if selected.input<>p_data or selected.actor_id<>actor then raise exception using errcode='23505',message='Comando de transferência já utilizado'; end if;
    return selected.result;
  end if;
  select l.id,l.lot_code,l.expires_on,p.sku,p.name,p.unit into source_lot
    from erp_private.stock_lots l join erp_private.purchase_products p on (p.company_id,p.unit_id,p.id)=(l.company_id,l.unit_id,l.product_id)
    where (l.company_id,l.unit_id,l.id)=(company,p_source,erp_private.purchase_uuid(p_data,'lotId'));
  if not found then raise exception using errcode='22023',message='Lote de origem indisponível'; end if;
  if source_lot.expires_on<=(now() at time zone destination_tz)::date then
    raise exception using errcode='22023',message='Validade do lote impede a transferência';
  end if;
  select p.id,p.unit into target_product from erp_private.purchase_products p
    where (p.company_id,p.unit_id)=(company,destination) and lower(p.sku)=lower(source_lot.sku);
  if not found or target_product.unit<>source_lot.unit then
    raise exception using errcode='22023',message='Cadastre o mesmo SKU e unidade de medida no destino';
  end if;
  insert into erp_private.stock_branch_transfers(company_id,source_unit,destination_unit,command_id,actor_id,input,result)
    values(company,p_source,destination,command_id_v,actor,p_data,'{}') returning * into selected;
  out_move:=(erp_private.stock_command(p_source,'stock.out',
    jsonb_build_object('lotId',source_lot.id,'quantity',amount,'purpose','adjustment','reason','Transferência nº '||selected.number||' · '||reason_v),
    'transfer:'||p_source||':'||command_id_v||':out')->>'id')::uuid;
  data_in:=jsonb_build_object('productId',target_product.id,'quantity',amount,'reason','Transferência nº '||selected.number||' · '||reason_v);
  if source_lot.lot_code is not null then data_in:=data_in||jsonb_build_object('lotCode',source_lot.lot_code); end if;
  if source_lot.expires_on is not null then data_in:=data_in||jsonb_build_object('expiresOn',source_lot.expires_on); end if;
  new_lot:=(erp_private.stock_command(destination,'stock.in',data_in,
    'transfer:'||p_source||':'||command_id_v||':in')->>'id')::uuid;
  update erp_private.stock_branch_transfers t set result=jsonb_build_object(
    'number',selected.number::text,'createdAt',selected.created_at,'source',source_name,'destination',destination_name,
    'name',source_lot.name,'sku',source_lot.sku,'unit',source_lot.unit,'quantity',amount,'reason',reason_v,
    'sourceMovement',out_move,'destinationLot',new_lot,'lotCode',source_lot.lot_code,'expiresOn',source_lot.expires_on
  ) where t.number=selected.number returning * into selected;
  return selected.result;
end $$;
revoke all on function erp_private.stock_transfer(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function erp_private.stock_transfer(uuid,text,jsonb) to authenticated;
create function public.erp_stock_transfer_v1(p_unit_id uuid,p_action text,p_payload jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
  select erp_private.stock_transfer(p_unit_id,p_action,p_payload)
$$;
revoke all on function public.erp_stock_transfer_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.erp_stock_transfer_v1(uuid,text,jsonb) to authenticated;
commit;
