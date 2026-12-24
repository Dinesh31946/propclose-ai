# Task 7 Progress Tracking: Broker Pipeline Analytics, Visual Funnel & Stale-Lead Re-engagement

## Overview & Architecture Alignment
Task 7 equips the PropClose AI Broker OS with comprehensive intelligence, pipeline velocity analytics, visual funnel operations, and automated lead nurturing. It transitions the application from single-conversation triage into a proactive command center where real estate brokers monitor lead health, track walkthrough conversions, manage pipeline stages, and revive cold or stalled leads without recurring SaaS overhead.

**Overall Status:** 100% COMPLETE (Milestones 7.1, 7.2, and 7.3 fully implemented and verified).

---

## Modular Milestones Roadmap

### Milestone 7.1: KPI Metrics Engine & Dashboard Summary Cards
- **Status:** COMPLETED
- **Description:** Equip the Broker OS with a realtime analytics engine and high-impact KPI summary cards on `/dashboard` to track pipeline health, lead velocity, and site visit conversion.
- **Key Deliverables:**
  - `.context/TASK7_PROGRESS.md`: Master roadmap and milestone tracking specification.
  - `src/types/database.ts`: TypeScript definitions for `AnalyticsMetrics`, `RecentActivityItem`, `ActivityBadgeVariant`, and qualification/visit breakdowns.
  - `src/app/api/analytics/route.ts`:
    - Realtime GET endpoint computing deterministic pipeline metrics from Supabase:
      - `total_leads`: Total lead count
      - `hot_leads_count`: Leads with `qualification_score === 'HOT'`
      - `scheduled_visits_count`: Site visits with `status === 'SCHEDULED'`
      - `completed_visits_count`: Site visits with `status === 'COMPLETED'`
      - `total_booked_visits`: Sum of (`SCHEDULED` + `COMPLETED`) visits
      - `conversion_rate`: Percentage of total leads converted into site visits: `total_leads > 0 ? ((total_booked_visits / total_leads) * 100).toFixed(1) : 0`
      - `recent_activity`: Array of recent 5 state changes (new leads, visits booked/completed)
    - Query scoping strictly to active broker session context (`broker_id` or `DEFAULT_DEMO_BROKER_ID`).
    - Handled Next.js 16 dynamic bailout protocols for on-demand server rendering (`ƒ /api/analytics`).
  - `src/components/dashboard/KpiSummaryCards.tsx`:
    - **Total Active Leads**: Total count with qualification breakdown indicator (HOT / WARM / COLD distribution progress bar and pills).
    - **HOT Pipeline Leads**: Prominent rose/red flame styling showing immediate ready buyers (0-3 months) with glowing indicators.
    - **Scheduled Site Visits**: Emerald calendar styling indicating upcoming walkthroughs with completed vs. booked metrics.
    - **Visit Conversion Rate**: Clean percentage gauge highlighting AI SDR efficiency with circular SVG ring progress indicator.
    - Responsive grid (`sm:grid-cols-2 lg:grid-cols-4`) and animated pulse loading skeletons.
  - `src/components/dashboard/RecentActivityFeed.tsx`:
    - Chronological list of the top 5 pipeline state changes with type-safe badges (`HOT`, `SCHEDULED`, `COMPLETED`, `WARM`), relative timestamps, and direct navigation to inbox.
  - `src/components/dashboard/PipelineOverviewCard.tsx`:
    - Companion component displaying site visit status breakdown, calendar sync status, and visual pipeline roadmap preview.
  - `src/app/dashboard/page.tsx`:
    - Full broker analytics dashboard view with real-time refresh capability, 30s live sync polling, demo seed fallback support, and quick action shortcuts.
  - `src/app/dashboard/layout.tsx`:
    - Updated navigation with "Overview" linking to `/dashboard`, brand logo link to `/dashboard`, and exact path matching logic.
- **Verification:**
  - TypeScript strict compilation (`npx tsc --noEmit`) passing with 0 errors.
  - Production build verification (`npm run build`) passing with all routes static/dynamic compiled (`ƒ /api/analytics`, `○ /dashboard`).
  - Unit test suite (`scratch/test-analytics-api.js`) verifying zero lead edge-case, conversion rate precision (e.g. 33.3%, 40.0%), and status breakdown arithmetic.

---

### Milestone 7.2: Visual Site Visit Funnel & Pipeline Operations
- **Status:** COMPLETED
- **Description:** Equip the Broker OS dashboard with an operational, interactive Kanban/Columnar Funnel Board (`SiteVisitFunnelBoard.tsx`) enabling brokers to inspect upcoming walkthroughs, filter by dates in IST, and trigger realtime status transitions with optimistic UI synchronization and parent KPI updates.
- **Key Deliverables:**
  - `src/lib/date-utils.ts`:
    - Localized date/time helper functions pinned deterministically to Indian Standard Time (`Asia/Kolkata`).
    - `formatISTDate`: Formats slots (e.g. "Sat, 7 Nov, 11:30 AM IST").
    - `getISTDateTag`: Assigns relative visual badges ("Today", "Tomorrow", "This Weekend", "Upcoming").
    - `isTodayOrTomorrow` & `isThisWeekend`: Deterministic filter logic for appointment triage.
    - `getGoogleCalendarUrl`: Direct URL template generator for calendar sync (Zero Cost).
  - `src/types/database.ts`:
    - Defined `EnrichedSiteVisit` type joining `SiteVisit` with lead contact details (`lead_name`, `lead_phone`) and property metadata (`property_title`, `property_location`).
  - `src/app/api/site-visits/route.ts`:
    - Enhanced `GET` handler: Queries Supabase and joins `leads` and `properties` to enrich all site visits. Includes realistic Indian real estate seed visits across all stages for demo/offline resilience.
    - Resilient `PATCH` handler: Validates status transitions (`SCHEDULED`, `COMPLETED`, `RESCHEDULED`, `NO_SHOW`, `CANCELLED`) and safely handles demo/seed visits alongside live PostgreSQL mutations.
  - `src/components/dashboard/SiteVisitFunnelBoard.tsx`:
    - 4-column responsive Kanban board:
      1. **SCHEDULED** (Upcoming walkthroughs, prioritized with date/time tags and calendar links)
      2. **COMPLETED** (Successfully conducted walkthroughs)
      3. **RESCHEDULED / PENDING** (Slots awaiting buyer re-confirmation)
      4. **CANCELLED / NO-SHOW** (Missed or declined appointments)
    - Visit Card Details:
      - Lead Name, Phone, and direct link to open buyer conversation thread in `/dashboard/inbox?lead_id=...`
      - Property Title and Location with icons
      - Formatted Date & Time in IST with relative date pill
      - Optional broker visit notes
      - Interactive Quick Actions: Single-click status update buttons ("Completed", "Reschedule", "No-Show", "Confirm Slot", "Reactivate") plus dropdown for all stages.
    - Date Filtering: "All Visits", "Today & Tomorrow", and "This Weekend" view toggles.
    - Empty-State Illustrations: Stage-specific icons and contextual messages when a column has 0 visits matching the active filter.
    - Realtime optimistic UI: Cards transition instantly between columns with rollback on failure and feedback toasts.
  - `src/app/dashboard/page.tsx`:
    - Integrated `SiteVisitFunnelBoard` prominently below the KPI cards.
    - Wired `handleSiteVisitStatusChange` for 0ms optimistic parent KPI updates (`scheduled_visits_count`, `completed_visits_count`, `total_booked_visits`, `conversion_rate`) with instant synchronization to `/api/analytics`.
  - `src/app/dashboard/inbox/page.tsx`:
    - Enabled `?lead_id=` query param detection so clicking "Chat" from any Kanban visit card immediately selects that buyer's conversation thread in the WhatsApp Inbox.
  - `src/components/dashboard/PipelineOverviewCard.tsx`:
    - Upgraded from static preview to live operational pipeline summary and re-exports `SiteVisitFunnelBoard`.
- **Verification:**
  - Production build verification (`npm run build`) passing with 0 errors across all routes.
  - Unit test suite (`scratch/test-site-visits-funnel.js`) verifying IST formatting, filter boundaries, and status transition arithmetic.

---

### Milestone 7.3: Automated Stale-Lead Re-engagement & Follow-up Engine
- **Status:** COMPLETED
- **Description:** Equip the Broker OS with an automated follow-up engine that detects stalled leads (no activity in >24 hours and no booked walkthrough), synthesizes personalized consultative 1-sentence WhatsApp drafts via AI SDR, and presents an actionable follow-up queue on `/dashboard`.
- **Key Deliverables:**
  - `src/types/database.ts`:
    - Defined `StaleLeadFollowUpCategory` (`'PRICING' | 'BROCHURE' | 'WALKTHROUGH_NUDGE' | 'GENERAL'`).
    - Defined `StaleLeadFollowUp`, `StaleLeadsResponse`, and `FollowUpSendResponse`.
    - Added `FOLLOWUP_SENT` to `RecentActivityItem.type` and `"purple"` variant to `ActivityBadgeVariant`.
    - Added `updated_at?: string;` to `Lead` and Supabase table schema types.
  - `supabase/migrations/20261106_stale_leads_followup_setup.sql`:
    - PostgreSQL migration ensuring `leads.updated_at` column, automatic `set_leads_updated_at` trigger, and query performance indexes on `(status, created_at)`.
  - `src/lib/follow-up-generator.ts`:
    - Deterministic categorization engine classifying inquiries into PRICING, BROCHURE, or WALKTHROUGH_NUDGE.
    - Zero-cost consultative 1-sentence WhatsApp follow-up re-engagement generator utilizing Groq LLM inference with deterministic fallback templates.
  - `src/lib/hybrid-rag.ts`:
    - Enhanced `upsertLeadAndMessages` to support outbound-only follow-up dispatches.
    - Ensured safe updates to `leads.status` ('ENGAGED') and `updated_at`.
    - Exported `sendFollowUpMessage` helper integrating with the chat message pipeline.
  - `src/app/api/follow-ups/route.ts`:
    - GET endpoint:
      - Queries broker leads with `status IN ('NEW', 'ENGAGED', 'QUALIFIED')`.
      - Excludes leads with booked (`SCHEDULED`) site visits.
      - Calculates inactive duration (>24 hours) against latest interaction timestamp.
      - Synthesizes personalized 1-sentence consultative drafts per stalled lead.
      - Resilient fallback for demo mode with realistic Indian real estate leads.
    - POST endpoint:
      - Dispatches re-engagement follow-up message to the lead via the existing chat message pipeline (`upsertLeadAndMessages`).
      - Transitions lead status to `'ENGAGED'` and refreshes `updated_at`.
  - `src/app/api/follow-ups/send/route.ts`:
    - Dedicated POST endpoint forwarding directly to the follow-up dispatcher.
  - `src/components/dashboard/FollowUpQueueCard.tsx`:
    - High-visibility action queue card on `/dashboard`:
      - Displays live count of stalled leads awaiting re-engagement.
      - Shows Lead Name, Phone, Inquired Property, Location, and Inactive Duration (e.g. "Stalled 28 hrs ago").
      - AI-generated consultative draft preview with inline customization textarea.
      - Instant optimistic UI update on "Send Follow-up" click (dismisses from queue, updates feed, and displays feedback toast).
      - "Send All" batch dispatch action.
      - "Open Chat" shortcut deep-linking to `/dashboard/inbox?lead_id={id}`.
      - Clean empty state when all stalled leads are resolved.
  - `src/components/dashboard/RecentActivityFeed.tsx`:
    - Added support for `FOLLOWUP_SENT` activity items with purple badge and Send icon.
  - `src/app/dashboard/page.tsx`:
    - Prominently integrated `FollowUpQueueCard` alongside the Kanban Funnel Board and the Activity Grid.
    - Added optimistic parent handler `handleFollowUpSent` updating `recent_activity` and synchronizing metrics.
- **Verification:**
  - TypeScript compile verification (`npx tsc --noEmit`) passing with 0 errors.
  - Production build verification (`npm run build`) passing with all routes compiled (`ƒ /api/follow-ups`, `ƒ /api/follow-ups/send`, `○ /dashboard`).
  - Unit test suite (`scratch/test-follow-ups-engine.js`) verifying 1-sentence draft constraints, inquiry categorization, stalled threshold calculations, and visit exclusions.

---

### UI Optimization: Unified Pipeline & Follow-up Command Center
- **Status:** COMPLETED
- **Description:** Eliminated dashboard vertical clutter by merging the 4-stage Kanban Funnel Board (`SiteVisitFunnelBoard.tsx`) and the Automated Follow-up Queue (`FollowUpQueueCard.tsx`) into a single unified container with dedicated switching tabs.
- **Key Deliverables:**
  - `src/app/dashboard/page.tsx`:
    - Segmented tab switch bar at the top of the unified container:
      - **Tab 1: "Site Visit Pipeline"** (with calendar icon and dynamic scheduled visit count).
      - **Tab 2: "Stale Lead Follow-up Queue"** (with lightning icon and dynamic pending count pill, e.g. "3 Awaiting Action" or "All Caught Up").
    - Persistent tab state (`'pipeline' | 'followups'`) defaulting to `'pipeline'`.
    - Preserves all optimistic state transitions, draft modifications, and parent KPI synchronizations across tab toggles with 0ms delay.
  - `src/components/dashboard/FollowUpQueueCard.tsx`:
    - Added `embedded` mode adapting seamlessly into the unified tab container without redundant borders.
    - Added internal scrollable list constraint (`max-h-[520px] overflow-y-auto pr-1 sm:pr-2`) keeping action buttons and card footer easily accessible.
    - Compact cards with sleek padding and responsive layout.
    - Integrated `onPendingCountChange` callback ensuring parent tab badge stays synchronized with individual and batch dispatches.
  - `src/components/dashboard/SiteVisitFunnelBoard.tsx`:
    - Added `embedded` mode adapting cleanly inside the unified tab container.

---

## Active & Related Files
| File | Purpose | Milestone | Status |
|---|---|---|---|
| `.context/TASK7_PROGRESS.md` | Master roadmap and milestone tracking document | 7.1 - 7.3 | COMPLETED |
| `src/types/database.ts` | TypeScript types for analytics metrics, breakdowns, EnrichedSiteVisit, StaleLeadFollowUp | 7.1 - 7.3 | COMPLETED |
| `supabase/migrations/20261106_stale_leads_followup_setup.sql` | Schema migration for leads.updated_at, triggers, and indexes | 7.3 | COMPLETED |
| `src/lib/date-utils.ts` | IST date formatting, relative tagging, weekend & date filters, GCal sync | 7.2 | COMPLETED |
| `src/lib/follow-up-generator.ts` | Inquiry categorization and 1-sentence consultative draft synthesis | 7.3 | COMPLETED |
| `src/lib/hybrid-rag.ts` | Hybrid RAG, upsertLeadAndMessages, and sendFollowUpMessage dispatcher | 7.3 | COMPLETED |
| `src/app/api/analytics/route.ts` | Realtime GET endpoint computing broker KPI metrics and recent activity | 7.1 | COMPLETED |
| `src/app/api/site-visits/route.ts` | Enriched GET and resilient PATCH endpoint for site visit status mutations | 7.2 | COMPLETED |
| `src/app/api/follow-ups/route.ts` | GET stale leads queue & POST re-engagement dispatcher | 7.3 | COMPLETED |
| `src/app/api/follow-ups/send/route.ts` | Dedicated POST alias for re-engagement message sending | 7.3 | COMPLETED |
| `src/components/dashboard/FollowUpQueueCard.tsx` | High-visibility interactive Follow-up Queue card with optimistic UI | 7.3 | COMPLETED |
| `src/components/dashboard/SiteVisitFunnelBoard.tsx` | Interactive 4-stage Kanban funnel board with filters, optimistic UI, empty states | 7.2 | COMPLETED |
| `src/components/dashboard/KpiSummaryCards.tsx` | High-impact responsive KPI summary cards with loading skeletons | 7.1 | COMPLETED |
| `src/components/dashboard/RecentActivityFeed.tsx` | Chronological pipeline activity feed with status badges | 7.1, 7.3 | COMPLETED |
| `src/components/dashboard/PipelineOverviewCard.tsx` | Site visit status distribution & stage velocity overview | 7.1 - 7.2 | COMPLETED |
| `src/app/dashboard/page.tsx` | Main Broker OS analytics dashboard page with real-time refresh, Funnel & Follow-up Queue | 7.1 - 7.3 | COMPLETED |
| `src/app/dashboard/inbox/page.tsx` | WhatsApp Inbox with ?lead_id deep-linking support | 7.2 - 7.3 | COMPLETED |
| `src/app/dashboard/layout.tsx` | Sidebar navigation linking to Overview dashboard | 7.1 | COMPLETED |

---

## Verification & Validation Protocol
1. **TypeScript Build Verification**:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
   Ensures zero type conflicts, clean exports, and all Next.js App Router routes compile.
2. **Formula & Arithmetic Accuracy**:
   - Total Booked Visits: `scheduled_visits_count + completed_visits_count`.
   - Conversion Rate: `total_leads > 0 ? Number(((total_booked_visits / total_leads) * 100).toFixed(1)) : 0`.
   - Stalled Lead Filter: `status IN ('NEW', 'ENGAGED', 'QUALIFIED') AND scheduled_visits == 0 AND inactive_hours >= 24`.
3. **Zero Cost & Zero Hallucination Guarantee**:
   All metric calculations are derived deterministically from PostgreSQL rows (`leads`, `site_visits`, `properties`). Re-engagement drafts use verified zero-cost Groq models or deterministic templates with verified database property metadata. No external paid analytics or messaging SaaS is imported.
