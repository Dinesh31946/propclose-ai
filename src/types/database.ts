export type Broker = {
  id: string;
  email: string;
  full_name: string;
  phone_number: string;
  whatsapp_phone_number_id: string | null;
  whatsapp_access_token: string | null;
  google_refresh_token: string | null;
  created_at: string;
};

export type Property = {
  id: string;
  broker_id: string;
  title: string;
  location: string;
  configuration: string;
  carpet_area_sqft: number;
  price_inr: number;
  possession_date: string;
  rera_id: string | null;
  pdf_brochure_url: string | null;
  created_at: string;
};

export type PropertyEmbedding = {
  id: string;
  property_id: string;
  broker_id: string;
  content: string;
  metadata: Record<string, unknown>;
  embedding?: number[];
};

export type LeadQualificationScore = "HOT" | "WARM" | "COLD";

export type Lead = {
  id: string;
  broker_id: string;
  property_id: string | null;
  full_name: string | null;
  phone_number: string;
  source: string;
  status: string;
  budget_range: string | null;
  intent: string | null;
  qualification_score?: LeadQualificationScore | null;
  lead_score_reason?: string | null;
  created_at: string;
  updated_at?: string;
};

export type Message = {
  id: string;
  lead_id: string;
  sender: string;
  content: string;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
};

export type SiteVisitStatus =
  | "SCHEDULED"
  | "COMPLETED"
  | "CANCELLED"
  | "RESCHEDULED"
  | "NO_SHOW";

export type SiteVisit = {
  id: string;
  lead_id: string;
  property_id: string;
  broker_id: string;
  scheduled_at: string;
  status: SiteVisitStatus;
  notes: string | null;
  google_calendar_event_id: string | null;
  created_at: string;
  updated_at: string;
};

export interface EnrichedSiteVisit extends SiteVisit {
  lead_name?: string | null;
  lead_phone?: string | null;
  property_title?: string | null;
  property_location?: string | null;
  lead?: {
    id: string;
    full_name: string | null;
    phone_number: string;
  } | null;
  property?: {
    id: string;
    title: string;
    location: string;
    price_inr?: number;
  } | null;
}

export type ActivityBadgeVariant = "rose" | "emerald" | "amber" | "sky" | "slate" | "purple";

export interface RecentActivityItem {
  id: string;
  type: "LEAD_CREATED" | "VISIT_SCHEDULED" | "VISIT_COMPLETED" | "LEAD_QUALIFIED" | "FOLLOWUP_SENT";
  title: string;
  description: string;
  timestamp: string;
  badge: {
    label: string;
    variant: ActivityBadgeVariant;
  };
  metadata?: {
    lead_id?: string;
    lead_name?: string;
    property_id?: string;
    property_title?: string;
    qualification_score?: LeadQualificationScore | null;
    visit_status?: SiteVisitStatus;
    scheduled_at?: string;
    follow_up_category?: string;
  };
}

export type StaleLeadFollowUpCategory =
  | "PRICING"
  | "BROCHURE"
  | "WALKTHROUGH_NUDGE"
  | "GENERAL";

export interface StaleLeadFollowUp {
  id: string;
  lead_id: string;
  lead_name: string;
  phone_number: string;
  inquired_property: string;
  property_location?: string | null;
  property_id?: string | null;
  status: string;
  qualification_score?: LeadQualificationScore | null;
  last_activity_at: string;
  stalled_hours_ago: number;
  stalled_duration_text: string;
  last_inquiry_summary?: string | null;
  category: StaleLeadFollowUpCategory;
  follow_up_draft: string;
}

export interface StaleLeadsResponse {
  stale_leads: StaleLeadFollowUp[];
  total_count: number;
  is_demo_fallback?: boolean;
}

export interface FollowUpSendResponse {
  success: boolean;
  lead_id: string;
  status: string;
  message: string;
  dispatched_message?: {
    id: string;
    lead_id: string;
    sender: string;
    content: string;
    created_at: string;
  };
}

export interface AnalyticsMetrics {
  total_leads: number;
  hot_leads_count: number;
  warm_leads_count: number;
  cold_leads_count: number;
  scheduled_visits_count: number;
  completed_visits_count: number;
  total_booked_visits: number;
  conversion_rate: number;
  qualification_breakdown: {
    hot: number;
    warm: number;
    cold: number;
  };
  visits_breakdown: {
    scheduled: number;
    completed: number;
    cancelled: number;
    rescheduled: number;
    no_show: number;
  };
  recent_activity: RecentActivityItem[];
  is_demo_fallback?: boolean;
  timestamp: string;
}

export type Database = {
  public: {
    Tables: {
      brokers: {
        Row: Broker;
        Insert: {
          id?: string;
          email: string;
          full_name: string;
          phone_number: string;
          whatsapp_phone_number_id?: string | null;
          whatsapp_access_token?: string | null;
          google_refresh_token?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          phone_number?: string;
          whatsapp_phone_number_id?: string | null;
          whatsapp_access_token?: string | null;
          google_refresh_token?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      properties: {
        Row: Property;
        Insert: {
          id?: string;
          broker_id: string;
          title: string;
          location: string;
          configuration: string;
          carpet_area_sqft: number;
          price_inr: number;
          possession_date: string;
          rera_id?: string | null;
          pdf_brochure_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          broker_id?: string;
          title?: string;
          location?: string;
          configuration?: string;
          carpet_area_sqft?: number;
          price_inr?: number;
          possession_date?: string;
          rera_id?: string | null;
          pdf_brochure_url?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      property_embeddings: {
        Row: PropertyEmbedding;
        Insert: {
          id?: string;
          property_id: string;
          broker_id: string;
          content: string;
          metadata?: Record<string, unknown>;
          embedding?: number[];
        };
        Update: {
          id?: string;
          property_id?: string;
          broker_id?: string;
          content?: string;
          metadata?: Record<string, unknown>;
          embedding?: number[];
        };
        Relationships: [];
      };
      leads: {
        Row: Lead;
        Insert: {
          id?: string;
          broker_id: string;
          property_id?: string | null;
          full_name?: string | null;
          phone_number: string;
          source: string;
          status?: string;
          budget_range?: string | null;
          intent?: string | null;
          qualification_score?: LeadQualificationScore | null;
          lead_score_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          broker_id?: string;
          property_id?: string | null;
          full_name?: string | null;
          phone_number?: string;
          source?: string;
          status?: string;
          budget_range?: string | null;
          intent?: string | null;
          qualification_score?: LeadQualificationScore | null;
          lead_score_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: Message;
        Insert: {
          id?: string;
          lead_id: string;
          sender: string;
          content: string;
          raw_payload?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          lead_id?: string;
          sender?: string;
          content?: string;
          raw_payload?: Record<string, unknown> | null;
          created_at?: string;
        };
        Relationships: [];
      };
      site_visits: {
        Row: SiteVisit;
        Insert: {
          id?: string;
          lead_id: string;
          property_id: string;
          broker_id: string;
          scheduled_at: string;
          status?: SiteVisitStatus;
          notes?: string | null;
          google_calendar_event_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          lead_id?: string;
          property_id?: string;
          broker_id?: string;
          scheduled_at?: string;
          status?: SiteVisitStatus;
          notes?: string | null;
          google_calendar_event_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      match_property_embeddings: {
        Args: {
          query_embedding: number[];
          match_count?: number;
          filter_property_id?: string | null;
          filter_broker_id?: string | null;
        };
        Returns: Array<{
          id: string;
          property_id: string;
          broker_id: string;
          content: string;
          metadata: Record<string, unknown>;
          similarity: number;
        }>;
      };
    };
  };
};

export * from "./whatsapp";

