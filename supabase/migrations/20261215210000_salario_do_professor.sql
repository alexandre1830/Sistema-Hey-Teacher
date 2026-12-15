-- Página Finanças do professor: só o que entra na conta do próprio salário.
-- Já aplicada no projeto em 2026-12-15 (registro; não precisa rodar de novo).
-- Não vão: nomes de alunos, mensalidades, dados de outros professores nem as observações do repasse.
create or replace function public.my_salary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select p.id, p.school_id from public.profiles p
     where p.id = (select auth.uid()) and p.role = 'teacher' and p.school_id is not null
  ), mine as (
    select s.* from public.students s, me
     where s.user_id = me.school_id and public.teaches_student(s.id)
  )
  select jsonb_build_object(
    'teacher_id', me.id,
    'rates', coalesce((
      select jsonb_agg(jsonb_build_object('teacher_id', r.teacher_id, 'amount', r.amount, 'valid_from', r.valid_from))
        from public.teacher_rates r
       where r.teacher_id = me.id and r.user_id = me.school_id), '[]'),
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'teacher_id', p.teacher_id, 'reference', p.reference,
                                          'amount', p.amount, 'paid_date', p.paid_date, 'method', p.method)
                       order by p.paid_date)
        from public.teacher_payouts p
       where p.teacher_id = me.id and p.user_id = me.school_id), '[]'),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'teacher_id', c.teacher_id, 'schedules', c.schedules))
        from public.classes c
       where c.teacher_id = me.id and c.user_id = me.school_id), '[]'),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'class_id', s.class_id, 'teacher_id', s.teacher_id,
                                          'schedules', s.schedules, 'status', s.status,
                                          'contract_start', s.contract_start, 'contract_end', s.contract_end))
        from mine s), '[]'),
    -- As aulas dele (mesmo de aluno que já mudou de professor), as dos alunos atuais
    -- (a de hoje pode ter sido lançada antes da troca) e as reposições das aulas dele
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'student_id', a.student_id, 'class_id', a.class_id,
                                          'teacher_id', a.teacher_id, 'date', a.date, 'status', a.status,
                                          'makeup_for', a.makeup_for, 'created_at', a.created_at))
        from public.attendance a
       where a.user_id = me.school_id
         and (a.teacher_id = me.id
              or a.student_id in (select s.id from mine s)
              or a.makeup_for in (select b.id from public.attendance b where b.teacher_id = me.id))), '[]')
  )
  from me
$$;

revoke all on function public.my_salary() from public, anon;
grant execute on function public.my_salary() to authenticated;
