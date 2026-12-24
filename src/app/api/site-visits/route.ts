import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";
import type { SiteVisitStatus, EnrichedSiteVisit } from "@/types/database";

// In Next.js 16 with cacheComponents, dynamic URL handling ensures fresh data
function getSeedSiteVisits(): EnrichedSiteVisit[] {
  const now = new Date();

  // Next Saturday 11:30 AM IST
  const nextSat = new Date(now);
  const currentDay = nextSat.getDay(); // 0 is Sun, 6 is Sat
  const daysUntilSat = (6 - currentDay + 7) % 7 || 7;
  nextSat.setDate(nextSat.getDate() + (currentDay === 6 ? 0 : daysUntilSat));
  nextSat.setHours(11, 30, 0, 0);

  // Tomorrow 3:00 PM IST
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(15, 0, 0, 0);

  // Yesterday 11:00 AM IST
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(11, 0, 0, 0);

  // In 3 days 4:30 PM IST
  const in3Days = new Date(now);
  in3Days.setDate(in3Days.getDate() + 3);
  in3Days.setHours(16, 30, 0, 0);

  // 2 days ago 2:00 PM IST
  const twoDaysAgo = new Date(now);
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  twoDaysAgo.setHours(14, 0, 0, 0);

  return [
    {
      id: "sv-seed-1",
      lead_id: "11111111-1111-1111-1111-111111111103",
      property_id: "prop-bangalore-1",
      broker_id: DEFAULT_DEMO_BROKER_ID,
      scheduled_at: nextSat.toISOString(),
      status: "SCHEDULED",
      notes: "Requested high-floor 3 BHK walkthrough with senior advisor.",
      google_calendar_event_id: null,
      created_at: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      lead_name: "Amit Verma",
      lead_phone: "+91 98901 23456",
      property_title: "Prestige Falcon City",
      property_location: "Kanakapura Road, Bangalore",
    },
    {
      id: "sv-seed-2",
      lead_id: "11111111-1111-1111-1111-111111111104",
      property_id: "prop-gurgaon-1",
      broker_id: DEFAULT_DEMO_BROKER_ID,
      scheduled_at: tomorrow.toISOString(),
      status: "SCHEDULED",
      notes: "Interested in 4 BHK luxury sample unit. Cheque ready for booking.",
      google_calendar_event_id: null,
      created_at: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(),
      lead_name: "Vikram Malhotra",
      lead_phone: "+91 98334 45566",
      property_title: "DLF The Arbour",
      property_location: "Sector 63, Gurgaon",
    },
    {
      id: "sv-seed-3",
      lead_id: "11111111-1111-1111-1111-111111111101",
      property_id: "prop-worli-1",
      broker_id: DEFAULT_DEMO_BROKER_ID,
      scheduled_at: yesterday.toISOString(),
      status: "COMPLETED",
      notes: "Walkthrough completed. Buyer loved sea view; shared pricing sheet.",
      google_calendar_event_id: null,
      created_at: new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 20 * 60 * 60 * 1000).toISOString(),
      lead_name: "Rahul Sharma",
      lead_phone: "+91 98765 43210",
      property_title: "Lodha Parkside",
      property_location: "Worli, Mumbai",
    },
    {
      id: "sv-seed-4",
      lead_id: "11111111-1111-1111-1111-111111111102",
      property_id: "prop-noida-1",
      broker_id: DEFAULT_DEMO_BROKER_ID,
      scheduled_at: in3Days.toISOString(),
      status: "RESCHEDULED",
      notes: "Buyer requested Sunday evening slot instead due to travel.",
      google_calendar_event_id: null,
      created_at: new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString(),
      lead_name: "Priya Patel",
      lead_phone: "+91 98123 45678",
      property_title: "Godrej Woods",
      property_location: "Sector 43, Noida",
    },
    {
      id: "sv-seed-5",
      lead_id: "11111111-1111-1111-1111-111111111105",
      property_id: "prop-noida-1",
      broker_id: DEFAULT_DEMO_BROKER_ID,
      scheduled_at: twoDaysAgo.toISOString(),
      status: "NO_SHOW",
      notes: "Buyer unavailable on phone at scheduled hour. Marked as No-Show.",
      google_calendar_event_id: null,
      created_at: new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now.getTime() - 40 * 60 * 60 * 1000).toISOString(),
      lead_name: "Neha Kapoor",
      lead_phone: "+91 98223 34455",
      property_title: "Godrej Woods",
      property_location: "Sector 43, Noida",
    },
  ];
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const leadId = searchParams.get("lead_id");
    const brokerId = searchParams.get("broker_id") || DEFAULT_DEMO_BROKER_ID;

    let supabase;
    try {
      supabase = createAdminClient();
    } catch {
      return NextResponse.json({
        site_visits: getSeedSiteVisits(),
        is_demo_fallback: true,
      });
    }

    let query = supabase
      .from("site_visits")
      .select("*")
      .order("scheduled_at", { ascending: false });

    if (leadId) {
      query = query.eq("lead_id", leadId);
    } else {
      query = query.or(`broker_id.eq.${brokerId},broker_id.eq.${DEFAULT_DEMO_BROKER_ID}`);
    }

    const { data: visits, error: visitsError } = await query;
    if (visitsError) {
      console.warn("Site visits query error from Supabase, using seed fallback:", visitsError.message);
      return NextResponse.json({
        site_visits: getSeedSiteVisits(),
        is_demo_fallback: true,
      });
    }

    if (!visits || visits.length === 0) {
      return NextResponse.json({
        site_visits: getSeedSiteVisits(),
        is_demo_fallback: true,
      });
    }

    // Collect distinct lead IDs and property IDs
    const leadIds = Array.from(new Set(visits.map((v) => v.lead_id).filter(Boolean)));
    const propertyIds = Array.from(new Set(visits.map((v) => v.property_id).filter(Boolean)));

    // Fetch leads
    const leadMap = new Map<string, { full_name: string | null; phone_number: string }>();
    if (leadIds.length > 0) {
      const { data: leads } = await supabase
        .from("leads")
        .select("id, full_name, phone_number")
        .in("id", leadIds);
      if (leads) {
        for (const l of leads) {
          leadMap.set(l.id, { full_name: l.full_name, phone_number: l.phone_number });
        }
      }
    }

    // Fetch properties
    const propertyMap = new Map<string, { title: string; location: string }>();
    if (propertyIds.length > 0) {
      const { data: properties } = await supabase
        .from("properties")
        .select("id, title, location")
        .in("id", propertyIds);
      if (properties) {
        for (const p of properties) {
          propertyMap.set(p.id, { title: p.title, location: p.location });
        }
      }
    }

    // Enrich visits
    const enrichedVisits: EnrichedSiteVisit[] = visits.map((visit) => {
      const lead = leadMap.get(visit.lead_id);
      const prop = propertyMap.get(visit.property_id);
      return {
        ...visit,
        lead_name: lead?.full_name || "Prospective Buyer",
        lead_phone: lead?.phone_number || "",
        property_title: prop?.title || "Residential Property",
        property_location: prop?.location || "Prime Location",
      };
    });

    return NextResponse.json({
      site_visits: enrichedVisits,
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

    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const { id, status, notes } = body as {
      id?: string;
      status?: string;
      notes?: string;
    };

    if (!id) {
      return NextResponse.json({ error: "Field 'id' is required" }, { status: 400 });
    }

    const validStatuses: SiteVisitStatus[] = [
      "SCHEDULED",
      "COMPLETED",
      "CANCELLED",
      "RESCHEDULED",
      "NO_SHOW",
    ];

    if (status && !validStatuses.includes(status as SiteVisitStatus)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    const updatePayload: {
      status?: SiteVisitStatus;
      notes?: string | null;
      updated_at?: string;
    } = {
      updated_at: new Date().toISOString(),
    };

    if (status) {
      updatePayload.status = status as SiteVisitStatus;
    }

    if (notes !== undefined) {
      updatePayload.notes = notes;
    }

    // Handle demo seed visits or offline mock items gracefully
    if (id.startsWith("sv-seed-") || id.startsWith("demo-")) {
      return NextResponse.json({
        success: true,
        site_visit: {
          id,
          ...updatePayload,
        },
        is_demo_fallback: true,
      });
    }

    let supabase;
    try {
      supabase = createAdminClient();
    } catch {
      return NextResponse.json({
        success: true,
        site_visit: {
          id,
          ...updatePayload,
        },
        is_demo_fallback: true,
      });
    }

    const { data, error } = await supabase
      .from("site_visits")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      // If row not found in real DB (e.g. simulated ID), return graceful success
      return NextResponse.json({
        success: true,
        site_visit: {
          id,
          ...updatePayload,
        },
        is_demo_fallback: true,
      });
    }

    return NextResponse.json({ success: true, site_visit: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
