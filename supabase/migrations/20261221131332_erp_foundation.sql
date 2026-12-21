-- ERP Meu Bichu — migração versionada 20261221131332_erp_foundation.sql; aplicar somente em homologação autorizada.
-- Base de isolamento e autorização: empresas, unidades e vínculos de acesso.
-- Bootstrap e administração somente por backend privilegiado; cliente é leitura.
begin;

create table public.erp_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  kind text not null check (kind in ('clinic','petshop','grooming','daycare','boarding','walking')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.erp_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.erp_companies(id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.erp_memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.erp_companies(id) on delete restrict,
  unit_id uuid,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','reception','vet','bather','groomer','trainer','monitor','walker','finance')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint membership_scope check ((role = 'owner' and unit_id is null) or (role <> 'owner' and unit_id is not null)),
  constraint membership_unit_tenant foreign key (company_id, unit_id) references public.erp_units(company_id, id) on delete restrict,
  constraint membership_unique unique nulls not distinct (company_id, unit_id, user_id, role)
);

create index erp_memberships_active_user_company_idx
  on public.erp_memberships(user_id, company_id, unit_id, role) where active;
create index erp_units_company_active_idx on public.erp_units(company_id) where active;

alter table public.erp_companies enable row level security;
alter table public.erp_units enable row level security;
alter table public.erp_memberships enable row level security;

-- Never depend on automatic Data API grants or mutable JWT user metadata.
revoke all on public.erp_companies, public.erp_units, public.erp_memberships from public, anon, authenticated, service_role;
grant select on public.erp_companies, public.erp_units, public.erp_memberships to authenticated;
grant select, insert, update, delete on public.erp_companies, public.erp_units, public.erp_memberships to service_role;

create policy erp_memberships_read_own on public.erp_memberships
  for select to authenticated using (active and user_id = (select auth.uid()));

create policy erp_companies_read_member on public.erp_companies
  for select to authenticated using (
    active and exists (
      select 1 from public.erp_memberships m
      where m.company_id = erp_companies.id and m.active and m.user_id = (select auth.uid())
    )
  );

create policy erp_units_read_authorized on public.erp_units
  for select to authenticated using (
    active and exists (select 1 from public.erp_companies c where c.id = erp_units.company_id and c.active)
    and exists (
      select 1 from public.erp_memberships m
      where m.company_id = erp_units.company_id and m.active and m.user_id = (select auth.uid())
        and ((m.role = 'owner' and m.unit_id is null) or m.unit_id = erp_units.id)
    )
  );

comment on table public.erp_memberships is 'Vínculos confiáveis administrados no servidor; proprietário com escopo de empresa, outros perfis restritos por unidade.';
commit;
