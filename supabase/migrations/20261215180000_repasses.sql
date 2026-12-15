-- Repasse dos professores: valor por aula (com histórico), pagamentos e reposições.
-- Já aplicada no projeto em 2026-12-15 (registro; não precisa rodar de novo).

-- Responsável pela aula no dia em que foi registrada (vazio = o próprio admin) e
-- ligação da reposição com a falta justificada que ela repõe.
-- teacher_id não tem chave estrangeira de propósito: remover o acesso de um professor
-- apaga a conta, mas o histórico do que ele deu de aula precisa continuar.
alter table public.attendance
  add column teacher_id uuid,
  add column makeup_for uuid unique references public.attendance(id) on delete set null,
  add constraint attendance_makeup_not_self check (makeup_for is distinct from id);

create index attendance_teacher_date_idx on public.attendance (teacher_id, date);

-- O banco preenche o responsável: professor da turma ou, na aula individual, o do aluno.
-- Trocar o professor depois não muda as aulas já registradas.
create or replace function public.set_attendance_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.class_id is not distinct from old.class_id
     and new.student_id = old.student_id then
    new.teacher_id := old.teacher_id;
  elsif tg_op = 'UPDATE' and new.class_id is null and old.class_id is not null
     and new.student_id = old.student_id then
    new.teacher_id := old.teacher_id;   -- turma excluída: a aula continua de quem deu
  else
    new.teacher_id := (
      select case when coalesce(new.class_id, s.class_id) is not null
                  then (select c.teacher_id from public.classes c where c.id = coalesce(new.class_id, s.class_id))
                  else s.teacher_id end
      from public.students s where s.id = new.student_id);
  end if;

  if new.makeup_for is not null and not exists (
       select 1 from public.attendance a
       where a.id = new.makeup_for and a.student_id = new.student_id and a.user_id = new.user_id) then
    raise exception 'A reposição precisa ser do mesmo aluno da falta.';
  end if;
  return new;
end $$;

revoke all on function public.set_attendance_teacher() from public, anon, authenticated;

create trigger set_attendance_teacher
  before insert or update on public.attendance
  for each row execute function public.set_attendance_teacher();

-- Valor por aula de cada professor. Cada mudança é uma linha nova: a aula vale o
-- valor em vigor na data dela, então o passado não muda.
create table public.teacher_rates (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  teacher_id   uuid not null,
  teacher_name text not null default '',
  amount       numeric(10,2) not null check (amount >= 0),
  valid_from   date not null,
  created_at   timestamptz not null default now(),
  unique (user_id, teacher_id, valid_from)
);

-- Repasses pagos (pode haver mais de um no mês)
create table public.teacher_payouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  teacher_id   uuid not null,
  teacher_name text not null default '',
  reference    text not null check (reference ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount       numeric(10,2) not null check (amount > 0),
  paid_date    date not null,
  method       text,
  notes        text,
  created_at   timestamptz not null default now()
);

create index on public.teacher_payouts (user_id, reference);

alter table public.teacher_rates   enable row level security;
alter table public.teacher_payouts enable row level security;

revoke all on public.teacher_rates, public.teacher_payouts from anon, authenticated;
grant select, insert, update, delete on public.teacher_rates, public.teacher_payouts to authenticated;

-- Só o admin da escola
create policy "Valores por aula próprios" on public.teacher_rates
  for all to authenticated
  using ((select auth.uid()) = user_id and (select public.my_role()) = 'admin')
  with check ((select auth.uid()) = user_id and (select public.my_role()) = 'admin');
create policy "Repasses próprios" on public.teacher_payouts
  for all to authenticated
  using ((select auth.uid()) = user_id and (select public.my_role()) = 'admin')
  with check ((select auth.uid()) = user_id and (select public.my_role()) = 'admin');
