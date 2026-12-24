"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  MessageSquare,
  Send,
  Sparkles,
  Building2,
  MapPin,
  Calendar,
  Phone,
  Plus,
  Search,
  Check,
  CheckCheck,
  AlertCircle,
  Loader2,
  ShieldCheck,
  FileText,
  RefreshCw,
  Zap,
  X,
  Flame,
  Clock,
  UserCheck,
  Copy,
  ExternalLink,
  ChevronDown,
} from "lucide-react";
import type { Lead, Property, SiteVisitStatus } from "@/types/database";
import { formatINR, DEFAULT_DEMO_BROKER_ID } from "@/lib/inventory-utils";
import { ToastContainer, type ToastMessage } from "@/components/ui/Toast";

interface EnrichedLead extends Lead {
  latest_message?: {
    id: string;
    content: string;
    created_at: string;
    sender: string;
  } | null;
  message_count?: number;
  linked_property?: {
    title: string;
    location: string;
    price_inr: number;
  } | null;
  site_visit?: {
    id: string;
    lead_id?: string;
    property_id?: string;
    scheduled_at: string;
    status: SiteVisitStatus | string;
    notes?: string | null;
  } | null;
}

interface ChatMessage {
  id: string;
  lead_id: string;
  sender: "user" | "assistant" | "system";
  content: string;
  created_at: string;
  delivery_status?: "sent" | "delivered" | "read" | "failed" | string | null;
  wamid?: string | null;
  raw_payload?: {
    channel?: string;
    wamid?: string;
    delivery_status?: "sent" | "delivered" | "read" | "failed" | string;
    delivery_status_updated_at?: string;
    delivery_error?: string | null;
    recommended_properties?: Property[];
    retrieved_chunks_count?: number;
    timestamp?: string;
    site_visit?: {
      intent?: string;
      status?: string;
      scheduledAt?: string;
      scheduled_at?: string;
      formattedSlot?: string | null;
      formatted_slot?: string | null;
      siteVisitId?: string | null;
      property_id?: string | null;
      property_title?: string | null;
      propertyTitle?: string | null;
      property_location?: string | null;
      propertyLocation?: string | null;
      carpet_area_sqft?: number | null;
      advisor_name?: string | null;
      notes?: string | null;
    } | null;
  } | null;
}

/**
 * Renders WhatsApp-style delivery receipts next to timestamps on outbound AI SDR messages:
 * - sent: single muted check
 * - delivered: double muted check
 * - read: double sky-blue check
 * - failed: subtle alert/warning icon with tooltip
 * - undefined/null (e.g. web simulator): renders cleanly without broken icons
 */
function renderDeliveryTick(
  status?: string | null,
  errorDetails?: string | null
) {
  if (!status) return null;

  switch (status.toLowerCase()) {
    case "read":
      return (
        <span
          title="Read by buyer"
          className="inline-flex items-center text-[#38BDF8] ml-1 transition-colors"
        >
          <CheckCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
        </span>
      );
    case "delivered":
      return (
        <span
          title="Delivered to buyer's device"
          className="inline-flex items-center text-slate-400 ml-1 transition-colors"
        >
          <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
        </span>
      );
    case "sent":
      return (
        <span
          title="Sent via WhatsApp Cloud API"
          className="inline-flex items-center text-slate-400 ml-1 transition-colors"
        >
          <Check className="h-3.5 w-3.5 text-slate-400" />
        </span>
      );
    case "failed":
      return (
        <span
          title={errorDetails ? `Delivery failed: ${errorDetails}` : "Delivery failed via Meta Cloud API"}
          className="inline-flex items-center text-rose-400 hover:text-rose-300 ml-1 cursor-help transition-colors"
        >
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
        </span>
      );
    default:
      return null;
  }
}

// Sample initial leads fallback in case DB is newly provisioned
const FALLBACK_SEED_LEADS: EnrichedLead[] = [
  {
    id: "11111111-1111-1111-1111-111111111101",
    broker_id: DEFAULT_DEMO_BROKER_ID,
    property_id: null,
    full_name: "Rahul Sharma",
    phone_number: "+919876543210",
    source: "WHATSAPP",
    status: "ENGAGED",
    budget_range: "₹4.50 Cr",
    intent: "Looking for 3 BHK luxury apartment in Worli",
    qualification_score: "WARM",
    lead_score_reason: "High intent: looking for 3 BHK luxury apartment in Worli around ₹4.50 Cr.",
    created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    message_count: 4,
    latest_message: {
      id: "m-104",
      sender: "assistant",
      content:
        "Yes, absolutely! According to the official project brochure, Lodha Parkside includes a world-class clubhouse, temperature-controlled swimming pool, and private gymnasium.",
      created_at: new Date(Date.now() - 19 * 60 * 1000).toISOString(),
    },
    linked_property: {
      title: "Lodha Parkside",
      location: "Worli, Mumbai",
      price_inr: 45000000,
    },
  },
  {
    id: "11111111-1111-1111-1111-111111111102",
    broker_id: DEFAULT_DEMO_BROKER_ID,
    property_id: null,
    full_name: "Priya Patel",
    phone_number: "+919812345678",
    source: "99ACRES",
    status: "QUALIFIED",
    budget_range: "₹1.75 Cr",
    intent: "Inquiring about 2 BHK under 2 Cr in Noida",
    qualification_score: "WARM",
    lead_score_reason: "Verified budget ₹1.75 Cr for 2 BHK in Sector 43 Noida.",
    created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    message_count: 2,
    latest_message: {
      id: "m-202",
      sender: "assistant",
      content:
        "Hello Priya! Godrej Woods in Sector 43, Noida offers a 2 BHK (1,050 sq.ft.) for ₹1.75 Cr with possession in Dec 2026.",
      created_at: new Date(Date.now() - 110 * 60 * 1000).toISOString(),
    },
    linked_property: {
      title: "Godrej Woods",
      location: "Sector 43, Noida",
      price_inr: 17500000,
    },
  },
  {
    id: "11111111-1111-1111-1111-111111111103",
    broker_id: DEFAULT_DEMO_BROKER_ID,
    property_id: null,
    full_name: "Amit Verma",
    phone_number: "+919890123456",
    source: "META_ADS",
    status: "SITE_VISIT",
    budget_range: "₹2.10 Cr",
    intent: "Site visit requested for Prestige Falcon City",
    qualification_score: "HOT",
    lead_score_reason: "Site visit confirmed for Prestige Falcon City on Saturday at 11:30 AM.",
    created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    message_count: 2,
    latest_message: {
      id: "m-302",
      sender: "assistant",
      content:
        "Certainly, Amit! I have marked your site visit request for Prestige Falcon City on Saturday at 11:30 AM.",
      created_at: new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString(),
    },
    linked_property: {
      title: "Prestige Falcon City",
      location: "Kanakapura Road, Bangalore",
      price_inr: 21000000,
    },
    site_visit: {
      id: "sv-seed-301",
      scheduled_at: "2026-11-07T11:30:00+05:30",
      status: "SCHEDULED",
    },
  },
  {
    id: "11111111-1111-1111-1111-111111111104",
    broker_id: DEFAULT_DEMO_BROKER_ID,
    property_id: null,
    full_name: "Vikram Malhotra",
    phone_number: "+919833445566",
    source: "WHATSAPP",
    status: "NEW",
    budget_range: null,
    intent: "Hi, do you have any properties?",
    qualification_score: "COLD",
    lead_score_reason: "Generic greeting with unverified budget and no specific unit configuration.",
    created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    message_count: 2,
    latest_message: {
      id: "seed-402",
      sender: "assistant",
      content:
        "Hello Vikram! Welcome to PropClose. What configuration or city are you exploring today?",
      created_at: new Date(Date.now() - (3 * 24 * 60 - 5) * 60 * 1000).toISOString(),
    },
    linked_property: null,
  },
];

const INITIAL_SEED_CONVERSATIONS: Record<string, ChatMessage[]> = {
  "11111111-1111-1111-1111-111111111101": [
    {
      id: "seed-101",
      lead_id: "11111111-1111-1111-1111-111111111101",
      sender: "user",
      content:
        "Hi, I saw your listing for Lodha Parkside in Worli. Is the 3 BHK unit still available?",
      created_at: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
    },
    {
      id: "seed-102",
      lead_id: "11111111-1111-1111-1111-111111111101",
      sender: "assistant",
      content:
        "Hello Rahul! Yes, the 3 BHK unit at Lodha Parkside in Worli is currently available. It features 1,450 sq.ft. carpet area, priced at ₹4.50 Cr, and is Ready to Move. Would you like to schedule an exclusive site visit this weekend?",
      created_at: new Date(Date.now() - 23 * 60 * 1000).toISOString(),
      delivery_status: "read",
      raw_payload: {
        channel: "whatsapp",
        wamid: "wamid.HBgLMTExMTExMTEwMg==",
        delivery_status: "read",
        recommended_properties: [
          {
            id: "prop-worli",
            broker_id: DEFAULT_DEMO_BROKER_ID,
            title: "Lodha Parkside",
            location: "Worli, Mumbai",
            configuration: "3 BHK",
            carpet_area_sqft: 1450,
            price_inr: 45000000,
            possession_date: "Ready to Move",
            rera_id: "P51900001339",
            pdf_brochure_url: null,
            created_at: new Date().toISOString(),
          },
        ],
      },
    },
    {
      id: "seed-103",
      lead_id: "11111111-1111-1111-1111-111111111101",
      sender: "user",
      content: "Does it have high-end amenities like an infinity pool and clubhouse?",
      created_at: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    },
    {
      id: "seed-104",
      lead_id: "11111111-1111-1111-1111-111111111101",
      sender: "assistant",
      content:
        "Yes, absolutely! According to the official project brochure, Lodha Parkside includes a world-class clubhouse, temperature-controlled swimming pool, private gymnasium, landscaped rooftop gardens, and 24/7 concierge security.",
      created_at: new Date(Date.now() - 19 * 60 * 1000).toISOString(),
      delivery_status: "delivered",
      raw_payload: {
        channel: "whatsapp",
        wamid: "wamid.HBgLMTExMTExMTEwNA==",
        delivery_status: "delivered",
        recommended_properties: [
          {
            id: "prop-worli",
            broker_id: DEFAULT_DEMO_BROKER_ID,
            title: "Lodha Parkside",
            location: "Worli, Mumbai",
            configuration: "3 BHK",
            carpet_area_sqft: 1450,
            price_inr: 45000000,
            possession_date: "Ready to Move",
            rera_id: "P51900001339",
            pdf_brochure_url: null,
            created_at: new Date().toISOString(),
          },
        ],
      },
    },
  ],
  "11111111-1111-1111-1111-111111111102": [
    {
      id: "seed-201",
      lead_id: "11111111-1111-1111-1111-111111111102",
      sender: "user",
      content:
        "Hello, do you have any 2 BHK configurations in Sector 43 Noida around 1.75 Cr?",
      created_at: new Date(Date.now() - 115 * 60 * 1000).toISOString(),
    },
    {
      id: "seed-202",
      lead_id: "11111111-1111-1111-1111-111111111102",
      sender: "assistant",
      content:
        "Hello Priya! Yes, we have Godrej Woods in Sector 43, Noida. It offers a 2 BHK with 1,050 sq.ft. carpet area priced at ₹1.75 Cr with possession scheduled for Dec 2026. The project is RERA certified (UPRERAPRJ704730). Would you like to visit the experience gallery?",
      created_at: new Date(Date.now() - 110 * 60 * 1000).toISOString(),
      delivery_status: "sent",
      raw_payload: {
        channel: "whatsapp",
        wamid: "wamid.HBgLMTExMTExMTEwNQ==",
        delivery_status: "sent",
        recommended_properties: [
          {
            id: "prop-noida",
            broker_id: DEFAULT_DEMO_BROKER_ID,
            title: "Godrej Woods",
            location: "Sector 43, Noida",
            configuration: "2 BHK",
            carpet_area_sqft: 1050,
            price_inr: 17500000,
            possession_date: "Dec 2026",
            rera_id: "UPRERAPRJ704730",
            pdf_brochure_url: null,
            created_at: new Date().toISOString(),
          },
        ],
      },
    },
  ],
  "11111111-1111-1111-1111-111111111103": [
    {
      id: "seed-301",
      lead_id: "11111111-1111-1111-1111-111111111103",
      sender: "user",
      content:
        "Hi, can I schedule a site visit for Prestige Falcon City on Saturday at 11:30 AM?",
      created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "seed-302",
      lead_id: "11111111-1111-1111-1111-111111111103",
      sender: "assistant",
      content:
        "Certainly, Amit! I have marked your site visit request for Prestige Falcon City on Saturday at 11:30 AM. Our Senior Property Advisor will welcome you at the site experience center with the complete floor plans.",
      created_at: new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString(),
      raw_payload: {
        channel: "whatsapp",
        recommended_properties: [
          {
            id: "prop-bangalore",
            broker_id: DEFAULT_DEMO_BROKER_ID,
            title: "Prestige Falcon City",
            location: "Kanakapura Road, Bangalore",
            configuration: "3 BHK",
            carpet_area_sqft: 1580,
            price_inr: 21000000,
            possession_date: "Ready to Move",
            rera_id: "PRM/KA/RERA/1251/310/PR/170915/000201",
            pdf_brochure_url: null,
            created_at: new Date().toISOString(),
          },
        ],
        site_visit: {
          intent: "BOOK_SITE_VISIT",
          status: "SCHEDULED",
          scheduledAt: "2026-11-07T11:30:00+05:30",
          formattedSlot: "Saturday, 7 Nov 2026 at 11:30 AM IST",
          property_title: "Prestige Falcon City",
          property_location: "Kanakapura Road, Bangalore",
          carpet_area_sqft: 1580,
          advisor_name: "Senior Property Advisor",
          notes: "Buyer interested in high-floor 3 BHK units.",
        },
      },
    },
  ],
  "11111111-1111-1111-1111-111111111104": [
    {
      id: "seed-401",
      lead_id: "11111111-1111-1111-1111-111111111104",
      sender: "user",
      content: "Hi, do you have any properties?",
      created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "seed-402",
      lead_id: "11111111-1111-1111-1111-111111111104",
      sender: "assistant",
      content:
        "Hello Vikram! Welcome to PropClose. We have verified luxury residential listings across Mumbai, Bangalore, and NCR ranging from 2 BHK to 4 BHK penthouses. What configuration or city are you exploring today?",
      created_at: new Date(Date.now() - (3 * 24 * 60 - 5) * 60 * 1000).toISOString(),
      raw_payload: {
        channel: "whatsapp",
      },
    },
  ],
};

const QUICK_PROMPT_CHIPS = [
  "What is the price of 2 BHK in Worli?",
  "What luxury amenities are in Lodha Parkside?",
  "Can I schedule a site visit this Saturday at 11 AM?",
  "Any 3 BHK under 2.5 Cr with ready possession?",
  "What is the RERA ID and carpet area of Godrej Woods?",
];

function formatMessageTime(dateString: string): string {
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

let globalCounter = 0;
function createSafeId(prefix: string): string {
  globalCounter += 1;
  return `${prefix}-${globalCounter}`;
}

function formatRelativeTime(dateString: string): string {
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/**
 * Formats appointment slot into clean, localized Indian Standard Time (IST) string.
 */
function formatCleanIST(isoOrDate?: string | null): string {
  if (!isoOrDate) return "Slot Scheduled (IST)";
  try {
    const d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return isoOrDate;
    return (
      d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    );
  } catch {
    return isoOrDate;
  }
}

/**
 * Generates and triggers download of a standardized .ics calendar invitation file (Zero Cost).
 */
function downloadSiteVisitICS(params: {
  title: string;
  location: string;
  scheduledAt: string;
  buyerPhone: string;
  advisorName: string;
}) {
  try {
    const startDate = new Date(params.scheduledAt);
    const validStart = isNaN(startDate.getTime())
      ? new Date(Date.now() + 24 * 60 * 60 * 1000)
      : startDate;
    const endDate = new Date(validStart.getTime() + 60 * 60 * 1000); // 1 hr slot

    const pad = (n: number) => String(n).padStart(2, "0");
    const toICSDate = (d: Date) =>
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

    const summary = `Site Visit: ${params.title}`;
    const description = `Confirmed property walkthrough with buyer (${params.buyerPhone}) escorted by ${params.advisorName}. Powered by PropClose AI.`;

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PropClose AI//Autonomous Site Visit Engine//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${Date.now()}@propclose.ai`,
      `DTSTAMP:${toICSDate(new Date())}`,
      `DTSTART:${toICSDate(validStart)}`,
      `DTEND:${toICSDate(endDate)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      `LOCATION:${params.location}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Site-Visit-${params.title.replace(/[^a-zA-Z0-9]/g, "-")}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error("Error creating ICS file", err);
  }
}

/**
 * Builds a direct web URL to schedule in Google Calendar (OAuth-free, Zero Cost).
 */
function getGoogleCalendarUrl(params: {
  title: string;
  location: string;
  scheduledAt: string;
  buyerPhone: string;
  advisorName: string;
}): string {
  try {
    const startDate = new Date(params.scheduledAt);
    const validStart = isNaN(startDate.getTime())
      ? new Date(Date.now() + 24 * 60 * 60 * 1000)
      : startDate;
    const endDate = new Date(validStart.getTime() + 60 * 60 * 1000);

    const pad = (n: number) => String(n).padStart(2, "0");
    const toGCalDate = (d: Date) =>
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

    const text = encodeURIComponent(`Site Visit: ${params.title}`);
    const details = encodeURIComponent(
      `Confirmed site visit walkthrough with buyer ${params.buyerPhone}. Escorted by ${params.advisorName}. Powered by PropClose AI.`
    );
    const location = encodeURIComponent(params.location);
    const dates = `${toGCalDate(validStart)}/${toGCalDate(endDate)}`;

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dates}&details=${details}&location=${location}`;
  } catch {
    return "https://calendar.google.com";
  }
}

export default function WhatsAppInboxPage() {
  const [leads, setLeads] = useState<EnrichedLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [inputMessage, setInputMessage] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // New Simulation Modal State
  const [isNewLeadModalOpen, setIsNewLeadModalOpen] = useState(false);
  const [newLeadPhone, setNewLeadPhone] = useState("+91 98765 43299");
  const [newLeadName, setNewLeadName] = useState("Karan Kapoor");
  const [newLeadInitialMsg, setNewLeadInitialMsg] = useState(
    "Hi, I'm looking for a luxury 3 BHK in Worli under 5 Cr. What do you have available?"
  );

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimeoutsRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimeoutsRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: {
      id?: string;
      type: "info" | "success" | "error" | "loading";
      title?: string;
      message: string;
      durationMs?: number;
    }) => {
      const id = toast.id || createSafeId("toast");
      const newToast: ToastMessage = { ...toast, id };

      const existingTimeout = toastTimeoutsRef.current.get(id);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
        toastTimeoutsRef.current.delete(id);
      }

      setToasts((prev) => {
        const exists = prev.some((t) => t.id === id);
        return exists ? prev.map((t) => (t.id === id ? newToast : t)) : [...prev, newToast];
      });

      if (toast.type !== "loading") {
        const duration = toast.durationMs ?? (toast.type === "success" ? 3500 : 5000);
        const timer = setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
          toastTimeoutsRef.current.delete(id);
        }, duration);
        toastTimeoutsRef.current.set(id, timer);
      }
      return id;
    },
    []
  );

  // Auto-scroll chat feed to bottom
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  // Fetch leads on mount or refresh
  const loadLeads = useCallback(async () => {
    const urlLeadId = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("lead_id")
      : null;

    try {
      const res = await fetch("/api/leads");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.leads) && data.leads.length > 0) {
          setLeads(data.leads);
          if (urlLeadId && data.leads.some((l: Lead) => l.id === urlLeadId)) {
            setSelectedLeadId(urlLeadId);
          } else {
            setSelectedLeadId((prev) => prev || data.leads[0].id);
          }
          return;
        }
      }
      setLeads(FALLBACK_SEED_LEADS);
      if (urlLeadId && FALLBACK_SEED_LEADS.some((l) => l.id === urlLeadId)) {
        setSelectedLeadId(urlLeadId);
      } else {
        setSelectedLeadId((prev) => prev || FALLBACK_SEED_LEADS[0].id);
      }
    } catch {
      setLeads(FALLBACK_SEED_LEADS);
      if (urlLeadId && FALLBACK_SEED_LEADS.some((l) => l.id === urlLeadId)) {
        setSelectedLeadId(urlLeadId);
      } else {
        setSelectedLeadId((prev) => prev || FALLBACK_SEED_LEADS[0].id);
      }
    } finally {
      setIsLoadingLeads(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const urlLeadId = typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("lead_id")
        : null;

      try {
        const res = await fetch("/api/leads");
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.leads) && data.leads.length > 0) {
            setLeads(data.leads);
            if (urlLeadId && data.leads.some((l: Lead) => l.id === urlLeadId)) {
              setSelectedLeadId(urlLeadId);
            } else {
              setSelectedLeadId((prev) => prev || data.leads[0].id);
            }
            setIsLoadingLeads(false);
            return;
          }
        }
        setLeads(FALLBACK_SEED_LEADS);
        if (urlLeadId && FALLBACK_SEED_LEADS.some((l) => l.id === urlLeadId)) {
          setSelectedLeadId(urlLeadId);
        } else {
          setSelectedLeadId((prev) => prev || FALLBACK_SEED_LEADS[0].id);
        }
      } catch {
        if (active) {
          setLeads(FALLBACK_SEED_LEADS);
          if (urlLeadId && FALLBACK_SEED_LEADS.some((l) => l.id === urlLeadId)) {
            setSelectedLeadId(urlLeadId);
          } else {
            setSelectedLeadId((prev) => prev || FALLBACK_SEED_LEADS[0].id);
          }
        }
      } finally {
        if (active) {
          setIsLoadingLeads(false);
        }
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  // Selected lead object
  const selectedLead = useMemo(() => {
    return leads.find((l) => l.id === selectedLeadId) || leads[0] || null;
  }, [leads, selectedLeadId]);

  // Fetch conversation messages for selected lead asynchronously without synchronous setState
  useEffect(() => {
    if (!selectedLead?.id) return;
    const leadId = selectedLead.id;
    let active = true;

    async function loadThread() {
      try {
        const res = await fetch(`/api/leads/${leadId}/messages`);
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.messages) && data.messages.length > 0) {
            setMessages(data.messages);
            setIsLoadingMessages(false);
            setTimeout(() => scrollToBottom("auto"), 50);
            return;
          }
        }
        if (INITIAL_SEED_CONVERSATIONS[leadId]) {
          setMessages(INITIAL_SEED_CONVERSATIONS[leadId]);
        } else {
          setMessages([]);
        }
      } catch {
        if (active) {
          if (INITIAL_SEED_CONVERSATIONS[leadId]) {
            setMessages(INITIAL_SEED_CONVERSATIONS[leadId]);
          } else {
            setMessages([]);
          }
        }
      } finally {
        if (active) {
          setIsLoadingMessages(false);
          setTimeout(() => scrollToBottom("auto"), 50);
        }
      }
    }

    loadThread();

    // Quietly poll for delivery status receipt updates & inbound messages when visible
    const pollInterval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetch(`/api/leads/${leadId}/messages`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (active && data && Array.isArray(data.messages) && data.messages.length > 0) {
              setMessages(data.messages);
            }
          })
          .catch(() => {});
      }
    }, 8000);

    return () => {
      active = false;
      clearInterval(pollInterval);
    };
  }, [selectedLead?.id, scrollToBottom]);

  // Filtered leads list
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const matchSearch =
        searchFilter === "" ||
        lead.phone_number.toLowerCase().includes(searchFilter.toLowerCase()) ||
        (lead.full_name && lead.full_name.toLowerCase().includes(searchFilter.toLowerCase())) ||
        (lead.intent && lead.intent.toLowerCase().includes(searchFilter.toLowerCase())) ||
        (lead.qualification_score &&
          lead.qualification_score.toLowerCase().includes(searchFilter.toLowerCase()));

      const matchStatus =
        statusFilter === "ALL" ||
        lead.status?.toUpperCase() === statusFilter.toUpperCase();

      return matchSearch && matchStatus;
    });
  }, [leads, searchFilter, statusFilter]);

  // Update site visit status dynamically
  const handleUpdateSiteVisitStatus = async (
    msgId: string,
    siteVisitId: string | null | undefined,
    newStatus: string
  ) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id === msgId && m.raw_payload) {
          return {
            ...m,
            raw_payload: {
              ...m.raw_payload,
              site_visit: {
                ...(m.raw_payload.site_visit || {}),
                status: newStatus,
              },
            },
          };
        }
        return m;
      })
    );

    if (selectedLead) {
      setLeads((prev) =>
        prev.map((l) =>
          l.id === selectedLead.id
            ? {
                ...l,
                site_visit: l.site_visit
                  ? { ...l.site_visit, status: newStatus }
                  : {
                      id: siteVisitId || `sv-${Date.now()}`,
                      scheduled_at: new Date().toISOString(),
                      status: newStatus,
                    },
              }
            : l
        )
      );
    }

    showToast({
      type: "success",
      title: "Site Visit Updated",
      message: `Appointment status updated to ${newStatus}.`,
    });

    if (siteVisitId && !siteVisitId.startsWith("sv-seed") && !siteVisitId.startsWith("temp-")) {
      try {
        await fetch("/api/site-visits", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: siteVisitId, status: newStatus }),
        });
      } catch (e) {
        console.warn("Failed to persist site visit status", e);
      }
    }
  };

  // Send WhatsApp buyer simulation message
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim();
    if (!text || isSending || !selectedLead) return;

    setInputMessage("");
    setIsSending(true);

    const tempUserMsgId = createSafeId("temp-user");
    const userMsg: ChatMessage = {
      id: tempUserMsgId,
      lead_id: selectedLead.id,
      sender: "user",
      content: text,
      created_at: new Date().toISOString(),
    };

    // Optimistically update conversation
    setMessages((prev) => [...prev, userMsg]);
    setTimeout(() => scrollToBottom("smooth"), 50);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          lead_phone: selectedLead.phone_number,
          broker_id: selectedLead.broker_id || DEFAULT_DEMO_BROKER_ID,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to generate AI SDR response");
      }

      const data = await response.json();

      const siteVisitMetadata = data.site_visit
        ? {
            intent: data.site_visit_parse?.intent || "BOOK_SITE_VISIT",
            scheduledAt: data.site_visit.scheduled_at || data.site_visit_parse?.parsed_iso_date,
            status: data.site_visit.status || "SCHEDULED",
            siteVisitId: data.site_visit.id,
            formattedSlot: data.site_visit.formatted_slot_ist || data.site_visit_parse?.formatted_slot_ist,
            property_title:
              data.site_visit.property_title ||
              data.matched_properties?.[0]?.title ||
              data.site_visit_parse?.property_name ||
              selectedLead.linked_property?.title ||
              "Selected Property",
            property_location:
              data.site_visit.property_location ||
              data.matched_properties?.[0]?.location ||
              selectedLead.linked_property?.location ||
              "Site Experience Center",
            carpet_area_sqft:
              data.site_visit.carpet_area_sqft ||
              data.matched_properties?.[0]?.carpet_area_sqft ||
              null,
            advisor_name: data.site_visit.advisor_name || "Senior Property Advisor",
            notes: data.site_visit.notes || null,
          }
        : data.site_visit_parse?.parsed_iso_date && !data.site_visit_parse?.needs_clarification
        ? {
            intent: data.site_visit_parse.intent,
            scheduledAt: data.site_visit_parse.parsed_iso_date,
            status: "SCHEDULED",
            formattedSlot: data.site_visit_parse.formatted_slot_ist,
            property_title:
              data.site_visit_parse.property_name ||
              data.matched_properties?.[0]?.title ||
              "Selected Property",
            property_location:
              data.matched_properties?.[0]?.location || "Site Experience Center",
            carpet_area_sqft: data.matched_properties?.[0]?.carpet_area_sqft || null,
            advisor_name: "Senior Property Advisor",
          }
        : null;

      const aiMsg: ChatMessage = {
        id: createSafeId("ai-sdr"),
        lead_id: selectedLead.id,
        sender: "assistant",
        content: data.reply,
        created_at: new Date().toISOString(),
        raw_payload: {
          channel: "whatsapp",
          recommended_properties: data.matched_properties || [],
          retrieved_chunks_count: data.retrieved_chunks?.length || 0,
          site_visit: siteVisitMetadata,
        },
      };

      setMessages((prev) => [...prev, aiMsg]);
      setTimeout(() => scrollToBottom("smooth"), 80);

      // Refresh leads list or update local lead state to reflect updated intent/status/qualification
      if (data.lead) {
        setLeads((prev) =>
          prev.map((l) =>
            l.id === data.lead.id
              ? {
                  ...l,
                  ...data.lead,
                  site_visit: data.site_visit || l.site_visit,
                }
              : l
          )
        );
      } else if (siteVisitMetadata) {
        setLeads((prev) =>
          prev.map((l) =>
            l.id === selectedLead.id
              ? {
                  ...l,
                  status: "SITE_VISIT",
                  qualification_score: "HOT",
                  site_visit: {
                    id: siteVisitMetadata.siteVisitId || `sv-${Date.now()}`,
                    scheduled_at: siteVisitMetadata.scheduledAt || new Date().toISOString(),
                    status: siteVisitMetadata.status || "SCHEDULED",
                  },
                }
              : l
          )
        );
      }
      loadLeads();

      showToast({
        type: "success",
        title: "Autonomous SDR Responded",
        message: "Grounding facts verified deterministically from database.",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error sending message";
      showToast({
        type: "error",
        title: "Inference Error",
        message: msg,
      });
    } finally {
      setIsSending(false);
      chatInputRef.current?.focus();
    }
  };

  // Create new simulated lead
  const handleCreateNewLeadSimulation = async () => {
    if (!newLeadPhone.trim()) {
      showToast({
        type: "error",
        message: "Phone number is required",
      });
      return;
    }

    setIsNewLeadModalOpen(false);
    const toastId = showToast({
      type: "loading",
      message: "Ingesting simulated WhatsApp lead...",
    });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: newLeadInitialMsg,
          lead_phone: newLeadPhone.trim(),
          broker_id: DEFAULT_DEMO_BROKER_ID,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to simulate lead");
      }

      // Re-fetch leads list and select new lead
      await loadLeads();
      if (data.lead_id) {
        setSelectedLeadId(data.lead_id);
      }

      showToast({
        id: toastId,
        type: "success",
        title: "WhatsApp Lead Simulated",
        message: `Lead ${newLeadPhone} ingested and AI SDR responded.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error creating simulation";
      showToast({
        id: toastId,
        type: "error",
        title: "Simulation Failed",
        message: msg,
      });
    }
  };

  // Update lead status directly from inbox header
  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedLead) return;
    try {
      // Optimistic update
      setLeads((prev) =>
        prev.map((l) => (l.id === selectedLead.id ? { ...l, status: newStatus } : l))
      );
      showToast({
        type: "success",
        message: `Status updated to ${newStatus}`,
      });
    } catch {
      showToast({
        type: "error",
        message: "Failed to update status",
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4.25rem)] overflow-hidden bg-[#090D16] text-[#F8FAFC]">
      {/* Top Banner / Pipeline Status Header */}
      <div className="shrink-0 flex items-center justify-between px-6 py-3 border-b border-[#1E293B] bg-[#090D16]/90 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-[#0284C7]/20 border border-[#0284C7]/30 flex items-center justify-center text-[#38BDF8]">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">
                WhatsApp Lead Simulator & Inbound Inbox
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Ingestion Active
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Deterministic PostgreSQL specs + pgvector semantic retrieval powered by Gemini SDR
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadLeads}
            disabled={isLoadingLeads}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-all cursor-pointer"
            title="Refresh Leads & Conversations"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingLeads ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsNewLeadModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm shadow-[#0284C7]/30 transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Simulate Inbound Lead</span>
          </button>
        </div>
      </div>

      {/* Dual Pane Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane: Leads List (340px) */}
        <aside className="w-[340px] shrink-0 flex flex-col border-r border-[#1E293B] bg-[#0B101B]">
          {/* Search & Filter Bar */}
          <div className="p-3 border-b border-[#1E293B] space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search phone, name, or intent..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#0F172A] border border-[#1E293B] text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition-all"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Status Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none text-[11px]">
              {["ALL", "ENGAGED", "QUALIFIED", "SITE_VISIT", "NEW"].map((st) => {
                const isActive = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#0284C7] text-white shadow-xs"
                        : "bg-[#0F172A] text-slate-400 hover:text-slate-200 hover:bg-[#1E293B]"
                    }`}
                  >
                    {st === "SITE_VISIT" ? "Site Visits" : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Leads List Feed */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#1E293B]/60">
            {isLoadingLeads ? (
              <div className="flex flex-col items-center justify-center h-48 text-slate-400 gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-[#0284C7]" />
                <span className="text-xs">Loading leads...</span>
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="p-6 text-center text-slate-400 space-y-2">
                <p className="text-xs">No leads matching filter.</p>
                <button
                  type="button"
                  onClick={() => setIsNewLeadModalOpen(true)}
                  className="text-xs text-[#38BDF8] hover:underline"
                >
                  + Simulate a new lead
                </button>
              </div>
            ) : (
              filteredLeads.map((lead) => {
                const isSelected = selectedLead?.id === lead.id;
                const status = (lead.status || "NEW").toUpperCase();

                let statusBadgeClass = "bg-slate-500/10 text-slate-400 border-slate-500/20";
                if (status === "ENGAGED") {
                  statusBadgeClass = "bg-sky-500/10 text-sky-400 border-sky-500/20";
                } else if (status === "QUALIFIED") {
                  statusBadgeClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
                } else if (status === "SITE_VISIT") {
                  statusBadgeClass = "bg-purple-500/10 text-purple-400 border-purple-500/20";
                } else if (status === "NEW") {
                  statusBadgeClass = "bg-amber-500/10 text-amber-400 border-amber-500/20";
                }

                return (
                  <div
                    key={lead.id}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className={`p-3 transition-all cursor-pointer relative ${
                      isSelected
                        ? "bg-[#0F172A] border-l-3 border-[#0284C7]"
                        : "hover:bg-[#0F172A]/50 bg-transparent border-l-3 border-transparent"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-[#0284C7]/30 to-emerald-500/30 border border-[#0284C7]/30 flex items-center justify-center shrink-0 text-white font-semibold text-xs">
                          {lead.full_name
                            ? lead.full_name.charAt(0).toUpperCase()
                            : lead.phone_number.slice(-2)}
                        </div>
                        <div className="min-w-0 truncate">
                          <h4 className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                            {lead.full_name || lead.phone_number}
                          </h4>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {lead.phone_number}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeTime(
                            lead.latest_message?.created_at || lead.created_at
                          )}
                        </span>
                        <div className="flex items-center gap-1">
                          {/* Qualification Badge */}
                          {lead.qualification_score === "HOT" ? (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-xs"
                              title={lead.lead_score_reason || "Hot Lead: High Purchase Intent / Site Visit"}
                            >
                              <Flame className="h-2.5 w-2.5 text-rose-400 fill-rose-400/40" />
                              HOT
                            </span>
                          ) : lead.qualification_score === "WARM" ? (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              title={lead.lead_score_reason || "Warm Lead: Specific Budget / Unit Inquiry"}
                            >
                              WARM
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700/60"
                              title={lead.lead_score_reason || "Cold Lead: Generic Inquiry / Unqualified"}
                            >
                              COLD
                            </span>
                          )}

                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${statusBadgeClass}`}
                          >
                            {status === "SITE_VISIT" ? "SITE VISIT" : status}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Latest Message / Intent Preview */}
                    <p className="mt-1.5 text-[11px] text-slate-300 truncate leading-snug">
                      {lead.latest_message
                        ? lead.latest_message.content
                        : lead.intent || "New inbound inquiry"}
                    </p>

                    {/* Bottom Tags Row: Property Pill & Visit Scheduled Badge */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {lead.linked_property && (
                        <div className="flex items-center gap-1 text-[10px] text-[#38BDF8] bg-[#0284C7]/10 px-2 py-0.5 rounded border border-[#0284C7]/20 max-w-[190px]">
                          <Building2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">{lead.linked_property.title}</span>
                        </div>
                      )}

                      {(status === "SITE_VISIT" ||
                        (lead.site_visit && lead.site_visit.status !== "CANCELLED")) && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                          <Calendar className="h-3 w-3 shrink-0 text-emerald-400" />
                          <span>Visit Scheduled</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Interactive WhatsApp Thread & Simulator */}
        <main className="flex-1 flex flex-col bg-[#080C14] overflow-hidden">
          {selectedLead ? (
            <>
              {/* Conversation Top Header */}
              <div className="shrink-0 h-16 px-5 border-b border-[#1E293B] bg-[#0B1120] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-emerald-600 to-[#0284C7] border border-emerald-400/40 flex items-center justify-center text-white font-bold text-sm shadow-md">
                    {selectedLead.full_name
                      ? selectedLead.full_name.charAt(0).toUpperCase()
                      : "W"}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        {selectedLead.full_name || "WhatsApp Inbound Buyer"}
                      </h3>
                      <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                        <ShieldCheck className="h-3 w-3" />
                        Verified WhatsApp
                      </span>
                      {selectedLead.qualification_score === "HOT" && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30"
                          title={selectedLead.lead_score_reason || "Hot Lead"}
                        >
                          <Flame className="h-3 w-3 text-rose-400 fill-rose-400/40" />
                          HOT Lead
                        </span>
                      )}
                      {selectedLead.qualification_score === "WARM" && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30"
                          title={selectedLead.lead_score_reason || "Warm Lead"}
                        >
                          <Sparkles className="h-3 w-3 text-amber-400" />
                          WARM Lead
                        </span>
                      )}
                      {(selectedLead.qualification_score === "COLD" ||
                        !selectedLead.qualification_score) && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700/60"
                          title={selectedLead.lead_score_reason || "Cold Lead"}
                        >
                          COLD Lead
                        </span>
                      )}
                      {(selectedLead.status === "SITE_VISIT" ||
                        (selectedLead.site_visit &&
                          selectedLead.site_visit.status !== "CANCELLED")) && (
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <Calendar className="h-3 w-3 text-emerald-400" />
                          Visit Scheduled
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                      <span>{selectedLead.phone_number}</span>
                      <span>•</span>
                      <span className="text-slate-400 font-sans">
                        Source: {selectedLead.source}
                      </span>
                      {selectedLead.lead_score_reason && (
                        <>
                          <span>•</span>
                          <span
                            className="text-slate-400 font-sans truncate max-w-[280px]"
                            title={selectedLead.lead_score_reason}
                          >
                            Score: {selectedLead.lead_score_reason}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Status Dropdown */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Lead Stage:</span>
                    <select
                      value={selectedLead.status || "NEW"}
                      onChange={(e) => handleUpdateStatus(e.target.value)}
                      className="text-xs font-semibold bg-[#0F172A] border border-[#1E293B] rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="NEW">NEW</option>
                      <option value="ENGAGED">ENGAGED</option>
                      <option value="QUALIFIED">QUALIFIED</option>
                      <option value="SITE_VISIT">SITE VISIT</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Chat Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gradient-to-b from-[#090D16] to-[#0A0F1D]">
                {/* Security & RAG Banner */}
                <div className="max-w-md mx-auto py-1.5 px-3 rounded-lg bg-[#0F172A]/80 border border-[#1E293B] text-center shadow-xs">
                  <p className="text-[10px] text-slate-400 leading-tight">
                    🔒 Messages are processed in real-time via Meta Cloud API sandbox with
                    deterministic pricing and zero hallucination RAG constraints.
                  </p>
                </div>

                {isLoadingMessages ? (
                  <div className="flex flex-col items-center justify-center h-48 text-slate-400 gap-2">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0284C7]" />
                    <span className="text-xs">Loading conversation history...</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-64 text-slate-400 space-y-3">
                    <div className="h-12 w-12 rounded-full bg-[#0F172A] border border-[#1E293B] flex items-center justify-center text-[#38BDF8]">
                      <MessageSquare className="h-6 w-6" />
                    </div>
                    <p className="text-xs text-center max-w-sm">
                      No messages yet in this thread. Use the simulator below to send an incoming
                      WhatsApp buyer message!
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.sender === "user";
                    const recommendedProps =
                      msg.raw_payload?.recommended_properties || [];

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                      >
                        {/* Bubble Container */}
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-3 shadow-md relative ${
                            isUser
                              ? "bg-[#064E3B] text-white rounded-br-xs border border-[#047857]/30"
                              : "bg-[#1E293B] text-slate-100 rounded-bl-xs border border-[#334155]/40"
                          }`}
                        >
                          {/* Sender Label */}
                          <div className="flex items-center justify-between gap-3 pb-1 border-b border-white/10 mb-1.5">
                            <span
                              className={`text-[10px] font-bold tracking-wide uppercase ${
                                isUser ? "text-emerald-300" : "text-[#38BDF8]"
                              }`}
                            >
                              {isUser ? "Buyer (WhatsApp)" : "PropClose AI SDR"}
                            </span>
                            {!isUser && (
                              <span className="flex items-center gap-1 text-[9px] text-slate-400 bg-black/20 px-1.5 py-0.2 rounded">
                                <Sparkles className="h-2.5 w-2.5 text-[#38BDF8]" />
                                Hybrid RAG Verified
                              </span>
                            )}
                          </div>

                          {/* Message Body */}
                          <p className="text-xs leading-relaxed whitespace-pre-wrap font-sans">
                            {msg.content}
                          </p>

                          {/* Timestamp & Delivery status */}
                          <div className="flex items-center justify-end gap-1 mt-1.5 text-[10px] text-slate-400">
                            <span>{formatMessageTime(msg.created_at)}</span>
                            {!isUser &&
                              renderDeliveryTick(
                                msg.delivery_status || msg.raw_payload?.delivery_status,
                                msg.raw_payload?.delivery_error
                              )}
                          </div>
                        </div>

                        {/* Interactive Site Visit Scheduled Confirmation Card */}
                        {!isUser && (() => {
                          const sv = msg.raw_payload?.site_visit;
                          const hasSiteVisitData = Boolean(
                            sv &&
                              (sv.scheduledAt ||
                                sv.scheduled_at ||
                                sv.formattedSlot ||
                                sv.formatted_slot ||
                                sv.intent === "BOOK_SITE_VISIT" ||
                                sv.status)
                          );
                          const text = msg.content.toLowerCase();
                          const indicatesVisitConfirmation =
                            (text.includes("site visit") ||
                              text.includes("experience center") ||
                              text.includes("experience gallery")) &&
                            (text.includes("scheduled") ||
                              text.includes("marked your site visit") ||
                              text.includes("confirmed") ||
                              text.includes("have marked your") ||
                              text.includes("looking forward to welcoming you"));

                          if (!hasSiteVisitData && !indicatesVisitConfirmation) {
                            return null;
                          }

                          const propertyTitle =
                            sv?.property_title ||
                            sv?.propertyTitle ||
                            recommendedProps[0]?.title ||
                            selectedLead?.linked_property?.title ||
                            "Selected Property";
                          const propertyLocation =
                            sv?.property_location ||
                            sv?.propertyLocation ||
                            recommendedProps[0]?.location ||
                            selectedLead?.linked_property?.location ||
                            "Site Experience Center";
                          const carpetArea =
                            sv?.carpet_area_sqft ||
                            recommendedProps[0]?.carpet_area_sqft ||
                            null;
                          const rawScheduledAt =
                            sv?.scheduledAt ||
                            sv?.scheduled_at ||
                            selectedLead?.site_visit?.scheduled_at ||
                            new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
                          const formattedISTSlot =
                            sv?.formattedSlot ||
                            sv?.formatted_slot ||
                            formatCleanIST(rawScheduledAt);
                          const advisorName = sv?.advisor_name || "Senior Property Advisor";
                          const visitStatus =
                            sv?.status ||
                            (selectedLead?.site_visit?.status as string) ||
                            "SCHEDULED";
                          const siteVisitId = sv?.siteVisitId || selectedLead?.site_visit?.id;

                          return (
                            <div className="mt-3 w-full max-w-[85%] rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-[#064E3B]/25 via-[#0B1422] to-[#0A101C] p-4 shadow-xl backdrop-blur-md relative overflow-hidden group">
                              {/* Top emerald glow border accent */}
                              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600" />

                              {/* Header */}
                              <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20 gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="h-9 w-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-sm shadow-emerald-500/20 shrink-0">
                                    <Calendar className="h-5 w-5" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h4 className="text-xs font-bold text-white tracking-wide uppercase">
                                        Site Visit Scheduled
                                      </h4>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                        <CheckCheck className="h-3 w-3 text-emerald-400" />
                                        Confirmed Booking
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-emerald-300/80">
                                      Autonomous SDR appointment confirmation
                                    </p>
                                  </div>
                                </div>

                                {/* Status Toggle Selector */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <label className="text-[10px] font-medium text-slate-400">
                                    Status:
                                  </label>
                                  <div className="relative">
                                    <select
                                      value={visitStatus}
                                      onChange={(e) =>
                                        handleUpdateSiteVisitStatus(
                                          msg.id,
                                          siteVisitId,
                                          e.target.value
                                        )
                                      }
                                      className={`text-[10px] font-bold rounded-lg px-2.5 py-1 pr-6 border cursor-pointer focus:outline-none appearance-none transition-all ${
                                        visitStatus === "SCHEDULED"
                                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                          : visitStatus === "COMPLETED"
                                          ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                                          : visitStatus === "CANCELLED"
                                          ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                                          : visitStatus === "RESCHEDULED"
                                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                                          : "bg-slate-700/40 text-slate-300 border-slate-600/40"
                                      }`}
                                    >
                                      <option
                                        value="SCHEDULED"
                                        className="bg-[#0F172A] text-emerald-400"
                                      >
                                        SCHEDULED
                                      </option>
                                      <option
                                        value="COMPLETED"
                                        className="bg-[#0F172A] text-sky-400"
                                      >
                                        COMPLETED
                                      </option>
                                      <option
                                        value="RESCHEDULED"
                                        className="bg-[#0F172A] text-amber-400"
                                      >
                                        RESCHEDULED
                                      </option>
                                      <option
                                        value="CANCELLED"
                                        className="bg-[#0F172A] text-rose-400"
                                      >
                                        CANCELLED
                                      </option>
                                      <option
                                        value="NO_SHOW"
                                        className="bg-[#0F172A] text-slate-400"
                                      >
                                        NO SHOW
                                      </option>
                                    </select>
                                    <ChevronDown className="absolute right-1.5 top-2 h-3 w-3 text-slate-400 pointer-events-none" />
                                  </div>
                                </div>
                              </div>

                              {/* Details Grid */}
                              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                {/* Property Title & Location */}
                                <div className="space-y-1 p-2.5 rounded-lg bg-black/20 border border-emerald-500/10">
                                  <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1">
                                    <Building2 className="h-3 w-3 text-emerald-400" />
                                    Property & Location
                                  </span>
                                  <div className="font-bold text-white text-xs truncate">
                                    {propertyTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-300 flex items-center gap-1 truncate">
                                    <MapPin className="h-3 w-3 text-emerald-400 shrink-0" />
                                    <span className="truncate">{propertyLocation}</span>
                                  </div>
                                  {carpetArea && (
                                    <div className="text-[10px] text-slate-400">
                                      Carpet Area:{" "}
                                      <span className="text-slate-200 font-medium">
                                        {carpetArea} sq.ft.
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {/* Scheduled Slot in IST */}
                                <div className="space-y-1 p-2.5 rounded-lg bg-black/20 border border-emerald-500/10">
                                  <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1">
                                    <Clock className="h-3 w-3 text-emerald-400" />
                                    Scheduled Slot (IST)
                                  </span>
                                  <div className="font-bold text-emerald-300 text-xs">
                                    {formattedISTSlot}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Buyer Phone:{" "}
                                    <span className="font-mono text-slate-200">
                                      {selectedLead.phone_number}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Channel:{" "}
                                    <span className="text-emerald-400 font-medium">
                                      Meta WhatsApp Cloud
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Advisor Assigned Status & Action Buttons */}
                              <div className="mt-3 pt-2.5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className="h-7 w-7 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                                    <UserCheck className="h-4 w-4" />
                                  </div>
                                  <div>
                                    <span className="text-[9px] uppercase font-medium text-slate-400 block leading-none">
                                      Advisor Assigned
                                    </span>
                                    <span className="text-xs font-bold text-white">
                                      {advisorName}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  {/* Add to Calendar (.ics download) */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      downloadSiteVisitICS({
                                        title: propertyTitle,
                                        location: propertyLocation,
                                        scheduledAt: rawScheduledAt,
                                        buyerPhone: selectedLead.phone_number,
                                        advisorName: advisorName,
                                      });
                                      showToast({
                                        type: "success",
                                        title: "Calendar File Downloaded",
                                        message: "Saved site-visit invite (.ics) to your device.",
                                      });
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                                    title="Download calendar invite (.ics)"
                                  >
                                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>Add to Calendar</span>
                                  </button>

                                  {/* Google Calendar Link */}
                                  <a
                                    href={getGoogleCalendarUrl({
                                      title: propertyTitle,
                                      location: propertyLocation,
                                      scheduledAt: rawScheduledAt,
                                      buyerPhone: selectedLead.phone_number,
                                      advisorName: advisorName,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-all cursor-pointer"
                                    title="Open in Google Calendar"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5 text-slate-400 hover:text-emerald-400" />
                                  </a>

                                  {/* Copy Confirmation Details */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const textToCopy = `🗓️ *Site Visit Scheduled*\n🏢 Property: ${propertyTitle}\n📍 Location: ${propertyLocation}\n⏰ Slot: ${formattedISTSlot}\n👤 Advisor: ${advisorName}\n📱 Buyer: ${selectedLead.phone_number}\nStatus: ${visitStatus}`;
                                      navigator.clipboard.writeText(textToCopy);
                                      showToast({
                                        type: "success",
                                        title: "Details Copied",
                                        message: "Site visit confirmation details copied to clipboard.",
                                      });
                                    }}
                                    className="p-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-all cursor-pointer"
                                    title="Copy visit confirmation"
                                  >
                                    <Copy className="h-3.5 w-3.5 text-slate-400 hover:text-white" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Attached Property Preview Cards (if recommended by SDR) */}
                        {!isUser && recommendedProps.length > 0 && (
                          <div className="mt-2.5 max-w-[85%] space-y-2">
                            <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase flex items-center gap-1">
                              <Building2 className="h-3 w-3 text-[#38BDF8]" />
                              <span>Recommended Properties ({recommendedProps.length})</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {recommendedProps.map((prop) => (
                                <div
                                  key={prop.id}
                                  className="p-3 rounded-xl bg-[#0F172A] border border-[#1E293B] hover:border-[#0284C7]/50 shadow-md transition-all group"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <h5 className="text-xs font-bold text-white group-hover:text-[#38BDF8] transition-colors">
                                        {prop.title}
                                      </h5>
                                      <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                                        <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                        <span className="truncate">{prop.location}</span>
                                      </p>
                                    </div>
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0284C7]/20 text-[#38BDF8] border border-[#0284C7]/30 shrink-0">
                                      {prop.configuration}
                                    </span>
                                  </div>

                                  <div className="mt-2.5 pt-2 border-t border-[#1E293B] flex items-center justify-between">
                                    <div>
                                      <div className="text-[10px] text-slate-400 uppercase font-medium">
                                        Price
                                      </div>
                                      <div className="text-xs font-bold text-emerald-400">
                                        {formatINR(prop.price_inr)}
                                      </div>
                                    </div>

                                    <div className="text-right">
                                      <div className="text-[10px] text-slate-400 uppercase font-medium">
                                        Carpet Area
                                      </div>
                                      <div className="text-xs font-semibold text-slate-200">
                                        {prop.carpet_area_sqft} sq.ft.
                                      </div>
                                    </div>
                                  </div>

                                  <div className="mt-2 flex items-center justify-between gap-1 text-[10px] text-slate-400">
                                    <span>Possession: {prop.possession_date}</span>
                                    {prop.rera_id && (
                                      <span className="font-mono text-[9px] text-slate-400 truncate max-w-[100px]">
                                        {prop.rera_id}
                                      </span>
                                    )}
                                  </div>

                                  {/* Quick Action: Book Site Visit */}
                                  <div className="mt-2.5 pt-2 border-t border-[#1E293B]/60 flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInputMessage(
                                          `I would like to book a site visit for ${prop.title} this Saturday at 11:00 AM.`
                                        );
                                        chatInputRef.current?.focus();
                                      }}
                                      className="flex-1 py-1 px-2 rounded-md bg-[#0284C7]/15 hover:bg-[#0284C7]/30 border border-[#0284C7]/30 text-[#38BDF8] text-[10px] font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <Calendar className="h-3 w-3" />
                                      <span>Request Site Visit</span>
                                    </button>

                                    {prop.pdf_brochure_url && (
                                      <a
                                        href={prop.pdf_brochure_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="p-1 rounded-md bg-[#1E293B] hover:bg-[#334155] text-slate-300 hover:text-white transition-all"
                                        title="View PDF Brochure"
                                      >
                                        <FileText className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* AI SDR Typing Indicator */}
                {isSending && (
                  <div className="flex flex-col items-start space-y-1">
                    <div className="px-4 py-2.5 rounded-2xl bg-[#1E293B] border border-[#334155]/40 rounded-bl-xs flex items-center gap-2 text-xs text-slate-300 shadow-md">
                      <Sparkles className="h-3.5 w-3.5 text-[#38BDF8] animate-spin" />
                      <span>AI SDR is querying database & brochure chunks...</span>
                      <div className="flex items-center gap-1 ml-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8] animate-bounce" />
                        <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8] animate-bounce [animation-delay:0.2s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8] animate-bounce [animation-delay:0.4s]" />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Bottom Simulation Bar */}
              <div className="shrink-0 border-t border-[#1E293B] bg-[#0B1120] p-3 space-y-2">
                {/* Quick Chips Row */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider shrink-0 flex items-center gap-1 mr-1">
                    <Zap className="h-3 w-3 text-amber-400" />
                    Quick Simulations:
                  </span>
                  {QUICK_PROMPT_CHIPS.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSendMessage(chip)}
                      disabled={isSending}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white whitespace-nowrap transition-all cursor-pointer hover:border-[#0284C7]/50 disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Input Controls */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <input
                      ref={chatInputRef}
                      type="text"
                      placeholder="Simulate incoming buyer WhatsApp message... (e.g. 'Looking for 3 BHK under 5 Cr in Worli')"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      disabled={isSending}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#090D16] border border-[#1E293B] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7] transition-all disabled:opacity-50"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!inputMessage.trim() || isSending}
                    className="h-10 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-[#0284C7] hover:from-emerald-500 hover:to-sky-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-[#0284C7]/20 disabled:opacity-50 disabled:pointer-events-none transition-all cursor-pointer"
                  >
                    {isSending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400 space-y-3">
              <div className="h-14 w-14 rounded-2xl bg-[#0F172A] border border-[#1E293B] flex items-center justify-center text-[#38BDF8]">
                <MessageSquare className="h-7 w-7" />
              </div>
              <h3 className="text-sm font-semibold text-white">No Lead Selected</h3>
              <p className="text-xs text-center max-w-sm">
                Select an existing lead from the left pane or simulate a new inbound WhatsApp
                inquiry.
              </p>
              <button
                type="button"
                onClick={() => setIsNewLeadModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#0284C7] text-white text-xs font-semibold shadow-md"
              >
                Simulate New Lead
              </button>
            </div>
          )}
        </main>
      </div>

      {/* New Simulation Modal */}
      {isNewLeadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-[#1E293B] shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[#0284C7]/20 border border-[#0284C7]/30 flex items-center justify-center text-[#38BDF8]">
                  <Phone className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Simulate Inbound WhatsApp Lead
                  </h3>
                  <p className="text-xs text-slate-400">
                    Triggers lead ingestion, deterministic RAG, and AI SDR
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewLeadModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Buyer Phone Number (with Country Code)
                </label>
                <input
                  type="text"
                  value={newLeadPhone}
                  onChange={(e) => setNewLeadPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-[#1E293B] text-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Buyer Full Name (Optional)
                </label>
                <input
                  type="text"
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="Karan Kapoor"
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-[#1E293B] text-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Initial Buyer Inquiry
                </label>
                <textarea
                  rows={3}
                  value={newLeadInitialMsg}
                  onChange={(e) => setNewLeadInitialMsg(e.target.value)}
                  placeholder="What is the price of a 3 BHK in Worli?"
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-[#1E293B] text-white focus:outline-none focus:border-[#0284C7] resize-none"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={() => setIsNewLeadModalOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-[#1E293B] hover:bg-slate-700 text-slate-200 text-xs font-medium transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateNewLeadSimulation}
                className="px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Simulate Inbound Inquiry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
