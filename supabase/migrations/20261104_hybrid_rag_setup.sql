-- Migration: Hybrid RAG Query Engine & WhatsApp Inbox Setup
-- Adds vector similarity search RPC and ensures RLS policies for leads and messages

-- 1. Create or replace match_property_embeddings function for pgvector cosine distance
CREATE OR REPLACE FUNCTION public.match_property_embeddings (
  query_embedding vector(768),
  match_count int DEFAULT 3,
  filter_property_id uuid DEFAULT NULL,
  filter_broker_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  property_id uuid,
  broker_id uuid,
  content text,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pe.id,
    pe.property_id,
    pe.broker_id,
    pe.content,
    pe.metadata,
    1 - (pe.embedding <=> query_embedding) AS similarity
  FROM public.property_embeddings pe
  WHERE
    (filter_property_id IS NULL OR pe.property_id = filter_property_id)
    AND (filter_broker_id IS NULL OR pe.broker_id = filter_broker_id)
  ORDER BY pe.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- 2. Enable RLS and add public/anon policies for leads table
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access to leads" ON public.leads;
CREATE POLICY "Allow read access to leads"
ON public.leads FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Allow insert access to leads" ON public.leads;
CREATE POLICY "Allow insert access to leads"
ON public.leads FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update access to leads" ON public.leads;
CREATE POLICY "Allow update access to leads"
ON public.leads FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete access to leads" ON public.leads;
CREATE POLICY "Allow delete access to leads"
ON public.leads FOR DELETE
TO anon, authenticated
USING (true);

-- 3. Enable RLS and add public/anon policies for messages table
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access to messages" ON public.messages;
CREATE POLICY "Allow read access to messages"
ON public.messages FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Allow insert access to messages" ON public.messages;
CREATE POLICY "Allow insert access to messages"
ON public.messages FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update access to messages" ON public.messages;
CREATE POLICY "Allow update access to messages"
ON public.messages FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete access to messages" ON public.messages;
CREATE POLICY "Allow delete access to messages"
ON public.messages FOR DELETE
TO anon, authenticated
USING (true);

-- 4. Insert initial seed leads for Demo Broker if table is empty
DO $$
DECLARE
  demo_broker_id uuid := '00000000-0000-0000-0000-000000000001';
  lead_id_1 uuid := '11111111-1111-1111-1111-111111111101';
  lead_id_2 uuid := '11111111-1111-1111-1111-111111111102';
  lead_id_3 uuid := '11111111-1111-1111-1111-111111111103';
  lead_count int;
BEGIN
  SELECT COUNT(*) INTO lead_count FROM public.leads WHERE broker_id = demo_broker_id;
  
  IF lead_count = 0 THEN
    -- Lead 1: Rahul Sharma
    INSERT INTO public.leads (id, broker_id, full_name, phone_number, source, status, budget_range, intent, created_at)
    VALUES (
      lead_id_1,
      demo_broker_id,
      'Rahul Sharma',
      '+919876543210',
      'WHATSAPP',
      'ENGAGED',
      '₹4 Cr - ₹5 Cr',
      'Looking for 3 BHK luxury apartment in Worli',
      NOW() - INTERVAL '25 minutes'
    ) ON CONFLICT (id) DO NOTHING;

    -- Messages for Lead 1
    INSERT INTO public.messages (lead_id, sender, content, created_at)
    VALUES
      (lead_id_1, 'user', 'Hi, I saw your listing for Lodha Parkside in Worli. Is the 3 BHK unit still available?', NOW() - INTERVAL '24 minutes'),
      (lead_id_1, 'assistant', 'Hello Rahul! Yes, the 3 BHK unit at Lodha Parkside in Worli is currently available. It features 1,450 sq.ft. carpet area, priced at ₹4.50 Cr, and is Ready to Move. Would you like to schedule an exclusive site visit this weekend?', NOW() - INTERVAL '23 minutes'),
      (lead_id_1, 'user', 'Does it have high-end amenities like an infinity pool and clubhouse?', NOW() - INTERVAL '20 minutes'),
      (lead_id_1, 'assistant', 'Yes, absolutely! According to the official project brochure, Lodha Parkside includes a world-class clubhouse, temperature-controlled swimming pool, private gymnasium, landscaped rooftop gardens, and 24/7 concierge security.', NOW() - INTERVAL '19 minutes');

    -- Lead 2: Priya Patel
    INSERT INTO public.leads (id, broker_id, full_name, phone_number, source, status, budget_range, intent, created_at)
    VALUES (
      lead_id_2,
      demo_broker_id,
      'Priya Patel',
      '+919812345678',
      '99ACRES',
      'QUALIFIED',
      '₹1.5 Cr - ₹2 Cr',
      'Inquiring about 2 BHK under 2 Cr in Noida',
      NOW() - INTERVAL '2 hours'
    ) ON CONFLICT (id) DO NOTHING;

    -- Messages for Lead 2
    INSERT INTO public.messages (lead_id, sender, content, created_at)
    VALUES
      (lead_id_2, 'user', 'Hello, do you have any 2 BHK configurations in Sector 43 Noida around 1.75 Cr?', NOW() - INTERVAL '1 hour 55 minutes'),
      (lead_id_2, 'assistant', 'Hello Priya! Yes, we have Godrej Woods in Sector 43, Noida. It offers a 2 BHK with 1,050 sq.ft. carpet area priced at ₹1.75 Cr with possession scheduled for Dec 2026. The project is RERA certified (UPRERAPRJ704730). Would you like to visit the experience gallery?', NOW() - INTERVAL '1 hour 54 minutes');

    -- Lead 3: Amit Verma
    INSERT INTO public.leads (id, broker_id, full_name, phone_number, source, status, budget_range, intent, created_at)
    VALUES (
      lead_id_3,
      demo_broker_id,
      'Amit Verma',
      '+919890123456',
      'META_ADS',
      'SITE_VISIT',
      '₹2 Cr - ₹2.5 Cr',
      'Site visit requested for Bangalore project',
      NOW() - INTERVAL '1 day'
    ) ON CONFLICT (id) DO NOTHING;

    -- Messages for Lead 3
    INSERT INTO public.messages (lead_id, sender, content, created_at)
    VALUES
      (lead_id_3, 'user', 'Can I schedule a site visit for Prestige Falcon City this Saturday at 11:30 AM?', NOW() - INTERVAL '1 day'),
      (lead_id_3, 'assistant', 'Certainly, Amit! I have marked your site visit request for Prestige Falcon City (3 BHK, 1,580 sq.ft., ₹2.10 Cr) on Saturday at 11:30 AM. Our site manager will welcome you at the project reception.', NOW() - INTERVAL '23 hours 58 minutes');
  END IF;
END $$;

