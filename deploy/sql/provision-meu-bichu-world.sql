-- Cadastro operacional, não alteração de esquema.
-- Executar somente no projeto ERP-MEU-BICHU autorizado, após QA e MFA do titular.
-- Preserva as entidades de teste e não amplia permissões de outros tenants.
begin;
do $provision$
declare
  target_uid uuid;
  candidate_count integer;
  target_company uuid;
  target_unit uuid;
begin
  perform pg_advisory_xact_lock(hashtext('erp/provision/meu-bichu-world'));
  select count(distinct u.id) into candidate_count
  from auth.users u
  join public.erp_memberships m on m.user_id=u.id and m.active and m.role='reception'
  join public.erp_companies c on c.id=m.company_id and c.name='Clínica Homologação A'
  where u.email_confirmed_at is not null
    and exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified' and f.factor_type='totp')
    and exists(select 1 from auth.sessions s where s.user_id=u.id and s.aal='aal2' and (s.not_after is null or s.not_after>now()));
  if candidate_count <> 1 then raise exception 'Titular não identificado de forma inequívoca com MFA ativo'; end if;
  select distinct u.id into strict target_uid
  from auth.users u
  join public.erp_memberships m on m.user_id=u.id and m.active and m.role='reception'
  join public.erp_companies c on c.id=m.company_id and c.name='Clínica Homologação A'
  where u.email_confirmed_at is not null
    and exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified' and f.factor_type='totp')
    and exists(select 1 from auth.sessions s where s.user_id=u.id and s.aal='aal2' and (s.not_after is null or s.not_after>now()));

  if (select count(*) from public.erp_companies where name='Meu Bichu World') > 1 then raise exception 'Empresa ambígua'; end if;
  select id into target_company from public.erp_companies where name='Meu Bichu World';
  if target_company is null then
    insert into public.erp_companies(name,kind) values ('Meu Bichu World','petshop') returning id into target_company;
  elsif not exists(select 1 from public.erp_companies where id=target_company and kind='petshop' and active)
     or exists(select 1 from public.erp_memberships where company_id=target_company and user_id<>target_uid and active) then
    raise exception 'Empresa preexistente incompatível; revisar manualmente';
  end if;
  if (select count(*) from public.erp_units where company_id=target_company and name='Meu Bichu Store') > 1 then raise exception 'Unidade ambígua'; end if;
  select id into target_unit from public.erp_units where company_id=target_company and name='Meu Bichu Store';
  if target_unit is null then
    insert into public.erp_units(company_id,name) values (target_company,'Meu Bichu Store') returning id into target_unit;
  elsif not exists(select 1 from public.erp_units where id=target_unit and active) then
    raise exception 'Unidade preexistente inativa; revisar manualmente';
  end if;
  insert into public.erp_memberships(company_id,unit_id,user_id,role)
  values(target_company,null,target_uid,'owner')
  on conflict on constraint membership_unique do nothing;
  if not exists(select 1 from public.erp_memberships where company_id=target_company and unit_id is null and user_id=target_uid and role='owner' and active) then
    raise exception 'Vínculo de proprietário não ativo; revisar manualmente';
  end if;
end
$provision$;
commit;
