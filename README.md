# PropClose-AI

**An AI-powered WhatsApp-first Real Estate SaaS platform** built for Indian brokers and developers to automate lead qualification, property brochure RAG Q&A, site visit scheduling, and stale-lead follow-ups from a single dashboard.

---

## Features

- **WhatsApp Cloud API Integration:** Real-time webhook handling (`GET/POST`), outbound message dispatching, and live WhatsApp health monitoring.
- **Hybrid RAG Engine for Property Brochures:** Upload property PDFs to parse, chunk, and query inventory details using Supabase (`pgvector`) and LLMs.
- **Automated Lead Scoring:** Evaluates incoming inquiries and organizes prospects in a live pipeline.
- **Site Visit Parsing & Funnel Board:** Extracts site visit intent and schedules directly from conversations and tracks them visually.
- **Stale Lead Follow-Up Engine:** Automatically identifies inactive leads and queues contextual follow-up messages.
- **Broker Dashboard:**
  - **Analytics Overview:** KPI summary cards, pipeline overview, and recent activity feed.
  - **Live Inbox:** Conversation view and message history per lead.
  - **Inventory Manager:** Upload PDFs, edit property listings, and manage RLS-protected data.
  - **Settings & Health:** Monitor WhatsApp Cloud API connection status and configuration.

---

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript, Turbopack)
- **Database & Vector Store:** Supabase (PostgreSQL + `pgvector` + Row Level Security)
- **AI / LLMs:** Google Gemini API & Groq API
- **Messaging:** Meta WhatsApp Cloud API
- **Styling:** Tailwind CSS

---

## Project Structure

```text
propclose-ai/
├── .context/                 # PRD, Architecture, Schema, API Contracts & Task Progress Docs
├── scratch/                  # Standalone Node.js test scripts for API & Webhook verification
├── supabase/migrations/      # SQL migrations (Inventory RLS, Hybrid RAG, Site Visits, Follow-ups)
└── src/
    ├── app/
    │   ├── api/              # Next.js API routes (webhook, chat, leads, inventory, ingest-pdf, site-visits, follow-ups, analytics)
    │   └── dashboard/        # Dashboard, Inbox, Inventory, and Settings pages
    ├── components/           # Modular UI components (dashboard, inventory, ui)
    ├── lib/                  # Core engines (hybrid-rag, lead-scorer, site-visit-parser, follow-up-generator, whatsapp-cloud-api)
    └── types/                # TypeScript definitions for Database & WhatsApp payloads
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- A [Supabase](https://supabase.com/) project with `pgvector` enabled
- [Meta Developer Account](https://developers.facebook.com/) (WhatsApp Cloud API)
- API keys for Google Gemini and Groq

### 1. Clone the repository
```bash
git clone [https://github.com/Dinesh31946/PropClose-AI.git](https://github.com/Dinesh31946/PropClose-AI.git)
cd PropClose-AI
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env.local` file in the root directory:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# AI Providers
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key

# Meta WhatsApp Cloud API
WHATSAPP_ACCESS_TOKEN=your_meta_access_token
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_BUSINESS_ACCOUNT_ID=your_business_account_id
WHATSAPP_WEBHOOK_VERIFY_TOKEN=your_custom_verify_token
```

### 4. Run Database Migrations
Execute the SQL files located in `supabase/migrations/` in chronological order inside your Supabase SQL Editor:
1. `20261103_inventory_rls_setup.sql`
2. `20261104_hybrid_rag_setup.sql`
3. `20261105_site_visits_setup.sql`
4. `20261106_stale_leads_followup_setup.sql`

### 5. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Verification & Testing Scripts

You can run the standalone scripts in `scratch/` to verify core workflows:
```bash
node scratch/test-whatsapp-status-and-health.js
node scratch/test-whatsapp-webhook.js
node scratch/test-site-visits-funnel.js
node scratch/test-follow-ups-engine.js
node scratch/test-analytics-api.js
```

---

## Contributing

Contributions are welcome! To contribute:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/your-feature`).
3. Commit your changes (`git commit -m "Add your feature"`).
4. Push to the branch (`git push origin feature/your-feature`).
5. Open a Pull Request.

For architecture and product context before making major changes, check the documentation inside the `.context/` folder.

---

## License

This project is open for learning and collaboration. Add your preferred license (e.g., MIT) in a `LICENSE` file if you plan to accept public contributions.
