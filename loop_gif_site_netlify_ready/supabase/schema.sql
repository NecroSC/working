-- Run this entire script in Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) between 3 and 24),
  created_at timestamptz not null default now()
);

create table if not exists public.gifs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[A-Za-z0-9]{8}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  tags text[] not null default '{}',
  file_path text not null,
  file_url text not null,
  created_at timestamptz not null default now()
);

create index if not exists gifs_created_at_idx on public.gifs (created_at desc);
create index if not exists gifs_user_id_idx on public.gifs (user_id);
create index if not exists gifs_tags_idx on public.gifs using gin (tags);

alter table public.profiles enable row level security;
alter table public.gifs enable row level security;

create policy "Profiles are public to read"
on public.profiles for select using (true);

create policy "Users can create their own profile"
on public.profiles for insert to authenticated
with check (auth.uid() = id);

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using (auth.uid() = id) with check (auth.uid() = id);

create policy "GIFs are public to read"
on public.gifs for select using (true);

create policy "Signed-in users can publish GIFs as themselves"
on public.gifs for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own GIFs"
on public.gifs for update to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users can delete their own GIFs"
on public.gifs for delete to authenticated
using (auth.uid() = user_id);

-- Automatically create a public profile when a new account is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_username text;
begin
  chosen_username := coalesce(
    nullif(new.raw_user_meta_data ->> 'username', ''),
    'user_' || substr(new.id::text, 1, 8)
  );

  insert into public.profiles (id, username)
  values (new.id, chosen_username)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Create the public storage bucket in the Supabase dashboard:
-- Storage > New bucket > name: gif-files > Public bucket: ON
-- Then add these Storage policies (SQL below).
create policy "Anyone can view public GIF files"
on storage.objects for select
using (bucket_id = 'gif-files');

create policy "Signed-in users can upload GIF files to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'gif-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can delete their own GIF files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'gif-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);
