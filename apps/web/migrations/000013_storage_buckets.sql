-- Supabase Storage Buckets for Talent Link / HR Assistant
--
-- This migration creates the storage buckets required for file uploads.
-- Run this in the Supabase SQL Editor or via `supabase db push`.
--
-- Buckets:
--   resumes         (private)       — candidate CVs
--   candidate-photos (public-read)  — candidate profile photos
--   certificates    (private)       — candidate certificates
--   national-ids    (admin-only)    — candidate national ID documents
--   videos          (private)       — candidate introduction videos
--
-- Storage Policies (apply after bucket creation):
--   candidates: CRUD own folder {profileId}/*
--   employers:  read candidate-photos only
--   admins:     read all buckets

-- Create buckets (if not exists)
insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('candidate-photos', 'candidate-photos', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('certificates', 'certificates', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('national-ids', 'national-ids', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('videos', 'videos', false)
on conflict (id) do nothing;

-- Policy: candidates can CRUD files in their own folder
-- (folder = first path segment = profileId)
create policy "candidates_crud_own_folder"
  on storage.objects for all
  using (
    bucket_id in ('resumes', 'candidate-photos', 'certificates', 'national-ids', 'videos')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('resumes', 'candidate-photos', 'certificates', 'national-ids', 'videos')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Policy: employers can read candidate-photos only
create policy "employers_read_photos"
  on storage.objects for select
  using (bucket_id = 'candidate-photos');

-- Policy: admins can read all buckets
-- (requires admin role in auth.users raw_app_meta_data or user_roles table)
create policy "admins_read_all"
  on storage.objects for select
  using (
    exists (
      select 1 from user_roles ur
      where ur.user_id = auth.uid() and ur.role = 'admin'
    )
  );