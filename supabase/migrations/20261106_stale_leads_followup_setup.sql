-- Migration: Stale Lead Follow-up & Re-engagement Schema
-- Milestone 7.3 of PropClose AI
-- Ensures leads table has updated_at column, automatic timestamp trigger, and performance indexes.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE public.leads 
        ADD COLUMN updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());
    END IF;
END $$;

-- Automatic updated_at trigger for leads
CREATE OR REPLACE FUNCTION public.handle_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_leads_updated_at ON public.leads;
CREATE TRIGGER set_leads_updated_at
BEFORE UPDATE ON public.leads
FOR EACH ROW
EXECUTE FUNCTION public.handle_leads_updated_at();

-- Performance index for stale lead detection and re-engagement queries
CREATE INDEX IF NOT EXISTS idx_leads_status_created_at ON public.leads (status, created_at);

