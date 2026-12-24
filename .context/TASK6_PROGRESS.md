# Task 6 Progress Tracking: Autonomous Site-Visit Scheduling & Lead Qualification Engine

## Overview & Architecture Alignment
Task 6 enhances PropClose AI with an autonomous appointment booking and lead triage engine. It bridges natural language buyer inquiries over WhatsApp with structured real-world actions: scheduling in-person property walkthroughs, scoring buyer readiness deterministically, and notifying brokers with actionable calendar confirmation cards.

---

## Modular Milestones Roadmap

### Milestone 6.1: Database Schema & Site Visits Setup
- **Status:** COMPLETED
- **Description:** Establish foundational relational tables, constraints, foreign keys, and RLS policies for site visits and lead qualification scoring.
- **Key Deliverables:**
  - `supabase/migrations/20261105_site_visits_setup.sql`:
    - `site_visits` table with foreign keys to `leads`, `properties`, and `brokers` (`ON DELETE CASCADE`).
    - Enforced status check: `'SCHEDULED'`, `'COMPLETED'`, `'CANCELLED'`, `'RESCHEDULED'`, `'NO_SHOW'` (default: `'SCHEDULED'`).
    - Audit timestamps (`created_at`, `updated_at`) with automatic trigger for `updated_at`.
    - B-Tree indexes on `lead_id`, `property_id`, `broker_id`, and `scheduled_at`.
    - RLS enabled with permissive operational policies for `anon` and `authenticated` broker contexts.
    - Extended `leads` table with `qualification_score` (`'HOT'`, `'WARM'`, `'COLD'`) and `lead_score_reason` (`TEXT`).
    - Idempotent migration logic accommodating existing schemas or seed environments.
  - `src/types/database.ts`:
    - Updated `Lead` type with `qualification_score: LeadQualificationScore | null` and `lead_score_reason: string | null`.
    - Updated `SiteVisit` type and `SiteVisitStatus` enum union.
    - Updated Supabase `Database` interface mapping for `leads` and `site_visits` (Row, Insert, Update, Relationships).
- **Verification:**
  - TypeScript compilation check (`npm run build`).
  - Migration script idempotency and SQL syntax validity.

---

### Milestone 6.2: Intent Extraction & Site Visit Slot Parser
- **Status:** COMPLETED
- **Description:** Implement an intelligent, zero-cost slot parser that detects scheduling intent from conversational WhatsApp messages and resolves natural language expressions into ISO-8601 timestamps.
- **Key Deliverables:**
  - `src/lib/site-visit-parser.ts`:
    - Zero-cost hybrid slot parser combining Groq JSON structured output (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`) with a deterministic regex and Indian calendar arithmetic fallback.
    - Intent classification: `'BOOK_SITE_VISIT'` | `'RESCHEDULE_SITE_VISIT'` | `'GENERAL_INQUIRY'`.
    - Colloquial Indian English & Hinglish support: "tomorrow", "this coming Saturday", "weekend", "kal 4 baje", "parso", "dekhna hai", "subah", "shaam".
    - IST Timezone normalization (`Asia/Kolkata`, UTC+05:30) with ISO-8601 output (`YYYY-MM-DDTHH:mm:ss+05:30` and UTC ISO).
    - Business hours validation (9:00 AM - 7:00 PM IST).
    - Strict Zero Hallucination: If day or time is missing (e.g. buyer only says "I want to visit"), flags `needs_clarification: true` with explanatory reason rather than assuming or inventing a slot.
    - Database persistence helper `persistSiteVisitBooking`: inserts or updates `site_visits` rows and updates `leads.status` to `'SITE_VISIT'`.
  - `src/lib/hybrid-rag.ts`:
    - Added `SiteVisitPromptContext` to consultative SDR response generator.
    - Explicit instructions in Groq LLM prompt to confirm exact date, time, and site location for confirmed bookings, or ask for convenient timing between 9 AM and 7 PM when clarification is needed.
    - Updated `upsertLeadAndMessages` to record site visit scheduling metadata and preserve/advance lead status to `'SITE_VISIT'`.
    - Added candidate model fallbacks (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`).
  - `src/lib/inventory-utils.ts`:
    - Exported `matchPropertyTitleLoosely` helper for inventory matching.
  - `src/app/api/chat/route.ts`:
    - Full end-to-end integration: parses site visit intent on inbound WhatsApp messages, prioritizes matched property inventory, persists confirmed appointments into `site_visits`, updates `leads.status` to `'SITE_VISIT'`, and returns structured `site_visit_parse` and `site_visit` objects.
    - Intact 768-d Google Generative Language embedding retrieval pipeline.
- **Verification:**
  - Complete 9-point unit test suite verifying relative days, times, missing slot clarifications, Hinglish, rescheduling, and business hour boundaries.
  - TypeScript compilation check (`npx tsc --noEmit`) passing with 0 errors.
  - Full production build (`npm run build`) passing with all routes static/dynamic compiled.

---

### Milestone 6.3: Lead Qualification & Scoring Engine
- **Status:** COMPLETED
- **Description:** Autonomous multi-factor lead qualification algorithm combining deterministic evaluation with lightweight Groq LLM inference (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`) for real-time buyer readiness triage, transparent justification, and latency cleanup.
- **Key Deliverables:**
  - `src/lib/lead-scorer.ts`:
    - Multi-factor lead qualification utility classifying buyer intent into `'HOT' | 'WARM' | 'COLD'` with a concise 1-sentence rationale (`lead_score_reason`).
    - Deterministic shortcuts for confirmed site visits, visit requests, pure greetings, and casual browsing (0ms overhead).
    - Strict qualification rules:
      - **HOT**: Site visit scheduled/requested OR explicit budget match with immediate purchase intent (0-3 months).
      - **WARM**: Specific inquiries on price, 2/3 BHK configuration, floor plans, or amenities with positive engagement.
      - **COLD**: Generic greetings, unverified budget, or missing basic qualification indicators.
    - Negative qualifier protection preventing false-positives on phrases like "no immediate plans" or "no budget".
    - Resilient lightweight Groq LLM classification (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`) with structured JSON mode and deterministic fallback.
  - `src/lib/hybrid-rag.ts`:
    - Removed dead 404 models (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`) from `candidateModels` in `generateSdrResponse`.
    - Set verified low-latency models: `const candidateModels = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]`, eliminating the 7-second retry overhead and restoring sub-second API latency.
    - Extended `upsertLeadAndMessages` to accept `qualificationData` and update `qualification_score`, `lead_score_reason`, and `status`.
  - `src/lib/site-visit-parser.ts`:
    - Aligned candidate models with verified `openai/gpt-oss-120b` and `openai/gpt-oss-20b`, eliminating dead model delays during slot parsing.
  - `src/app/api/chat/route.ts`:
    - End-to-end integration: evaluates lead score immediately following SDR response generation.
    - Updates `leads` table in Supabase with `qualification_score`, `lead_score_reason`, and transitioned `status`.
    - Enforces stage transitions: if `'HOT'` and site visit booked -> `'SITE_VISIT'`; if `'WARM'` and was `'NEW'` -> `'QUALIFIED'`.
    - Returns structured `lead_score` in API response payload.
- **Verification:**
  - 13-point unit test suite (`scratch/test-lead-scorer.js`) covering confirmed/requested visits, Hinglish, immediate purchase timelines, verified budgets, configurations, amenities, floor plans, greetings, and negative qualification guards.
  - TypeScript strict compilation check (`npx tsc --noEmit`) passing with 0 errors.
  - Full Next.js production build (`npm run build`) passing with all routes statically and dynamically compiled.

---

### Milestone 6.4: Inbox UI & Calendar Confirmation Cards
- **Status:** COMPLETED
- **Description:** Rich interactive scheduling controls inside the broker WhatsApp conversation viewer and calendar sync integration.
- **Key Deliverables:**
  - `src/app/dashboard/inbox/page.tsx`:
    - Distinct Visual Qualification Badges in sidebar lead items:
      - **HOT**: Rose badge (`bg-rose-500/15 text-rose-400 border-rose-500/30`) with animated/filled `Flame` icon.
      - **WARM**: Amber badge (`bg-amber-500/15 text-amber-400 border-amber-500/30`).
      - **COLD**: Slate badge (`bg-slate-800 text-slate-400 border-slate-700/60`).
    - Subtle "Visit Scheduled" indicator (`bg-emerald-500/10 text-emerald-400 border-emerald-500/20`) with `Calendar` icon whenever a lead has `status === 'SITE_VISIT'` or an active site visit booking.
    - Chat Header enhancements displaying lead qualification badge, explainable score rationale tooltip, and active site visit badge.
    - Interactive "Site Visit Scheduled" Confirmation Summary Card rendered in assistant message feed:
      - Property Title & Location with `Building2` and `MapPin` icons.
      - Scheduled Slot in clean IST format (`en-IN` timezone formatting: e.g. "Sat, 7 Nov, 2026, 11:30 am IST").
      - Assigned Escort: "Senior Property Advisor" with `UserCheck` icon.
      - Clean emerald accent border (`border-emerald-500/40`), glowing gradient header stripe, and confirmed booking badge.
      - Quick interactive status toggle dropdown (`SCHEDULED`, `COMPLETED`, `RESCHEDULED`, `CANCELLED`, `NO_SHOW`).
      - Zero-cost "Add to Calendar" (.ics download file generator with standard VCALENDAR RFC 5545).
      - One-click Google Calendar web link integration.
      - One-click "Copy Confirmation" text for instant broker-to-buyer sharing.
    - Enriched fallback seed leads (`FALLBACK_SEED_LEADS`) covering HOT, WARM, and COLD leads and initial seed conversation with site visit confirmation card for Amit Verma.
    - Seamless live simulation: when buyer asks to book a visit, SDR confirms, returns `data.site_visit`, and the card renders immediately in the conversation thread.
  - `src/app/api/site-visits/route.ts`:
    - Full REST endpoints (`GET`, `PATCH`) to fetch and update site visit status and walkthrough notes.
  - `src/app/api/leads/route.ts`:
    - Enriched lead query returning associated `site_visit` records alongside messages and linked property specs.
  - `src/app/api/chat/route.ts` & `src/lib/hybrid-rag.ts`:
    - Extended outbound message payloads with structured `raw_payload.site_visit` containing property title, location, carpet area, formatted IST slot, and advisor assignment.
- **Verification:**
  - TypeScript compilation check (`npx tsc --noEmit`) passing with 0 errors.
  - Full production build (`npm run build`) passing with all static and dynamic endpoints verified.

---

## Overall Task 6 Status: 100% COMPLETE
All 4 milestones (6.1 Database Schema & Migration, 6.2 Slot Parser & Intent Extraction, 6.3 Lead Scoring Engine, 6.4 Inbox UI & Calendar Cards) are fully implemented, verified, and operational with zero paid SaaS dependencies and zero hallucinations.

---

## Active & Related Files
| File | Purpose | Milestone | Status |
|---|---|---|---|
| `supabase/migrations/20261105_site_visits_setup.sql` | SQL schema migration for `site_visits` and `leads` columns | 6.1 | COMPLETED |
| `src/types/database.ts` | TypeScript interfaces for Supabase tables and RPCs | 6.1 | COMPLETED |
| `.context/DATABASE_SCHEMA.md` | Authoritative database specification document | 6.1 | COMPLETED |
| `.context/TASK6_PROGRESS.md` | Master roadmap and milestone tracking document | 6.1 - 6.4 | COMPLETED |
| `src/lib/site-visit-parser.ts` | Site visit intent extraction, relative slot parser & DB persistence | 6.2 | COMPLETED |
| `src/lib/inventory-utils.ts` | Title matching & currency formatting utilities | 6.2 | COMPLETED |
| `src/lib/lead-scorer.ts` | Deterministic & lightweight LLM lead scoring engine & explainable reasoning | 6.3 | COMPLETED |
| `src/lib/hybrid-rag.ts` | SDR conversation loop, site visit prompt grounding & lead upsert engine | 6.2, 6.3, 6.4 | COMPLETED |
| `src/app/api/chat/route.ts` | Chat API integrating slot parser, site visit persistence & SDR response | 6.2, 6.3, 6.4 | COMPLETED |
| `src/app/api/leads/route.ts` | Leads API returning enriched messages, property, and site visits | 6.4 | COMPLETED |
| `src/app/api/site-visits/route.ts` | Site visits query & status update REST API | 6.4 | COMPLETED |
| `src/app/dashboard/inbox/page.tsx` | Broker WhatsApp conversation viewer, cards & qualification badges | 6.4 | COMPLETED |

---

## Verification & Validation Protocol
1. **TypeScript Build Verification**:
   ```bash
   npm run build
   ```
   Ensures zero type conflicts or broken references in `src/types/database.ts`.
2. **Database Schema Integrity**:
   Verify table creation, column checks, foreign key cascades, and RLS policies in `supabase/migrations/20261105_site_visits_setup.sql`.
3. **Zero Cost & Zero Hallucination Guarantee**:
   All scheduling dates, property titles, and pricing remain strictly grounded in PostgreSQL records. No external paid scheduling APIs (e.g. Calendly, Cal.com paid plans) are utilized.

