import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";

export async function GET(request: Request) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const brokerId = searchParams.get("broker_id") || DEFAULT_DEMO_BROKER_ID;

    // Fetch leads
    const { data: leads, error: leadsError } = await supabase
      .from("leads")
      .select("*")
      .or(`broker_id.eq.${brokerId},broker_id.eq.${DEFAULT_DEMO_BROKER_ID}`)
      .order("created_at", { ascending: false });

    if (leadsError) {
      return NextResponse.json({ error: leadsError.message }, { status: 500 });
    }

    if (!leads || leads.length === 0) {
      return NextResponse.json({ leads: [] });
    }

    // Fetch the latest message for each lead and property details
    const leadIds = leads.map((l) => l.id);
    const { data: messages } = await supabase
      .from("messages")
      .select("id, lead_id, sender, content, created_at, raw_payload")
      .in("lead_id", leadIds)
      .order("created_at", { ascending: false });

    // Fetch site visits for the leads
    const { data: siteVisits } = await supabase
      .from("site_visits")
      .select("id, lead_id, property_id, scheduled_at, status, notes, google_calendar_event_id")
      .in("lead_id", leadIds)
      .order("scheduled_at", { ascending: false });

    const propertyIds = Array.from(
      new Set(leads.map((l) => l.property_id).filter((id): id is string => Boolean(id)))
    );

    let propertiesMap: Record<string, { title: string; location: string; price_inr: number }> = {};
    if (propertyIds.length > 0) {
      const { data: properties } = await supabase
        .from("properties")
        .select("id, title, location, price_inr")
        .in("id", propertyIds);

      if (properties) {
        propertiesMap = Object.fromEntries(
          properties.map((p) => [p.id, { title: p.title, location: p.location, price_inr: p.price_inr }])
        );
      }
    }

    // Combine leads with latest message, site visit, and property info
    const enrichedLeads = leads.map((lead) => {
      const leadMessages = messages?.filter((m) => m.lead_id === lead.id) || [];
      const latestMessage = leadMessages[0] || null;
      const linkedProperty = lead.property_id ? propertiesMap[lead.property_id] || null : null;
      const leadSiteVisit = siteVisits?.find((sv) => sv.lead_id === lead.id) || null;

      return {
        ...lead,
        latest_message: latestMessage,
        message_count: leadMessages.length,
        linked_property: linkedProperty,
        site_visit: leadSiteVisit,
      };
    });

    return NextResponse.json({ leads: enrichedLeads });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = createAdminClient();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON. Expected lead payload." },
        { status: 400 }
      );
    }

    const {
      full_name,
      phone_number,
      source = "WHATSAPP_SIMULATOR",
      status = "NEW",
      budget_range,
      intent,
      property_id,
      broker_id = DEFAULT_DEMO_BROKER_ID,
    } = body;

    if (!phone_number) {
      return NextResponse.json(
        { error: "phone_number is required" },
        { status: 400 }
      );
    }

    const { data: newLead, error } = await supabase
      .from("leads")
      .insert({
        broker_id,
        phone_number: String(phone_number).trim(),
        full_name: full_name ? String(full_name).trim() : "Prospective Buyer",
        source: String(source).trim(),
        status: String(status).trim(),
        budget_range: budget_range ? String(budget_range).trim() : null,
        intent: intent ? String(intent).trim() : null,
        property_id: property_id || null,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ lead: newLead }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

