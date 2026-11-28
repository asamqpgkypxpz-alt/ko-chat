-- كو شات: نفّذ هذا الملف في Supabase SQL Editor
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'عضو كو',
  avatar_url text,
  bio text,
  is_vip boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  topic text,
  is_private boolean not null default false,
  owner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(room_id,user_id)
);

create table if not exists public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  followed_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  check (follower_id <> followed_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.rooms(id) on delete cascade,
  recipient_label text,
  body text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  check (body <> '' or image_url is not null)
);

create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  coins bigint not null default 0 check(coins >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null,
  coin_cost integer not null check(coin_cost > 0),
  active boolean not null default true
);

create table if not exists public.gift_transactions (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references public.profiles(id) on delete set null,
  receiver_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.rooms(id) on delete set null,
  gift_id uuid references public.gifts(id) on delete set null,
  coins_spent integer not null check(coins_spent > 0),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.follows enable row level security;
alter table public.messages enable row level security;
alter table public.wallets enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_transactions enable row level security;

create policy "profiles readable by authenticated" on public.profiles for select to authenticated using (true);
create policy "user updates own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
create policy "user creates own profile" on public.profiles for insert to authenticated with check (auth.uid()=id);
create policy "rooms visible to authenticated" on public.rooms for select to authenticated using (not is_private or owner_id=auth.uid() or exists(select 1 from public.room_members m where m.room_id=id and m.user_id=auth.uid()));
create policy "authenticated create rooms" on public.rooms for insert to authenticated with check (owner_id=auth.uid());
create policy "room owners update" on public.rooms for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create policy "room membership visible" on public.room_members for select to authenticated using (true);
create policy "join self" on public.room_members for insert to authenticated with check (user_id=auth.uid());
create policy "leave self" on public.room_members for delete to authenticated using (user_id=auth.uid());
create policy "follows visible" on public.follows for select to authenticated using (true);
create policy "follow self" on public.follows for insert to authenticated with check (follower_id=auth.uid());
create policy "unfollow self" on public.follows for delete to authenticated using (follower_id=auth.uid());
create policy "read messages when signed in" on public.messages for select to authenticated using (sender_id=auth.uid() or room_id is not null or recipient_label is not null);
create policy "send own messages" on public.messages for insert to authenticated with check (sender_id=auth.uid());
create policy "wallet own read" on public.wallets for select to authenticated using (user_id=auth.uid());
create policy "gifts readable" on public.gifts for select to authenticated using (active=true);
create policy "gift transactions visible to involved" on public.gift_transactions for select to authenticated using (sender_id=auth.uid() or receiver_id=auth.uid());

-- إنشاء ملف شخصي ومحفظة تلقائياً عند التسجيل
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'display_name','عضو كو'));
  insert into public.wallets(user_id,coins) values(new.id,100);
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

insert into public.gifts(name,emoji,coin_cost) values
('وردة','🌹',10),('قلب','💖',20),('نجمة','⭐',50),('تاج','👑',100)
on conflict do nothing;

-- فعّل Realtime لجدول messages من Database > Replication في لوحة Supabase.
-- أنشئ Storage bucket باسم chat-media، واضبط سياسات الرفع بحيث يرفع كل مستخدم إلى مجلد يحمل UUID الخاص به.
