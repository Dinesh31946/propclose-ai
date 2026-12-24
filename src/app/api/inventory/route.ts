import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";

/**
 * Ensures the fallback demo broker exists in the brokers table
 * so foreign key constraints on properties.broker_id will never fail.
 */
async function ensureDemoBrokerExists(supabase: ReturnType<typeof createAdminClient>) {
  const { data: existing } = await supabase
    .from("brokers")
    .select("id")
    .eq("id", DEFAULT_DEMO_BROKER_ID)
    .single();

  if (!existing) {
    await supabase.from("brokers").upsert({
      id: DEFAULT_DEMO_BROKER_ID,
      email: "demo.broker@propclose.ai",
      full_name: "Prime Broker (Demo)",
      phone_number: "+919876543210",
    });
  }
}

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data: properties, error } = await supabase
      .from("properties")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ properties: properties || [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = createAdminClient();
    const body = await request.json();
    const properties = body.properties;

    if (!Array.isArray(properties) || properties.length === 0) {
      return NextResponse.json(
        { error: "Expected an array of properties under 'properties' key" },
        { status: 400 }
      );
    }

    // Ensure demo broker exists before inserting
    await ensureDemoBrokerExists(supabase);

    // Prepare rows with fallback broker_id
    const rowsToInsert = properties.map((p) => ({
      broker_id: p.broker_id || DEFAULT_DEMO_BROKER_ID,
      title: String(p.title || "").trim(),
      location: String(p.location || "").trim(),
      configuration: String(p.configuration || "").trim(),
      carpet_area_sqft: Number(p.carpet_area_sqft) || 0,
      price_inr: Number(p.price_inr) || 0,
      possession_date: String(p.possession_date || "").trim(),
      rera_id: p.rera_id ? String(p.rera_id).trim() : null,
      pdf_brochure_url: p.pdf_brochure_url || null,
    }));

    const { data, error } = await supabase
      .from("properties")
      .insert(rowsToInsert)
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, count: data?.length || 0, data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = createAdminClient();
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing property id" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("properties")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, property: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing property id" }, { status: 400 });
    }

    const { error } = await supabase.from("properties").delete().eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

