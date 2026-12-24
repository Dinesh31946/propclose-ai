import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";
import type { AnalyticsMetrics, RecentActivityItem } from "@/types/database";

// In Next.js 16 with cacheComponents enabled, inspecting request.url/searchParams
// dynamically executes this endpoint on every incoming request without static caching.

// Realistic fallback metrics matching the seed leads in inbox when DB has 0 rows
function getFallbackMetrics(): AnalyticsMetrics {
  const now = Date.now();
  const formatSlot = (offsetMs: number) => {
    return new Date(now + offsetMs).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const recent_activity: RecentActivityItem[] = [
    {
      id: "activity-sv-1",
      type: "VISIT_SCHEDULED",
      title: "Site Visit Scheduled: Amit Verma",
      description: `Lodha Parkside, Worli • ${formatSlot(24 * 60 * 60 * 1000)} IST`,
      timestamp: new Date(now - 12 * 60 * 1000).toISOString(),
      badge: {
        label: "SCHEDULED",
        variant: "emerald",
      },
      metadata: {
        lead_id: "11111111-1111-1111-1111-111111111102",
        lead_name: "Amit Verma",
        property_title: "Lodha Parkside",
        visit_status: "SCHEDULED",
      },
    },
    {
      id: "activity-lead-1",
      type: "LEAD_QUALIFIED",
      title: "Hot Lead Qualified: Vikram Malhotra",
      description: "DLF The Arbour, Gurgaon • Verified Budget ₹7.80 Cr • Immediate Buyer",
      timestamp: new Date(now - 18 * 60 * 1000).toISOString(),
      badge: {
        label: "HOT",
        variant: "rose",
      },
      metadata: {
        lead_id: "11111111-1111-1111-1111-111111111103",
        lead_name: "Vikram Malhotra",
        property_title: "DLF The Arbour",
        qualification_score: "HOT",
      },
    },
    {
      id: "activity-sv-2",
      type: "VISIT_SCHEDULED",
      title: "Site Visit Scheduled: Vikram Malhotra",
      description: `DLF The Arbour, Gurgaon • ${formatSlot(48 * 60 * 60 * 1000)} IST`,
      timestamp: new Date(now - 35 * 60 * 1000).toISOString(),
      badge: {
        label: "SCHEDULED",
        variant: "emerald",
      },
      metadata: {
        lead_id: "11111111-1111-1111-1111-111111111103",
        lead_name: "Vikram Malhotra",
        property_title: "DLF The Arbour",
        visit_status: "SCHEDULED",
      },
    },
    {
      id: "activity-lead-2",
      type: "LEAD_CREATED",
      title: "New Lead Acquired: Rahul Sharma",
      description: "WhatsApp Simulator • Budget ₹4.50 Cr • 3 BHK Luxury Worli",
      timestamp: new Date(now - 65 * 60 * 1000).toISOString(),
      badge: {
        label: "WARM",
        variant: "amber",
      },
      metadata: {
        lead_id: "11111111-1111-1111-1111-111111111101",
        lead_name: "Rahul Sharma",
        qualification_score: "WARM",
      },
    },
    {
      id: "activity-lead-3",
      type: "LEAD_CREATED",
      title: "New Lead Acquired: Neha Kapoor",
      description: "Godrej Woods, Sector 43, Noida • Budget ₹1.75 Cr",
      timestamp: new Date(now - 120 * 60 * 1000).toISOString(),
      badge: {
        label: "WARM",
        variant: "amber",
      },
      metadata: {
        lead_id: "11111111-1111-1111-1111-111111111105",
        lead_name: "Neha Kapoor",
        property_title: "Godrej Woods",
        qualification_score: "WARM",
      },
    },
  ];

  return {
    total_leads: 5,
    hot_leads_count: 2,
    warm_leads_count: 2,
    cold_leads_count: 1,
    scheduled_visits_count: 2,
    completed_visits_count: 0,
    total_booked_visits: 2,
    conversion_rate: 40.0,
    qualification_breakdown: {
      hot: 2,
      warm: 2,
      cold: 1,
    },
    visits_breakdown: {
      scheduled: 2,
      completed: 0,
      cancelled: 0,
      rescheduled: 0,
      no_show: 0,
    },
    recent_activity,
    is_demo_fallback: true,
    timestamp: new Date().toISOString(),
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const brokerId = searchParams.get("broker_id") || DEFAULT_DEMO_BROKER_ID;

    let supabase;
    try {
      supabase = createAdminClient();
    } catch {
      // If Supabase environment variables are missing, return graceful fallback
      return NextResponse.json(getFallbackMetrics());
    }

    // 1. Fetch leads for broker context
    const { data: leads, error: leadsError } = await supabase
      .from("leads")
      .select(
        "id, broker_id, property_id, full_name, phone_number, source, status, budget_range, intent, qualification_score, lead_score_reason, created_at"
      )
      .or(`broker_id.eq.${brokerId},broker_id.eq.${DEFAULT_DEMO_BROKER_ID}`)
      .order("created_at", { ascending: false });

    if (leadsError) {
      console.warn("Analytics: Error querying leads from Supabase, returning fallback:", leadsError.message);
      return NextResponse.json(getFallbackMetrics());
    }

    // 2. Fetch site visits for broker context
    const { data: siteVisits, error: visitsError } = await supabase
      .from("site_visits")
      .select(
        "id, lead_id, property_id, broker_id, scheduled_at, status, notes, created_at, updated_at"
      )
      .or(`broker_id.eq.${brokerId},broker_id.eq.${DEFAULT_DEMO_BROKER_ID}`)
      .order("created_at", { ascending: false });

    if (visitsError) {
      console.warn("Analytics: Error querying site_visits from Supabase:", visitsError.message);
    }

    // If no leads exist in DB yet, serve high-fidelity seed demo metrics
    if (!leads || leads.length === 0) {
      return NextResponse.json(getFallbackMetrics());
    }

    const activeVisits = siteVisits || [];

    // 3. Collect linked property IDs to resolve friendly titles
    const propertyIds = Array.from(
      new Set([
        ...leads.map((l) => l.property_id),
        ...activeVisits.map((v) => v.property_id),
      ])
    ).filter((id): id is string => Boolean(id));

    const propertyMap = new Map<string, string>();
    if (propertyIds.length > 0) {
      const { data: properties } = await supabase
        .from("properties")
        .select("id, title")
        .in("id", propertyIds);

      if (properties) {
        for (const p of properties) {
          propertyMap.set(p.id, p.title);
        }
      }
    }

    // 4. Map lead names for site visits
    const leadMap = new Map<string, { full_name: string | null; phone_number: string }>();
    for (const lead of leads) {
      leadMap.set(lead.id, {
        full_name: lead.full_name,
        phone_number: lead.phone_number,
      });
    }

    // 5. Compute core metric totals
    const total_leads = leads.length;
    const hot_leads_count = leads.filter((l) => l.qualification_score === "HOT").length;
    const warm_leads_count = leads.filter((l) => l.qualification_score === "WARM").length;
    const cold_leads_count = leads.filter(
      (l) => l.qualification_score === "COLD" || !l.qualification_score
    ).length;

    const scheduled_visits_count = activeVisits.filter((v) => v.status === "SCHEDULED").length;
    const completed_visits_count = activeVisits.filter((v) => v.status === "COMPLETED").length;
    const cancelled_visits_count = activeVisits.filter((v) => v.status === "CANCELLED").length;
    const rescheduled_visits_count = activeVisits.filter((v) => v.status === "RESCHEDULED").length;
    const no_show_visits_count = activeVisits.filter((v) => v.status === "NO_SHOW").length;

    // Total booked visits = SCHEDULED + COMPLETED
    const total_booked_visits = scheduled_visits_count + completed_visits_count;

    // Conversion rate = percentage of total leads converted into booked site visits
    const conversion_rate =
      total_leads > 0 ? Number(((total_booked_visits / total_leads) * 100).toFixed(1)) : 0;

    // 6. Build recent activity events from leads and site visits
    const leadActivities: RecentActivityItem[] = leads.map((lead) => {
      const propTitle = lead.property_id ? propertyMap.get(lead.property_id) : undefined;
      const isHot = lead.qualification_score === "HOT";
      const isWarm = lead.qualification_score === "WARM";

      return {
        id: `lead-${lead.id}`,
        type: isHot ? "LEAD_QUALIFIED" : "LEAD_CREATED",
        title: isHot
          ? `Hot Lead Qualified: ${lead.full_name || "Prospective Buyer"}`
          : `New Lead Acquired: ${lead.full_name || "Prospective Buyer"}`,
        description: [
          propTitle,
          lead.source ? `Source: ${lead.source}` : "WhatsApp",
          lead.budget_range ? `Budget ${lead.budget_range}` : null,
        ]
          .filter(Boolean)
          .join(" • "),
        timestamp: lead.created_at,
        badge: {
          label: lead.qualification_score || "COLD",
          variant: isHot ? "rose" : isWarm ? "amber" : "slate",
        },
        metadata: {
          lead_id: lead.id,
          lead_name: lead.full_name || undefined,
          property_id: lead.property_id || undefined,
          property_title: propTitle,
          qualification_score: lead.qualification_score,
        },
      };
    });

    const visitActivities: RecentActivityItem[] = activeVisits.map((visit) => {
      const leadInfo = leadMap.get(visit.lead_id);
      const leadName = leadInfo?.full_name || "Buyer";
      const propTitle = propertyMap.get(visit.property_id) || "Property Walkthrough";
      const isCompleted = visit.status === "COMPLETED";

      const slotDate = new Date(visit.scheduled_at);
      const formattedSlot = !isNaN(slotDate.getTime())
        ? slotDate.toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          })
        : visit.scheduled_at;

      const badgeVariant: "emerald" | "sky" | "amber" | "slate" =
        visit.status === "SCHEDULED"
          ? "emerald"
          : visit.status === "COMPLETED"
          ? "sky"
          : visit.status === "RESCHEDULED"
          ? "amber"
          : "slate";

      return {
        id: `visit-${visit.id}`,
        type: isCompleted ? "VISIT_COMPLETED" : "VISIT_SCHEDULED",
        title: isCompleted
          ? `Walkthrough Completed: ${leadName}`
          : `Site Visit Scheduled: ${leadName}`,
        description: `${propTitle} • ${formattedSlot} IST`,
        timestamp: visit.updated_at || visit.created_at || visit.scheduled_at,
        badge: {
          label: visit.status,
          variant: badgeVariant,
        },
        metadata: {
          lead_id: visit.lead_id,
          lead_name: leadName,
          property_id: visit.property_id,
          property_title: propTitle,
          visit_status: visit.status,
          scheduled_at: visit.scheduled_at,
        },
      };
    });

    // Merge activities chronologically descending and take top 5
    const allActivities = [...leadActivities, ...visitActivities].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const recent_activity = allActivities.slice(0, 5);

    const payload: AnalyticsMetrics = {
      total_leads,
      hot_leads_count,
      warm_leads_count,
      cold_leads_count,
      scheduled_visits_count,
      completed_visits_count,
      total_booked_visits,
      conversion_rate,
      qualification_breakdown: {
        hot: hot_leads_count,
        warm: warm_leads_count,
        cold: cold_leads_count,
      },
      visits_breakdown: {
        scheduled: scheduled_visits_count,
        completed: completed_visits_count,
        cancelled: cancelled_visits_count,
        rescheduled: rescheduled_visits_count,
        no_show: no_show_visits_count,
      },
      recent_activity,
      is_demo_fallback: false,
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch (err: unknown) {
    // Re-throw Next.js dynamic prerender bailout errors so Next.js marks the route dynamic
    if (
      err &&
      typeof err === "object" &&
      (("digest" in err && (err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE") ||
        (err instanceof Error && err.message.includes("bail out of prerendering")))
    ) {
      throw err;
    }

    const msg = err instanceof Error ? err.message : "Internal Server Error";
    console.error("Analytics API GET exception:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
