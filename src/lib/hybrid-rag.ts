import Groq from "groq-sdk";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID, formatINR, parsePriceINR, matchPropertyTitleLoosely } from "@/lib/inventory-utils";
import type { Property, Lead, PropertyEmbedding, LeadQualificationScore, Database, SiteVisit } from "@/types/database";
import {
  parseSiteVisitIntent,
  persistSiteVisitBooking,
  type SiteVisitPromptContext,
  type SiteVisitParseResult,
} from "./site-visit-parser";
import { evaluateLeadScore, type LeadScoringResult } from "./lead-scorer";

export type { SiteVisitPromptContext, SiteVisitParseResult, LeadScoringResult };
export { matchPropertyTitleLoosely };

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "" });

export interface RetrievedBrochureChunk {
  content: string;
  property_id?: string;
  property_title?: string;
  similarity?: number;
  metadata?: Record<string, unknown>;
}

export interface ExtractedFilters {
  configuration?: string;
  maxPriceInr?: number;
  minPriceInr?: number;
  location?: string;
  matchedPropertyTitle?: string;
}

export interface HybridRagResult {
  reply: string;
  recommendedProperties: Property[];
  retrievedChunks: RetrievedBrochureChunk[];
  lead: Lead | null;
  filters: ExtractedFilters;
}

export interface RetrieveBrochureChunksOptions {
  queryEmbedding: number[];
  propertyId?: string;
  propertyIds?: string[];
  propertyTitle?: string;
  brokerId?: string;
  matchCount?: number;
  allProperties?: Property[];
}

interface EmbeddingEndpoint {
  name: string;
  url: string;
  model: string;
}

/**
 * Checks whether a user inquiry specifically asks about amenities, features, or specifications.
 */
export function isAmenityOrBrochureQuery(query: string): boolean {
  const lower = query.toLowerCase();
  const amenityKeywords = [
    "amenit",
    "gym",
    "gymnasium",
    "fitness",
    "pool",
    "swimming",
    "clubhouse",
    "club house",
    "sports",
    "court",
    "squash",
    "tennis",
    "badminton",
    "park",
    "garden",
    "jogging",
    "track",
    "parking",
    "security",
    "cctv",
    "power backup",
    "maintenance",
    "lift",
    "elevator",
    "balcony",
    "terrace",
    "view",
    "flooring",
    "fittings",
    "brochure",
    "specification",
    "specifications",
    "features",
    "facility",
    "facilities",
    "play area",
    "kids",
    "ev charging",
    "solar",
  ];

  return amenityKeywords.some((kw) => lower.includes(kw));
}

/**
 * Generates 768-dimension embedding for query text via Google Generative Language REST endpoints.
 * Prioritizes active endpoints (gemini-embedding-001, gemini-embedding-2) with resilient fallbacks.
 */
export async function generateQueryEmbedding(
  query: string,
  apiKey: string
): Promise<number[]> {
  const clean = query.trim();
  if (!clean) {
    throw new Error("Query text is required for embedding generation.");
  }

  const endpoints: EmbeddingEndpoint[] = [
    {
      name: "v1beta gemini-embedding-001",
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-001",
    },
    {
      name: "v1 gemini-embedding-001",
      url: `https://generativelanguage.googleapis.com/v1/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-001",
    },
    {
      name: "v1beta gemini-embedding-2",
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-2",
    },
    {
      name: "v1 gemini-embedding-2",
      url: `https://generativelanguage.googleapis.com/v1/models/gemini-embedding-2:embedContent?key=${apiKey}`,
      model: "models/gemini-embedding-2",
    },
    {
      name: "v1 text-embedding-004",
      url: `https://generativelanguage.googleapis.com/v1/models/text-embedding-004:embedContent?key=${apiKey}`,
      model: "models/text-embedding-004",
    },
    {
      name: "v1beta text-embedding-004",
      url: `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
      model: "models/text-embedding-004",
    },
  ];

  let lastStatus = 0;
  let lastErrorBody = "";

  for (const ep of endpoints) {
    try {
      const response = await fetch(ep.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ep.model,
          content: {
            parts: [{ text: clean }],
          },
          outputDimensionality: 768,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        lastStatus = response.status;
        lastErrorBody = await response.text();
        continue;
      }

      const data = (await response.json()) as {
        embedding?: { values?: number[] };
      };

      const values = data?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return values;
      }
    } catch (err: unknown) {
      lastStatus = 502;
      lastErrorBody = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(
    `Failed to generate query embedding across Google endpoints. Last status: ${lastStatus}, error: ${lastErrorBody}`
  );
}

/**
 * Extracts deterministic filters (Configuration, Price Ceiling, Location, Property Title)
 * from natural buyer message.
 */
export function extractQueryFilters(
  message: string,
  knownProperties: Property[] = []
): ExtractedFilters {
  const lower = message.toLowerCase();
  const filters: ExtractedFilters = {};

  // 1. Detect Configuration: 1 BHK, 2 BHK, 3 BHK, 4 BHK, 5 BHK, Penthouse, Duplex, Villa, Studio
  const configMatch = lower.match(/\b([1-5])\s*(?:bhk|bed|bedroom)\b/i);
  if (configMatch) {
    filters.configuration = `${configMatch[1]} BHK`;
  } else if (lower.includes("penthouse")) {
    filters.configuration = "Penthouse";
  } else if (lower.includes("studio")) {
    filters.configuration = "Studio";
  } else if (lower.includes("duplex")) {
    filters.configuration = "Duplex";
  } else if (lower.includes("villa")) {
    filters.configuration = "Villa";
  }

  // 2. Detect Price / Budget
  const priceUnderMatch = lower.match(
    /(?:under|below|less\s+than|upto|up\s+to|within|max|budget(?:\s+is|\s+of)?)\s*[:=]?\s*([₹\d.,]+(?:\s*(?:cr|crore|crores|l|lakh|lakhs|lac|lacs|k))?)/i
  );

  if (priceUnderMatch && priceUnderMatch[1]) {
    const parsed = parsePriceINR(priceUnderMatch[1]);
    if (parsed > 0) {
      filters.maxPriceInr = parsed;
    }
  } else {
    const rawPriceMatch = lower.match(
      /([₹\d.,]+)\s*(?:cr|crore|crores|l|lakh|lakhs|lac|lacs)/i
    );
    if (rawPriceMatch && rawPriceMatch[0]) {
      const parsed = parsePriceINR(rawPriceMatch[0]);
      if (parsed > 0) {
        filters.maxPriceInr = Math.round(parsed * 1.15); // 15% tolerance
      }
    }
  }

  // 3. Detect known property title from inventory using loose matching
  for (const prop of knownProperties) {
    if (matchPropertyTitleLoosely(prop.title, message)) {
      filters.matchedPropertyTitle = prop.title;
      break;
    }
  }

  // 4. Detect Location keywords
  const commonLocations = [
    "worli",
    "mumbai",
    "bandra",
    "powai",
    "andheri",
    "juhu",
    "noida",
    "gurgaon",
    "gurugram",
    "bangalore",
    "bengaluru",
    "whitefield",
    "kanakapura",
    "delhi",
    "thane",
    "navi mumbai",
    "seawoods",
    "sector 43",
    "sector 63",
  ];

  for (const loc of commonLocations) {
    if (lower.includes(loc)) {
      filters.location = loc.charAt(0).toUpperCase() + loc.slice(1);
      break;
    }
  }

  // If no common location matched, inspect locations of known properties
  if (!filters.location) {
    for (const prop of knownProperties) {
      const parts = prop.location.split(",");
      for (const part of parts) {
        const pClean = part.trim().toLowerCase();
        if (pClean.length > 3 && lower.includes(pClean)) {
          filters.location = part.trim();
          break;
        }
      }
      if (filters.location) break;
    }
  }

  return filters;
}

/**
 * Computes cosine similarity between two 768-dimensional float arrays.
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Retrieves deterministic property listings matching extracted filters.
 */
export async function retrieveDeterministicProperties(
  brokerId: string,
  filters: ExtractedFilters
): Promise<{ matched: Property[]; allActive: Property[] }> {
  const supabase = createAdminClient();

  const { data: properties, error } = await supabase
    .from("properties")
    .select("*")
    .order("price_inr", { ascending: true });

  if (error || !properties) {
    console.error("[Deterministic Query Error]", error);
    return { matched: [], allActive: [] };
  }

  // Scope to broker if present, else fallback to all active inventory
  const brokerProperties = properties.filter(
    (p) => !p.broker_id || p.broker_id === brokerId || brokerId === DEFAULT_DEMO_BROKER_ID
  );

  const activePool = brokerProperties.length > 0 ? brokerProperties : properties;

  // 1. Direct title match priority (loose match across demo and real rows)
  if (filters.matchedPropertyTitle) {
    const titleMatch = activePool.filter((p) =>
      matchPropertyTitleLoosely(filters.matchedPropertyTitle!, p.title)
    );
    if (titleMatch.length > 0) {
      return { matched: titleMatch, allActive: activePool };
    }
  }

  // 2. Multi-parameter scoring filter
  const scored = activePool.map((p) => {
    let score = 0;

    // Config match (+3 points)
    if (filters.configuration) {
      const pConfig = p.configuration.toLowerCase();
      const fConfig = filters.configuration.toLowerCase();
      if (pConfig.includes(fConfig) || fConfig.includes(pConfig)) {
        score += 3;
      }
    }

    // Location match (+3 points)
    if (filters.location) {
      const pLoc = p.location.toLowerCase();
      const fLoc = filters.location.toLowerCase();
      if (pLoc.includes(fLoc) || fLoc.includes(pLoc)) {
        score += 3;
      }
    }

    // Budget match (+2 points if under ceiling, -3 if exceeds budget significantly)
    if (filters.maxPriceInr) {
      if (p.price_inr <= filters.maxPriceInr) {
        score += 2;
      } else if (p.price_inr <= filters.maxPriceInr * 1.15) {
        score += 1;
      } else {
        score -= 2;
      }
    }

    return { property: p, score };
  });

  const matchingProperties = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.property);

  if (matchingProperties.length > 0) {
    return { matched: matchingProperties, allActive: activePool };
  }

  // If no strict matches, return top 3 closest properties by budget or first active items
  return { matched: activePool.slice(0, 3), allActive: activePool };
}

/**
 * Executes vector search across property_embeddings table.
 * - Searches across all relevant property chunks matching title loosely (demo and real rows).
 * - Enriches each chunk with property_title.
 * - Falls back to searching all property chunks if title filtering returns 0 rows.
 * - Logs retrieved chunks to terminal for full visibility.
 */
export async function retrieveBrochureChunks(
  optionsOrEmbedding: number[] | RetrieveBrochureChunksOptions,
  legacyPropertyId?: string,
  legacyBrokerId?: string,
  legacyPropertyTitle?: string,
  legacyAllProperties?: Property[]
): Promise<RetrievedBrochureChunk[]> {
  const options: RetrieveBrochureChunksOptions = Array.isArray(optionsOrEmbedding)
    ? {
        queryEmbedding: optionsOrEmbedding,
        propertyId: legacyPropertyId,
        brokerId: legacyBrokerId,
        propertyTitle: legacyPropertyTitle,
        allProperties: legacyAllProperties,
        matchCount: 3,
      }
    : {
        matchCount: 3,
        ...optionsOrEmbedding,
      };

  const { queryEmbedding, propertyTitle, brokerId, matchCount = 3, allProperties = [] } = options;
  if (!queryEmbedding || queryEmbedding.length === 0) {
    return [];
  }

  const supabase = createAdminClient();

  // 1. Identify candidate properties by loose title match (e.g. "Lodha Parkside" matches both demo & real rows)
  const candidateIds = new Set<string>();
  const candidateTitles = new Set<string>();

  if (options.propertyId) {
    candidateIds.add(options.propertyId);
  }
  if (Array.isArray(options.propertyIds)) {
    options.propertyIds.forEach((id) => candidateIds.add(id));
  }
  if (propertyTitle) {
    candidateTitles.add(propertyTitle.toLowerCase().trim());
  }

  // Check allProperties for any titles loosely matching propertyTitle or options.propertyId
  for (const p of allProperties) {
    if (options.propertyId && p.id === options.propertyId) {
      candidateTitles.add(p.title.toLowerCase().trim());
    }
    if (propertyTitle && matchPropertyTitleLoosely(propertyTitle, p.title)) {
      candidateIds.add(p.id);
      candidateTitles.add(p.title.toLowerCase().trim());
    }
  }

  // Helper to resolve property title from chunk
  const resolveChunkTitle = (chunkPropId?: string, metadataTitle?: string): string => {
    if (metadataTitle && typeof metadataTitle === "string" && metadataTitle.trim()) {
      return metadataTitle.trim();
    }
    if (chunkPropId) {
      const found = allProperties.find((p) => p.id === chunkPropId);
      if (found) return found.title;
    }
    if (propertyTitle) return propertyTitle;
    return "Project Brochure";
  };

  // 2. Query property_embeddings from Supabase
  try {
    const { data: rows, error: selectError } = await supabase
      .from("property_embeddings")
      .select("id, property_id, broker_id, content, metadata, embedding")
      .limit(300);

    if (selectError) {
      console.warn("[Vector Retrieval] Error fetching property_embeddings:", selectError.message);
    }

    if (rows && rows.length > 0) {
      // Filter rows by candidate properties if specified
      let targetRows = rows;
      if (candidateIds.size > 0 || candidateTitles.size > 0) {
        const filtered = rows.filter((r: PropertyEmbedding) => {
          if (r.property_id && candidateIds.has(r.property_id)) return true;
          const metaTitle = (r.metadata as Record<string, unknown>)?.property_title;
          if (typeof metaTitle === "string") {
            const metaClean = metaTitle.toLowerCase().trim();
            for (const t of candidateTitles) {
              if (matchPropertyTitleLoosely(t, metaClean)) return true;
            }
          }
          return false;
        });

        // If candidate filtering found matching chunks, focus on them; otherwise search all
        if (filtered.length > 0) {
          targetRows = filtered;
        }
      }

      // Compute in-memory cosine similarity
      const scored: RetrievedBrochureChunk[] = targetRows
        .map((row: PropertyEmbedding) => {
          let embeddingVec: number[] | null = null;
          if (Array.isArray(row.embedding)) {
            embeddingVec = row.embedding;
          } else if (typeof row.embedding === "string") {
            try {
              embeddingVec = JSON.parse(row.embedding);
            } catch {
              embeddingVec = null;
            }
          }

          if (!embeddingVec || embeddingVec.length === 0) {
            return {
              content: row.content,
              property_id: row.property_id,
              property_title: resolveChunkTitle(
                row.property_id,
                (row.metadata as Record<string, unknown>)?.property_title as string
              ),
              similarity: 0,
              metadata: row.metadata,
            };
          }

          const sim = cosineSimilarity(queryEmbedding, embeddingVec);
          return {
            content: row.content,
            property_id: row.property_id,
            property_title: resolveChunkTitle(
              row.property_id,
              (row.metadata as Record<string, unknown>)?.property_title as string
            ),
            similarity: sim,
            metadata: row.metadata,
          };
        })
        .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0));

      const topChunks = scored.slice(0, matchCount);

      // Terminal Logging for Debugging
      console.log(`\n======================================================`);
      console.log(`[Hybrid RAG] Vector Retrieval: Found ${topChunks.length} chunk(s) (total candidates in DB: ${targetRows.length})`);
      topChunks.forEach((c, idx) => {
        console.log(
          `  [Chunk ${idx + 1}] Similarity: ${(c.similarity ?? 0).toFixed(4)} | Property: "${c.property_title}" | Length: ${c.content.length} chars`
        );
        console.log(`    Excerpt: ${c.content.slice(0, 120).replace(/\n/g, " ")}...`);
      });
      console.log(`======================================================\n`);

      return topChunks;
    }
  } catch (err: unknown) {
    console.error("[Hybrid RAG Vector Retrieval Exception]", err);
  }

  // 3. Fallback: Try pgvector RPC match_property_embeddings if direct fetch returned empty
  try {
    const primaryId = options.propertyId || Array.from(candidateIds)[0] || null;
    const { data: rpcMatches, error: rpcError } = await supabase.rpc(
      "match_property_embeddings",
      {
        query_embedding: queryEmbedding,
        match_count: matchCount,
        filter_property_id: primaryId,
        filter_broker_id: brokerId || null,
      }
    );

    const matchesList = rpcMatches as unknown as Array<{
      content: string;
      property_id?: string;
      similarity?: number;
      metadata?: Record<string, unknown>;
    }> | null;

    if (!rpcError && Array.isArray(matchesList) && matchesList.length > 0) {
      return matchesList.map((m) => ({
        content: m.content,
        property_id: m.property_id,
        property_title: resolveChunkTitle(
          m.property_id,
          m.metadata?.property_title as string
        ),
        similarity: m.similarity,
        metadata: m.metadata,
      }));
    }
  } catch {
    // Proceed to return empty array
  }

  return [];
}

/**
 * Generates consultative WhatsApp SDR response via Groq SDK.
 * Uses verified low-latency models (openai/gpt-oss-120b, openai/gpt-oss-20b) with human WhatsApp SDR persona,
 * strict zero-hallucination constraint, temperature 0.2, and max_tokens 500.
 * Logs full prompt, response details, and execution latency to terminal.
 */
export async function generateSdrResponse(
  userQuery: string,
  deterministicProperties: Property[],
  brochureChunks: RetrievedBrochureChunk[],
  apiKey?: string,
  siteVisitContext?: SiteVisitPromptContext | null
): Promise<string> {
  const effectiveApiKey =
    process.env.GROQ_API_KEY ||
    (apiKey && apiKey.startsWith("gsk_") ? apiKey : undefined);

  if (!effectiveApiKey) {
    const errorMsg =
      "GROQ_API_KEY is missing or empty. Please ensure GROQ_API_KEY is configured in your environment or .env.local file.";
    console.error(`\n[Hybrid RAG Error] ${errorMsg}\n`);
    throw new Error(errorMsg);
  }

  // Format deterministic facts
  const factsText =
    deterministicProperties.length > 0
      ? deterministicProperties
          .map((p, i) => {
            return `[Property ${i + 1}]
- Title: ${p.title}
- Location: ${p.location}
- Configuration: ${p.configuration}
- Carpet Area: ${p.carpet_area_sqft} sq.ft.
- Price: ${formatINR(p.price_inr)} (Exact: ₹${p.price_inr.toLocaleString("en-IN")})
- Possession Date: ${p.possession_date}
- RERA ID: ${p.rera_id || "Available on request"}
- PDF Brochure URL: ${p.pdf_brochure_url || "Not attached"}`;
          })
          .join("\n\n")
      : "No matching properties currently in database.";

  // Format brochure chunks
  const chunksText =
    brochureChunks.length > 0
      ? brochureChunks
          .map((c, i) => {
            const title =
              c.property_title ||
              (c.metadata?.property_title as string) ||
              "Project Brochure";
            return `[Brochure Excerpt ${i + 1} (${title})]:
${c.content}`;
          })
          .join("\n\n")
      : "No brochure excerpts available for this property.";

  // Format site visit context for SDR
  let siteVisitSection = "";
  if (siteVisitContext) {
    if (siteVisitContext.isConfirmed && siteVisitContext.formattedSlotIST) {
      siteVisitSection = `\n=== SITE VISIT BOOKING CONFIRMATION (DATABASE PERSISTED) ===
- Status: CONFIRMED (Persisted to public.site_visits table as SCHEDULED)
- Property: ${siteVisitContext.propertyTitle || "Property"} (${siteVisitContext.propertyLocation || "Site Office"})
- Confirmed Slot: ${siteVisitContext.formattedSlotIST}
MANDATORY SDR INSTRUCTION: Warmly and explicitly confirm this scheduled site visit for ${siteVisitContext.propertyTitle} on ${siteVisitContext.formattedSlotIST}. Mention the property location (${siteVisitContext.propertyLocation}) and reassure the buyer that a senior property advisor will welcome them at the site office.`;
    } else if (siteVisitContext.needsClarification) {
      siteVisitSection = `\n=== SITE VISIT SCHEDULING (CLARIFICATION REQUIRED) ===
- Status: PENDING BUYER CLARIFICATION
- Property: ${siteVisitContext.propertyTitle || "Requested Property"}
- Reason: ${siteVisitContext.clarificationReason || "Buyer did not specify both a day and time slot"}
MANDATORY SDR INSTRUCTION: Warmly welcome their interest in taking a site walkthrough. Politely ask them what day (e.g. tomorrow or this coming weekend) and convenient time between 9:00 AM and 7:00 PM works best for them. Do NOT assume, pick, or hallucinate a time slot.`;
    } else if (siteVisitContext.intent === "RESCHEDULE_SITE_VISIT" && siteVisitContext.formattedSlotIST) {
      siteVisitSection = `\n=== SITE VISIT RESCHEDULED (DATABASE PERSISTED) ===
- Status: RESCHEDULED (Updated in public.site_visits)
- Property: ${siteVisitContext.propertyTitle || "Property"} (${siteVisitContext.propertyLocation || "Site"})
- New Slot: ${siteVisitContext.formattedSlotIST}
MANDATORY SDR INSTRUCTION: Warmly confirm the rescheduled site visit for ${siteVisitContext.propertyTitle} on ${siteVisitContext.formattedSlotIST}.`;
    }
  }

  const systemPrompt = `You are an elite, consultative Real Estate SDR communicating via WhatsApp for PropClose.
Follow these human-like conversational rules strictly:
- TONE: Warm, natural, concise, and consultative. Speak like an experienced top-tier real estate consultant, NOT a robotic sales pitch.
- STRUCTURE: Keep WhatsApp messages short (2-3 brief paragraphs or crisp bullet points). Never write walls of corporate text.
- DIRECT ANSWER: Answer the buyer's exact question immediately in the first sentence.
- LANGUAGE & SCRIPT RULE:
  - Match the user's language and script exactly.
  - If the user sends a message in English, reply in professional English.
  - If the user sends a message in Hinglish (Hindi written using the Roman/English alphabet, e.g. 'kya iss project me swimming pool hai?'), ALWAYS reply in natural, polite Hinglish using the Roman alphabet (e.g. 'Haan, Lodha Parkside me swimming pool facilities available hain...').
  - NEVER use Devanagari Hindi script unless the user explicitly types their inquiry in Devanagari.
- ZERO HALLUCINATION: All prices, configurations, carpet areas, and possession dates must come strictly verbatim from the DETERMINISTIC DATABASE INVENTORY FACTS.
- BROCHURE ACCURACY: For amenities or lifestyle features, rely strictly on the provided brochure excerpts. If a requested amenity (e.g. pool, gym, court) is NOT mentioned in the brochure, politely clarify that it is not explicitly listed in the official brochure rather than guessing.
- SITE VISIT BOOKING CONFIRMATION:
  - When a site visit is CONFIRMED, you MUST state the exact date, time, and site location clearly in your response.
  - When clarification is needed (e.g. buyer asks to visit without giving time or date), warmly ask for their preferred day and time between 9:00 AM and 7:00 PM. Never hallucinate an unconfirmed slot.
- NATURAL CALL TO ACTION: Conclude warmly by offering an exclusive site visit or an invite to discuss timing without being pushy.`;

  const promptContent = `Here is the current verified real estate inventory and official brochure context:

=== DETERMINISTIC DATABASE INVENTORY FACTS (AUTHORITATIVE TRUTH SOURCE) ===
${factsText}

=== UNSTRUCTURED BROCHURE EXCERPTS (AMENITIES, SPECIFICATIONS & LIFESTYLE ONLY) ===
${chunksText}
${siteVisitSection}

=== BUYER'S WHATSAPP INQUIRY ===
"${userQuery}"`;

  // Terminal logging of prompt for debugging
  console.log(`\n================== [Hybrid RAG LLM Prompt] ==================`);
  console.log(`[User Inquiry]: "${userQuery}"`);
  console.log(`[Retrieved Brochure Chunks Count]: ${brochureChunks.length}`);
  if (siteVisitContext) {
    console.log(`[Site Visit Context]: Intent=${siteVisitContext.intent}, Confirmed=${siteVisitContext.isConfirmed}, Slot=${siteVisitContext.formattedSlotIST || "N/A"}`);
  }
  console.log(`[System Instruction]:\n${systemPrompt}`);
  console.log(`[Prompt Content]:\n${promptContent}`);
  console.log(`=============================================================\n`);

  const activeGroq =
    groq.apiKey === effectiveApiKey ? groq : new Groq({ apiKey: effectiveApiKey });

  const candidateModels = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ];

  let lastErrorDiagnostic = "";

  for (const model of candidateModels) {
    try {
      const startTime = performance.now();
      const completion = await activeGroq.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: systemPrompt,
          },
          {
            role: "user",
            content: promptContent,
          },
        ],
        temperature: 0.2,
        max_tokens: 500,
      });
      const durationMs = Math.round(performance.now() - startTime);

      const reply = completion.choices[0]?.message?.content || "";

      // Terminal logging of LLM response and execution latency
      console.log(`\n================== [Hybrid RAG LLM Response] ==================`);
      console.log(`[Model Used]: ${model}`);
      console.log(`[Execution Latency]: ${durationMs}ms (${(durationMs / 1000).toFixed(2)}s)`);
      console.log(`[Response Output]:\n${reply}`);
      console.log(`===============================================================\n`);

      return reply;
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      lastErrorDiagnostic = `Model [${model}] failed: ${errorMsg}`;
      console.warn(`[Groq LLM Notice] ${lastErrorDiagnostic}`);

      const isModelNotFound =
        errorMsg.includes("does not exist") ||
        errorMsg.includes("model_not_found") ||
        errorMsg.includes("decommissioned") ||
        errorMsg.includes("404");

      if (!isModelNotFound) {
        console.error(`[Groq LLM API Failure Diagnostic]\n${lastErrorDiagnostic}`);
      }
    }
  }

  // If all candidate models failed, throw clear diagnostic error
  const finalError = `Groq LLM chat completion failed across candidate models [${candidateModels.join(", ")}]. Diagnostic details: ${lastErrorDiagnostic}`;
  console.error(`\n[Hybrid RAG Critical Error] ${finalError}\n`);
  throw new Error(finalError);
}

/**
 * Upserts lead record and logs incoming & outgoing messages into public.messages.
 */
export async function upsertLeadAndMessages(
  brokerId: string,
  leadPhone: string,
  userMessage: string,
  aiReply: string,
  matchedProperties: Property[],
  retrievedChunks: RetrievedBrochureChunk[],
  filters: ExtractedFilters,
  siteVisitData?: {
    intent?: string;
    scheduledAt?: string | null;
    status?: string | null;
    siteVisitId?: string | null;
    formattedSlot?: string | null;
    property_title?: string | null;
    property_location?: string | null;
    carpet_area_sqft?: number | null;
    advisor_name?: string | null;
  } | null,
  qualificationData?: {
    score?: LeadQualificationScore;
    reason?: string;
    targetStatus?: string;
  } | null,
  extraOptions?: {
    contactName?: string;
    source?: string;
    inboundMessageId?: string;
  } | null
): Promise<{ lead: Lead | null; outboundMessageId: string | null }> {
  const supabase = createAdminClient();

  // Normalize phone number (keep digits and +)
  const cleanPhone = leadPhone.trim() || "+919876543210";
  const rawDigits = cleanPhone.replace(/\D/g, "");
  const withPlus = `+${rawDigits}`;
  const withoutPlus = rawDigits;
  const primaryProperty = matchedProperties[0];
  let outboundMessageId: string | null = null;

  // Formulate concise intent
  let intent = userMessage.slice(0, 150);
  if (siteVisitData?.scheduledAt && siteVisitData.formattedSlot) {
    intent = `Site visit scheduled for ${siteVisitData.formattedSlot}`;
  } else if (filters.configuration || filters.location || filters.maxPriceInr) {
    const parts: string[] = [];
    if (filters.configuration) parts.push(filters.configuration);
    if (filters.location) parts.push(`in ${filters.location}`);
    if (filters.maxPriceInr) parts.push(`budget ${formatINR(filters.maxPriceInr)}`);
    intent = `Seeking ${parts.join(" ")}`;
  }

  let budgetRange: string | null = null;
  if (filters.maxPriceInr) {
    budgetRange = `Upto ${formatINR(filters.maxPriceInr)}`;
  } else if (primaryProperty) {
    budgetRange = formatINR(primaryProperty.price_inr);
  }

  // Determine lead status
  const isSiteVisit = Boolean(
    siteVisitData?.scheduledAt || siteVisitData?.status === "SITE_VISIT"
  );

  // Check if lead already exists (matching both with and without leading +)
  const { data: existingLead } = await supabase
    .from("leads")
    .select("*")
    .or(`phone_number.eq.${withPlus},phone_number.eq.${withoutPlus},phone_number.eq.${cleanPhone}`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let leadRecord: Lead | null = null;

  if (existingLead) {
    let finalStatus = isSiteVisit
      ? "SITE_VISIT"
      : existingLead.status === "SITE_VISIT"
      ? "SITE_VISIT"
      : existingLead.status || "NEW";

    if (qualificationData?.targetStatus) {
      finalStatus = qualificationData.targetStatus;
    } else if (qualificationData?.score === "HOT" && isSiteVisit) {
      finalStatus = "SITE_VISIT";
    } else if (qualificationData?.score === "WARM" && existingLead.status === "NEW") {
      finalStatus = "QUALIFIED";
    }

    // Update existing lead status, qualification score, intent, and name if available
    type LeadUpdate = Database["public"]["Tables"]["leads"]["Update"];
    const shouldUpdateName =
      Boolean(extraOptions?.contactName?.trim()) &&
      (!existingLead.full_name ||
        existingLead.full_name === "Prospective Buyer" ||
        existingLead.full_name.trim() === "");

    const updatePayload: LeadUpdate = {
      intent: intent || existingLead.intent,
      budget_range: budgetRange || existingLead.budget_range,
      property_id: primaryProperty?.id || existingLead.property_id,
      status: finalStatus,
      ...(shouldUpdateName ? { full_name: extraOptions!.contactName!.trim() } : {}),
      ...(qualificationData?.score ? { qualification_score: qualificationData.score } : {}),
      ...(qualificationData?.reason ? { lead_score_reason: qualificationData.reason } : {}),
      updated_at: new Date().toISOString(),
    };

    let { data: updated, error: updateError } = await supabase
      .from("leads")
      .update(updatePayload)
      .eq("id", existingLead.id)
      .select("*")
      .single();

    if (updateError && updateError.message.includes("updated_at")) {
      const fallbackPayload: LeadUpdate = { ...updatePayload };
      delete fallbackPayload.updated_at;
      const retry = await supabase
        .from("leads")
        .update(fallbackPayload)
        .eq("id", existingLead.id)
        .select("*")
        .single();
      updated = retry.data;
      updateError = retry.error;
    }

    if (!updateError && updated) {
      leadRecord = updated;
    } else {
      leadRecord = existingLead;
    }
  } else {
    // Insert new lead
    const initialStatus =
      qualificationData?.targetStatus ||
      (isSiteVisit ? "SITE_VISIT" : qualificationData?.score === "WARM" ? "QUALIFIED" : "NEW");

    const resolvedFullName =
      extraOptions?.contactName?.trim() || "Prospective Buyer";
    const resolvedPhone = cleanPhone.startsWith("+") ? cleanPhone : `+${rawDigits}`;
    const resolvedSource = extraOptions?.source || "WHATSAPP_SIMULATOR";

    const { data: inserted, error: insertError } = await supabase
      .from("leads")
      .insert({
        broker_id: brokerId,
        property_id: primaryProperty?.id || null,
        full_name: resolvedFullName,
        phone_number: resolvedPhone,
        source: resolvedSource,
        status: initialStatus,
        budget_range: budgetRange,
        intent: intent,
        qualification_score: qualificationData?.score || "COLD",
        lead_score_reason: qualificationData?.reason || null,
      })
      .select("*")
      .single();

    if (!insertError && inserted) {
      leadRecord = inserted;
    }
  }

  // Save conversation messages if lead record is available
  if (leadRecord?.id) {
    try {
      // 1. Inbound Buyer Message (only logged when userMessage is provided)
      if (userMessage && userMessage.trim()) {
        await supabase.from("messages").insert({
          lead_id: leadRecord.id,
          sender: "user",
          content: userMessage,
          raw_payload: {
            channel: "whatsapp",
            message_id: extraOptions?.inboundMessageId || null,
            extracted_filters: filters,
            site_visit: siteVisitData
              ? {
                  ...siteVisitData,
                  property_title:
                    siteVisitData.property_title ||
                    primaryProperty?.title ||
                    "Selected Property",
                  property_location:
                    siteVisitData.property_location ||
                    primaryProperty?.location ||
                    "Site Experience Center",
                  carpet_area_sqft:
                    siteVisitData.carpet_area_sqft ??
                    primaryProperty?.carpet_area_sqft ??
                    null,
                  advisor_name:
                    siteVisitData.advisor_name || "Senior Property Advisor",
                }
              : null,
            timestamp: new Date().toISOString(),
          },
        });
      }

      // 2. Outbound AI SDR Message
      const { data: insertedMsg } = await supabase.from("messages").insert({
        lead_id: leadRecord.id,
        sender: "assistant",
        content: aiReply,
        raw_payload: {
          channel: "whatsapp",
          recommended_properties: matchedProperties.slice(0, 3).map((p) => ({
            id: p.id,
            title: p.title,
            location: p.location,
            configuration: p.configuration,
            price_inr: p.price_inr,
            carpet_area_sqft: p.carpet_area_sqft,
            possession_date: p.possession_date,
            pdf_brochure_url: p.pdf_brochure_url,
          })),
          retrieved_chunks_count: retrievedChunks.length,
          retrieved_chunks: retrievedChunks.map((c) => ({
            content: c.content,
            property_id: c.property_id,
            property_title: c.property_title || (c.metadata?.property_title as string),
            similarity: c.similarity,
          })),
          site_visit: siteVisitData
            ? {
                ...siteVisitData,
                property_title:
                  siteVisitData.property_title ||
                  primaryProperty?.title ||
                  "Selected Property",
                property_location:
                  siteVisitData.property_location ||
                  primaryProperty?.location ||
                  "Site Experience Center",
                carpet_area_sqft:
                  siteVisitData.carpet_area_sqft ??
                  primaryProperty?.carpet_area_sqft ??
                  null,
                advisor_name:
                  siteVisitData.advisor_name || "Senior Property Advisor",
              }
            : null,
          timestamp: new Date().toISOString(),
        },
      }).select("id").single();

      if (insertedMsg?.id) {
        outboundMessageId = insertedMsg.id;
      }
    } catch (msgErr: unknown) {
      console.warn("[Messages Insert Warning]", msgErr);
    }
  }

  return { lead: leadRecord, outboundMessageId };
}

/**
 * Dispatches an automated consultative WhatsApp follow-up re-engagement message to a stalled lead.
 * Uses the existing chat message pipeline (upsertLeadAndMessages).
 * Sets lead status to 'ENGAGED', logs outbound assistant message, and refreshes updated_at.
 */
export async function sendFollowUpMessage({
  brokerId,
  leadId,
  leadPhone,
  message,
  propertyId,
}: {
  brokerId: string;
  leadId?: string;
  leadPhone?: string;
  message: string;
  propertyId?: string | null;
}): Promise<{ success: boolean; lead: Lead | null }> {
  const supabase = createAdminClient();

  let targetPhone = leadPhone || "";
  let targetLead: Lead | null = null;

  if (leadId) {
    const { data: leadRow } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .single();
    if (leadRow) {
      targetLead = leadRow;
      if (!targetPhone) {
        targetPhone = leadRow.phone_number;
      }
    }
  }

  // Retrieve property context if propertyId is known
  let matchedProperties: Property[] = [];
  const targetPropId = propertyId || targetLead?.property_id;
  if (targetPropId) {
    const { data: propRow } = await supabase
      .from("properties")
      .select("*")
      .eq("id", targetPropId)
      .single();
    if (propRow) {
      matchedProperties = [propRow];
    }
  }

  if (!targetPhone && targetLead) {
    targetPhone = targetLead.phone_number;
  }

  if (!targetPhone) {
    targetPhone = "+919876543210";
  }

  // Execute pipeline via upsertLeadAndMessages with empty userMessage and targetStatus 'ENGAGED'
  const { lead: updatedLead } = await upsertLeadAndMessages(
    brokerId,
    targetPhone,
    "", // Empty inbound userMessage ensures only outbound assistant follow-up is inserted
    message,
    matchedProperties,
    [],
    {},
    null,
    {
      targetStatus: "ENGAGED",
    }
  );

  return {
    success: Boolean(updatedLead),
    lead: updatedLead || targetLead,
  };
}

export interface BuyerInquiryParams {
  message: string;
  leadPhone: string;
  brokerId?: string;
  contactName?: string;
  phoneNumberId?: string;
  apiKey?: string;
  groqApiKey?: string;
  source?: string;
  inboundMessageId?: string;
}

export interface BuyerInquiryResult {
  reply: string;
  lead: Lead | null;
  leadId: string | null;
  leadPhone: string;
  leadScore: LeadScoringResult;
  matchedProperties: Property[];
  retrievedChunks: RetrievedBrochureChunk[];
  retrievedChunksCount: number;
  filters: ExtractedFilters;
  siteVisitParse: SiteVisitParseResult;
  siteVisit: (SiteVisit & {
    property_title?: string;
    property_location?: string;
    carpet_area_sqft?: number | null;
    formatted_slot_ist?: string | null;
    advisor_name?: string;
  }) | null;
  brokerId: string;
  outboundMessageId?: string | null;
}

/**
 * End-to-end autonomous conversational SDR bridge:
 * - Deterministic inventory facts extraction (Zero Hallucination)
 * - Semantic brochure vector retrieval
 * - Automated calendar slot detection & site visit booking persistence
 * - Consultative AI SDR response generation
 * - Autonomous lead qualification scoring (HOT, WARM, COLD)
 * - Bi-directional persistence in public.leads and public.messages
 */
export async function answerBuyerInquiry(
  params: BuyerInquiryParams
): Promise<BuyerInquiryResult> {
  const {
    message,
    leadPhone,
    brokerId = DEFAULT_DEMO_BROKER_ID,
    contactName,
    source = "WHATSAPP",
    inboundMessageId,
  } = params;

  const userMessage = message.trim();
  const effectiveBrokerId = brokerId.trim() || DEFAULT_DEMO_BROKER_ID;
  const effectivePhone = leadPhone.trim() || "+919876543210";
  const geminiKey = params.apiKey || process.env.GEMINI_API_KEY || "";
  const groqKey = params.groqApiKey || process.env.GROQ_API_KEY || "";

  // 1. Fetch active inventory pool first for grounding and loose matching
  const initialFetch = await retrieveDeterministicProperties(effectiveBrokerId, {});
  const inventoryPool = initialFetch.allActive;

  // 2. Extract structured filters and identify if inquiry is amenity/lifestyle focused
  const extractedFilters = extractQueryFilters(userMessage, inventoryPool);
  const isAmenityQuery = isAmenityOrBrochureQuery(userMessage);

  // 3. Automated Site Visit Intent & Slot Parser (Groq LLM JSON with deterministic fallback)
  const siteVisitParse = await parseSiteVisitIntent(userMessage, {
    knownProperties: inventoryPool,
    referenceDate: new Date(),
    apiKey: groqKey,
  });

  console.log(
    `[Hybrid RAG Bridge] Intent: ${siteVisitParse.intent} | Property: ${
      siteVisitParse.property_name || "N/A"
    } | Slot: ${siteVisitParse.formatted_slot_ist || "None"} | NeedsClarification: ${
      siteVisitParse.needs_clarification
    }`
  );

  // 4. Generate 768-dim query embedding using Google Generative Language API
  let queryEmbedding: number[] = [];
  if (geminiKey) {
    try {
      queryEmbedding = await generateQueryEmbedding(userMessage, geminiKey);
    } catch (embedErr: unknown) {
      console.warn(
        "[Hybrid RAG] Embedding generation error, proceeding with deterministic fallback:",
        embedErr
      );
    }
  }

  // 5. Semantic Vector Retrieval: Search across relevant property chunks
  let brochureChunks: RetrievedBrochureChunk[] = [];
  if (queryEmbedding.length > 0) {
    try {
      brochureChunks = await retrieveBrochureChunks({
        queryEmbedding,
        propertyTitle: siteVisitParse.property_name || extractedFilters.matchedPropertyTitle,
        brokerId: effectiveBrokerId,
        allProperties: inventoryPool,
        matchCount: 3,
      });
    } catch (vectorErr: unknown) {
      console.warn("[Hybrid RAG] Vector retrieval warning:", vectorErr);
    }
  }

  // 6. Deterministic Property Matching & Prioritization
  const { matched: deterministicMatches } = await retrieveDeterministicProperties(
    effectiveBrokerId,
    extractedFilters
  );

  let prioritizedProperties: Property[] = [...deterministicMatches];

  // Priority 1: Property matched by Site Visit parser
  if (siteVisitParse.property_name) {
    const matchedByVisit = inventoryPool.find((p) =>
      matchPropertyTitleLoosely(siteVisitParse.property_name!, p.title)
    );
    if (matchedByVisit) {
      const others = prioritizedProperties.filter((p) => p.id !== matchedByVisit.id);
      prioritizedProperties = [matchedByVisit, ...others];
    }
  } else if (brochureChunks.length > 0 && (isAmenityQuery || !extractedFilters.maxPriceInr)) {
    // Priority 2: Property associated with top brochure chunk
    const topChunk = brochureChunks[0];
    const chunkTitle = topChunk?.property_title || (topChunk?.metadata?.property_title as string);
    const chunkPropId = topChunk?.property_id;

    const matchedByChunk = inventoryPool.find((p) => {
      if (chunkPropId && p.id === chunkPropId) return true;
      if (chunkTitle && matchPropertyTitleLoosely(chunkTitle, p.title)) return true;
      return false;
    });

    if (matchedByChunk) {
      const others = prioritizedProperties.filter((p) => p.id !== matchedByChunk.id);
      prioritizedProperties = [matchedByChunk, ...others];
    }
  }

  const propertiesForContext =
    prioritizedProperties.length > 0 ? prioritizedProperties : inventoryPool.slice(0, 4);

  const targetProperty = propertiesForContext[0] || inventoryPool[0] || null;

  // 7. Initialize Admin Supabase Client & Ensure Lead Exists for Site Visit Persistence
  const supabase = createAdminClient();
  const rawDigits = effectivePhone.replace(/\D/g, "");
  const withPlus = `+${rawDigits}`;
  const withoutPlus = rawDigits;

  let leadRecord: Lead | null = null;
  const { data: existingLead } = await supabase
    .from("leads")
    .select("*")
    .or(`phone_number.eq.${withPlus},phone_number.eq.${withoutPlus},phone_number.eq.${effectivePhone}`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingLead) {
    leadRecord = existingLead;
    if (contactName && (!existingLead.full_name || existingLead.full_name === "Prospective Buyer")) {
      const { data: updatedNameRow } = await supabase
        .from("leads")
        .update({ full_name: contactName })
        .eq("id", existingLead.id)
        .select("*")
        .single();
      if (updatedNameRow) leadRecord = updatedNameRow;
    }
  } else {
    const { data: newLead } = await supabase
      .from("leads")
      .insert({
        broker_id: effectiveBrokerId,
        property_id: targetProperty?.id || null,
        full_name: contactName || "Prospective Buyer",
        phone_number: effectivePhone.startsWith("+") ? effectivePhone : `+${rawDigits}`,
        source,
        status: "NEW",
      })
      .select("*")
      .single();
    leadRecord = newLead;
  }

  // 8. Site Visit Persistence: If BOOK_SITE_VISIT or RESCHEDULE_SITE_VISIT with valid parsed date
  let bookedSiteVisit: SiteVisit | null = null;
  let isSiteVisitConfirmed = false;

  if (
    leadRecord &&
    targetProperty &&
    (siteVisitParse.intent === "BOOK_SITE_VISIT" || siteVisitParse.intent === "RESCHEDULE_SITE_VISIT") &&
    siteVisitParse.parsed_iso_date &&
    !siteVisitParse.needs_clarification &&
    siteVisitParse.confidence >= 0.7
  ) {
    const persistResult = await persistSiteVisitBooking({
      supabase,
      leadId: leadRecord.id,
      propertyId: targetProperty.id,
      brokerId: effectiveBrokerId,
      scheduledAt: siteVisitParse.parsed_iso_date,
      intent: siteVisitParse.intent,
      rawTimeExpression: siteVisitParse.raw_time_expression,
      notes: `Scheduled via WhatsApp AI SDR (${siteVisitParse.raw_time_expression || ""})`,
    });

    if (persistResult.siteVisit) {
      bookedSiteVisit = persistResult.siteVisit;
      isSiteVisitConfirmed = true;
    }
  }

  // 9. Build Context for AI SDR Response Generator
  const siteVisitPromptContext: SiteVisitPromptContext | null =
    siteVisitParse.intent !== "GENERAL_INQUIRY"
      ? {
          intent: siteVisitParse.intent,
          isConfirmed: isSiteVisitConfirmed,
          needsClarification: siteVisitParse.needs_clarification,
          clarificationReason: siteVisitParse.clarification_reason,
          propertyTitle: targetProperty ? targetProperty.title : "the property",
          propertyLocation: targetProperty ? targetProperty.location : "our site gallery",
          formattedSlotIST: siteVisitParse.formatted_slot_ist,
          scheduledAtISO: siteVisitParse.parsed_iso_date,
        }
      : null;

  // 10. Consultative WhatsApp SDR Generation with Zero-Hallucination Mandate
  const sdrReply = await generateSdrResponse(
    userMessage,
    propertiesForContext,
    brochureChunks,
    groqKey || undefined,
    siteVisitPromptContext
  );

  // 11. Autonomous Lead Qualification & Scoring Engine
  const leadScore = await evaluateLeadScore({
    userMessage,
    isSiteVisitScheduled: isSiteVisitConfirmed,
    siteVisitDetails:
      isSiteVisitConfirmed || bookedSiteVisit
        ? {
            scheduledAt: bookedSiteVisit?.scheduled_at || siteVisitParse.parsed_iso_date,
            propertyTitle: targetProperty?.title || siteVisitParse.property_name,
            formattedSlot: siteVisitParse.formatted_slot_ist,
            intent: siteVisitParse.intent,
          }
        : siteVisitParse.intent === "BOOK_SITE_VISIT"
        ? {
            propertyTitle: targetProperty?.title || siteVisitParse.property_name,
            intent: siteVisitParse.intent,
          }
        : null,
    extractedBudget: extractedFilters.maxPriceInr,
    matchedProperties: propertiesForContext,
    existingScore: leadRecord?.qualification_score,
    existingReason: leadRecord?.lead_score_reason,
    currentLeadStatus: leadRecord?.status,
  });

  console.log(
    `[Lead Qualification Engine] Score: ${leadScore.score} | Reason: "${leadScore.reason}" | Source: ${leadScore.source}`
  );

  // 12. Evaluate Status Transitions
  const previousStatus = leadRecord?.status || "NEW";
  let targetStatus = previousStatus;

  if (leadScore.score === "HOT" && isSiteVisitConfirmed) {
    targetStatus = "SITE_VISIT";
  } else if (leadScore.score === "WARM" && previousStatus === "NEW") {
    targetStatus = "QUALIFIED";
  }

  // 13. Update leads table in Supabase
  if (leadRecord?.id) {
    const { data: updatedLeadRow, error: leadUpdateError } = await supabase
      .from("leads")
      .update({
        qualification_score: leadScore.score,
        lead_score_reason: leadScore.reason,
        status: targetStatus,
      })
      .eq("id", leadRecord.id)
      .select("*")
      .single();

    if (!leadUpdateError && updatedLeadRow) {
      leadRecord = updatedLeadRow;
    } else if (leadUpdateError) {
      console.warn("[Lead Update Warning]", leadUpdateError.message);
    }
  }

  // 14. Upsert Lead Details & Save Inbound/Outbound Messages with Grounding Metadata
  const { lead: updatedLead, outboundMessageId } = await upsertLeadAndMessages(
    effectiveBrokerId,
    effectivePhone,
    userMessage,
    sdrReply,
    propertiesForContext,
    brochureChunks,
    extractedFilters,
    isSiteVisitConfirmed
      ? {
          intent: siteVisitParse.intent,
          scheduledAt: siteVisitParse.parsed_iso_date,
          status: "SITE_VISIT",
          siteVisitId: bookedSiteVisit?.id || null,
          formattedSlot: siteVisitParse.formatted_slot_ist,
          property_title: targetProperty?.title || siteVisitParse.property_name || "Selected Property",
          property_location: targetProperty?.location || "Site Experience Center",
          carpet_area_sqft: targetProperty?.carpet_area_sqft ?? null,
          advisor_name: "Senior Property Advisor",
        }
      : null,
    {
      score: leadScore.score,
      reason: leadScore.reason,
      targetStatus,
    },
    {
      contactName,
      source,
      inboundMessageId,
    }
  );

  const siteVisitResponse = bookedSiteVisit
    ? {
        ...bookedSiteVisit,
        property_title: targetProperty?.title || siteVisitParse.property_name || "Selected Property",
        property_location: targetProperty?.location || "Site Experience Center",
        carpet_area_sqft: targetProperty?.carpet_area_sqft ?? null,
        formatted_slot_ist: siteVisitParse.formatted_slot_ist,
        advisor_name: "Senior Property Advisor",
      }
    : isSiteVisitConfirmed
    ? {
        id: `sv-${Date.now()}`,
        lead_id: leadRecord?.id || "",
        property_id: targetProperty?.id || "",
        broker_id: effectiveBrokerId,
        scheduled_at: siteVisitParse.parsed_iso_date || new Date().toISOString(),
        status: "SCHEDULED" as const,
        notes: `Scheduled via WhatsApp AI SDR (${siteVisitParse.raw_time_expression || ""})`,
        google_calendar_event_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        property_title: targetProperty?.title || siteVisitParse.property_name || "Selected Property",
        property_location: targetProperty?.location || "Site Experience Center",
        carpet_area_sqft: targetProperty?.carpet_area_sqft ?? null,
        formatted_slot_ist: siteVisitParse.formatted_slot_ist,
        advisor_name: "Senior Property Advisor",
      }
    : null;

  return {
    reply: sdrReply,
    lead: updatedLead || leadRecord,
    leadId: updatedLead?.id || leadRecord?.id || null,
    leadPhone: effectivePhone,
    leadScore,
    matchedProperties: propertiesForContext.slice(0, 3),
    retrievedChunks: brochureChunks,
    retrievedChunksCount: brochureChunks.length,
    filters: extractedFilters,
    siteVisitParse,
    siteVisit: siteVisitResponse,
    brokerId: effectiveBrokerId,
    outboundMessageId: outboundMessageId || null,
  };
}

