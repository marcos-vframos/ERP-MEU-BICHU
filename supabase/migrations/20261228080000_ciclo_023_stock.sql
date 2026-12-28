-- CICLO 023 — estoque físico real por unidade, alimentado por recebimentos de compras.
-- purchase_stock permanece o acumulado histórico de entradas da Fase 4 e NÃO é o saldo físico.
-- Nenhum pagamento, baixa de PDV, baixa de prontuário ou disparo de campanha é presumido.
begin;

insert into erp_private.role_permissions(role,module,action)
select role,'stock','read' from unnest(array['owner','admin','manager','stockkeeper','buyer']) role;
insert into erp_private.role_permissions(role,module,action)
select role,'stock',action from unnest(array['owner','admin','manager','stockkeeper']) role
cross join unnest(array['stock.in','stock.out','lot.assign']) action;

-- Impede corrida entre o histórico inicial e os recebimentos posteriores à migração.
lock table erp_private.purchase_receipt_items in share row exclusive mode;
-- FK composta impede ligar um lote a recebimento de outra companhia/unidade.
alter table erp_private.purchase_receipt_items add constraint purchase_receipt_items_scope_id unique(company_id,unit_id,id);

create table erp_private.stock_lots (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null, product_id uuid not null,
 lot_code text check(lot_code is null or length(btrim(lot_code)) between 1 and 120),
 expires_on date check(expires_on is null or isfinite(expires_on)),
 quantity numeric(22,3) not null check(quantity between 0 and 1000000000000),
 source_receipt_item_id uuid, parent_lot_id uuid,
 actor_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 check(expires_on is null or lot_code is not null),
 check(parent_lot_id is null or parent_lot_id<>id),
 unique(company_id,unit_id,product_id,id),
 foreign key(company_id,unit_id,product_id) references erp_private.purchase_products(company_id,unit_id,id),
 foreign key(company_id,unit_id,source_receipt_item_id) references erp_private.purchase_receipt_items(company_id,unit_id,id),
 foreign key(company_id,unit_id,product_id,parent_lot_id) references erp_private.stock_lots(company_id,unit_id,product_id,id)
);
-- Apenas um lote inicial por linha de recebimento. Atribuições posteriores preservam a origem.
create unique index stock_lots_receipt_once_idx on erp_private.stock_lots(source_receipt_item_id)
 where source_receipt_item_id is not null and parent_lot_id is null;
create index stock_lots_receipt_scope_idx on erp_private.stock_lots(company_id,unit_id,source_receipt_item_id)
 where source_receipt_item_id is not null;
create index stock_lots_expiry_idx on erp_private.stock_lots(company_id,unit_id,expires_on,product_id)
 where quantity>0 and expires_on is not null;
create index stock_lots_parent_idx on erp_private.stock_lots(company_id,unit_id,product_id,parent_lot_id) where parent_lot_id is not null;
create table erp_private.stock_movements (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 product_id uuid not null, lot_id uuid not null,
 kind text not null check(kind in ('purchase.receipt','stock.in','stock.out','lot.assign.out','lot.assign.in')),
 quantity numeric(22,3) not null check(quantity<>0 and abs(quantity)<=1000000000000),
 reason text not null check(length(btrim(reason)) between 1 and 500),
 purpose text check(purpose in ('consumption','sale','loss','damage','expired','adjustment')),
 actor_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 check((kind in ('purchase.receipt','stock.in','lot.assign.in') and quantity>0) or
       (kind in ('stock.out','lot.assign.out') and quantity<0)),
 check((kind='stock.out')=(purpose is not null)),
 foreign key(company_id,unit_id,product_id,lot_id) references erp_private.stock_lots(company_id,unit_id,product_id,id)
);
create index stock_movements_scope_idx on erp_private.stock_movements(company_id,unit_id,created_at desc,id);
create index stock_movements_lot_idx on erp_private.stock_movements(company_id,unit_id,product_id,lot_id);
create table erp_private.stock_commands (
 company_id uuid not null, unit_id uuid not null, command_key text not null,
 actor_id uuid not null, kind text not null, result_id uuid not null, payload_hash bytea not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(company_id,unit_id,command_key),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
do $$ declare t text; begin
 foreach t in array array['stock_lots','stock_movements','stock_commands'] loop
  execute format('alter table erp_private.%I enable row level security',t);
  execute format('revoke all on erp_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select on erp_private.stock_commands to service_role;

-- Origem histórica autoritativa: cada linha recebida (não o saldo acumulado purchase_stock).
-- Validade e lote não eram registrados: jamais presumir data fictícia ou oferta.
with seeded as (
 insert into erp_private.stock_lots(company_id,unit_id,product_id,quantity,source_receipt_item_id,actor_id,created_at)
 select r.company_id,r.unit_id,i.product_id,r.quantity,r.id,h.actor_id,h.created_at
 from erp_private.purchase_receipt_items r
 join erp_private.purchase_order_items i on (i.company_id,i.unit_id,i.order_id,i.id)=(r.company_id,r.unit_id,r.order_id,r.item_id)
 join erp_private.purchase_receipts h on (h.company_id,h.unit_id,h.order_id,h.id)=(r.company_id,r.unit_id,r.order_id,r.receipt_id)
 returning id,company_id,unit_id,product_id,quantity,actor_id,created_at
)
insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id,created_at)
select company_id,unit_id,product_id,id,'purchase.receipt',quantity,'Recebimento de compras',actor_id,created_at from seeded;

-- O recebimento existente já usa esta trava por unidade. A mesma chave é usada
-- pelas movimentações físicas, para que vendas/ajustes concorrentes não criem saldo negativo.
-- A entrada física e a obrigação financeira de compras são atômicas na transação original.
create function erp_private.stock_from_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
declare product uuid; actor uuid; received_at timestamptz; new_lot uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||new.unit_id::text,0));
 select i.product_id,h.actor_id,h.created_at into strict product,actor,received_at
 from erp_private.purchase_order_items i
 join erp_private.purchase_receipts h on (h.company_id,h.unit_id,h.order_id,h.id)=(new.company_id,new.unit_id,new.order_id,new.receipt_id)
 where (i.company_id,i.unit_id,i.order_id,i.id)=(new.company_id,new.unit_id,new.order_id,new.item_id);
 if coalesce((select sum(l.quantity) from erp_private.stock_lots l where (l.company_id,l.unit_id,l.product_id)=(new.company_id,new.unit_id,product)),0)+new.quantity>1000000000000 then
  raise exception using errcode='22023',message='Saldo físico acima do limite permitido';
 end if;
 insert into erp_private.stock_lots(company_id,unit_id,product_id,quantity,source_receipt_item_id,actor_id,created_at)
 values(new.company_id,new.unit_id,product,new.quantity,new.id,actor,received_at) returning id into new_lot;
 insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id,created_at)
 values(new.company_id,new.unit_id,product,new_lot,'purchase.receipt',new.quantity,'Recebimento de compras',actor,received_at);
 return new;
end $$;
revoke all on function erp_private.stock_from_receipt() from public,anon,authenticated,service_role;
create trigger stock_after_purchase_receipt after insert on erp_private.purchase_receipt_items
 for each row execute function erp_private.stock_from_receipt();

create function erp_private.stock_date(p jsonb,k text) returns date
language plpgsql immutable set search_path='' as $$
declare d date;
begin
 if jsonb_typeof(p->k) is distinct from 'string' or (p->>k)!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  raise exception using errcode='22023',message='Data de validade inválida';
 end if;
 begin d:=(p->>k)::date;
 exception when invalid_datetime_format or datetime_field_overflow then
  raise exception using errcode='22023',message='Data de validade inválida';
 end;
 if not isfinite(d) then raise exception using errcode='22023',message='Data de validade inválida'; end if;
 return d;
end $$;

create function erp_private.stock_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; z text; today date; command_key_v text; previous erp_private.stock_commands;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'stock','read') then
  raise exception using errcode='42501',message='Sem acesso ao estoque nesta unidade';
 end if;
 if p_action='command.status' then
  perform erp_private.purchase_keys(p_payload,array['key'],'{}');
  command_key_v:=erp_private.purchase_text(p_payload,'key',128);
  if command_key_v<>(p_payload->>'key') or command_key_v!~'^[A-Za-z0-9_.:-]{1,128}$' then
   raise exception using errcode='22023',message='Chave de comando inválida';
  end if;
  select * into previous from erp_private.stock_commands x where
   (x.company_id,x.unit_id,x.command_key,x.actor_id)=(c,p_unit,command_key_v,auth.uid());
  if not found then return jsonb_build_object('found',false); end if;
  return jsonb_build_object('found',true,'id',previous.result_id,'kind',previous.kind);
 end if;
 if p_action is distinct from 'workspace' or p_payload is distinct from '{}'::jsonb then
  raise exception using errcode='22023',message='Consulta de estoque inválida';
 end if;
 today:=(statement_timestamp() at time zone z)::date;
 return jsonb_build_object(
  'canWrite',erp_private.can_action(c,p_unit,'stock','stock.in'), 'asOf',today,
  'products',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'sku',p.sku,'unit',p.unit,'minQuantity',p.min_quantity,
   'referenceCost',p.reference_cost,'quantity',coalesce(s.total,0),'unknownQuantity',coalesce(s.unknown,0),'expiredQuantity',coalesce(s.expired,0))
   order by p.name,p.id),'[]'::jsonb) from erp_private.purchase_products p
   left join (select product_id,sum(quantity) total,sum(quantity) filter(where expires_on is null) unknown,
    sum(quantity) filter(where expires_on<=today) expired from erp_private.stock_lots where (company_id,unit_id)=(c,p_unit) group by product_id) s on s.product_id=p.id
   where (p.company_id,p.unit_id)=(c,p_unit)),
  'lots',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'productId',l.product_id,'lotCode',l.lot_code,'expiresOn',l.expires_on,
   'quantity',l.quantity,'discountPercent',case when l.quantity>0 then coalesce(erp_private.crm_expiry_discount(l.expires_on,today),0) else 0 end,
   'sourceReceiptItemId',l.source_receipt_item_id,'createdAt',l.created_at)
   order by l.expires_on nulls last,l.created_at desc,l.id),'[]'::jsonb) from erp_private.stock_lots l where (l.company_id,l.unit_id)=(c,p_unit)),
  'movements',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'productId',m.product_id,'lotId',m.lot_id,'kind',m.kind,
   'quantity',m.quantity,'reason',m.reason,'purpose',m.purpose,'createdAt',m.created_at) order by m.created_at desc,m.id),'[]'::jsonb)
   from (select * from erp_private.stock_movements where (company_id,unit_id)=(c,p_unit) order by created_at desc,id limit 200) m),
  'movementsTruncated',exists(select 1 from erp_private.stock_movements where (company_id,unit_id)=(c,p_unit) order by created_at desc,id offset 200 limit 1));
end $$;

create function erp_private.stock_command(p_unit uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c uuid; z text; actor uuid:=auth.uid(); today date; fingerprint bytea; previous erp_private.stock_commands;
 lot erp_private.stock_lots; product uuid; target uuid; quantity_v numeric; lot_code_v text; expiry date; reason_v text; purpose_v text;
begin
 if p_action is null or p_action not in ('stock.in','stock.out','lot.assign') then
  raise exception using errcode='22023',message='Operação de estoque inválida';
 end if;
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'stock',p_action) then
  raise exception using errcode='42501',message='Sem permissão para esta operação de estoque';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16384 or
    p_idempotency_key is null or p_idempotency_key!~'^[A-Za-z0-9_.:-]{1,128}$' then
  raise exception using errcode='22023',message='Comando de estoque inválido';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_action,p_payload)::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||p_unit::text,0));
 if not erp_private.can_action(c,p_unit,'stock',p_action) then
  raise exception using errcode='42501',message='Permissão de estoque revogada';
 end if;
 select * into previous from erp_private.stock_commands where (company_id,unit_id,command_key)=(c,p_unit,p_idempotency_key);
 if found then
  if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
   raise exception using errcode='23505',message='Chave de comando já utilizada';
  end if;
  return jsonb_build_object('id',previous.result_id,'kind',previous.kind);
 end if;
 today:=(clock_timestamp() at time zone z)::date;
 if p_action='stock.in' then
  perform erp_private.purchase_keys(p_payload,array['productId','quantity','reason'],array['lotCode','expiresOn']);
 elsif p_action='stock.out' then
  perform erp_private.purchase_keys(p_payload,array['lotId','quantity','reason','purpose'],'{}');
 else
  perform erp_private.purchase_keys(p_payload,array['lotId','quantity','lotCode','expiresOn','reason'],'{}');
 end if;
 quantity_v:=erp_private.purchase_number(p_payload,'quantity',3);
 reason_v:=erp_private.purchase_text(p_payload,'reason',500);
 if p_payload ? 'lotCode' then lot_code_v:=erp_private.purchase_text(p_payload,'lotCode',120); end if;
 if p_payload ? 'expiresOn' then
  expiry:=erp_private.stock_date(p_payload,'expiresOn');
  if lot_code_v is null then raise exception using errcode='22023',message='Informe o lote para registrar validade'; end if;
 end if;
 if p_action='stock.in' then
  product:=erp_private.purchase_uuid(p_payload,'productId');
  if not exists(select 1 from erp_private.purchase_products x where (x.company_id,x.unit_id,x.id)=(c,p_unit,product)) then
   raise exception using errcode='42501',message='Produto indisponível nesta unidade';
  end if;
  if coalesce((select sum(l.quantity) from erp_private.stock_lots l where (l.company_id,l.unit_id,l.product_id)=(c,p_unit,product)),0)+quantity_v>1000000000000 then
   raise exception using errcode='22023',message='Saldo físico acima do limite permitido';
  end if;
  insert into erp_private.stock_lots(company_id,unit_id,product_id,lot_code,expires_on,quantity,actor_id)
  values(c,p_unit,product,lot_code_v,expiry,quantity_v,actor) returning id into target;
  insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id)
  values(c,p_unit,product,target,'stock.in',quantity_v,reason_v,actor);
 else
  select * into lot from erp_private.stock_lots x where (x.company_id,x.unit_id,x.id)=(c,p_unit,erp_private.purchase_uuid(p_payload,'lotId')) for update;
  if not found then raise exception using errcode='42501',message='Lote indisponível nesta unidade'; end if;
  if lot.quantity<quantity_v then raise exception using errcode='22023',message='Quantidade excede o saldo físico do lote'; end if;
  if p_action='stock.out' then
   purpose_v:=erp_private.purchase_text(p_payload,'purpose',30);
   if purpose_v not in ('consumption','sale','loss','damage','expired','adjustment') then
    raise exception using errcode='22023',message='Finalidade de saída inválida';
   end if;
   if lot.expires_on<=today and purpose_v in ('sale','consumption') then
    raise exception using errcode='22023',message='Lote vencido ou vence hoje: venda/consumo não permitido';
   end if;
   update erp_private.stock_lots set quantity=quantity-quantity_v where id=lot.id;
   insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,purpose,actor_id)
   values(c,p_unit,lot.product_id,lot.id,'stock.out',-quantity_v,reason_v,purpose_v,actor) returning id into target;
  else
   if lot.expires_on is not null then raise exception using errcode='22023',message='Atribuição disponível apenas para lote sem validade informada'; end if;
   update erp_private.stock_lots set quantity=quantity-quantity_v where id=lot.id;
   insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id)
   values(c,p_unit,lot.product_id,lot.id,'lot.assign.out',-quantity_v,reason_v,actor);
   insert into erp_private.stock_lots(company_id,unit_id,product_id,lot_code,expires_on,quantity,source_receipt_item_id,parent_lot_id,actor_id)
   values(c,p_unit,lot.product_id,lot_code_v,expiry,quantity_v,lot.source_receipt_item_id,lot.id,actor) returning id into target;
   insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id)
   values(c,p_unit,lot.product_id,target,'lot.assign.in',quantity_v,reason_v,actor);
  end if;
 end if;
 insert into erp_private.stock_commands(company_id,unit_id,command_key,actor_id,kind,result_id,payload_hash)
 values(c,p_unit,p_idempotency_key,actor,p_action,target,fingerprint);
 return jsonb_build_object('id',target,'kind',p_action);
end $$;

revoke all on function erp_private.stock_date(jsonb,text),erp_private.stock_query(uuid,text,jsonb),erp_private.stock_command(uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.stock_query(uuid,text,jsonb),erp_private.stock_command(uuid,text,jsonb,text) to authenticated;
create function public.erp_stock_query_v1(p_unit_id uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$select erp_private.stock_query(p_unit_id,p_action,p_payload)$$;
create function public.erp_stock_command_v1(p_unit_id uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language sql volatile security invoker set search_path='' as $$select erp_private.stock_command(p_unit_id,p_action,p_payload,p_idempotency_key)$$;
revoke all on function public.erp_stock_query_v1(uuid,text,jsonb),public.erp_stock_command_v1(uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_stock_query_v1(uuid,text,jsonb),public.erp_stock_command_v1(uuid,text,jsonb,text) to authenticated;

-- Compras continua mostrando obrigações e ABC históricos, mas reposição utiliza
-- o saldo físico (não purchase_stock). Contrato ampliado sem retirar campos existentes.
create or replace function erp_private.purchase_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; z text; today date; can_read_payables boolean; command_key_v text; previous erp_private.purchase_commands;
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if c is null or not erp_private.can_action(c,p_unit,'purchase','read') then
   raise exception using errcode='42501',message='Sem acesso a compras nesta unidade';
 end if;
 -- A consulta de reconciliação não altera estado e não confirma chave de outro ator.
 -- found=false é somente ausência de confirmação visível neste snapshot, não prova de
 -- falha da operação em andamento nem autorização para substituição da chave.
 if p_action='command.status' then
   perform erp_private.purchase_keys(p_payload,array['key'],'{}');
   command_key_v:=erp_private.purchase_text(p_payload,'key',128);
   if command_key_v<>(p_payload->>'key') or command_key_v!~'^[A-Za-z0-9_.:-]{1,128}$' then
     raise exception using errcode='22023',message='Chave de comando inválida';
   end if;
   select * into previous from erp_private.purchase_commands x
   where x.company_id=c and x.unit_id=p_unit and x.command_key=command_key_v and x.actor_id=auth.uid();
   if not found then return jsonb_build_object('found',false); end if;
   return jsonb_build_object('found',true,'id',previous.result_id,'kind',previous.kind);
 end if;
 if p_action is distinct from 'workspace' or p_payload is distinct from '{}'::jsonb then
   raise exception using errcode='22023',message='Consulta de compras inválida';
 end if;
 today:=(statement_timestamp() at time zone z)::date;
 can_read_payables:=erp_private.can_action(c,p_unit,'purchase','read_payables');
 return jsonb_build_object(
 'canReadPayables',can_read_payables,
 'suppliers',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'document',s.document,'phone',s.phone,'email',s.email)
  order by s.name,s.id),'[]'::jsonb) from erp_private.purchase_suppliers s where s.company_id=c and s.unit_id=p_unit),
 'products',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'sku',p.sku,'unit',p.unit,'minQuantity',p.min_quantity,'referenceCost',p.reference_cost)
  order by p.name,p.id),'[]'::jsonb) from erp_private.purchase_products p where p.company_id=c and p.unit_id=p_unit),
 'quotes',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'supplierId',q.supplier_id,'productId',q.product_id,'quantity',q.quantity,'unitCost',q.unit_cost,'createdAt',q.created_at)
  order by q.created_at desc,q.id),'[]'::jsonb) from erp_private.purchase_quotes q where q.company_id=c and q.unit_id=p_unit),
 'orders',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'supplierId',o.supplier_id,'status',o.status,'createdAt',o.created_at,'notes',o.notes,
  'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'productId',i.product_id,'quantity',i.quantity,'unitCost',i.unit_cost,'receivedQuantity',i.received_quantity)
  order by i.id),'[]'::jsonb) from erp_private.purchase_order_items i where (i.company_id,i.unit_id,i.order_id)=(c,p_unit,o.id)))
  order by o.created_at desc,o.id),'[]'::jsonb) from erp_private.purchase_orders o where o.company_id=c and o.unit_id=p_unit),
 'stockBasis','physical',
 'stock',(select coalesce(jsonb_agg(jsonb_build_object('productId',p.id,'quantity',coalesce(s.total,0),
  'unknownQuantity',coalesce(s.unknown,0),'expiredQuantity',coalesce(s.expired,0)) order by p.id),'[]'::jsonb)
  from erp_private.purchase_products p left join (select product_id,sum(quantity) total,
   sum(quantity) filter(where expires_on is null) unknown,sum(quantity) filter(where expires_on<=today) expired
   from erp_private.stock_lots where (company_id,unit_id)=(c,p_unit) group by product_id) s on s.product_id=p.id
  where p.company_id=c and p.unit_id=p_unit),
 'payables',case when can_read_payables then (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'orderId',p.order_id,'amount',p.amount,'createdAt',p.created_at,'dueDate',p.due_date)
  order by p.created_at desc,p.id),'[]'::jsonb) from erp_private.purchase_payables p where p.company_id=c and p.unit_id=p_unit) else '[]'::jsonb end,
 -- ABC fundamentada no valor efetivamente recebido, não consumo/venda.
 'abc',(select coalesce(jsonb_agg(jsonb_build_object('productId',a.product_id,'value',a.total) order by a.total desc,a.product_id),'[]'::jsonb)
  from (select i.product_id,sum(r.amount) as total from erp_private.purchase_receipt_items r
    join erp_private.purchase_order_items i on (i.company_id,i.unit_id,i.order_id,i.id)=(r.company_id,r.unit_id,r.order_id,r.item_id)
    where r.company_id=c and r.unit_id=p_unit group by i.product_id) a));
end $$;

revoke all on function erp_private.purchase_query(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function erp_private.purchase_query(uuid,text,jsonb) to authenticated;
commit;
