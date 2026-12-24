# System Architecture & Execution Pipeline

## 1. End-to-End Data Pipeline

[Inbound Lead] 
    |
    +--- Meta Ads Webhook -------> /api/webhooks/meta-ads
    |
    +--- 99acres/Portal Email ---> Cloudflare Worker ---> /api/webhooks/inbound-email
                                                              |
                                                              v
                                                   [Postgres Leads Insert]
                                                              |
                                                              v
                                               [Meta Cloud API Send Template]
                                                              |
                                    (Wait for User Reply via WhatsApp Webhook)
                                                              |
                                                              v
                                                   /api/webhooks/whatsapp
                                                              |
                                                              v
                                                   [Hybrid AI Router]
                                                  /                  \
                      [Deterministic Specs Query]                      [Vector Cosine Search]
                       (Price, Carpet Area, RERA)                     (Amenities, Specs from PDF)
                                                  \                  /
                                                   v                v
                                            [Gemini 2.5 Flash Response]
                                                              |
                                         (Site visit requested / confirmed)
                                                              |
                                                              v
                                             [Google Calendar API Event Insert]

## 2. RAG & Prompt Safety Separation
- When a user asks: "What is the price?" or "What is the carpet area?":
  - BYPASS vector similarity search completely.
  - Pull directly from properties table row using the lead associated property_id.
- When a user asks: "Does this project have an EV charging station or a clubhouse?":
  - Execute Cosine Similarity search on property_embeddings scoped strictly by property_id.