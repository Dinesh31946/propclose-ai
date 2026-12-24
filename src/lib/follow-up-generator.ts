import Groq from "groq-sdk";
import type { StaleLeadFollowUpCategory } from "@/types/database";

export interface GenerateFollowUpDraftOptions {
  leadName?: string | null;
  propertyTitle?: string | null;
  propertyLocation?: string | null;
  lastMessageContent?: string | null;
  intent?: string | null;
  budgetRange?: string | null;
  category?: StaleLeadFollowUpCategory;
}

export interface GeneratedFollowUpResult {
  draft: string;
  category: StaleLeadFollowUpCategory;
  source: "GROQ_LLM" | "DETERMINISTIC_RULES";
}

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY || "",
});

/**
 * Categorizes a stalled lead inquiry based on conversational text and intent.
 */
export function categorizeInquiry(
  messageContent?: string | null,
  intent?: string | null
): StaleLeadFollowUpCategory {
  const combined = `${messageContent || ""} ${intent || ""}`.toLowerCase();

  const pricingRegex =
    /\b(price|pricing|cost|budget|payment|emi|cheque|all-inclusive|discount|offers?|rate|cr|crore|lakh|sqft|schedule)\b/i;
  const brochureRegex =
    /\b(brochure|pdf|amenit|floor\s*plan|layout|spec|specs|pool|swimming|gym|clubhouse|balcony|rera|carpet\s*area|tower)\b/i;

  if (pricingRegex.test(combined)) {
    return "PRICING";
  }
  if (brochureRegex.test(combined)) {
    return "BROCHURE";
  }
  return "WALKTHROUGH_NUDGE";
}

/**
 * Builds deterministic consultative 1-sentence WhatsApp follow-up messages.
 * Guarantees zero-hallucination and zero external cost.
 */
export function getDeterministicFollowUpDraft(
  category: StaleLeadFollowUpCategory,
  leadName: string,
  propertyTitle: string,
  propertyLocation?: string | null
): string {
  const firstName = leadName.trim().split(" ")[0] || "there";
  const propertyDesc = propertyLocation
    ? `${propertyTitle} in ${propertyLocation}`
    : propertyTitle;

  switch (category) {
    case "PRICING":
      return `Hi ${firstName}, following up on your inquiry for ${propertyTitle} — would you like me to share the detailed unit pricing breakdown and flexible developer payment plans?`;
    case "BROCHURE":
      return `Hi ${firstName}, checking in to see if you had a chance to review the ${propertyTitle} brochure — would you like more details on available unit layouts or tower specifications?`;
    case "WALKTHROUGH_NUDGE":
    default:
      return `Hi ${firstName}, we have exclusive walkthrough slots open at ${propertyTitle} this coming weekend — would Saturday 11:30 AM or Sunday 3:00 PM suit you for a private tour?`;
  }
}

/**
 * Generates an AI-driven or deterministic 1-sentence consultative WhatsApp re-engagement draft.
 */
export async function generateContextualFollowUpDraft(
  options: GenerateFollowUpDraftOptions
): Promise<GeneratedFollowUpResult> {
  const leadName = options.leadName?.trim() || "Prospective Buyer";
  const propertyTitle = options.propertyTitle?.trim() || "our premium residences";
  const propertyLocation = options.propertyLocation?.trim() || null;
  const lastInquiry = options.lastMessageContent?.trim() || options.intent?.trim() || "";

  const category =
    options.category || categorizeInquiry(options.lastMessageContent, options.intent);

  const fallbackDraft = getDeterministicFollowUpDraft(
    category,
    leadName,
    propertyTitle,
    propertyLocation
  );

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    return {
      draft: fallbackDraft,
      category,
      source: "DETERMINISTIC_RULES",
    };
  }

  const promptCategoryDesc =
    category === "PRICING"
      ? "pricing, payment schedule, or developer incentives"
      : category === "BROCHURE"
      ? "brochure, unit layouts, or project amenities review"
      : "inviting them to a weekend site walkthrough / walkthrough slot";

  const systemPrompt = `You are an elite, consultative Real Estate SDR on WhatsApp.
Your job is to generate a personalized 1-sentence re-engagement follow-up message to a buyer whose conversation stalled 24-48 hours ago.

Strict Rules:
1. Return EXACTLY ONE sentence (under 25 words).
2. TONE: Warm, courteous, consultative, and low-pressure. Speak like a trusted property advisor.
3. PERSONALIZATION: Address ${leadName} warmly by their first name and reference "${propertyTitle}".
4. THEME: Focus on ${promptCategoryDesc}.
5. OUTPUT: Output ONLY the sentence. No introductory commentary, no markdown, and no surrounding quotes.`;

  const userPrompt = `Buyer Name: ${leadName}
Property: ${propertyTitle} (${propertyLocation || "Prime Location"})
Inquiry Context: "${lastInquiry || "General inquiry"}"
Follow-up Category: ${category}`;

  const candidateModels = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ];

  for (const model of candidateModels) {
    try {
      const activeGroq = groq.apiKey === apiKey ? groq : new Groq({ apiKey });
      const completion = await activeGroq.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 80,
      });

      const rawText = completion.choices[0]?.message?.content?.trim();
      if (rawText) {
        // Clean out quotes and linebreaks
        const cleaned = rawText
          .replace(/^["'`]|["'`]$/g, "")
          .replace(/[\r\n]+/g, " ")
          .trim();

        if (cleaned.length > 20 && cleaned.length < 250) {
          return {
            draft: cleaned,
            category,
            source: "GROQ_LLM",
          };
        }
      }
    } catch (err: unknown) {
      console.warn(`[Follow-up Generator] Groq ${model} error, trying fallback:`, err);
    }
  }

  return {
    draft: fallbackDraft,
    category,
    source: "DETERMINISTIC_RULES",
  };
}

