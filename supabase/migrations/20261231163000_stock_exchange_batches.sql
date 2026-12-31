begin;
create table erp_private.stock_exchange_batches (
  number bigint generated always as identity primary key,
  company_id uuid not null,
  unit_id uuid not null,
  actor_id uuid not null,
  command_id uuid not null,
  created_at timestamptz not null default now(),
  reversed_at timestamptz,
  reversed_by uuid,
  reversal_reason text,
  unique(company_id,unit_id,command_id),
  foreign key(company_id,unit_id) references public.erp_units(company_id,id)
);
create table erp_private.stock_exchange_batch_lines (
  batch_number bigint not null references erp_private.stock_exchange_batches(number),
  movement_id uuid primary key references erp_private.stock_movements(id)
);
alter table erp_private.stock_exchange_batches enable row level security;
alter table erp_private.stock_exchange_batch_lines enable row level security;
revoke all on erp_private.stock_exchange_batches,erp_private.stock_exchange_batch_lines from public,anon,authenticated,service_role;

create function erp_private.stock_exchange_batch(p_unit uuid,p_action text,p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  company uuid;
  actor uuid:=auth.uid();
  request_id uuid;
  batch erp_private.stock_exchange_batches;
  ids uuid[];
  prior_ids uuid[];
  line record;
  reason_v text;
begin
  if p_action is null or p_action not in ('find','record','reverse')
     or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>5000 then
    raise exception using errcode='22023',message='Comando de lote inválido';
  end if;
  select company_id into company from public.erp_units where id=p_unit and active;
  if company is null or actor is null or not erp_private.can_action(company,p_unit,'stock','read') then
    raise exception using errcode='42501',message='Sem acesso ao estoque da unidade';
  end if;
  if p_action<>'find' then
    perform pg_advisory_xact_lock(hashtextextended('erp:purchase-unit:'||p_unit::text,0));
    if not erp_private.can_action(company,p_unit,'stock','stock.out')
      or (p_action='reverse' and not erp_private.can_action(company,p_unit,'stock','stock.in')) then
      raise exception using errcode='42501',message='Sem permissão para esta movimentação';
    end if;
  end if;
  if p_action='record' then
    perform erp_private.purchase_keys(p_data,array['commandId','movementIds'],'{}');
    request_id:=erp_private.purchase_uuid(p_data,'commandId');
    if jsonb_typeof(p_data->'movementIds') is distinct from 'array'
      or jsonb_array_length(p_data->'movementIds') not between 1 and 40 then
      raise exception using errcode='22023',message='Selecione até 40 baixas';
    end if;
    select array_agg(distinct value::uuid order by value::uuid) into ids
      from jsonb_array_elements_text(p_data->'movementIds');
    if cardinality(ids)<>jsonb_array_length(p_data->'movementIds') then
      raise exception using errcode='22023',message='Seleção repetida';
    end if;
    select * into batch from erp_private.stock_exchange_batches
      where (company_id,unit_id,command_id)=(company,p_unit,request_id);
    if found then
      select array_agg(movement_id order by movement_id) into prior_ids
        from erp_private.stock_exchange_batch_lines where batch_number=batch.number;
      if batch.actor_id<>actor or prior_ids<>ids then
        raise exception using errcode='23505',message='Comando já utilizado';
      end if;
    else
      if (select count(*) from erp_private.stock_movements m
        where (m.company_id,m.unit_id)=(company,p_unit) and m.id=any(ids)
        and m.kind='stock.out' and m.purpose in ('adjustment','damage','expired','loss'))<>cardinality(ids) then
        raise exception using errcode='22023',message='Há baixas indisponíveis para troca na unidade';
      end if;
      insert into erp_private.stock_exchange_batches(company_id,unit_id,actor_id,command_id)
        values(company,p_unit,actor,request_id) returning * into batch;
      insert into erp_private.stock_exchange_batch_lines(batch_number,movement_id)
        select batch.number,id from unnest(ids) as selected(id);
    end if;
  else
    if coalesce(p_data->>'number','') !~ '^[0-9]{1,18}$' then
      raise exception using errcode='22023',message='Número de lote inválido';
    end if;
    select * into batch from erp_private.stock_exchange_batches
      where (company_id,unit_id,number)=(company,p_unit,(p_data->>'number')::bigint);
    if not found then return null; end if;
    if p_action='reverse' then
      reason_v:=erp_private.purchase_text(p_data,'reason',300);
      if p_data->'physicallyVerified' is distinct from 'true'::jsonb then
        raise exception using errcode='22023',message='Confirme a conferência física dos itens';
      end if;
      if batch.reversed_at is null then
        for line in select m.product_id,m.lot_id,-sum(m.quantity) quantity
          from erp_private.stock_exchange_batch_lines b join erp_private.stock_movements m on m.id=b.movement_id
          where b.batch_number=batch.number group by m.product_id,m.lot_id order by m.lot_id
        loop
          if coalesce((select sum(l.quantity) from erp_private.stock_lots l
            where (l.company_id,l.unit_id,l.product_id)=(company,p_unit,line.product_id)),0)+line.quantity>1000000000000 then
            raise exception using errcode='22023',message='Saldo acima do limite permitido';
          end if;
          update erp_private.stock_lots set quantity=quantity+line.quantity
            where (company_id,unit_id,id)=(company,p_unit,line.lot_id);
          if not found then raise exception using errcode='22023',message='Lote físico indisponível'; end if;
          insert into erp_private.stock_movements(company_id,unit_id,product_id,lot_id,kind,quantity,reason,actor_id)
            values(company,p_unit,line.product_id,line.lot_id,'stock.in',line.quantity,
              'Estorno do lote de troca '||batch.number||' · '||reason_v,actor);
        end loop;
        update erp_private.stock_exchange_batches b
          set reversed_at=now(),reversed_by=actor,reversal_reason=reason_v
          where b.number=batch.number returning * into batch;
      end if;
    end if;
  end if;
  return jsonb_build_object('number',batch.number::text,'createdAt',batch.created_at,
    'reversedAt',batch.reversed_at,'reversalReason',batch.reversal_reason,'lines',(
      select jsonb_agg(erp_private.stock_movement_receipt(p_unit,l.movement_id::text) order by l.movement_id)
      from erp_private.stock_exchange_batch_lines l where l.batch_number=batch.number
    ));
end $$;
revoke all on function erp_private.stock_exchange_batch(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function erp_private.stock_exchange_batch(uuid,text,jsonb) to authenticated;
create function public.erp_stock_exchange_batch_v1(p_unit_id uuid,p_action text,p_payload jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
  select erp_private.stock_exchange_batch(p_unit_id,p_action,p_payload)
$$;
revoke all on function public.erp_stock_exchange_batch_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.erp_stock_exchange_batch_v1(uuid,text,jsonb) to authenticated;
commit;
