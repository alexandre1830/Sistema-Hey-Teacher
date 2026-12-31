-- PDF anexado ao pagamento (nota fiscal). Só o admin acessa: tabela e arquivos.
alter table public.payments
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size bigint;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payments', 'payments', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "Pagamentos: admin lê PDFs" on storage.objects for select to authenticated
  using (bucket_id = 'payments' and (select public.my_role()) = 'admin'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Pagamentos: admin envia PDFs" on storage.objects for insert to authenticated
  with check (bucket_id = 'payments' and (select public.my_role()) = 'admin'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Pagamentos: admin exclui PDFs" on storage.objects for delete to authenticated
  using (bucket_id = 'payments' and (select public.my_role()) = 'admin'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
