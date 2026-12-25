-- ERP Meu Bichu — migração versionada 20261221131340_erp_authorization.sql; aplicar somente em homologação autorizada.
begin;
create schema erp_private;
revoke all on schema erp_private from public, anon, authenticated, service_role;
grant usage on schema erp_private to authenticated, service_role;

-- Os 18 perfis são provisionados exclusivamente no servidor. Owner/admin são da empresa.
alter table public.erp_memberships drop constraint erp_memberships_role_check;
alter table public.erp_memberships add constraint erp_memberships_role_check check (role in
 ('owner','admin','manager','finance','reception','vet','vet_assistant','bather','groomer','attendant','stockkeeper','buyer','cashier','trainer','monitor','caregiver','delivery','driver'));
alter table public.erp_memberships drop constraint membership_scope;
alter table public.erp_memberships add constraint membership_scope check (
 (role in ('owner','admin') and unit_id is null) or (role not in ('owner','admin') and unit_id is not null));

create table erp_private.revoked_sessions (
  session_id uuid primary key,
  revoked_at timestamptz not null default now(),
  reason text not null check (btrim(reason) <> '')
);
alter table erp_private.revoked_sessions enable row level security;
revoke all on erp_private.revoked_sessions from public, anon, authenticated, service_role;
grant select, insert on erp_private.revoked_sessions to service_role;

-- Consulta privilegiada de escopo mínimo; a sessão deve pertencer ao auth.uid() atual.
-- A função vive fora dos schemas expostos à Data API; não lê user_metadata.
create function erp_private.session_is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null or coalesce(auth.jwt()->>'session_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then false
  else exists (
    select 1 from auth.sessions s where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > statement_timestamp())
      and not exists (select 1 from erp_private.revoked_sessions r where r.session_id=s.id)
  ) end;
$$;
revoke all on function erp_private.session_is_active() from public, anon, authenticated, service_role;
grant execute on function erp_private.session_is_active() to authenticated;

create function erp_private.role_mfa_ok(p_role text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select p_role not in ('owner','admin','manager','finance') or coalesce(auth.jwt()->>'aal','aal1')='aal2';
$$;
revoke all on function erp_private.role_mfa_ok(text) from public, anon, authenticated, service_role;
grant execute on function erp_private.role_mfa_ok(text) to authenticated;

drop policy erp_memberships_read_own on public.erp_memberships;
create policy erp_memberships_read_own on public.erp_memberships for select to authenticated
using (active and user_id=(select auth.uid()) and (select erp_private.session_is_active()) and erp_private.role_mfa_ok(role));
drop policy erp_units_read_authorized on public.erp_units;
create policy erp_units_read_authorized on public.erp_units for select to authenticated using (
  active and exists (select 1 from public.erp_companies c where c.id=erp_units.company_id and c.active)
  and exists (select 1 from public.erp_memberships m where m.company_id=erp_units.company_id
    and m.active and m.user_id=(select auth.uid())
    and ((m.role in ('owner','admin') and m.unit_id is null) or m.unit_id=erp_units.id))
);

create table erp_private.role_permissions (
  role text not null,
  module text not null,
  action text not null,
  primary key(role,module,action)
);
alter table erp_private.role_permissions enable row level security;
revoke all on erp_private.role_permissions from public, anon, authenticated, service_role;
grant select on erp_private.role_permissions to service_role;
-- Somente ações explicitamente implementadas são liberadas. Financeiro, estoque,
-- prontuário etc. continuarão negados até suas migrações e contratos específicos.
insert into erp_private.role_permissions(role,module,action)
select role,'agenda',action from unnest(array['owner','admin','manager','reception']) role
cross join unnest(array['read','reserve','reschedule']) action;
insert into erp_private.role_permissions(role,module,action)
select role,'agenda','read_own' from unnest(array['vet','vet_assistant','bather','groomer','trainer','monitor','caregiver','delivery','driver']) role;

-- A autorização usa exclusivamente vínculos do banco e unidade ativa. O definer
-- evita recursão nas políticas; não retorna dados, não escreve, e verifica auth.uid().
create function erp_private.can_action(p_company uuid,p_unit uuid,p_module text,p_action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and erp_private.session_is_active() and exists (
    select 1 from public.erp_memberships m
    join public.erp_companies c on c.id=m.company_id and c.active
    join public.erp_units u on u.company_id=c.id and u.id=p_unit and u.active
    join erp_private.role_permissions p on p.role=m.role and p.module=p_module and p.action=p_action
    where m.company_id=p_company and m.user_id=auth.uid() and m.active and erp_private.role_mfa_ok(m.role)
      and ((m.role in ('owner','admin') and m.unit_id is null) or m.unit_id=p_unit)
  );
$$;
revoke all on function erp_private.can_action(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function erp_private.can_action(uuid,uuid,text,text) to authenticated;
commit;
