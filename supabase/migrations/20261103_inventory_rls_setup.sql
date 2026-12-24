-- Supabase Storage & Row Level Security (RLS) Setup for PropClose AI
-- Run this in the Supabase SQL Editor if direct client-side operations encounter RLS constraints.

-- 1. Ensure Demo Broker exists for unauthenticated / guest demo sessions
INSERT INTO public.brokers (id, email, full_name, phone_number)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'demo.broker@propclose.ai',
    'Prime Broker (Demo)',
    '+919876543210'
)
ON CONFLICT (id) DO UPDATE 
SET email = EXCLUDED.email, full_name = EXCLUDED.full_name;

-- 2. Configure RLS Policies for Properties Table
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

-- Allow anon and authenticated clients to read properties
DROP POLICY IF EXISTS "Allow read access to properties" ON public.properties;
CREATE POLICY "Allow read access to properties"
ON public.properties FOR SELECT
TO anon, authenticated
USING (true);

-- Allow anon and authenticated clients to insert properties
DROP POLICY IF EXISTS "Allow insert access to properties" ON public.properties;
CREATE POLICY "Allow insert access to properties"
ON public.properties FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Allow anon and authenticated clients to update properties
DROP POLICY IF EXISTS "Allow update access to properties" ON public.properties;
CREATE POLICY "Allow update access to properties"
ON public.properties FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

-- Allow anon and authenticated clients to delete properties
DROP POLICY IF EXISTS "Allow delete access to properties" ON public.properties;
CREATE POLICY "Allow delete access to properties"
ON public.properties FOR DELETE
TO anon, authenticated
USING (true);

-- 3. Configure Supabase Storage Bucket ('brochures')
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'brochures',
    'brochures',
    true,
    52428800, -- 50MB
    ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE 
SET public = true,
    file_size_limit = 52428800,
    allowed_mime_types = ARRAY['application/pdf'];

-- 4. Configure Storage RLS Policies for 'brochures'
DROP POLICY IF EXISTS "Public can view brochures" ON storage.objects;
CREATE POLICY "Public can view brochures"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'brochures');

DROP POLICY IF EXISTS "Public can upload brochures" ON storage.objects;
CREATE POLICY "Public can upload brochures"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'brochures');

DROP POLICY IF EXISTS "Public can update brochures" ON storage.objects;
CREATE POLICY "Public can update brochures"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (bucket_id = 'brochures');

DROP POLICY IF EXISTS "Public can delete brochures" ON storage.objects;
CREATE POLICY "Public can delete brochures"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (bucket_id = 'brochures');

