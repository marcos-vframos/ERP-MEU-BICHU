begin;
create table erp_private.stock_transformations(
  number bigint generated always as identity primary key,
  company_id uuid not null,
  unit_id uuid not null,
  command_id uuid not null,
  actor_id uuid not null,
  input jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique(company_id,unit_id,command_id),
  foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
alter table erp_private.stock_transformations enable row level security;
revoke all on erp_private.stock_transformations from public,anon,authenticated,service_role;

create function erp_private.stock_transformation(p_unit uuid,p_action text,p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare company uuid; tz text; actor uuid:=auth.uid(); cmd uuid; selected erp_private.stock_transformations;
  origin record; target record; input_qty numeric; output_qty numeric; reason_v text;
  entry jsonb; input_move uuid; output_lot uuid;
begin
  if p_action is null or p_action not in ('list','record') or jsonb_typeof(p_data) is distinct from 'object'
    or octet_length(p_data::text)>8000 then
    raise exception using errcode='22023',message='Comando de transformação inválido';
  end if;
  select company_id,timezone_name into company,tz from public.erp_units where id=p_unit and active;
  if company is null or actor is null or not erp_private.can_action(company,p_unit,'stock','read') then
    raise exception using errcode='42501',message='Sem acesso ao estoque';
  end if;
  if p_action='list' then
    return (select coalesce(jsonb_agg(v.result order by v.created_at desc,v.number desc),'[]'::jsonb)
      from (select t.result,t.created_at,t.number from erp_private.stock_transformations t
        where (t.company_id,t.unit_id)=(company,p_unit) order by t.created_at desc,t.number desc limit 50) v);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||p_unit::text,0));
  if not erp_private.can_action(company,p_unit,'stock','stock.out')
     or not erp_private.can_action(company,p_unit,'stock','stock.in') then
    raise exception using errcode='42501',message='Sem permissão para transformação';
  end if;
  perform erp_private.purchase_keys(p_data,array['commandId','lotId','targetProductId','inputQuantity','outputQuantity','reason'],'{}');
  cmd:=erp_private.purchase_uuid(p_data,'commandId');
  select * into selected from erp_private.stock_transformations t where (t.company_id,t.unit_id,t.command_id)=(company,p_unit,cmd);
  if found then
    if selected.input<>p_data or selected.actor_id<>actor then raise exception using errcode='23505',message='Comando já utilizado';end if;
    return selected.result;
  end if;
  input_qty:=erp_private.purchase_number(p_data,'inputQuantity',3);
  output_qty:=erp_private.purchase_number(p_data,'outputQuantity',3);
  reason_v:=erp_private.purchase_text(p_data,'reason',250);
  select l.id,l.expires_on,p.id product_id,p.name,p.unit into origin
    from erp_private.stock_lots l join erp_private.purchase_products p on (p.company_id,p.unit_id,p.id)=(l.company_id,l.unit_id,l.product_id)
    where (l.company_id,l.unit_id,l.id)=(company,p_unit,erp_private.purchase_uuid(p_data,'lotId'));
  if not found or origin.expires_on<=(now() at time zone tz)::date then
    raise exception using errcode='22023',message='Lote disponível e não vencido é obrigatório';
  end if;
  select p.id,p.name,p.unit into target from erp_private.purchase_products p
    where (p.company_id,p.unit_id,p.id)=(company,p_unit,erp_private.purchase_uuid(p_data,'targetProductId'));
  if not found or target.id=origin.product_id then
    raise exception using errcode='22023',message='Selecione outro produto cadastrado na filial';
  end if;
  if origin.unit=target.unit and output_qty>input_qty then
    raise exception using errcode='22023',message='Na mesma unidade de medida, o rendimento não pode exceder a entrada';
  end if;
  insert into erp_private.stock_transformations(company_id,unit_id,command_id,actor_id,input,result)
    values(company,p_unit,cmd,actor,p_data,'{}') returning * into selected;
  input_move:=(erp_private.stock_command(p_unit,'stock.out',
    jsonb_build_object('lotId',origin.id,'quantity',input_qty,'purpose','consumption',
    'reason','Transformação nº '||selected.number||' · '||reason_v),'transform:'||cmd||':out')->>'id')::uuid;
  entry:=jsonb_build_object('productId',target.id,'quantity',output_qty,'lotCode','TRANSF-'||selected.number,
    'reason','Transformação nº '||selected.number||' · '||reason_v);
  if origin.expires_on is not null then entry:=entry||jsonb_build_object('expiresOn',origin.expires_on);end if;
  output_lot:=(erp_private.stock_command(p_unit,'stock.in',entry,'transform:'||cmd||':in')->>'id')::uuid;
  update erp_private.stock_transformations t set result=jsonb_build_object(
    'number',selected.number::text,'createdAt',selected.created_at,'source',origin.name,'target',target.name,
    'inputQuantity',input_qty,'inputUnit',origin.unit,'outputQuantity',output_qty,'outputUnit',target.unit,
    'reason',reason_v,'inputMovement',input_move,'outputLot',output_lot,'lotCode','TRANSF-'||selected.number,'expiresOn',origin.expires_on
  ) where t.number=selected.number returning * into selected;
  return selected.result;
end $$;
revoke all on function erp_private.stock_transformation(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function erp_private.stock_transformation(uuid,text,jsonb) to authenticated;
create function public.erp_stock_transformation_v1(p_unit_id uuid,p_action text,p_payload jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select erp_private.stock_transformation(p_unit_id,p_action,p_payload)
$$;
revoke all on function public.erp_stock_transformation_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.erp_stock_transformation_v1(uuid,text,jsonb) to authenticated;
commit;
