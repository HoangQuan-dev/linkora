alter table public.blocks drop constraint blocks_type_check;
alter table public.blocks add constraint blocks_type_check
  check (type in ('link', 'social', 'text', 'image', 'service', 'faq', 'custom'));

-- Pictures: anyone can open one by its address, only the owner can add to their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('page-images', 'page-images', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']);

create policy "add own pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'page-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
