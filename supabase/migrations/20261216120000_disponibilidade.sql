-- Página Disponibilidade: horários livres e ocupados informados por cada professor (e pelo admin, que também dá aula).
-- Já aplicada no projeto em 2026-12-16 (registro; não precisa rodar de novo).
create table public.teacher_availability (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,        -- escola
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  status     text not null check (status in ('free', 'busy')),
  weekday    smallint check (weekday between 0 and 6),                         -- toda semana (0 = domingo)
  date       date,                                                             -- só neste dia
  start_time time not null,
  end_time   time not null,
  created_at timestamptz not null default now(),
  constraint teacher_availability_when check (num_nonnulls(weekday, date) = 1),
  constraint teacher_availability_order check (end_time > start_time)
);

create index teacher_availability_teacher_idx on public.teacher_availability (teacher_id);
create index teacher_availability_school_idx  on public.teacher_availability (user_id);

alter table public.teacher_availability enable row level security;
revoke all on public.teacher_availability from anon;

-- Cada um lê e altera só os próprios horários; o admin também lê os dos professores da escola.
create policy "Disponibilidade: ler" on public.teacher_availability
  for select to authenticated
  using (user_id = (select public.my_school())
         and (teacher_id = (select auth.uid()) or (select public.my_role()) = 'admin'));

create policy "Disponibilidade: criar a própria" on public.teacher_availability
  for insert to authenticated
  with check (teacher_id = (select auth.uid()) and user_id = (select public.my_school()));

create policy "Disponibilidade: alterar a própria" on public.teacher_availability
  for update to authenticated
  using (teacher_id = (select auth.uid()) and user_id = (select public.my_school()))
  with check (teacher_id = (select auth.uid()) and user_id = (select public.my_school()));

create policy "Disponibilidade: excluir a própria" on public.teacher_availability
  for delete to authenticated
  using (teacher_id = (select auth.uid()) and user_id = (select public.my_school()));
