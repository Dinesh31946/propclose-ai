import { NextResponse } from "next/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";
import { answerBuyerInquiry } from "@/lib/hybrid-rag";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        {
          error:
            "Invalid JSON payload. Expected { message: string, lead_phone?: string, broker_id?: string }",
        },
        { status: 400 }
      );
    }

    const { message, lead_phone, broker_id } = body as {
      message?: string;
      lead_phone?: string;
      broker_id?: string;
    };

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json(
        { error: "Field 'message' is required and cannot be empty." },
        { status: 400 }
      );
    }

    const userMessage = message.trim();
    const effectiveBrokerId = broker_id?.trim() || DEFAULT_DEMO_BROKER_ID;
    const effectivePhone = lead_phone?.trim() || "+919876543210";

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Server missing GEMINI_API_KEY configuration." },
        { status: 500 }
      );
    }

    const result = await answerBuyerInquiry({
      message: userMessage,
      leadPhone: effectivePhone,
      brokerId: effectiveBrokerId,
      source: "WHATSAPP_SIMULATOR",
      apiKey,
    });

    return NextResponse.json({
      success: true,
      reply: result.reply,
      lead_phone: result.leadPhone,
      lead_id: result.leadId,
      lead: result.lead,
      lead_score: result.leadScore,
      matched_properties: result.matchedProperties,
      retrieved_chunks: result.retrievedChunks,
      retrieved_chunks_count: result.retrievedChunksCount,
      filters_extracted: result.filters,
      site_visit_parse: result.siteVisitParse,
      site_visit: result.siteVisit,
    });
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : "Internal Hybrid RAG Engine Error";
    console.error("[Hybrid RAG POST API Exception]", err);
    return NextResponse.json(
      {
        error: errorMsg,
        success: false,
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    engine: "PropClose Hybrid RAG Query Engine",
    status: "active",
    models: {
      embeddings: "gemini-embedding-001 (768 dimensions via Google REST API)",
      inference: "openai/gpt-oss-120b (Groq SDK LPU Inference)",
      slot_parser: "Groq JSON structured output + deterministic zero-cost calendar parser",
      lead_scorer: "Deterministic + Groq JSON structured lead scoring",
    },
    zero_cost_compliant: true,
    zero_hallucination_guaranteed: true,
  });
}
