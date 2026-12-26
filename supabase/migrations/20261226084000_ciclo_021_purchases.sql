-- Ciclo 021: compras persistentes. Catálogo, fornecedores, cotações, pedidos,
-- recebimentos, estoque de entradas e obrigações de compras por unidade.
-- Sem alterar os registros demo, nem alegar integração com o PDV/financeiro legado.
begin;

insert into erp_private.role_permissions(role,module,action)
select role,'purchase','read' from unnest(array['owner','admin','manager','buyer','stockkeeper','finance']) role
union all select role,'purchase',action from unnest(array['owner','admin','manager','buyer']) role
cross join unnest(array['supplier.create','product.create','quote.create','order.create']) action
union all select role,'purchase',action from unnest(array['owner','admin','manager']) role
cross join unnest(array['order.approve','order.cancel']) action
union all select role,'purchase','order.receive' from unnest(array['owner','admin','manager','stockkeeper']) role
union all select role,'purchase','read_payables' from unnest(array['owner','admin','manager','finance']) role;

create table erp_private.purchase_suppliers (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 name text not null check(length(btrim(name)) between 1 and 200),
 document text not null default '' check(length(document)<=32),
 phone text not null default '' check(length(phone)<=40),
 email text not null default '' check(length(email)<=254),
 created_at timestamptz not null default now(), actor_id uuid not null,
 unique(company_id,unit_id,id),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create index purchase_suppliers_scope_idx on erp_private.purchase_suppliers(company_id,unit_id,name,id);
create unique index purchase_suppliers_document_unique on erp_private.purchase_suppliers(company_id,unit_id,lower(document)) where document<>'';
create table erp_private.purchase_products (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 name text not null check(length(btrim(name)) between 1 and 200),
 sku text not null check(length(btrim(sku)) between 1 and 80),
 unit text not null check(length(btrim(unit)) between 1 and 40),
 min_quantity numeric(15,3) not null check(min_quantity>=0 and min_quantity<=100000000),
 reference_cost numeric(14,2) not null check(reference_cost>=0 and reference_cost<=100000000),
 created_at timestamptz not null default now(), actor_id uuid not null,
 unique(company_id,unit_id,id),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create unique index purchase_products_sku_unique on erp_private.purchase_products(company_id,unit_id,lower(sku));
create table erp_private.purchase_quotes (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 supplier_id uuid not null, product_id uuid not null,
 quantity numeric(15,3) not null check(quantity>0 and quantity<=100000000),
 unit_cost numeric(14,2) not null check(unit_cost>=0 and unit_cost<=100000000),
 created_at timestamptz not null default now(), actor_id uuid not null,
 foreign key(company_id,unit_id,supplier_id) references erp_private.purchase_suppliers(company_id,unit_id,id),
 foreign key(company_id,unit_id,product_id) references erp_private.purchase_products(company_id,unit_id,id)
);
create index purchase_quotes_scope_idx on erp_private.purchase_quotes(company_id,unit_id,product_id,created_at desc,id);
create table erp_private.purchase_orders (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 supplier_id uuid not null,
 status text not null default 'draft' check(status in ('draft','approved','partially_received','received','cancelled')),
 notes text not null default '' check(length(notes)<=2000),
 created_at timestamptz not null default now(), created_by uuid not null,
 approved_at timestamptz, approved_by uuid, cancelled_at timestamptz,cancelled_by uuid,
 check((approved_at is null)=(approved_by is null)),
 check((cancelled_at is null)=(cancelled_by is null)),
 check(status not in ('approved','partially_received','received') or approved_at is not null),
 check((status='cancelled')=(cancelled_at is not null)),
 unique(company_id,unit_id,id),
 foreign key(company_id,unit_id,supplier_id) references erp_private.purchase_suppliers(company_id,unit_id,id)
);
create index purchase_orders_scope_idx on erp_private.purchase_orders(company_id,unit_id,created_at desc,id);
create table erp_private.purchase_order_items (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, unit_id uuid not null,
 order_id uuid not null, product_id uuid not null,
 quantity numeric(15,3) not null check(quantity>0 and quantity<=100000000),
 unit_cost numeric(14,2) not null check(unit_cost>=0 and unit_cost<=100000000),
 received_quantity numeric(15,3) not null default 0 check(received_quantity>=0 and received_quantity<=quantity),
 unique(company_id,unit_id,order_id,id),unique(company_id,unit_id,order_id,product_id),
 foreign key(company_id,unit_id,order_id) references erp_private.purchase_orders(company_id,unit_id,id),
 foreign key(company_id,unit_id,product_id) references erp_private.purchase_products(company_id,unit_id,id)
);
create table erp_private.purchase_stock (
 company_id uuid not null, unit_id uuid not null, product_id uuid not null,
 quantity numeric(22,3) not null check(quantity between 0 and 1000000000000),
 primary key(company_id,unit_id,product_id),
 foreign key(company_id,unit_id,product_id) references erp_private.purchase_products(company_id,unit_id,id)
);
create table erp_private.purchase_receipts (
 id uuid primary key default gen_random_uuid(), company_id uuid not null,unit_id uuid not null,order_id uuid not null,
 due_date date not null check(isfinite(due_date)), created_at timestamptz not null default now(), actor_id uuid not null,
 unique(company_id,unit_id,order_id,id),
 foreign key(company_id,unit_id,order_id) references erp_private.purchase_orders(company_id,unit_id,id)
);
create table erp_private.purchase_receipt_items (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,order_id uuid not null,
 receipt_id uuid not null,item_id uuid not null,
 quantity numeric(15,3) not null check(quantity>0 and quantity<=100000000),
 amount numeric(24,2) not null check(amount>=0),
 unique(company_id,unit_id,order_id,receipt_id,item_id),
 foreign key(company_id,unit_id,order_id,receipt_id) references erp_private.purchase_receipts(company_id,unit_id,order_id,id),
 foreign key(company_id,unit_id,order_id,item_id) references erp_private.purchase_order_items(company_id,unit_id,order_id,id)
);
create table erp_private.purchase_payables (
 id uuid primary key default gen_random_uuid(),company_id uuid not null,unit_id uuid not null,order_id uuid not null,receipt_id uuid not null,
 amount numeric(24,2) not null check(amount>=0),due_date date not null check(isfinite(due_date)),
 created_at timestamptz not null default now(),
 unique(company_id,unit_id,order_id,receipt_id),
 foreign key(company_id,unit_id,order_id,receipt_id) references erp_private.purchase_receipts(company_id,unit_id,order_id,id)
);
create index purchase_payables_scope_idx on erp_private.purchase_payables(company_id,unit_id,created_at desc,id);
create table erp_private.purchase_commands (
 company_id uuid not null,unit_id uuid not null,command_key text not null,actor_id uuid not null,
 kind text not null,result_id uuid not null,payload_hash bytea not null,recorded_at timestamptz not null default now(),
 primary key(company_id,unit_id,command_key),
 foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
-- Não há acesso direto por clientes; RPCs autorizam todas as operações.
do $$ declare t text; begin
 foreach t in array array['purchase_suppliers','purchase_products','purchase_quotes','purchase_orders','purchase_order_items',
 'purchase_stock','purchase_receipts','purchase_receipt_items','purchase_payables','purchase_commands'] loop
   execute format('alter table erp_private.%I enable row level security',t);
   execute format('revoke all on erp_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select on erp_private.purchase_commands to service_role;

-- Helpers exclusivamente internos. Campos JSON fechados, tipos explicitamente validados.
create function erp_private.purchase_keys(p jsonb,required text[],optional text[]) returns void
language plpgsql immutable set search_path='' as $$
begin
 if p is null or jsonb_typeof(p)<>'object' or not (p ?& required)
    or exists(select 1 from jsonb_object_keys(p) as k where not(k=any(required||optional))) then
   raise exception using errcode='22023',message='Campos da operação de compras inválidos';
 end if;
end $$;
create function erp_private.purchase_text(p jsonb,k text,maxlen integer,allow_empty boolean default false) returns text
language plpgsql immutable set search_path='' as $$
declare v text;
begin
 if not (p ? k) and allow_empty then return ''; end if;
 if jsonb_typeof(p->k) is distinct from 'string' then raise exception using errcode='22023',message='Texto inválido: '||k; end if;
 v:=btrim(p->>k);
 if length(v)>maxlen or (not allow_empty and v='') then raise exception using errcode='22023',message='Texto inválido: '||k; end if;
 return v;
end $$;
create function erp_private.purchase_number(p jsonb,k text,decimals integer,allow_zero boolean default false) returns numeric
language plpgsql immutable set search_path='' as $$
declare v numeric;
begin
 if jsonb_typeof(p->k) is distinct from 'number' then raise exception using errcode='22023',message='Número inválido: '||k; end if;
 v:=(p->>k)::numeric;
 if v<0 or (not allow_zero and v=0) or v>100000000 or v<>round(v,decimals) then
    raise exception using errcode='22023',message='Número fora do limite ou precisão permitida: '||k;
 end if;
 return v;
end $$;
create function erp_private.purchase_uuid(p jsonb,k text) returns uuid
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p->k) is distinct from 'string' or (p->>k)!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   raise exception using errcode='22023',message='Identificador inválido: '||k;
 end if;
 return (p->>k)::uuid;
end $$;

create function erp_private.purchase_query(p_unit uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid; can_read_payables boolean; command_key_v text; previous erp_private.purchase_commands;
begin
 select company_id into c from public.erp_units where id=p_unit and active;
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
 'stock',(select coalesce(jsonb_agg(jsonb_build_object('productId',p.id,'quantity',coalesce(s.quantity,0)) order by p.id),'[]'::jsonb)
  from erp_private.purchase_products p left join erp_private.purchase_stock s on (s.company_id,s.unit_id,s.product_id)=(p.company_id,p.unit_id,p.id)
  where p.company_id=c and p.unit_id=p_unit),
 'payables',case when can_read_payables then (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'orderId',p.order_id,'amount',p.amount,'createdAt',p.created_at,'dueDate',p.due_date)
  order by p.created_at desc,p.id),'[]'::jsonb) from erp_private.purchase_payables p where p.company_id=c and p.unit_id=p_unit) else '[]'::jsonb end,
 -- ABC fundamentada no valor efetivamente recebido, não consumo/venda.
 'abc',(select coalesce(jsonb_agg(jsonb_build_object('productId',a.product_id,'value',a.total) order by a.total desc,a.product_id),'[]'::jsonb)
  from (select i.product_id,sum(r.amount) as total from erp_private.purchase_receipt_items r
    join erp_private.purchase_order_items i on (i.company_id,i.unit_id,i.order_id,i.id)=(r.company_id,r.unit_id,r.order_id,r.item_id)
    where r.company_id=c and r.unit_id=p_unit group by i.product_id) a));
end $$;

create function erp_private.purchase_command(p_unit uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 c uuid; z text; actor uuid:=auth.uid(); fingerprint bytea; previous erp_private.purchase_commands;
 target uuid; supplier uuid; product uuid; order_id_v uuid; item_id_v uuid;
 o erp_private.purchase_orders; i erp_private.purchase_order_items;
 row_data jsonb; quantity_v numeric; cost_v numeric; receipt_amount numeric:=0; line_amount numeric; order_total numeric:=0;
 due date; seen uuid[]:='{}';
begin
 select company_id,timezone_name into c,z from public.erp_units where id=p_unit and active;
 if p_action is null or p_action not in ('supplier.create','product.create','quote.create','order.create','order.approve','order.cancel','order.receive') then
   raise exception using errcode='22023',message='Operação de compras inválida';
 end if;
 if c is null or not erp_private.can_action(c,p_unit,'purchase',p_action) then
   raise exception using errcode='42501',message='Sem permissão para esta operação de compras';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>65536 or
    p_idempotency_key is null or p_idempotency_key!~'^[A-Za-z0-9_.:-]{1,128}$' then
   raise exception using errcode='22023',message='Comando de compras inválido';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(p_action,p_payload)::text,'UTF8'));
 -- Serializa mutações de uma unidade (inclui itens de pedidos distintos para o mesmo produto).
 -- Repetições retornam o resultado original, não geram duas entradas nem obrigações.
 perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||p_unit::text,0));
 -- Revalidar permissão após eventual espera pela trava.
 if not erp_private.can_action(c,p_unit,'purchase',p_action) then
   raise exception using errcode='42501',message='Permissão de compras revogada';
 end if;
 select * into previous from erp_private.purchase_commands
   where company_id=c and unit_id=p_unit and command_key=p_idempotency_key;
 if found then
   if previous.actor_id<>actor or previous.payload_hash<>fingerprint then
     raise exception using errcode='23505',message='Chave de comando já utilizada';
   end if;
   return jsonb_build_object('id',previous.result_id,'kind',previous.kind);
 end if;
 if p_action='supplier.create' then
   perform erp_private.purchase_keys(p_payload,array['name'],array['document','phone','email']);
   insert into erp_private.purchase_suppliers(company_id,unit_id,name,document,phone,email,actor_id)
   values(c,p_unit,erp_private.purchase_text(p_payload,'name',200),erp_private.purchase_text(p_payload,'document',32,true),
    erp_private.purchase_text(p_payload,'phone',40,true),erp_private.purchase_text(p_payload,'email',254,true),actor)
   returning id into target;
 elsif p_action='product.create' then
   perform erp_private.purchase_keys(p_payload,array['name','sku','unit','minQuantity','referenceCost'],'{}');
   insert into erp_private.purchase_products(company_id,unit_id,name,sku,unit,min_quantity,reference_cost,actor_id)
   values(c,p_unit,erp_private.purchase_text(p_payload,'name',200),erp_private.purchase_text(p_payload,'sku',80),erp_private.purchase_text(p_payload,'unit',40),
    erp_private.purchase_number(p_payload,'minQuantity',3,true),erp_private.purchase_number(p_payload,'referenceCost',2,true),actor)
   returning id into target;
 elsif p_action in ('quote.create','order.create') then
   if p_action='quote.create' then
     perform erp_private.purchase_keys(p_payload,array['supplierId','productId','quantity','unitCost'],'{}');
   else
     perform erp_private.purchase_keys(p_payload,array['supplierId','items'],array['notes']);
   end if;
   supplier:=erp_private.purchase_uuid(p_payload,'supplierId');
   if not exists(select 1 from erp_private.purchase_suppliers x where (x.company_id,x.unit_id,x.id)=(c,p_unit,supplier)) then
      raise exception using errcode='42501',message='Fornecedor indisponível nesta unidade';
   end if;
   if p_action='quote.create' then
     product:=erp_private.purchase_uuid(p_payload,'productId');
     if not exists(select 1 from erp_private.purchase_products x where (x.company_id,x.unit_id,x.id)=(c,p_unit,product)) then
       raise exception using errcode='42501',message='Produto indisponível nesta unidade';
     end if;
     quantity_v:=erp_private.purchase_number(p_payload,'quantity',3); cost_v:=erp_private.purchase_number(p_payload,'unitCost',2,true);
     if round(quantity_v*cost_v,2)>10000000000 then
       raise exception using errcode='22023',message='Valor total da cotação acima do limite permitido';
     end if;
     insert into erp_private.purchase_quotes(company_id,unit_id,supplier_id,product_id,quantity,unit_cost,actor_id)
     values(c,p_unit,supplier,product,quantity_v,cost_v,actor)
     returning id into target;
   else
     if jsonb_typeof(p_payload->'items') is distinct from 'array' then raise exception using errcode='22023',message='Itens do pedido inválidos'; end if;
     if jsonb_array_length(p_payload->'items') not between 1 and 100 then raise exception using errcode='22023',message='Pedido deve ter entre 1 e 100 itens'; end if;
     insert into erp_private.purchase_orders(company_id,unit_id,supplier_id,notes,created_by)
     values(c,p_unit,supplier,erp_private.purchase_text(p_payload,'notes',2000,true),actor) returning id into target;
     for row_data in select value from jsonb_array_elements(p_payload->'items') loop
       perform erp_private.purchase_keys(row_data,array['productId','quantity','unitCost'],'{}');
       product:=erp_private.purchase_uuid(row_data,'productId');
       if product=any(seen) then raise exception using errcode='22023',message='Produto duplicado no pedido'; end if;
       seen:=array_append(seen,product);
       if not exists(select 1 from erp_private.purchase_products x where (x.company_id,x.unit_id,x.id)=(c,p_unit,product)) then
         raise exception using errcode='42501',message='Produto indisponível nesta unidade';
       end if;
       quantity_v:=erp_private.purchase_number(row_data,'quantity',3); cost_v:=erp_private.purchase_number(row_data,'unitCost',2,true);
       order_total:=order_total+round(quantity_v*cost_v,2);
       -- Limite mantém centavos representáveis no JSON/JavaScript do cliente.
       if order_total>10000000000 then
          raise exception using errcode='22023',message='Valor total do pedido acima do limite permitido';
       end if;
       insert into erp_private.purchase_order_items(company_id,unit_id,order_id,product_id,quantity,unit_cost)
       values(c,p_unit,target,product,quantity_v,cost_v);
     end loop;
   end if;
 else
   if p_action='order.receive' then
      perform erp_private.purchase_keys(p_payload,array['orderId','items'],array['dueDate']);
   else
      perform erp_private.purchase_keys(p_payload,array['orderId'],'{}');
   end if;
   order_id_v:=erp_private.purchase_uuid(p_payload,'orderId');
   select * into o from erp_private.purchase_orders x where (x.company_id,x.unit_id,x.id)=(c,p_unit,order_id_v) for update;
   if not found then raise exception using errcode='42501',message='Pedido indisponível nesta unidade'; end if;
   target:=o.id;
   if p_action='order.approve' then
      if o.status<>'draft' then raise exception using errcode='22023',message='Apenas rascunhos podem ser aprovados'; end if;
      update erp_private.purchase_orders set status='approved',approved_at=now(),approved_by=actor where id=o.id;
   elsif p_action='order.cancel' then
      if o.status not in ('draft','approved') then raise exception using errcode='22023',message='Pedido recebido, parcial ou já cancelado não pode ser cancelado'; end if;
      update erp_private.purchase_orders set status='cancelled',cancelled_at=now(),cancelled_by=actor where id=o.id;
   else
      if o.status not in ('approved','partially_received') then raise exception using errcode='22023',message='Pedido não pode receber mercadorias nesta situação'; end if;
      if jsonb_typeof(p_payload->'items') is distinct from 'array' then raise exception using errcode='22023',message='Itens do recebimento inválidos'; end if;
      if jsonb_array_length(p_payload->'items') not between 1 and 100 then raise exception using errcode='22023',message='Recebimento deve ter entre 1 e 100 itens'; end if;
      if p_payload ? 'dueDate' then
         if jsonb_typeof(p_payload->'dueDate') is distinct from 'string' or (p_payload->>'dueDate')!~'^\d{4}-\d{2}-\d{2}$' then
            raise exception using errcode='22023',message='Vencimento deve ser uma data válida';
         end if;
         begin due:=(p_payload->>'dueDate')::date;
         exception when invalid_datetime_format or datetime_field_overflow then raise exception using errcode='22023',message='Vencimento inválido'; end;
      else due:=(now() at time zone z)::date;
      end if;
      insert into erp_private.purchase_receipts(company_id,unit_id,order_id,due_date,actor_id)
      values(c,p_unit,o.id,due,actor) returning id into target;
      for row_data in select value from jsonb_array_elements(p_payload->'items') loop
         perform erp_private.purchase_keys(row_data,array['itemId','quantity'],'{}');
         item_id_v:=erp_private.purchase_uuid(row_data,'itemId'); quantity_v:=erp_private.purchase_number(row_data,'quantity',3);
         if item_id_v=any(seen) then raise exception using errcode='22023',message='Item duplicado no recebimento'; end if;
         seen:=array_append(seen,item_id_v);
         select * into i from erp_private.purchase_order_items x
         where (x.company_id,x.unit_id,x.order_id,x.id)=(c,p_unit,o.id,item_id_v) for update;
         if not found then raise exception using errcode='42501',message='Item indisponível neste pedido'; end if;
         if i.received_quantity+quantity_v>i.quantity then raise exception using errcode='22023',message='Quantidade recebida excede o saldo do pedido'; end if;
         -- Diferença entre os totais cumulativos arredondados: não acumula centavos
         -- divergentes quando há recebimentos fracionados da mesma linha.
         line_amount:=round((i.received_quantity+quantity_v)*i.unit_cost,2)-round(i.received_quantity*i.unit_cost,2);
         receipt_amount:=receipt_amount+line_amount;
         update erp_private.purchase_order_items set received_quantity=received_quantity+quantity_v where id=i.id;
         insert into erp_private.purchase_receipt_items(company_id,unit_id,order_id,receipt_id,item_id,quantity,amount)
         values(c,p_unit,o.id,target,i.id,quantity_v,line_amount);
         if coalesce((select s.quantity from erp_private.purchase_stock s where (s.company_id,s.unit_id,s.product_id)=(c,p_unit,i.product_id)),0)+quantity_v>1000000000000 then
            raise exception using errcode='22023',message='Saldo de estoque acima do limite permitido';
         end if;
         insert into erp_private.purchase_stock(company_id,unit_id,product_id,quantity) values(c,p_unit,i.product_id,quantity_v)
         on conflict(company_id,unit_id,product_id) do update set quantity=erp_private.purchase_stock.quantity+excluded.quantity;
      end loop;
      -- Mantém também os acumulados monetários (ABC e obrigações) abaixo
      -- do limite de precisão do número JSON para moeda com dois decimais.
      if coalesce((select sum(p.amount) from erp_private.purchase_payables p where (p.company_id,p.unit_id)=(c,p_unit)),0)+receipt_amount>1000000000000 then
        raise exception using errcode='22023',message='Valor acumulado de compras acima do limite permitido';
      end if;
      insert into erp_private.purchase_payables(company_id,unit_id,order_id,receipt_id,amount,due_date)
       values(c,p_unit,o.id,target,receipt_amount,due);
      update erp_private.purchase_orders set status=case when exists(
       select 1 from erp_private.purchase_order_items x where (x.company_id,x.unit_id,x.order_id)=(c,p_unit,o.id) and x.received_quantity<x.quantity
      ) then 'partially_received' else 'received' end where id=o.id;
   end if;
 end if;
 insert into erp_private.purchase_commands(company_id,unit_id,command_key,actor_id,kind,result_id,payload_hash)
 values(c,p_unit,p_idempotency_key,actor,p_action,target,fingerprint);
 return jsonb_build_object('id',target,'kind',p_action);
end $$;
revoke all on function erp_private.purchase_keys(jsonb,text[],text[]),erp_private.purchase_text(jsonb,text,integer,boolean),
 erp_private.purchase_number(jsonb,text,integer,boolean),erp_private.purchase_uuid(jsonb,text),
 erp_private.purchase_query(uuid,text,jsonb),erp_private.purchase_command(uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function erp_private.purchase_query(uuid,text,jsonb),erp_private.purchase_command(uuid,text,jsonb,text) to authenticated;

create function public.erp_purchase_query_v1(p_unit_id uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$ select erp_private.purchase_query(p_unit_id,p_action,p_payload) $$;
create function public.erp_purchase_command_v1(p_unit_id uuid,p_action text,p_payload jsonb,p_idempotency_key text) returns jsonb
language sql volatile security invoker set search_path='' as $$ select erp_private.purchase_command(p_unit_id,p_action,p_payload,p_idempotency_key) $$;
revoke all on function public.erp_purchase_query_v1(uuid,text,jsonb),public.erp_purchase_command_v1(uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.erp_purchase_query_v1(uuid,text,jsonb),public.erp_purchase_command_v1(uuid,text,jsonb,text) to authenticated;
commit;
