-- OrderFold schema.
--
-- Browser sessions (anon, authenticated) can only read, and only rows of a workspace they belong
-- to. Every write goes through the app's server, which checks membership, plan limits and input.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- New tables are closed until a grant below opens them.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create type public.workspace_role as enum ('owner', 'member');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index workspaces_owner_idx on public.workspaces (owner_id);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  active_workspace_id uuid references public.workspaces (id) on delete set null,
  created_at timestamptz not null default now()
);
create index profiles_active_workspace_idx on public.profiles (active_workspace_id);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);
create unique index workspace_one_owner_idx on public.workspace_members (workspace_id) where role = 'owner';

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Only a hash is stored, so a database leak doesn't expose working links.
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index workspace_invitations_workspace_idx on public.workspace_invitations (workspace_id);

create table public.orders (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  customer text not null default '',
  status text not null check (
    status in ('draft', 'needs-review', 'ready', 'in-production', 'packing', 'completed', 'archived')
  ),
  order_date date,
  due_date date,
  garments integer not null default 0 check (garments >= 0),
  open_issues integer not null default 0 check (open_issues >= 0),
  -- The order without its items. The original spreadsheet is never uploaded.
  doc jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_workspace_updated_idx on public.orders (workspace_id, updated_at desc);
create index orders_workspace_status_idx on public.orders (workspace_id, status);
create index orders_workspace_due_idx on public.orders (workspace_id, due_date) where due_date is not null;
create index orders_created_by_idx on public.orders (created_by);

create table public.order_items (
  order_id uuid not null references public.orders (id) on delete cascade,
  item_id text not null,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  position integer not null,
  product text not null default '',
  color text not null default '',
  size text not null default '',
  quantity integer,
  excluded boolean not null default false,
  data jsonb not null,
  primary key (order_id, item_id)
);
create index order_items_workspace_idx on public.order_items (workspace_id);

create table public.import_templates (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index import_templates_workspace_idx on public.import_templates (workspace_id);

create table public.business_profiles (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  is_default boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index business_profiles_workspace_idx on public.business_profiles (workspace_id);
create unique index business_profiles_one_default_idx on public.business_profiles (workspace_id) where is_default;

create table public.export_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  kind text not null,
  format text not null,
  options jsonb not null,
  garments integer not null,
  created_at timestamptz not null default now()
);
create index export_records_workspace_idx on public.export_records (workspace_id, created_at desc);
create index export_records_order_idx on public.export_records (order_id);
create index export_records_created_by_idx on public.export_records (created_by);

create table public.subscriptions (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text not null default 'free' check (plan in ('free', 'starter', 'professional', 'business')),
  status text not null default 'none',
  cancel_at_period_end boolean not null default false,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- Neither table below references orders, so deleting an order never refunds usage or loses a sale.
create table public.order_passes (
  order_id uuid primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  stripe_session_id text not null unique,
  created_at timestamptz not null default now()
);
create index order_passes_workspace_idx on public.order_passes (workspace_id);

-- subject is 'workspace:<id>', or 'visitor:<keyed hash of an IP address>' for people without an account.
create table public.export_usage (
  subject text not null,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  order_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (subject, period, order_id)
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 1
);

-- Row-level security -------------------------------------------------------------------------

create function private.is_member(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target and user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_member(uuid) from public;
grant execute on function private.is_member(uuid) to authenticated, service_role;

alter table public.workspaces enable row level security;
alter table public.profiles enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.import_templates enable row level security;
alter table public.business_profiles enable row level security;
alter table public.export_records enable row level security;
alter table public.subscriptions enable row level security;
alter table public.order_passes enable row level security;
alter table public.export_usage enable row level security;
alter table public.stripe_events enable row level security;
alter table public.rate_limits enable row level security;

create policy "Read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "Members read their workspace" on public.workspaces for select to authenticated
  using (private.is_member(id));
create policy "Members read the member list" on public.workspace_members for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read orders" on public.orders for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read order items" on public.order_items for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read templates" on public.import_templates for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read business profiles" on public.business_profiles for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read exports" on public.export_records for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read the plan" on public.subscriptions for select to authenticated
  using (private.is_member(workspace_id));
create policy "Members read order passes" on public.order_passes for select to authenticated
  using (private.is_member(workspace_id));

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.workspaces, public.workspace_members, public.orders,
  public.order_items, public.import_templates, public.business_profiles, public.export_records
  to authenticated;
grant select (workspace_id, plan, status, cancel_at_period_end, current_period_end)
  on public.subscriptions to authenticated;
grant select (order_id, workspace_id, created_at) on public.order_passes to authenticated;
grant all on all tables in schema public to service_role;

-- Accounts -----------------------------------------------------------------------------------

-- A new user gets a workspace of their own.
create function private.create_workspace_for_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  new_workspace uuid;
  shop text := left(trim(coalesce(new.raw_user_meta_data ->> 'business_name', '')), 120);
begin
  insert into public.workspaces (name, owner_id)
    values (case when shop = '' then 'My shop' else shop end, new.id)
    returning id into new_workspace;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_workspace, new.id, 'owner');
  insert into public.profiles (id, active_workspace_id) values (new.id, new_workspace);
  return new;
end;
$$;
revoke all on function private.create_workspace_for_user() from public;

create trigger create_workspace_after_signup
  after insert on auth.users
  for each row execute function private.create_workspace_for_user();

-- One round trip for everything the server needs to know about a request. The active workspace
-- comes first, then the user's own.
create function public.account_context(p_user uuid, p_period text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(entry order by (entry ->> 'active')::boolean desc, entry ->> 'role' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', workspace.id,
      'name', workspace.name,
      'role', member.role,
      'active', workspace.id is not distinct from profile.active_workspace_id,
      'plan', coalesce(subscription.plan, 'free'),
      'status', coalesce(subscription.status, 'none'),
      'cancelAtPeriodEnd', coalesce(subscription.cancel_at_period_end, false),
      'currentPeriodEnd', subscription.current_period_end,
      'customerId', subscription.stripe_customer_id,
      'subscriptionId', subscription.stripe_subscription_id,
      'ordersThisMonth', (select count(*) from public.export_usage
        where subject = 'workspace:' || workspace.id and period = p_period),
      'savedOrders', (select count(*) from public.orders where workspace_id = workspace.id),
      'passes', (select coalesce(jsonb_agg(order_id), '[]'::jsonb) from public.order_passes
        where workspace_id = workspace.id)
    ) as entry
    from public.profiles as profile
    join public.workspace_members as member on member.user_id = profile.id
    join public.workspaces as workspace on workspace.id = member.workspace_id
    left join public.subscriptions as subscription on subscription.workspace_id = workspace.id
    where profile.id = p_user
  ) as entries;
$$;

-- Orders -------------------------------------------------------------------------------------

-- Saves an order and its items together. Returns the new version, or raises one of:
-- OF001 not a member, OF002 the order belongs elsewhere, OF003 no room for another saved order,
-- OF004 someone else saved it since p_version.
create function public.save_order(
  p_user uuid, p_workspace uuid, p_order jsonb, p_items jsonb,
  p_garments integer, p_open_issues integer, p_limit integer, p_version integer
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := (p_order ->> 'id')::uuid;
  v_existing public.orders;
  v_version integer;
begin
  if not exists (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_user) then
    raise exception 'not a member' using errcode = 'OF001';
  end if;
  -- Serializes saves in a workspace, so two new orders can't both take the last place.
  perform 1 from public.workspaces where id = p_workspace for update;
  select * into v_existing from public.orders where id = v_id for update;

  if found and v_existing.workspace_id <> p_workspace then
    raise exception 'order belongs elsewhere' using errcode = 'OF002';
  end if;
  if found and p_version is distinct from v_existing.version then
    raise exception 'version conflict' using errcode = 'OF004';
  end if;
  if not found and (select count(*) from public.orders where workspace_id = p_workspace) >= p_limit then
    raise exception 'saved order limit' using errcode = 'OF003';
  end if;

  insert into public.orders as target (
    id, workspace_id, created_by, name, customer, status, order_date, due_date, garments, open_issues,
    doc, created_at, updated_at
  ) values (
    v_id, p_workspace, p_user, p_order ->> 'name', p_order ->> 'customer', p_order ->> 'status',
    nullif(p_order ->> 'orderDate', '')::date, nullif(p_order ->> 'dueDate', '')::date,
    p_garments, p_open_issues, p_order, (p_order ->> 'createdAt')::timestamptz, (p_order ->> 'updatedAt')::timestamptz
  )
  on conflict (id) do update set
    name = excluded.name, customer = excluded.customer, status = excluded.status,
    order_date = excluded.order_date, due_date = excluded.due_date,
    garments = excluded.garments, open_issues = excluded.open_issues,
    doc = excluded.doc, updated_at = excluded.updated_at, version = target.version + 1
  returning version into v_version;

  -- Only rows that changed are written, so autosaving a large order stays cheap.
  delete from public.order_items as item
    where item.order_id = v_id
      and not exists (select 1 from jsonb_array_elements(p_items) as entry where entry ->> 'id' = item.item_id)
      and v_version > 1;
  insert into public.order_items as target (
    order_id, item_id, workspace_id, position, product, color, size, quantity, excluded, data
  )
  select v_id, entry ->> 'id', p_workspace, place::integer, entry ->> 'product', entry ->> 'color',
    entry ->> 'size', (entry ->> 'quantity')::integer, (entry ->> 'excluded')::boolean, entry
  from jsonb_array_elements(p_items) with ordinality as list (entry, place)
  on conflict (order_id, item_id) do update set
    position = excluded.position, product = excluded.product, color = excluded.color,
    size = excluded.size, quantity = excluded.quantity, excluded = excluded.excluded, data = excluded.data
  where target.data is distinct from excluded.data or target.position <> excluded.position;

  return v_version;
end;
$$;

-- Reads the order and its items in one statement, so a save in between can't mix two versions.
create function public.load_order(p_workspace uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'version', stored.version,
    'order', stored.doc || jsonb_build_object('items', coalesce((
      select jsonb_agg(item.data order by item.position) from public.order_items as item where item.order_id = stored.id
    ), '[]'::jsonb))
  )
  from public.orders as stored
  where stored.id = p_id and stored.workspace_id = p_workspace;
$$;

create function public.patch_order(p_user uuid, p_workspace uuid, p_id uuid, p_patch jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_user) then
    raise exception 'not a member' using errcode = 'OF001';
  end if;
  update public.orders set
    name = coalesce(p_patch ->> 'name', name),
    customer = coalesce(p_patch ->> 'customer', customer),
    status = coalesce(p_patch ->> 'status', status),
    order_date = case when p_patch ? 'orderDate' then nullif(p_patch ->> 'orderDate', '')::date else order_date end,
    due_date = case when p_patch ? 'dueDate' then nullif(p_patch ->> 'dueDate', '')::date else due_date end,
    doc = doc || p_patch,
    updated_at = (p_patch ->> 'updatedAt')::timestamptz,
    version = version + 1
  where id = p_id and workspace_id = p_workspace;
  return found;
end;
$$;

-- The first default wins its place without ever leaving two.
create function public.save_business_profile(
  p_user uuid, p_workspace uuid, p_id uuid, p_data jsonb, p_limit integer
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
  v_default boolean := coalesce((p_data ->> 'isDefault')::boolean, false);
begin
  if not exists (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_user) then
    raise exception 'not a member' using errcode = 'OF001';
  end if;
  perform 1 from public.workspaces where id = p_workspace for update;
  select workspace_id into v_owner from public.business_profiles where id = p_id;
  if v_owner is not null and v_owner <> p_workspace then
    raise exception 'profile belongs elsewhere' using errcode = 'OF002';
  end if;
  if v_owner is null and (select count(*) from public.business_profiles where workspace_id = p_workspace) >= p_limit then
    raise exception 'profile limit' using errcode = 'OF003';
  end if;
  if v_default then
    update public.business_profiles
      set is_default = false, data = jsonb_set(data, '{isDefault}', 'false')
      where workspace_id = p_workspace and is_default and id <> p_id;
  end if;
  insert into public.business_profiles (id, workspace_id, name, is_default, data)
    values (p_id, p_workspace, p_data ->> 'name', v_default, p_data)
    on conflict (id) do update set
      name = excluded.name, is_default = excluded.is_default, data = excluded.data, updated_at = now();
end;
$$;

-- Exports ------------------------------------------------------------------------------------

-- Counts an order toward this month's exports. Exporting it again is free. Returns false when the
-- limit is reached. The lock stops two exports at the same moment from both taking the last place.
create function public.claim_export(p_subject text, p_period text, p_order uuid, p_limit integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_subject || p_period, 0));
  if exists (select 1 from public.export_usage where subject = p_subject and period = p_period and order_id = p_order) then
    return true;
  end if;
  if (select count(*) from public.export_usage where subject = p_subject and period = p_period) >= p_limit then
    return false;
  end if;
  insert into public.export_usage (subject, period, order_id) values (p_subject, p_period, p_order);
  -- Visitors are remembered for the current month only.
  delete from public.export_usage where subject like 'visitor:%' and period < p_period;
  return true;
end;
$$;

create function public.hit_rate_limit(p_key text, p_limit integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.rate_limits as target (key) values (p_key)
  on conflict (key) do update set
    count = case when target.window_start < now() - make_interval(secs => p_seconds) then 1 else target.count + 1 end,
    window_start = case when target.window_start < now() - make_interval(secs => p_seconds) then now() else target.window_start end
  returning count into v_count;
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;
  return v_count <= p_limit;
end;
$$;

-- Team ---------------------------------------------------------------------------------------

create function public.create_invitation(p_user uuid, p_workspace uuid, p_token_hash text, p_limit integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_user and role = 'owner'
  ) then
    raise exception 'not the owner' using errcode = 'OF001';
  end if;
  perform 1 from public.workspaces where id = p_workspace for update;
  delete from public.workspace_invitations where workspace_id = p_workspace and expires_at < now();
  if (select count(*) from public.workspace_members where workspace_id = p_workspace)
    + (select count(*) from public.workspace_invitations where workspace_id = p_workspace) >= p_limit then
    raise exception 'member limit' using errcode = 'OF003';
  end if;
  insert into public.workspace_invitations (workspace_id, token_hash) values (p_workspace, p_token_hash);
end;
$$;

-- An invitation works once. Returns the workspace joined, or null when the link is not valid.
create function public.accept_invitation(p_user uuid, p_token_hash text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  delete from public.workspace_invitations
    where token_hash = p_token_hash and expires_at > now()
    returning workspace_id into v_workspace;
  if v_workspace is null then
    return null;
  end if;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_workspace, p_user, 'member')
    on conflict do nothing;
  update public.profiles set active_workspace_id = v_workspace where id = p_user;
  return v_workspace;
end;
$$;

create function public.team_members(p_workspace uuid) returns table (user_id uuid, email text, role public.workspace_role)
language sql stable security definer set search_path = ''
as $$
  select member.user_id, account.email::text, member.role
  from public.workspace_members as member
  join auth.users as account on account.id = member.user_id
  where member.workspace_id = p_workspace
  order by member.role, member.created_at;
$$;

-- Only the server may call any of these.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
