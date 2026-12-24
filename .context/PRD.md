# Product Requirements Document (PRD)

## 1. Product Identity & Problem Statement
- Product Name: PropClose AI
- Target Audience: Independent real estate brokers and boutique channel partners in India.
- Problem: Leads from portals (99acres, MagicBricks, Housing) and Meta Ads go cold within minutes. Brokers miss inquiries, resulting in low conversion rates.
- Core Value Proposition: Sub-45-second automated WhatsApp response, deterministic property Q&A, and direct Google Calendar site-visit bookings.

## 2. In-Scope MVP Features
1. Broker Dashboard:
   - Simple authentication (Email/Password).
   - Inventory upload via structured Excel/CSV table.
   - Per-property PDF brochure upload for unstructured RAG queries.
   - Lead pipeline status board: NEW, BOT_ENGAGED, VISIT_SCHEDULED, HUMAN_TAKEOVER.
   - Live WhatsApp conversation viewer with instant "Take Over Chat" control.

2. Lead Capture Engine:
   - Inbound webhook for Meta Ads leads.
   - Email parsing webhook for portal notifications (99acres/MagicBricks).
   - Immediate deduplication using Redis key locks (15-minute window).

3. WhatsApp Conversational SDR:
   - Meta Cloud API utility template trigger within 30-45 seconds of lead arrival.
   - 24-hour service conversation handling upon buyer response.
   - Deterministic field extraction: Price, Carpet Area, RERA ID, and Possession Date read strictly from Postgres rows (never RAG-generated).
   - Semantic RAG retrieval: Amenities, project specifications, and bank approvals retrieved from PDF embeddings.
   - Lead qualification flow: Captures buyer intent (Self-use vs Investment), timeline, and configuration preferences.

4. Scheduling & Reminders:
   - Real-time slot availability check via Google Calendar free/busy API.
   - Automatic calendar event creation for confirmed site visits.
   - Automated WhatsApp reminders scheduled for 24 hours and 2 hours prior to visit.

5. Human Escalation:
   - Triggers HUMAN_TAKEOVER when unmapped queries occur or when buyer explicitly asks to speak to the agent.
   - Immediate notification dispatched to broker.

## 3. Explicit Non-Goals (Out of Scope for MVP)
- Online payment, token booking, or escrow processing.
- Multi-tier brokerage agent commissions and hierarchy management.
- Native mobile applications (iOS/Android) - Responsive web only.