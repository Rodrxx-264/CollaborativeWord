-- Ejecuta este script en Supabase SQL Editor.
create table if not exists public.documents (
  pin text primary key check (pin ~ '^[A-Z0-9]{10}$'),
  content text not null default '',
  title text not null default 'Documento sin título',
  page_size text not null default 'a4',
  orientation text not null default 'portrait',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.documents add column if not exists page_size text not null default 'a4';
alter table public.documents add column if not exists orientation text not null default 'portrait';

alter table public.documents enable row level security;

-- El cliente usa la clave publishable/anon mientras no haya Supabase Auth.
grant select, insert, update on table public.documents to anon, authenticated;

-- Acceso didáctico por PIN. Para producción, añade Auth y restringe estas políticas.
drop policy if exists "documents_select_by_pin" on public.documents;
drop policy if exists "documents_insert_by_pin" on public.documents;
drop policy if exists "documents_update_by_pin" on public.documents;
create policy "documents_select_by_pin" on public.documents for select to anon, authenticated using (true);
create policy "documents_insert_by_pin" on public.documents for insert to anon, authenticated with check (true);
create policy "documents_update_by_pin" on public.documents for update to anon, authenticated using (true) with check (true);

-- Realtime necesita que la tabla esté publicada.
alter publication supabase_realtime add table public.documents;
