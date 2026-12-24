-- Migration: Site Visits Database Setup & Lead Qualification Schema
-- Milestone 6.1 of PropClose AI
-- Creates the site_visits scheduling table and extends leads table with qualification metrics.

-- 1. Create or reconcile site_visits table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'site_visits'
    ) THEN
        CREATE TABLE public.site_visits (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
            property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
            broker_id UUID NOT NULL REFERENCES public.brokers(id) ON DELETE CASCADE,
            scheduled_at TIMESTAMPTZ NOT NULL,
            status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'NO_SHOW')),
            notes TEXT,
            google_calendar_event_id TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
        );
    ELSE
        -- Reconcile column names if migrating from previous draft schema
        IF EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'scheduled_time'
        ) AND NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'scheduled_at'
        ) THEN
            ALTER TABLE public.site_visits RENAME COLUMN scheduled_time TO scheduled_at;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'scheduled_at'
        ) THEN
            ALTER TABLE public.site_visits ADD COLUMN scheduled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'notes'
        ) THEN
            ALTER TABLE public.site_visits ADD COLUMN notes TEXT;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'google_calendar_event_id'
        ) THEN
            ALTER TABLE public.site_visits ADD COLUMN google_calendar_event_id TEXT;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'public' AND table_name = 'site_visits' AND column_name = 'updated_at'
        ) THEN
            ALTER TABLE public.site_visits ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());
        END IF;

        -- Enforce default and valid status constraint
        ALTER TABLE public.site_visits ALTER COLUMN status SET DEFAULT 'SCHEDULED';
        ALTER TABLE public.site_visits DROP CONSTRAINT IF EXISTS site_visits_status_check;
        ALTER TABLE public.site_visits ADD CONSTRAINT site_visits_status_check 
            CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'NO_SHOW'));
    END IF;
END $$;

-- 2. Indexes for site_visits query performance
CREATE INDEX IF NOT EXISTS idx_site_visits_lead_id ON public.site_visits (lead_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_property_id ON public.site_visits (property_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_broker_id ON public.site_visits (broker_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_scheduled_at ON public.site_visits (scheduled_at);

-- 3. Automatic updated_at trigger for site_visits
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_site_visits_updated_at ON public.site_visits;
CREATE TRIGGER set_site_visits_updated_at
BEFORE UPDATE ON public.site_visits
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

-- 4. Enable Row Level Security (RLS) and configure policies for site_visits
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read access to site_visits" ON public.site_visits;
CREATE POLICY "Allow read access to site_visits"
ON public.site_visits FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Allow insert access to site_visits" ON public.site_visits;
CREATE POLICY "Allow insert access to site_visits"
ON public.site_visits FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update access to site_visits" ON public.site_visits;
CREATE POLICY "Allow update access to site_visits"
ON public.site_visits FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete access to site_visits" ON public.site_visits;
CREATE POLICY "Allow delete access to site_visits"
ON public.site_visits FOR DELETE
TO anon, authenticated
USING (true);

-- 5. Extend leads table with lead qualification metrics
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'qualification_score'
    ) THEN
        ALTER TABLE public.leads 
        ADD COLUMN qualification_score TEXT DEFAULT 'COLD' 
        CHECK (qualification_score IN ('HOT', 'WARM', 'COLD'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'lead_score_reason'
    ) THEN
        ALTER TABLE public.leads 
        ADD COLUMN lead_score_reason TEXT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_leads_qualification_score ON public.leads (qualification_score);

-- 6. Populate qualification scores and seed a sample site visit for demo leads if present
DO $$
DECLARE
    demo_broker_id uuid := '00000000-0000-0000-0000-000000000001';
    lead_id_1 uuid := '11111111-1111-1111-1111-111111111101';
    lead_id_2 uuid := '11111111-1111-1111-1111-111111111102';
    lead_id_3 uuid := '11111111-1111-1111-1111-111111111103';
    demo_property_id uuid;
BEGIN
    -- Update sample qualification scores for seed leads
    UPDATE public.leads
    SET qualification_score = 'HOT',
        lead_score_reason = 'High budget alignment and inquiry for 3 BHK luxury unit in Worli.'
    WHERE id = lead_id_1 AND (qualification_score IS NULL OR qualification_score = 'COLD');

    UPDATE public.leads
    SET qualification_score = 'WARM',
        lead_score_reason = 'Budget under ₹2 Cr with upcoming possession timeline in Noida.'
    WHERE id = lead_id_2 AND (qualification_score IS NULL OR qualification_score = 'COLD');

    UPDATE public.leads
    SET qualification_score = 'HOT',
        lead_score_reason = 'Direct site visit booking requested for weekend walkthrough.'
    WHERE id = lead_id_3 AND (qualification_score IS NULL OR qualification_score = 'COLD');

    -- Seed sample site visit for Lead 3 (Amit Verma) if properties exist
    SELECT id INTO demo_property_id FROM public.properties WHERE broker_id = demo_broker_id LIMIT 1;
    
    IF demo_property_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.leads WHERE id = lead_id_3) THEN
        IF NOT EXISTS (SELECT 1 FROM public.site_visits WHERE lead_id = lead_id_3) THEN
            INSERT INTO public.site_visits (
                lead_id,
                broker_id,
                property_id,
                scheduled_at,
                status,
                notes
            ) VALUES (
                lead_id_3,
                demo_broker_id,
                demo_property_id,
                timezone('utc'::text, now()) + INTERVAL '2 days',
                'SCHEDULED',
                'Weekend site visit requested for Bangalore project walkthrough at 11:30 AM.'
            );
        END IF;
    END IF;
END $$;

