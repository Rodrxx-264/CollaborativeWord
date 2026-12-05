-- Ejecuta este script en Supabase SQL Editor.
create table if not exists public.documents (
  pin text primary key check (pin ~ '^[A-Z0-9]{10}$'),
  content text not null default '',
  title text not null default 'Documento sin título',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.documents enable row level security;

-- Acceso didáctico por PIN. Para producción, añade Auth y restringe estas políticas.
create policy "documents_select_by_pin" on public.documents for select using (true);
create policy "documents_insert_by_pin" on public.documents for insert with check (true);
create policy "documents_update_by_pin" on public.documents for update using (true) with check (true);

-- Realtime necesita que la tabla esté publicada.
alter publication supabase_realtime add table public.documents;
