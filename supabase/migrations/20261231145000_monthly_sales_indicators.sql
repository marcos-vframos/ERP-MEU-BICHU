begin;
create function erp_private.monthly_sales_indicators(p_unit uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare company uuid; tz text; month_start date;
begin
  select company_id,timezone_name into company,tz from public.erp_units where id=p_unit and active;
  if company is null or not erp_private.can_action(company,p_unit,'finance','read') then
    raise exception using errcode='42501',message='Sem acesso aos indicadores desta unidade';
  end if;
  month_start:=date_trunc('month',now() at time zone tz)::date;
  return (
    with periods as (
      select * from (values (0,month_start),(1,(month_start-interval '1 month')::date),(12,(month_start-interval '1 year')::date)) p(period,first_day)
    ), sales as (
      select w.period,s.created_at at time zone tz as local_time,s.tutor_id,
        p.gross_cents,p.paid_cents,p.voucher_discount_cents+p.cashback_applied_cents as discount_cents,
        coalesce((select sum((x.value->>'quantity')::numeric) from jsonb_array_elements(s.items) x),0) as quantity
      from periods w join erp_private.pdv_sales s
        on s.company_id=company and s.unit_id=p_unit
        and s.created_at>=(w.first_day::timestamp at time zone tz)
        and s.created_at<((w.first_day+interval '1 month') at time zone tz)
      join erp_private.crm_purchases p on (p.company_id,p.unit_id,p.id)=(s.company_id,s.unit_id,s.purchase_id)
    )
    select jsonb_build_object(
      'month',month_start,
      'summary',(select jsonb_build_object('gross',coalesce(sum(gross_cents),0),'net',coalesce(sum(paid_cents),0),
        'discounts',coalesce(sum(discount_cents),0),'items',coalesce(sum(quantity),0),'sales',count(*),'customers',count(distinct tutor_id))
        from sales where period=0),
      'daily',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
        select period,extract(day from local_time)::int as "day",count(*) volume,sum(paid_cents) net from sales group by 1,2
      ) x),
      'heat',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
        select extract(isodow from local_time)::int weekday,extract(hour from local_time)::int as "hour",count(*) volume,sum(paid_cents) net
        from sales where period=0 group by 1,2
      ) x)
    )
  );
end $$;
revoke all on function erp_private.monthly_sales_indicators(uuid) from public,anon,authenticated,service_role;
grant execute on function erp_private.monthly_sales_indicators(uuid) to authenticated;
create function public.erp_monthly_sales_indicators_v1(p_unit_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select erp_private.monthly_sales_indicators(p_unit_id)
$$;
revoke all on function public.erp_monthly_sales_indicators_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.erp_monthly_sales_indicators_v1(uuid) to authenticated;
commit;
