import Groq from "groq-sdk";
import { formatINR } from "./inventory-utils";
import type { LeadQualificationScore, Property } from "../types/database";

export interface LeadScoringInput {
  userMessage: string;
  conversationHistory?: Array<{ sender: "user" | "assistant" | string; content: string }>;
  isSiteVisitScheduled?: boolean;
  siteVisitDetails?: {
    scheduledAt?: string | null;
    propertyTitle?: string | null;
    formattedSlot?: string | null;
    intent?: string | null;
  } | null;
  extractedBudget?: number | null;
  matchedProperties?: Property[];
  existingScore?: LeadQualificationScore | null;
  existingReason?: string | null;
  currentLeadStatus?: string | null;
}

export interface LeadScoringResult {
  score: LeadQualificationScore;
  reason: string;
  source: "deterministic" | "llm";
}

const CANDIDATE_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
];

/**
 * Deterministic lead scoring logic adhering to PropClose qualification criteria:
 * - 'HOT': Site visit scheduled/requested OR explicit budget match with immediate purchase intent (0-3 months).
 * - 'WARM': Asked specific questions about price, 2/3 BHK configuration, floor plans, or amenities with positive engagement.
 * - 'COLD': Generic greetings, unverified budget, or missing basic qualification indicators.
 */
export function deterministicLeadScorer(input: LeadScoringInput): LeadScoringResult {
  const message = input.userMessage.trim();
  const lowerMsg = message.toLowerCase();

  // 1. Criteria: 'HOT' - Site visit scheduled or confirmed
  if (input.isSiteVisitScheduled || input.siteVisitDetails?.scheduledAt) {
    const prop = input.siteVisitDetails?.propertyTitle || "property";
    const slot =
      input.siteVisitDetails?.formattedSlot ||
      input.siteVisitDetails?.scheduledAt ||
      "requested date";
    return {
      score: "HOT",
      reason: `Scheduled site visit to ${prop} for ${slot}.`,
      source: "deterministic",
    };
  }

  // 2. Criteria: 'HOT' - Site visit requested
  if (
    input.siteVisitDetails?.intent === "BOOK_SITE_VISIT" ||
    /\b(book(ing)?|schedule|take|visit|dekhna hai|walkthrough)\b.*\b(site|flat|sample|apartment|project|tomorrow|kal|weekend)\b/i.test(
      lowerMsg
    )
  ) {
    const prop = input.siteVisitDetails?.propertyTitle || "property";
    return {
      score: "HOT",
      reason: `Requested site visit for ${prop} with immediate purchase intent.`,
      source: "deterministic",
    };
  }

  // 3. Criteria: 'COLD' - Pure generic greeting
  const pureGreetingRegex =
    /^(hi|hello|hey|namaste|namaskar|hola|good\s*(morning|afternoon|evening)|kya haal hai|kaise ho|hii+|heyy+|test|yo|ssup)\b[\s!.?]*$/i;
  if (pureGreetingRegex.test(message)) {
    return {
      score: "COLD",
      reason: "Generic greeting without specific property or configuration inquiry.",
      source: "deterministic",
    };
  }

  // 4. Criteria: 'COLD' - Casual browsing, no budget, or explicitly negative purchase intent
  const casualBrowsingRegex =
    /\b(just browsing|just looking|no budget|timepass|not sure yet|no plans|maybe later|browsing only|no immediate|not immediate|no timeline)\b/i;
  if (casualBrowsingRegex.test(lowerMsg)) {
    return {
      score: "COLD",
      reason: "Casual inquiry with unverified budget and no immediate timeline.",
      source: "deterministic",
    };
  }

  // 5. Criteria: 'HOT' - Immediate purchase intent (0-3 months) + explicit budget match
  const immediateTimelineRegex =
    /(?<!\b(no|not)\s+)\b(0[- ]?3\s*months?|1[- ]?2\s*months?|immediate(ly)?|urgent(ly)?|ready to buy|ready to book|ready to move|ready possession|within (a|1|2|3)\s*months?|in (1|2|3)\s*months?|this month|within 30 days|cheque ready|token ready|asap)\b/i;
  const budgetIndicatorRegex =
    /(?<!\b(no|without)\s+)\b(\d+(\.\d+)?\s*(cr|crore|lakh|lac|k)|budget\s*(is|of|around|:)?\s*[\d\s,]+|\u20b9|inr)\b/i;

  const hasImmediateTimeline = immediateTimelineRegex.test(lowerMsg);
  const hasBudgetAlignment =
    Boolean(input.extractedBudget && input.extractedBudget > 0) ||
    budgetIndicatorRegex.test(lowerMsg);

  if (hasImmediateTimeline && hasBudgetAlignment) {
    const budgetStr = input.extractedBudget
      ? ` of ${formatINR(input.extractedBudget)}`
      : "";
    return {
      score: "HOT",
      reason: `Explicit budget match${budgetStr} with immediate purchase intent (0-3 months).`,
      source: "deterministic",
    };
  }

  // 6. Criteria: 'WARM' - Asked specific questions about price, 2/3 BHK configuration, floor plans, or amenities
  const configMatch = lowerMsg.match(
    /\b([1-5]\s*bhk|[1-5]\s*bedroom|studio|penthouse|duplex|simplex|villa|apartment|flat)\b/i
  );
  const hasPrice =
    /\b(price|pricing|cost|rate|quotation|quote|payment plan|payment schedule|down\s*payment|emi|how much|costing|budget)\b/i.test(
      lowerMsg
    );
  const hasFloorPlan =
    /\b(floor\s*plan|layout|carpet\s*area|built\s*up|super\s*built|sqft|sq\.?\s*ft|square\s*feet|dimensions?|elevation)\b/i.test(
      lowerMsg
    );
  const hasAmenities =
    /\b(amenit|gym|gymnasium|pool|swimming|clubhouse|park|garden|parking|possession|rera|developer|builder|connectivity|metro|security|balcony|terrace)\b/i.test(
      lowerMsg
    );

  if (configMatch && hasPrice) {
    return {
      score: "WARM",
      reason: `Asked specific questions about ${configMatch[0].toUpperCase()} configuration and pricing with positive engagement.`,
      source: "deterministic",
    };
  }

  if (hasFloorPlan) {
    const configStr = configMatch ? ` for ${configMatch[0].toUpperCase()}` : "";
    return {
      score: "WARM",
      reason: `Requested floor plans and layout specifications${configStr} with active engagement.`,
      source: "deterministic",
    };
  }

  if (hasAmenities) {
    return {
      score: "WARM",
      reason: "Inquired about property amenities and project specifications with positive engagement.",
      source: "deterministic",
    };
  }

  if (hasPrice) {
    return {
      score: "WARM",
      reason: "Inquired about property pricing, payment plans, and cost breakdown.",
      source: "deterministic",
    };
  }

  if (configMatch) {
    return {
      score: "WARM",
      reason: `Asked specific questions about ${configMatch[0].toUpperCase()} configuration availability.`,
      source: "deterministic",
    };
  }

  // 7. General fallback: 'COLD'
  return {
    score: "COLD",
    reason: "Initial inquiry missing basic qualification indicators or verified budget.",
    source: "deterministic",
  };
}

/**
 * Autonomous lead scoring engine:
 * Evaluates lead qualification scores ('HOT' | 'WARM' | 'COLD') using deterministic rules
 * and lightweight Groq LLM inference with verified models ("openai/gpt-oss-120b", "openai/gpt-oss-20b").
 */
export async function evaluateLeadScore(
  input: LeadScoringInput,
  apiKey?: string
): Promise<LeadScoringResult> {
  // 1. Fast deterministic shortcut for site visits and pure greetings
  // Eliminates unnecessary LLM round-trips for unambiguous classifications
  if (
    input.isSiteVisitScheduled ||
    input.siteVisitDetails?.scheduledAt ||
    input.siteVisitDetails?.intent === "BOOK_SITE_VISIT"
  ) {
    return deterministicLeadScorer(input);
  }

  const pureGreetingRegex =
    /^(hi|hello|hey|namaste|namaskar|hola|good\s*(morning|afternoon|evening)|kya haal hai|kaise ho|hii+|heyy+|test|yo|ssup)\b[\s!.?]*$/i;
  if (pureGreetingRegex.test(input.userMessage.trim())) {
    return deterministicLeadScorer(input);
  }

  // 2. Lightweight LLM scoring via Groq JSON inference
  const effectiveApiKey =
    apiKey ||
    process.env.GROQ_API_KEY ||
    (typeof process !== "undefined" ? process.env?.GROQ_API_KEY : "");

  if (!effectiveApiKey) {
    return deterministicLeadScorer(input);
  }

  const historyContext =
    input.conversationHistory && input.conversationHistory.length > 0
      ? input.conversationHistory
          .slice(-3)
          .map((m) => `${m.sender.toUpperCase()}: ${m.content}`)
          .join("\n")
      : "No previous message history.";

  const propertyDetails =
    input.matchedProperties && input.matchedProperties.length > 0
      ? input.matchedProperties
          .slice(0, 2)
          .map(
            (p) =>
              `- ${p.title} (${p.configuration}, ₹${(p.price_inr / 10000000).toFixed(2)} Cr in ${p.location})`
          )
          .join("\n")
      : "None explicitly matched.";

  const budgetContext = input.extractedBudget
    ? `Verified budget: ${formatINR(input.extractedBudget)}`
    : "Budget not verified yet";

  const siteVisitContext = input.isSiteVisitScheduled
    ? `Confirmed for ${input.siteVisitDetails?.formattedSlot || "Scheduled Slot"}`
    : input.siteVisitDetails?.intent === "BOOK_SITE_VISIT"
    ? "Requested site visit"
    : "None";

  const systemPrompt = `You are an elite, autonomous real estate lead scoring engine.
Classify the buyer's lead qualification score into exactly one of three categories:
- 'HOT': Site visit scheduled/requested OR explicit budget match with immediate purchase intent (0-3 months).
- 'WARM': Asked specific questions about price, 2/3 BHK configuration, floor plans, or amenities with positive engagement.
- 'COLD': Generic greetings, unverified budget, or missing basic qualification indicators.

Provide a concise, 1-sentence rationale under 20 words explaining the score.
Output strictly valid JSON matching this schema:
{
  "score": "HOT" | "WARM" | "COLD",
  "reason": string
}`;

  const userPrompt = `=== BUYER CONVERSATION ===
Recent History:
${historyContext}

Latest Buyer Inquiry:
"${input.userMessage}"

Site Visit Status: ${siteVisitContext}
Budget & Property Alignment:
${budgetContext}
Available Projects:
${propertyDetails}`;

  try {
    const groq = new Groq({ apiKey: effectiveApiKey });

    for (const model of CANDIDATE_MODELS) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.1,
          max_tokens: 150,
        });

        const rawContent = completion.choices[0]?.message?.content;
        if (!rawContent) continue;

        const parsed = JSON.parse(rawContent) as {
          score?: string;
          reason?: string;
        };

        if (
          parsed.score === "HOT" ||
          parsed.score === "WARM" ||
          parsed.score === "COLD"
        ) {
          const validReason =
            typeof parsed.reason === "string" && parsed.reason.trim().length > 0
              ? parsed.reason.trim()
              : deterministicLeadScorer(input).reason;

          return {
            score: parsed.score as LeadQualificationScore,
            reason: validReason,
            source: "llm",
          };
        }
      } catch (err: unknown) {
        // Try fallback candidate model
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[Lead Scorer Notice] Model [${model}] failed: ${msg}`);
      }
    }
  } catch (outerErr: unknown) {
    console.warn("[Lead Scorer Groq Exception]", outerErr);
  }

  // 3. Resilient deterministic fallback
  return deterministicLeadScorer(input);
}
