-- Ficha do professor: dados pessoais, chave PIX e observações, só para o admin.
-- Já aplicada no projeto em 2026-12-15 (registro; não precisa rodar de novo).

-- Nome e telefone continuam em profiles (o professor também os edita no próprio perfil).
-- Os dados daqui são apagados junto com a conta do professor.
create table public.teacher_details (
  teacher_id uuid primary key references auth.users(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  birth_date date,
  email      text,          -- contato, quando é outro; o login fica em auth.users
  address    text,
  pix_key    text,
  notes      text,
  updated_at timestamptz not null default now()
);

create index on public.teacher_details (user_id);

alter table public.teacher_details enable row level security;
revoke all on public.teacher_details from anon, authenticated;
grant select, insert, update, delete on public.teacher_details to authenticated;

-- Só o admin, e só para professores da escola dele
create policy "Fichas dos professores próprias" on public.teacher_details
  for all to authenticated
  using ((select auth.uid()) = user_id and (select public.my_role()) = 'admin')
  with check ((select auth.uid()) = user_id and (select public.my_role()) = 'admin'
    and exists (select 1 from public.profiles p
                where p.id = teacher_id and p.school_id = (select auth.uid()) and p.role = 'teacher'));

-- O admin corrige nome e telefone dos professores da escola
-- (papel e escola não podem ser alterados: as colunas não têm permissão de UPDATE)
create policy "Admin: editar professores da escola" on public.profiles
  for update to authenticated
  using ((select public.my_role()) = 'admin' and role = 'teacher' and school_id = (select auth.uid()))
  with check (role = 'teacher' and school_id = (select auth.uid()));
