# Technology Stack & Zero-Cost Infrastructure Spec

Strict enforcement: Only zero-cost free-tier packages and services are permitted. No paid dependencies or APIs.

## 1. Core Framework & Language
- Language: TypeScript (strict mode enabled)
- Framework: Next.js 15 (App Router, Server Actions)
- Styling: Tailwind CSS v3/v4 with Lucide React Icons
- Component Library: shadcn/ui (radix-ui primitives)

## 2. Database, Vector Store & File Storage
- Provider: Supabase (Free Tier: 500MB DB, 1GB Storage)
- Database: PostgreSQL 15+
- Vector Search: pgvector extension (using vector_cosine_ops)
- Authentication: Supabase Auth (Email + Password)
- Storage: Supabase Storage Bucket ('brochures') for listing PDFs

## 3. AI, LLM & Embeddings
- LLM Inference: Google AI Studio API
- Model: gemini-2.5-flash (Free Tier: 15 RPM, 1M TPM)
- Embeddings Model: text-embedding-004 (768 dimensions output)
- PDF Parsing: pdf-parse / unpdf (Zero-dependency Node.js runtime)

## 4. Ingestion, Queue & Caching
- Webhook Ingestion: Next.js API Route Handlers (Edge/Node runtime)
- Message Queue & Semantic Cache: Upstash Redis (Free Tier: 10,000 commands/day)
- Portal Email Parsing: Cloudflare Email Routing with Cloudflare Workers (Free)

## 5. External APIs & Gateways
- Messaging Gateway: Meta WhatsApp Cloud API (Graph API v21+)
- Sandbox: Meta Developer Test Sandbox mode (Free)
- Calendar Sync: Google Calendar API v3 via Google Cloud Console OAuth 2.0 (Free standard quota)

## 6. Prohibited Implementations
- Do NOT install or import Baileys, Puppeteer, or Playwright for WhatsApp.
- Do NOT use Pinecone, Weaviate, or Qdrant Cloud.
- Do NOT import OpenAI paid SDK endpoints.