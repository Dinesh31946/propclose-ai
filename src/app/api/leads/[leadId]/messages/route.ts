import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ leadId: string }> }
) {
  try {
    const { leadId } = await params;
    if (!leadId) {
      return NextResponse.json(
        { error: "leadId parameter is required" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: messages, error } = await supabase
      .from("messages")
      .select("*")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const formattedMessages = (messages || []).map((m) => {
      const payload = (m.raw_payload as Record<string, unknown>) || {};
      return {
        ...m,
        delivery_status: (payload.delivery_status as string) || (m as { delivery_status?: string }).delivery_status || null,
        wamid: (payload.wamid as string) || (m as { wamid?: string }).wamid || null,
      };
    });

    return NextResponse.json({ messages: formattedMessages });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ leadId: string }> }
) {
  try {
    const { leadId } = await params;
    if (!leadId) {
      return NextResponse.json(
        { error: "leadId parameter is required" },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON. Expected { content, sender, raw_payload? }" },
        { status: 400 }
      );
    }

    const { content, sender = "user", raw_payload = null } = body;

    if (!content || typeof content !== "string" || !content.trim()) {
      return NextResponse.json(
        { error: "Field 'content' is required and cannot be empty." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: message, error } = await supabase
      .from("messages")
      .insert({
        lead_id: leadId,
        sender: String(sender).trim(),
        content: String(content).trim(),
        raw_payload: raw_payload || {},
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

