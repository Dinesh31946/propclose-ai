-- Database Schema & Data Models (Supabase PostgreSQL + pgvector)
-- Run this directly in Supabase SQL Editor

-- Enable vector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Brokers Table
CREATE TABLE public.brokers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    whatsapp_phone_number_id TEXT,
    whatsapp_access_token TEXT,
    google_refresh_token TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Properties (Inventory - Structured Deterministic Data)
CREATE TABLE public.properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    broker_id UUID REFERENCES public.brokers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    configuration TEXT NOT NULL,
    carpet_area_sqft INTEGER NOT NULL,
    price_inr NUMERIC NOT NULL,
    possession_date TEXT NOT NULL,
    rera_id TEXT,
    pdf_brochure_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Property Brochure Embeddings (Unstructured RAG for Amenities/Specs)
CREATE TABLE public.property_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
    broker_id UUID REFERENCES public.brokers(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    embedding VECTOR(768)
);

-- Index for Vector Distance Search
CREATE INDEX ON public.property_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- 4. Leads Table
CREATE TABLE public.leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    broker_id UUID REFERENCES public.brokers(id) ON DELETE CASCADE,
    property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
    full_name TEXT,
    phone_number TEXT NOT NULL,
    source TEXT NOT NULL,
    status TEXT DEFAULT 'NEW',
    budget_range TEXT,
    intent TEXT,
    qualification_score TEXT DEFAULT 'COLD' CHECK (qualification_score IN ('HOT', 'WARM', 'COLD')),
    lead_score_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. WhatsApp Conversations
CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE,
    sender TEXT NOT NULL,
    content TEXT NOT NULL,
    raw_payload JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Site Visits (Calendar Bookings)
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
