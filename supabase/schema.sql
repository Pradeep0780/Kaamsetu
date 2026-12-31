-- KAAMSETU — Supabase schema for the cloud backend.
--
-- Mirrors the LIVE kaamsetu project (ref tjuqkztnlyvydbhfikxe, region ap-south-1)
-- as inspected on 2026-12-28: four tables, each with a client-generated TEXT id,
-- a `user_id` column defaulting to auth.uid(), RLS enabled, and one ALL policy
-- (`<table>_owner`) scoping every row to its owner (user_id = auth.uid()).
-- Run this in the Supabase SQL editor (or `supabase db push`) to recreate an
-- equivalent backend from scratch; every statement is idempotent. Fresh installs
-- additionally get a FK to auth.users (cascade) and a `kind` check constraint —
-- the live tables behave identically for everything the app sends or reads.
--
-- The app (assets/js/core.js) upserts rows by `id` without sending user_id;
-- the column default auth.uid() fills it, and the WITH CHECK policy accepts
-- only rows owned by the caller. `select('*')` is likewise RLS-scoped.

-- ---------- tables ----------
create table if not exists sales (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  title      text not null,
  category   text not null default 'Sales',
  amount     numeric not null,
  cost       numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists expenses (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  title      text not null,
  category   text not null default 'Other',
  amount     numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists investments (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  title      text not null,
  category   text not null default 'Equipment',
  amount     numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists loans (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('lend', 'borrow')),
  party      text not null,
  amount     numeric not null,
  date       date not null,
  due        date,
  note       text not null default '',
  repayments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- indexes ----------
create index if not exists sales_user_date       on sales (user_id, date);
create index if not exists expenses_user_date    on expenses (user_id, date);
create index if not exists investments_user_date on investments (user_id, date);
create index if not exists loans_user_date       on loans (user_id, date);

-- ---------- row-level security: a shop only sees its own rows ----------
do $$
declare t text;
begin
  foreach t in array array['sales','expenses','investments','loans']
  loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists %I on %I;', t || '_owner', t);
    execute format('create policy %I on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid());', t || '_owner', t);
  end loop;
end $$;

-- ---------- optional: multi-device conflict safety ----------
-- The live database does NOT have updated_at. If more than one device edits the
-- same row, the last push silently wins. To detect conflicts properly, add:
--
--   alter table sales       add column if not exists updated_at timestamptz not null default now();
--   alter table expenses    add column if not exists updated_at timestamptz not null default now();
--   alter table investments add column if not exists updated_at timestamptz not null default now();
--   alter table loans       add column if not exists updated_at timestamptz not null default now();
--
-- then reconcile against the server (e.g. WHERE id = $1 AND updated_at < my_snapshot)
-- before deleting/overwriting (see the concurrency note in assets/js/core.js).

-- ---------- bills (OPTIONAL — enables cloud sync of the Bill/Invoice feature) ----------
-- The app works without this table: bills then stay in the browser (localStorage)
-- while the linked sale row still syncs through `sales`. Run this once in the
-- Supabase SQL editor to turn on full bill sync. Idempotent.
create table if not exists bills (
  id              text primary key,
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  number          text not null,
  date            date not null,
  sales_id        text not null default '',
  customer_name   text not null default '',
  customer_phone  text not null default '',
  customer_address text not null default '',
  items           jsonb not null default '[]'::jsonb,
  discount        numeric not null default 0,
  cost            numeric not null default 0,
  note            text not null default '',
  total           numeric not null default 0,
  created_at      timestamptz not null default now()
);

create index if not exists bills_user_date on bills (user_id, date);

alter table bills enable row level security;
drop policy if exists bills_owner on bills;
create policy bills_owner on bills for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- stock (OPTIONAL — enables cloud sync for Stock & Smart Bill Scanner) ----------
-- The app works without this table: stock stays in the browser (localStorage).
-- Run this once in the Supabase SQL editor to save scanned & manual stock to the cloud.
create table if not exists stock (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  category    text not null default 'General',
  qty         numeric not null default 0,
  unit        text not null default 'pcs',
  buy_price   numeric not null default 0,
  sell_price  numeric not null default 0,
  min_qty     numeric not null default 5,
  created_at  timestamptz not null default now()
);

create index if not exists stock_user_name on stock (user_id, name);

alter table stock enable row level security;
drop policy if exists stock_owner on stock;
create policy stock_owner on stock for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- custom_requests (Website & Poster orders + hidden Admin Panel) ----------
-- Any signed-in shopkeeper can submit and view only their own requests.
-- Only pradeepkumarkumar0780@gmail.com can view all, update status/delivery_url, and delete.
create table if not exists custom_requests (
  id             text primary key,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email     text not null default '',
  need           text not null default 'both',
  shop_name      text not null,
  owner_name     text not null default '',
  phone          text not null default '',
  mode           text not null default 'sell',
  theme          text not null default 'emerald',
  ui_style       text not null default 'modern',
  poster_format  text not null default 'square',
  tagline        text not null default '',
  offer          text not null default '',
  address        text not null default '',
  hours          text not null default '',
  upi_id         text not null default '',
  items_text     text not null default '',
  notes          text not null default '',
  status         text not null default 'pending',
  admin_note     text not null default '',
  delivery_url   text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists custom_requests_created_at on custom_requests (created_at desc);
create index if not exists custom_requests_user on custom_requests (user_id, created_at desc);

alter table custom_requests enable row level security;

drop policy if exists custom_requests_insert_own on custom_requests;
create policy custom_requests_insert_own on custom_requests
  for insert with check (user_id = auth.uid());

drop policy if exists custom_requests_select_own_or_admin on custom_requests;
create policy custom_requests_select_own_or_admin on custom_requests
  for select using (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists custom_requests_update_admin on custom_requests;
create policy custom_requests_update_admin on custom_requests
  for update using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  ) with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists custom_requests_delete_admin on custom_requests;
create policy custom_requests_delete_admin on custom_requests
  for delete using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

-- ---------- admin_get_shops_overview (Admin-only RPC for Shops & Shopkeepers table) ----------
create or replace function public.admin_get_shops_overview()
returns table (
  user_id uuid,
  email text,
  owner_name text,
  shop_name text,
  gst text,
  provider text,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  phone text,
  address text,
  business_mode text,
  sales_count bigint,
  sales_revenue numeric,
  sales_cost numeric,
  expenses_count bigint,
  expenses_total numeric,
  investments_count bigint,
  investments_total numeric,
  loans_count bigint,
  bills_count bigint,
  bills_total numeric,
  stock_count bigint,
  requests_total bigint,
  requests_pending bigint,
  requests_done bigint
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'pradeepkumarkumar0780@gmail.com' then
    raise exception 'Forbidden: admin access only' using errcode = '42501';
  end if;

  return query
  with req_agg as (
    select
      cr.user_id,
      count(*)::bigint as requests_total,
      count(*) filter (where cr.status in ('pending', 'in_progress'))::bigint as requests_pending,
      count(*) filter (where cr.status in ('completed', 'delivered'))::bigint as requests_done,
      (array_agg(cr.shop_name order by cr.created_at desc) filter (where nullif(trim(cr.shop_name), '') is not null))[1] as req_shop_name,
      (array_agg(cr.owner_name order by cr.created_at desc) filter (where nullif(trim(cr.owner_name), '') is not null))[1] as req_owner_name,
      (array_agg(cr.phone order by cr.created_at desc) filter (where nullif(trim(cr.phone), '') is not null))[1] as req_phone,
      (array_agg(cr.address order by cr.created_at desc) filter (where nullif(trim(cr.address), '') is not null))[1] as req_address,
      (array_agg(cr.mode order by cr.created_at desc) filter (where nullif(trim(cr.mode), '') is not null))[1] as req_mode
    from public.custom_requests cr
    group by cr.user_id
  ),
  sales_agg as (
    select s.user_id, count(*)::bigint as cnt, coalesce(sum(s.amount), 0) as rev, coalesce(sum(s.cost), 0) as cst
    from public.sales s
    group by s.user_id
  ),
  exp_agg as (
    select e.user_id, count(*)::bigint as cnt, coalesce(sum(e.amount), 0) as total
    from public.expenses e
    group by e.user_id
  ),
  inv_agg as (
    select i.user_id, count(*)::bigint as cnt, coalesce(sum(i.amount), 0) as total
    from public.investments i
    group by i.user_id
  ),
  loan_agg as (
    select l.user_id, count(*)::bigint as cnt
    from public.loans l
    group by l.user_id
  ),
  bill_agg as (
    select b.user_id, count(*)::bigint as cnt, coalesce(sum(b.total), 0) as total
    from public.bills b
    group by b.user_id
  ),
  stock_agg as (
    select st.user_id, count(*)::bigint as cnt
    from public.stock st
    group by st.user_id
  )
  select
    u.id as user_id,
    coalesce(u.email, '')::text as email,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'name'), ''), ra.req_owner_name, '')::text as owner_name,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'shop'), ''), ra.req_shop_name, 'My Shop')::text as shop_name,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'gst'), ''), '')::text as gst,
    coalesce(u.raw_app_meta_data ->> 'provider', 'email')::text as provider,
    u.created_at as joined_at,
    u.last_sign_in_at as last_sign_in_at,
    coalesce(ra.req_phone, '')::text as phone,
    coalesce(ra.req_address, '')::text as address,
    coalesce(ra.req_mode, '')::text as business_mode,
    coalesce(sa.cnt, 0)::bigint as sales_count,
    coalesce(sa.rev, 0)::numeric as sales_revenue,
    coalesce(sa.cst, 0)::numeric as sales_cost,
    coalesce(ea.cnt, 0)::bigint as expenses_count,
    coalesce(ea.total, 0)::numeric as expenses_total,
    coalesce(ia.cnt, 0)::bigint as investments_count,
    coalesce(ia.total, 0)::numeric as investments_total,
    coalesce(la.cnt, 0)::bigint as loans_count,
    coalesce(ba.cnt, 0)::bigint as bills_count,
    coalesce(ba.total, 0)::numeric as bills_total,
    coalesce(sta.cnt, 0)::bigint as stock_count,
    coalesce(ra.requests_total, 0)::bigint as requests_total,
    coalesce(ra.requests_pending, 0)::bigint as requests_pending,
    coalesce(ra.requests_done, 0)::bigint as requests_done
  from auth.users u
  left join req_agg ra on ra.user_id = u.id
  left join sales_agg sa on sa.user_id = u.id
  left join exp_agg ea on ea.user_id = u.id
  left join inv_agg ia on ia.user_id = u.id
  left join loan_agg la on la.user_id = u.id
  left join bill_agg ba on ba.user_id = u.id
  left join stock_agg sta on sta.user_id = u.id
  where lower(coalesce(u.email, '')) <> 'pradeepkumarkumar0780@gmail.com'
  order by u.created_at desc;
end;
$$;

revoke all on function public.admin_get_shops_overview() from public, anon;
grant execute on function public.admin_get_shops_overview() to authenticated;

-- ---------- notifications (One-way Admin -> Shopkeeper messages) ----------
-- Shopkeepers can ONLY SELECT broadcasts (recipient_id IS NULL) and messages addressed to them.
-- They cannot insert, reply, edit, or delete. Only pradeepkumarkumar0780@gmail.com can send/manage.
create table if not exists public.notifications (
  id              text primary key,
  recipient_id    uuid references auth.users(id) on delete cascade,
  recipient_email text not null default '',
  title           text not null,
  body            text not null,
  tone            text not null default 'info' check (tone in ('info', 'good', 'warn')),
  sender_email    text not null default 'pradeepkumarkumar0780@gmail.com',
  created_at      timestamptz not null default now()
);

create index if not exists notifications_created_at on public.notifications (created_at desc);
create index if not exists notifications_recipient on public.notifications (recipient_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own_or_admin on public.notifications;
create policy notifications_select_own_or_admin on public.notifications
  for select using (
    recipient_id is null
    or recipient_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists notifications_insert_admin on public.notifications;
create policy notifications_insert_admin on public.notifications
  for insert with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists notifications_update_admin on public.notifications;
create policy notifications_update_admin on public.notifications
  for update using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  ) with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists notifications_delete_admin on public.notifications;
create policy notifications_delete_admin on public.notifications
  for delete using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

-- ---------- posters storage & poster_url columns (Admin upload -> Shopkeeper view/download) ----------
alter table public.custom_requests
  add column if not exists poster_url text not null default '';

alter table public.notifications
  add column if not exists poster_url text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'posters',
  'posters',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists posters_public_read on storage.objects;
create policy posters_public_read on storage.objects
  for select using (bucket_id = 'posters');

drop policy if exists posters_admin_insert on storage.objects;
create policy posters_admin_insert on storage.objects
  for insert with check (
    bucket_id = 'posters'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists posters_admin_update on storage.objects;
create policy posters_admin_update on storage.objects
  for update using (
    bucket_id = 'posters'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  ) with check (
    bucket_id = 'posters'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists posters_admin_delete on storage.objects;
create policy posters_admin_delete on storage.objects
  for delete using (
    bucket_id = 'posters'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

-- ---------- shop_locations (Shopkeeper addresses & map coordinates for Admin Map) ----------
create table if not exists public.shop_locations (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email       text not null default '',
  shop_name   text not null default '',
  owner_name  text not null default '',
  phone       text not null default '',
  address     text not null default '',
  area        text not null default '',
  city        text not null default '',
  pincode     text not null default '',
  lat         double precision,
  lng         double precision,
  updated_at  timestamptz not null default now()
);

create index if not exists shop_locations_area on public.shop_locations (area, city);

alter table public.shop_locations enable row level security;

drop policy if exists shop_locations_select_own_or_admin on public.shop_locations;
create policy shop_locations_select_own_or_admin on public.shop_locations
  for select using (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists shop_locations_insert_own_or_admin on public.shop_locations;
create policy shop_locations_insert_own_or_admin on public.shop_locations
  for insert with check (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists shop_locations_update_own_or_admin on public.shop_locations;
create policy shop_locations_update_own_or_admin on public.shop_locations
  for update using (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  ) with check (
    user_id = auth.uid()
    or lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );

drop policy if exists shop_locations_delete_admin on public.shop_locations;
create policy shop_locations_delete_admin on public.shop_locations
  for delete using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'pradeepkumarkumar0780@gmail.com'
  );




