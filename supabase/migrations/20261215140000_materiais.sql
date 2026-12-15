-- Página Materiais: pastas, materiais e PDFs. O admin gerencia; o professor só lê.
-- Já aplicada no projeto em 2026-12-15 (registro; não precisa rodar de novo).

create table public.material_folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  parent_id  uuid references public.material_folders(id) on delete set null,
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);

create table public.materials (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  folder_id   uuid references public.material_folders(id) on delete set null,
  title       text not null check (length(trim(title)) > 0),
  description text,
  link        text check (link ~* '^https?://'),
  file_path   text,
  file_name   text,
  file_size   bigint,
  created_at  timestamptz not null default now(),
  check (link is not null or file_path is not null)
);

create index on public.material_folders (user_id);
create index on public.material_folders (parent_id);
create index on public.materials (user_id);
create index on public.materials (folder_id);

alter table public.material_folders enable row level security;
alter table public.materials        enable row level security;

revoke all on public.material_folders, public.materials from anon;
revoke all on public.material_folders, public.materials from authenticated;
grant select, insert, update, delete on public.material_folders, public.materials to authenticated;

create policy "Pastas de materiais próprias" on public.material_folders
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Professor: ler pastas de materiais" on public.material_folders
  for select to authenticated
  using ((select public.my_role()) = 'teacher' and user_id = (select public.my_school()));

create policy "Materiais próprios" on public.materials
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Professor: ler materiais" on public.materials
  for select to authenticated
  using ((select public.my_role()) = 'teacher' and user_id = (select public.my_school()));

-- PDFs: bucket privado, até 50 MB; caminho <id da escola>/<arquivo>.pdf
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 52428800, array['application/pdf']);

create policy "Materiais: ler PDFs da escola" on storage.objects
  for select to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select public.my_school())::text);
create policy "Materiais: admin envia PDFs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'materials' and (select public.my_role()) = 'admin'
    and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Materiais: admin exclui PDFs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'materials' and (select public.my_role()) = 'admin'
    and (storage.foldername(name))[1] = (select auth.uid())::text);
