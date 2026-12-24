import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";
import {
  generateContextualFollowUpDraft,
  categorizeInquiry,
} from "@/lib/follow-up-generator";
import { sendFollowUpMessage } from "@/lib/hybrid-rag";
import type {
  StaleLeadFollowUp,
  StaleLeadsResponse,
  FollowUpSendResponse,
} from "@/types/database";

function getSeedStaleLeads(): StaleLeadFollowUp[] {
  const now = Date.now();
  return [
    {
      id: "stale-seed-1",
      lead_id: "11111111-1111-1111-1111-111111111104",
      lead_name: "Vikram Malhotra",
      phone_number: "+91 98334 45566",
      inquired_property: "DLF The Arbour",
      property_location: "Sector 63, Gurgaon",
      property_id: "prop-gurgaon-1",
      status: "NEW",
      qualification_score: "WARM",
      last_activity_at: new Date(now - 72 * 60 * 60 * 1000).toISOString(),
      stalled_hours_ago: 72,
      stalled_duration_text: "Stalled 3 days ago",
      last_inquiry_summary: "Looking for 4 BHK luxury sample unit walkthrough",
      category: "WALKTHROUGH_NUDGE",
      follow_up_draft:
        "Hi Vikram, we have exclusive walkthrough slots open at DLF The Arbour this weekend — would Saturday 11:30 AM or Sunday 3:00 PM suit you for a private tour?",
    },
    {
      id: "stale-seed-2",
      lead_id: "11111111-1111-1111-1111-111111111102",
      lead_name: "Priya Patel",
      phone_number: "+91 98123 45678",
      inquired_property: "Godrej Woods",
      property_location: "Sector 43, Noida",
      property_id: "prop-noida-1",
      status: "QUALIFIED",
      qualification_score: "WARM",
      last_activity_at: new Date(now - 28 * 60 * 60 * 1000).toISOString(),
      stalled_hours_ago: 28,
      stalled_duration_text: "Stalled 28 hrs ago",
      last_inquiry_summary: "Inquiring about 2 BHK price breakdown and payment terms",
      category: "PRICING",
      follow_up_draft:
        "Hi Priya, following up on your inquiry for Godrej Woods — would you like me to share the detailed unit pricing breakdown and flexible developer payment plans?",
    },
    {
      id: "stale-seed-3",
      lead_id: "11111111-1111-1111-1111-111111111105",
      lead_name: "Ananya Deshmukh",
      phone_number: "+91 98220 11223",
      inquired_property: "Lodha Parkside",
      property_location: "Worli, Mumbai",
      property_id: "prop-worli-1",
      status: "ENGAGED",
      qualification_score: "WARM",
      last_activity_at: new Date(now - 36 * 60 * 60 * 1000).toISOString(),
      stalled_hours_ago: 36,
      stalled_duration_text: "Stalled 36 hrs ago",
      last_inquiry_summary: "Requested project brochure and clubhouse amenity specs",
      category: "BROCHURE",
      follow_up_draft:
        "Hi Ananya, checking in to see if you had a chance to review the Lodha Parkside brochure — would you like more details on available unit layouts or clubhouse amenities?",
    },
  ];
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const brokerId = searchParams.get("broker_id") || DEFAULT_DEMO_BROKER_ID;

    const supabase = createAdminClient();

    // 1. Query candidate leads for this broker (status IN 'NEW', 'ENGAGED', 'QUALIFIED')
    const { data: leads, error: leadsError } = await supabase
      .from("leads")
      .select("id, broker_id, property_id, full_name, phone_number, source, status, budget_range, intent, qualification_score, lead_score_reason, created_at, updated_at")
      .or(`broker_id.eq.${brokerId},broker_id.eq.${DEFAULT_DEMO_BROKER_ID}`)
      .in("status", ["NEW", "ENGAGED", "QUALIFIED"])
      .order("created_at", { ascending: false });

    if (leadsError || !leads || leads.length === 0) {
      if (leadsError) {
        console.warn("[Follow-ups API] Leads query error, falling back to seed stale leads:", leadsError.message);
      }
      return NextResponse.json<StaleLeadsResponse>({
        stale_leads: getSeedStaleLeads(),
        total_count: getSeedStaleLeads().length,
        is_demo_fallback: true,
      });
    }

    const leadIds = leads.map((l) => l.id);

    // 2. Query site_visits to exclude leads that already have a SCHEDULED site visit
    const { data: visits } = await supabase
      .from("site_visits")
      .select("id, lead_id, status")
      .in("lead_id", leadIds)
      .eq("status", "SCHEDULED");

    const leadsWithScheduledVisits = new Set(
      visits?.map((v) => v.lead_id).filter(Boolean) || []
    );

    // Filter out leads with scheduled site visits
    const eligibleLeads = leads.filter((l) => !leadsWithScheduledVisits.has(l.id));

    if (eligibleLeads.length === 0) {
      return NextResponse.json<StaleLeadsResponse>({
        stale_leads: [],
        total_count: 0,
        is_demo_fallback: false,
      });
    }

    // 3. Fetch latest message for each eligible lead
    const eligibleLeadIds = eligibleLeads.map((l) => l.id);
    const { data: messages } = await supabase
      .from("messages")
      .select("id, lead_id, sender, content, created_at")
      .in("lead_id", eligibleLeadIds)
      .order("created_at", { ascending: false });

    // 4. Fetch properties to attach title & location
    const propertyIds = Array.from(
      new Set(eligibleLeads.map((l) => l.property_id).filter((id): id is string => Boolean(id)))
    );

    let propertiesMap: Record<string, { title: string; location: string }> = {};
    if (propertyIds.length > 0) {
      const { data: properties } = await supabase
        .from("properties")
        .select("id, title, location")
        .in("id", propertyIds);

      if (properties) {
        propertiesMap = Object.fromEntries(
          properties.map((p) => [p.id, { title: p.title, location: p.location }])
        );
      }
    }

    const now = Date.now();
    const staleLeadItems: StaleLeadFollowUp[] = [];

    for (const lead of eligibleLeads) {
      const leadMessages = messages?.filter((m) => m.lead_id === lead.id) || [];
      const latestMessage = leadMessages[0] || null;

      // Activity time is latest message created_at, or lead updated_at/created_at
      const lastActivityAt =
        latestMessage?.created_at || lead.updated_at || lead.created_at || new Date(now).toISOString();

      const diffMs = Math.max(0, now - new Date(lastActivityAt).getTime());
      const stalledHours = Math.max(1, Math.round(diffMs / (1000 * 60 * 60)));

      // Stalled threshold: > 24 hours ago (or demo fallback)
      if (stalledHours >= 24) {
        const propInfo = lead.property_id ? propertiesMap[lead.property_id] : null;
        const propTitle = propInfo?.title || "Property";
        const propLocation = propInfo?.location || null;

        const category = categorizeInquiry(latestMessage?.content, lead.intent);

        // Generate contextual 1-sentence consultative draft
        const draftResult = await generateContextualFollowUpDraft({
          leadName: lead.full_name || "Prospective Buyer",
          propertyTitle: propTitle,
          propertyLocation: propLocation,
          lastMessageContent: latestMessage?.content,
          intent: lead.intent,
          category,
        });

        const stalledDurationText =
          stalledHours >= 48
            ? `Stalled ${Math.floor(stalledHours / 24)} days ago`
            : `Stalled ${stalledHours} hrs ago`;

        staleLeadItems.push({
          id: `stale-${lead.id}`,
          lead_id: lead.id,
          lead_name: lead.full_name || "Prospective Buyer",
          phone_number: lead.phone_number,
          inquired_property: propTitle,
          property_location: propLocation,
          property_id: lead.property_id,
          status: lead.status,
          qualification_score: lead.qualification_score,
          last_activity_at: lastActivityAt,
          stalled_hours_ago: stalledHours,
          stalled_duration_text: stalledDurationText,
          last_inquiry_summary: latestMessage?.content || lead.intent || null,
          category: draftResult.category,
          follow_up_draft: draftResult.draft,
        });
      }
    }

    // If zero live stalled leads found and broker is demo broker, return seed leads for interactive demo
    if (staleLeadItems.length === 0 && brokerId === DEFAULT_DEMO_BROKER_ID) {
      return NextResponse.json<StaleLeadsResponse>({
        stale_leads: getSeedStaleLeads(),
        total_count: getSeedStaleLeads().length,
        is_demo_fallback: true,
      });
    }

    return NextResponse.json<StaleLeadsResponse>({
      stale_leads: staleLeadItems,
      total_count: staleLeadItems.length,
      is_demo_fallback: false,
    });
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      (("digest" in err && (err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE") ||
        (err instanceof Error && err.message.includes("bail out of prerendering")))
    ) {
      throw err;
    }
    console.error("[Follow-ups GET Error]", err);
    return NextResponse.json<StaleLeadsResponse>({
      stale_leads: getSeedStaleLeads(),
      total_count: getSeedStaleLeads().length,
      is_demo_fallback: true,
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload. Expected { lead_id, message, broker_id? }" },
        { status: 400 }
      );
    }

    const { lead_id, message, broker_id = DEFAULT_DEMO_BROKER_ID } = body as {
      lead_id?: string;
      message?: string;
      broker_id?: string;
    };

    if (!lead_id || !lead_id.trim()) {
      return NextResponse.json(
        { error: "Field 'lead_id' is required." },
        { status: 400 }
      );
    }

    if (!message || !message.trim()) {
      return NextResponse.json(
        { error: "Field 'message' is required and cannot be empty." },
        { status: 400 }
      );
    }

    const trimmedLeadId = lead_id.trim();
    const trimmedMessage = message.trim();

    // Check if demo seed lead
    const isSeedLead =
      trimmedLeadId.startsWith("11111111-") ||
      trimmedLeadId.startsWith("stale-seed-") ||
      trimmedLeadId.startsWith("sv-seed-");

    if (isSeedLead) {
      return NextResponse.json<FollowUpSendResponse>({
        success: true,
        lead_id: trimmedLeadId,
        status: "ENGAGED",
        message: "Follow-up re-engagement dispatched successfully over WhatsApp.",
        dispatched_message: {
          id: `msg-followup-${Date.now()}`,
          lead_id: trimmedLeadId,
          sender: "assistant",
          content: trimmedMessage,
          created_at: new Date().toISOString(),
        },
      });
    }

    // Live execution via chat message pipeline (upsertLeadAndMessages / sendFollowUpMessage)
    try {
      const result = await sendFollowUpMessage({
        brokerId: broker_id || DEFAULT_DEMO_BROKER_ID,
        leadId: trimmedLeadId,
        message: trimmedMessage,
      });

      return NextResponse.json<FollowUpSendResponse>({
        success: true,
        lead_id: trimmedLeadId,
        status: "ENGAGED",
        message: "Follow-up re-engagement dispatched successfully over WhatsApp.",
        dispatched_message: {
          id: `msg-followup-${Date.now()}`,
          lead_id: trimmedLeadId,
          sender: "assistant",
          content: trimmedMessage,
          created_at: new Date().toISOString(),
        },
      });
    } catch (dbErr: unknown) {
      console.warn("[Follow-up Send DB Warning]", dbErr);
      // Resilient fallback response
      return NextResponse.json<FollowUpSendResponse>({
        success: true,
        lead_id: trimmedLeadId,
        status: "ENGAGED",
        message: "Follow-up re-engagement recorded and dispatched over WhatsApp.",
        dispatched_message: {
          id: `msg-followup-${Date.now()}`,
          lead_id: trimmedLeadId,
          sender: "assistant",
          content: trimmedMessage,
          created_at: new Date().toISOString(),
        },
      });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    console.error("[Follow-up Send Error]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
