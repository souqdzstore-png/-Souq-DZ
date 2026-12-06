-- Souq DZ initial Supabase schema
-- Apply in Supabase SQL Editor. No real-money payout is executed by this schema.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  wilaya text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  price_dzd integer not null check (price_dzd >= 0),
  category text not null,
  wilaya text not null,
  image_urls text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected','sold')),
  created_at timestamptz not null default now()
);

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  image_url text,
  target_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paused','finished')),
  created_at timestamptz not null default now()
);

create table if not exists public.reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null check (points > 0),
  reason text not null,
  reference_id uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected','reversed')),
  created_at timestamptz not null default now()
);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_dzd integer not null check (amount_dzd >= 900),
  method text not null check (method in ('CCP','BaridiMob')),
  receiving_details text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.vip_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('week','month','quarter','year')),
  amount_dzd integer not null check (amount_dzd > 0),
  payment_reference text,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','expired')),
  created_at timestamptz not null default now()
);

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique(product_id, reviewer_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.reward_ledger enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.vip_orders enable row level security;
alter table public.product_reviews enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Profiles readable by authenticated users" on public.profiles;
create policy "Profiles readable by authenticated users" on public.profiles for select to authenticated using (true);
drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles for all to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Approved products public, owners see own" on public.products;
create policy "Approved products public, owners see own" on public.products for select using (status = 'approved' or auth.uid() = seller_id);
drop policy if exists "Users create own products" on public.products;
create policy "Users create own products" on public.products for insert to authenticated with check (auth.uid() = seller_id);
drop policy if exists "Owners update own pending products" on public.products;
create policy "Owners update own pending products" on public.products for update to authenticated using (auth.uid() = seller_id and status = 'pending') with check (auth.uid() = seller_id and status = 'pending');

drop policy if exists "Approved ads public, owners see own" on public.ad_campaigns;
create policy "Approved ads public, owners see own" on public.ad_campaigns for select using (status = 'approved' or auth.uid() = owner_id);
drop policy if exists "Users submit own ads" on public.ad_campaigns;
create policy "Users submit own ads" on public.ad_campaigns for insert to authenticated with check (auth.uid() = owner_id);

drop policy if exists "Users read own reward ledger" on public.reward_ledger;
create policy "Users read own reward ledger" on public.reward_ledger for select to authenticated using (auth.uid() = user_id);
-- Reward entries are server/admin-created only; clients cannot insert or alter balances.

drop policy if exists "Users read own withdrawals" on public.withdrawal_requests;
create policy "Users read own withdrawals" on public.withdrawal_requests for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users submit own withdrawals" on public.withdrawal_requests;
create policy "Users submit own withdrawals" on public.withdrawal_requests for insert to authenticated with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Users read own VIP orders" on public.vip_orders;
create policy "Users read own VIP orders" on public.vip_orders for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users submit own VIP orders" on public.vip_orders;
create policy "Users submit own VIP orders" on public.vip_orders for insert to authenticated with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Approved reviews public, authors see own" on public.product_reviews;
create policy "Approved reviews public, authors see own" on public.product_reviews for select using (status = 'approved' or auth.uid() = reviewer_id);
drop policy if exists "Users submit own reviews" on public.product_reviews;
create policy "Users submit own reviews" on public.product_reviews for insert to authenticated with check (auth.uid() = reviewer_id and status = 'pending');

drop policy if exists "Conversation participants read messages" on public.messages;
create policy "Conversation participants read messages" on public.messages for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);
drop policy if exists "Users send messages as themselves" on public.messages;
create policy "Users send messages as themselves" on public.messages for insert to authenticated with check (auth.uid() = sender_id and sender_id <> recipient_id);

create index if not exists products_status_created_idx on public.products(status, created_at desc);
create index if not exists products_seller_idx on public.products(seller_id);
create index if not exists ads_status_dates_idx on public.ad_campaigns(status, starts_at, ends_at);
create index if not exists reward_ledger_user_idx on public.reward_ledger(user_id, created_at desc);
create index if not exists withdrawals_user_idx on public.withdrawal_requests(user_id, created_at desc);
create index if not exists messages_participants_idx on public.messages(sender_id, recipient_id, created_at desc);

-- IMPORTANT: configure a private admin role / server-side moderation before production.
-- Never expose the Supabase service_role key in browser code.
