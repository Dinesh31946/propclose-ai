import Groq from "groq-sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { matchPropertyTitleLoosely } from "./inventory-utils";
import type { Property, SiteVisit, SiteVisitStatus } from "../types/database";

export type SiteVisitIntent =
  | "BOOK_SITE_VISIT"
  | "RESCHEDULE_SITE_VISIT"
  | "GENERAL_INQUIRY";

export interface SiteVisitParseResult {
  intent: SiteVisitIntent;
  property_name: string | null;
  property_id: string | null;
  raw_time_expression: string | null;
  parsed_iso_date: string | null; // ISO 8601 string with IST timezone (+05:30)
  parsed_date_utc: string | null; // Standard ISO UTC string
  confidence: number; // 0.0 to 1.0
  has_date: boolean;
  has_time: boolean;
  needs_clarification: boolean;
  clarification_reason: string | null;
  is_within_business_hours: boolean;
  formatted_slot_ist: string | null; // Human-friendly format (e.g. "Saturday, 7 November 2026 at 11:00 AM IST")
}

export interface ParseSiteVisitOptions {
  knownProperties?: Property[];
  referenceDate?: Date; // Defaults to current system date
  apiKey?: string; // Groq API Key
}

export interface SiteVisitPromptContext {
  intent: SiteVisitIntent;
  isConfirmed: boolean;
  needsClarification: boolean;
  clarificationReason: string | null;
  propertyTitle: string;
  propertyLocation: string;
  formattedSlotIST: string | null;
  scheduledAtISO: string | null;
}

/**
 * Converts a standard Date into IST calendar components.
 * India Standard Time is UTC+05:30 (no Daylight Saving Time).
 */
export function getISTComponents(date: Date): {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  dayOfWeek: number; // 0 (Sun) to 6 (Sat)
  hours: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
} {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(date.getTime() + istOffsetMs);

  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth() + 1,
    day: istDate.getUTCDate(),
    dayOfWeek: istDate.getUTCDay(),
    hours: istDate.getUTCHours(),
    minutes: istDate.getUTCMinutes(),
    seconds: istDate.getUTCSeconds(),
  };
}

/**
 * Constructs a Date object representing the specified IST calendar time.
 */
export function createISTDate(
  year: number,
  month: number, // 1-12
  day: number, // 1-31
  hours: number, // 0-23
  minutes: number = 0,
  seconds: number = 0
): Date {
  // IST is UTC+5:30, so UTC time is IST time minus 5 hours 30 mins
  const utcMs = Date.UTC(year, month - 1, day, hours - 5, minutes - 30, seconds);
  return new Date(utcMs);
}

/**
 * Formats a Date into ISO 8601 string with IST offset (+05:30).
 * e.g., "2026-11-07T11:00:00+05:30"
 */
export function formatISTDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const comp = getISTComponents(date);
  return `${comp.year}-${pad(comp.month)}-${pad(comp.day)}T${pad(comp.hours)}:${pad(comp.minutes)}:${pad(comp.seconds)}+05:30`;
}

/**
 * Formats a Date into a human-readable Indian English date/time string.
 * e.g., "Saturday, 7 November 2026 at 11:00 AM IST"
 */
export function formatHumanIST(date: Date): string {
  const comp = getISTComponents(date);
  const dayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const dayName = dayNames[comp.dayOfWeek];
  const monthName = monthNames[comp.month - 1];

  let displayHour = comp.hours % 12;
  if (displayHour === 0) displayHour = 12;
  const meridian = comp.hours >= 12 ? "PM" : "AM";
  const minStr = comp.minutes === 0 ? "" : `:${String(comp.minutes).padStart(2, "0")}`;

  return `${dayName}, ${comp.day} ${monthName} ${comp.year} at ${displayHour}${minStr} ${meridian} IST`;
}

/**
 * Validates whether the given appointment falls within real estate business hours (9:00 AM - 7:00 PM IST).
 */
export function isWithinBusinessHours(date: Date): boolean {
  const { hours, minutes } = getISTComponents(date);
  if (hours < 9) return false;
  if (hours > 19) return false;
  if (hours === 19 && minutes > 0) return false;
  return true;
}

/**
 * Deterministic Regex & Rule-Based Intent & Slot Parser
 * Guarantees zero-cost, zero-hallucination parsing with support for Indian colloquialisms and Hinglish.
 */
export function parseSiteVisitIntentDeterministically(
  userMessage: string,
  options: ParseSiteVisitOptions = {}
): SiteVisitParseResult {
  const text = userMessage.trim();
  const lower = text.toLowerCase();
  const knownProperties = options.knownProperties || [];
  const refDate = options.referenceDate || new Date();
  const nowIST = getISTComponents(refDate);

  // 1. Identify matched property from inventory
  let propertyName: string | null = null;
  let propertyId: string | null = null;

  for (const prop of knownProperties) {
    if (matchPropertyTitleLoosely(prop.title, text)) {
      propertyName = prop.title;
      propertyId = prop.id;
      break;
    }
  }

  // 2. Classify Intent
  const reschedulePatterns = [
    /\breschedule\b/i,
    /\bpostpone\b/i,
    /\bprepone\b/i,
    /\bchange\s+(?:the\s+)?(?:date|time|visit|slot|appointment)\b/i,
    /\bmove\s+(?:my\s+)?(?:visit|appointment)\b/i,
    /\bshift\s+(?:the\s+)?(?:visit|appointment)\b/i,
    /\banother\s+(?:time|date|slot)\b/i,
    /\bdelay\s+(?:the\s+)?visit\b/i,
  ];

  const bookingPatterns = [
    /\bsite\s*visit\b/i,
    /\bwalkthrough\b/i,
    /\btour\b/i,
    /\bviewing\b/i,
    /\binspect\b/i,
    /\bschedule\s+(?:a\s+)?(?:visit|walkthrough|tour|appointment|meeting)\b/i,
    /\bbook\s+(?:a\s+)?(?:site\s*visit|visit|slot|appointment)\b/i,
    /\bsee\s+the\s+(?:flat|apartment|property|unit|sample\s*flat|demo\s*flat|site|project)\b/i,
    /\bcome\s+(?:and\s+)?(?:see|visit|check)\b/i,
    /\bvisit\s+(?:tomorrow|today|this|on|at|the)\b/i,
    /\bcan\s+i\s+visit\b/i,
    /\bwant\s+to\s+visit\b/i,
    /\blike\s+to\s+visit\b/i,
    /\bplan\s+(?:a\s+)?visit\b/i,
    /\bvisit\s*(?:kar|karna|karein|karne|ho|hoga)?\b/i, // Hinglish
    /\bdekhna\s+hai\b/i, // Hinglish
    /\baana\s*(?:hai|chahta|chahte)?\b/i, // Hinglish
    /\bflat\s+dekhna\b/i, // Hinglish
    /\bappointment\b/i,
    /\bvisit\b/i,
  ];

  const isReschedule = reschedulePatterns.some((pattern) => pattern.test(lower));
  const isBooking = bookingPatterns.some((pattern) => pattern.test(lower));

  let intent: SiteVisitIntent = "GENERAL_INQUIRY";
  if (isReschedule) {
    intent = "RESCHEDULE_SITE_VISIT";
  } else if (isBooking) {
    intent = "BOOK_SITE_VISIT";
  }

  // If general inquiry and no scheduling keywords, return early with zero hallucination
  if (intent === "GENERAL_INQUIRY") {
    return {
      intent: "GENERAL_INQUIRY",
      property_name: propertyName,
      property_id: propertyId,
      raw_time_expression: null,
      parsed_iso_date: null,
      parsed_date_utc: null,
      confidence: 0.95,
      has_date: false,
      has_time: false,
      needs_clarification: false,
      clarification_reason: null,
      is_within_business_hours: true,
      formatted_slot_ist: null,
    };
  }

  // 3. Extract Raw Time Expression and Date/Time Components
  let rawTimeExpression: string | null = null;
  let targetYear = nowIST.year;
  let targetMonth = nowIST.month;
  let targetDay: number | null = null;
  let targetHour: number | null = null;
  let targetMinute: number = 0;
  let hasDate = false;
  let hasTime = false;

  // (A) Check Relative Day Keywords
  if (/\b(?:today|aaj)\b/i.test(lower)) {
    hasDate = true;
    targetDay = nowIST.day;
    rawTimeExpression = "today";
  } else if (/\b(?:day\s+after\s+tomorrow|parso|parson)\b/i.test(lower)) {
    hasDate = true;
    const futureDate = createISTDate(nowIST.year, nowIST.month, nowIST.day + 2, 12, 0);
    const futureComp = getISTComponents(futureDate);
    targetYear = futureComp.year;
    targetMonth = futureComp.month;
    targetDay = futureComp.day;
    rawTimeExpression = "day after tomorrow";
  } else if (/\b(?:tomorrow|kal)\b/i.test(lower)) {
    hasDate = true;
    const futureDate = createISTDate(nowIST.year, nowIST.month, nowIST.day + 1, 12, 0);
    const futureComp = getISTComponents(futureDate);
    targetYear = futureComp.year;
    targetMonth = futureComp.month;
    targetDay = futureComp.day;
    rawTimeExpression = "tomorrow";
  } else {
    // Check Days of the Week
    const daysMap: Record<string, number> = {
      sunday: 0,
      ravivar: 0,
      itwar: 0,
      monday: 1,
      somwar: 1,
      tuesday: 2,
      mangalwar: 2,
      wednesday: 3,
      budhwar: 3,
      thursday: 4,
      guruwar: 4,
      veerwar: 4,
      friday: 5,
      shukrawar: 5,
      saturday: 6,
      shaniwar: 6,
    };

    const dayRegex = /\b(?:this\s+|coming\s+|next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|ravivar|somwar|mangalwar|budhwar|guruwar|shukrawar|shaniwar)\b/i;
    const dayMatch = lower.match(dayRegex);

    if (dayMatch && dayMatch[1]) {
      hasDate = true;
      const matchedDayName = dayMatch[1].toLowerCase();
      const targetDayOfWeek = daysMap[matchedDayName];
      const isNextWeek = /\bnext\s+/i.test(dayMatch[0]);

      let diffDays = targetDayOfWeek - nowIST.dayOfWeek;
      if (diffDays < 0) {
        diffDays += 7;
      } else if (diffDays === 0 && isNextWeek) {
        diffDays += 7;
      } else if (diffDays > 0 && isNextWeek) {
        diffDays += 7;
      }

      const calculated = createISTDate(nowIST.year, nowIST.month, nowIST.day + diffDays, 12, 0);
      const calculatedComp = getISTComponents(calculated);
      targetYear = calculatedComp.year;
      targetMonth = calculatedComp.month;
      targetDay = calculatedComp.day;
      rawTimeExpression = dayMatch[0].trim();
    } else if (/\b(?:this\s+|coming\s+)?weekend\b/i.test(lower)) {
      // Weekend: target upcoming Saturday
      hasDate = true;
      let diffDays = 6 - nowIST.dayOfWeek;
      if (diffDays <= 0) diffDays += 7;
      const calculated = createISTDate(nowIST.year, nowIST.month, nowIST.day + diffDays, 12, 0);
      const calculatedComp = getISTComponents(calculated);
      targetYear = calculatedComp.year;
      targetMonth = calculatedComp.month;
      targetDay = calculatedComp.day;
      rawTimeExpression = "this weekend";
    } else {
      // Check explicit calendar dates: e.g. "7th nov", "nov 7", "12th november"
      const monthsMap: Record<string, number> = {
        jan: 1, january: 1,
        feb: 2, february: 2,
        mar: 3, march: 3,
        apr: 4, april: 4,
        may: 5,
        jun: 6, june: 6,
        jul: 7, july: 7,
        aug: 8, august: 8,
        sep: 9, september: 9,
        oct: 10, october: 10,
        nov: 11, november: 11,
        dec: 12, december: 12,
      };

      const datePattern1 = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
      const datePattern2 = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i;

      const m1 = lower.match(datePattern1);
      const m2 = lower.match(datePattern2);

      if (m1) {
        hasDate = true;
        targetDay = parseInt(m1[1], 10);
        targetMonth = monthsMap[m1[2].toLowerCase()] || nowIST.month;
        rawTimeExpression = m1[0];
      } else if (m2) {
        hasDate = true;
        targetMonth = monthsMap[m2[1].toLowerCase()] || nowIST.month;
        targetDay = parseInt(m2[2], 10);
        rawTimeExpression = m2[0];
      }
    }
  }

  // (B) Extract Time of Day
  // 1. Time with AM/PM (e.g. "11 AM", "11:30 am", "4pm", "4:15 PM")
  const amPmRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i;
  const amPmMatch = lower.match(amPmRegex);

  if (amPmMatch) {
    hasTime = true;
    let h = parseInt(amPmMatch[1], 10);
    const m = amPmMatch[2] ? parseInt(amPmMatch[2], 10) : 0;
    const meridian = amPmMatch[3].toLowerCase();

    if (meridian === "pm" && h < 12) h += 12;
    if (meridian === "am" && h === 12) h = 0;

    targetHour = h;
    targetMinute = m;
    rawTimeExpression = rawTimeExpression
      ? `${rawTimeExpression} at ${amPmMatch[0]}`
      : amPmMatch[0];
  } else {
    // 2. Hinglish "baje" or "o'clock" (e.g. "4 baje", "11 baje")
    const bajeRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(?:baje|o'clock)\b/i;
    const bajeMatch = lower.match(bajeRegex);

    if (bajeMatch) {
      hasTime = true;
      let h = parseInt(bajeMatch[1], 10);
      const m = bajeMatch[2] ? parseInt(bajeMatch[2], 10) : 0;

      // Real estate context: 1-7 means PM (13:00 to 19:00), 8-12 means AM/Noon
      if (h >= 1 && h <= 7) h += 12;
      targetHour = h;
      targetMinute = m;
      rawTimeExpression = rawTimeExpression
        ? `${rawTimeExpression} at ${bajeMatch[0]}`
        : bajeMatch[0];
    } else {
      // 3. Time with prefix "at" or "around" (e.g. "at 4", "around 11", "at 4:30")
      const atRegex = /\b(?:at|around|by)\s*(\d{1,2})(?::(\d{2}))?\b/i;
      const atMatch = lower.match(atRegex);

      if (atMatch) {
        hasTime = true;
        let h = parseInt(atMatch[1], 10);
        const m = atMatch[2] ? parseInt(atMatch[2], 10) : 0;

        if (h >= 1 && h <= 7) h += 12;
        targetHour = h;
        targetMinute = m;
        rawTimeExpression = rawTimeExpression
          ? `${rawTimeExpression} at ${atMatch[1]}${m > 0 ? `:${m}` : ""}`
          : atMatch[0];
      }
    }
  }

  // (C) Zero-Hallucination Guardrails:
  // If either Day or Time is missing, DO NOT invent a slot.
  // Flag as needs_clarification.
  if (!hasDate || !hasTime || targetDay === null || targetHour === null) {
    let reason = "Missing preferred date and time slot";
    if (hasDate && !hasTime) {
      reason = "Missing preferred time slot (business hours: 9 AM to 7 PM IST)";
    } else if (!hasDate && hasTime) {
      reason = "Missing preferred visit date";
    }

    return {
      intent,
      property_name: propertyName,
      property_id: propertyId,
      raw_time_expression: rawTimeExpression,
      parsed_iso_date: null,
      parsed_date_utc: null,
      confidence: 0.85,
      has_date: hasDate,
      has_time: hasTime,
      needs_clarification: true,
      clarification_reason: reason,
      is_within_business_hours: true,
      formatted_slot_ist: null,
    };
  }

  // (D) Both Date and Time are deterministically resolved
  const parsedDate = createISTDate(
    targetYear,
    targetMonth,
    targetDay,
    targetHour,
    targetMinute,
    0
  );

  const withinBusinessHours = isWithinBusinessHours(parsedDate);
  const parsedIsoIST = formatISTDate(parsedDate);
  const parsedIsoUTC = parsedDate.toISOString();
  const humanIST = formatHumanIST(parsedDate);

  return {
    intent,
    property_name: propertyName,
    property_id: propertyId,
    raw_time_expression: rawTimeExpression,
    parsed_iso_date: parsedIsoIST,
    parsed_date_utc: parsedIsoUTC,
    confidence: 0.95,
    has_date: true,
    has_time: true,
    needs_clarification: false,
    clarification_reason: null,
    is_within_business_hours: withinBusinessHours,
    formatted_slot_ist: humanIST,
  };
}

/**
 * Groq LLM Structured JSON Output Slot Parser
 * Uses Groq JSON response format with fast LPU inference, validated against strict zero-hallucination guardrails.
 */
export async function parseSiteVisitIntentWithGroq(
  userMessage: string,
  options: ParseSiteVisitOptions = {}
): Promise<SiteVisitParseResult> {
  const effectiveApiKey =
    process.env.GROQ_API_KEY ||
    (options.apiKey && options.apiKey.startsWith("gsk_") ? options.apiKey : undefined);

  if (!effectiveApiKey) {
    throw new Error("GROQ_API_KEY is not configured for LLM slot parsing.");
  }

  const refDate = options.referenceDate || new Date();
  const refComp = getISTComponents(refDate);
  const currentISTStr = formatHumanIST(refDate);
  const currentISOIST = formatISTDate(refDate);

  const knownTitles = (options.knownProperties || []).map((p) => p.title);
  const groq = new Groq({ apiKey: effectiveApiKey });

  const systemPrompt = `You are a strict, zero-hallucination slot parser for real estate site visits in India.
Current System Time in India (IST): ${currentISTStr} (ISO: ${currentISOIST}, Day of Week: ${refComp.dayOfWeek} where 0=Sun, 4=Thu, 6=Sat).
Known Properties in Inventory: ${knownTitles.join(", ") || "None specified"}.

Analyze the buyer's message and determine:
1. "intent": 'BOOK_SITE_VISIT' | 'RESCHEDULE_SITE_VISIT' | 'GENERAL_INQUIRY'
2. "property_name": string title of property if mentioned or matched, else null.
3. "raw_time_expression": substring referring to date/time (e.g. "tomorrow at 4pm", "this Saturday 11 AM"), or null.
4. "has_date": boolean, true ONLY IF the buyer explicitly mentioned a day or date (e.g. tomorrow, Saturday, 7th Nov).
5. "has_time": boolean, true ONLY IF the buyer explicitly specified an hour/time (e.g. 4 PM, 11 AM, 3:30pm).
6. "parsed_iso_date": ISO 8601 string with IST offset (+05:30) calculated relative to Current System Time.
   CRITICAL ZERO-HALLUCINATION RULE:
   - If EITHER has_date OR has_time is false, parsed_iso_date MUST BE null!
   - NEVER pick a random slot if the user only said "I want to visit" or "Can I see it tomorrow?".
7. "confidence": number between 0.0 and 1.0.
8. "needs_clarification": boolean, true if intent is BOOK_SITE_VISIT or RESCHEDULE_SITE_VISIT but day or time is missing.
9. "clarification_reason": explanation if clarification is needed (e.g. "Missing time slot").

Output strictly valid JSON matching this schema:
{
  "intent": "BOOK_SITE_VISIT" | "RESCHEDULE_SITE_VISIT" | "GENERAL_INQUIRY",
  "property_name": string | null,
  "raw_time_expression": string | null,
  "has_date": boolean,
  "has_time": boolean,
  "parsed_iso_date": string | null,
  "confidence": number,
  "needs_clarification": boolean,
  "clarification_reason": string | null
}`;

  const candidateModels = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ];

  for (const model of candidateModels) {
    try {
      const completion = await groq.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 300,
      });

      const rawContent = completion.choices[0]?.message?.content;
      if (!rawContent) continue;

      const parsed = JSON.parse(rawContent) as {
        intent?: SiteVisitIntent;
        property_name?: string | null;
        raw_time_expression?: string | null;
        has_date?: boolean;
        has_time?: boolean;
        parsed_iso_date?: string | null;
        confidence?: number;
        needs_clarification?: boolean;
        clarification_reason?: string | null;
      };

      const intent: SiteVisitIntent =
        parsed.intent === "BOOK_SITE_VISIT" ||
        parsed.intent === "RESCHEDULE_SITE_VISIT" ||
        parsed.intent === "GENERAL_INQUIRY"
          ? parsed.intent
          : "GENERAL_INQUIRY";

      const hasDate = Boolean(parsed.has_date);
      const hasTime = Boolean(parsed.has_time);

      // Strict enforcement of zero hallucination rule:
      let finalIsoDate: string | null = parsed.parsed_iso_date || null;
      let needsClarification = Boolean(parsed.needs_clarification);
      let clarificationReason = parsed.clarification_reason || null;

      if (intent !== "GENERAL_INQUIRY" && (!hasDate || !hasTime)) {
        finalIsoDate = null;
        needsClarification = true;
        if (!clarificationReason) {
          clarificationReason =
            !hasDate && !hasTime
              ? "Missing preferred date and time slot"
              : !hasDate
              ? "Missing preferred visit date"
              : "Missing preferred time slot (business hours: 9 AM to 7 PM IST)";
        }
      }

      // Match property id from known properties if property_name is present
      let matchedPropId: string | null = null;
      let matchedPropName: string | null = parsed.property_name || null;

      if (matchedPropName && options.knownProperties) {
        const found = options.knownProperties.find((p) =>
          matchPropertyTitleLoosely(matchedPropName!, p.title)
        );
        if (found) {
          matchedPropId = found.id;
          matchedPropName = found.title;
        }
      }

      let parsedDateObj: Date | null = null;
      let parsedDateUTC: string | null = null;
      let formattedHuman: string | null = null;
      let withinHours = true;

      if (finalIsoDate) {
        try {
          parsedDateObj = new Date(finalIsoDate);
          if (!isNaN(parsedDateObj.getTime())) {
            parsedDateUTC = parsedDateObj.toISOString();
            formattedHuman = formatHumanIST(parsedDateObj);
            withinHours = isWithinBusinessHours(parsedDateObj);
          } else {
            finalIsoDate = null;
          }
        } catch {
          finalIsoDate = null;
        }
      }

      return {
        intent,
        property_name: matchedPropName,
        property_id: matchedPropId,
        raw_time_expression: parsed.raw_time_expression || null,
        parsed_iso_date: finalIsoDate,
        parsed_date_utc: parsedDateUTC,
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.9,
        has_date: hasDate,
        has_time: hasTime,
        needs_clarification: needsClarification,
        clarification_reason: clarificationReason,
        is_within_business_hours: withinHours,
        formatted_slot_ist: formattedHuman,
      };
    } catch {
      // Continue to next candidate model
    }
  }

  throw new Error("Groq structured output parsing failed across candidate models.");
}

/**
 * Primary Intent & Slot Extraction Utility
 * Combines Groq LLM JSON output with deterministic fallback for 100% resilience.
 */
export async function parseSiteVisitIntent(
  userMessage: string,
  options: ParseSiteVisitOptions = {}
): Promise<SiteVisitParseResult> {
  const effectiveApiKey =
    process.env.GROQ_API_KEY ||
    (options.apiKey && options.apiKey.startsWith("gsk_") ? options.apiKey : undefined);

  // If GROQ_API_KEY is available, try LLM parsing first
  if (effectiveApiKey) {
    try {
      const llmResult = await parseSiteVisitIntentWithGroq(userMessage, options);
      return llmResult;
    } catch {
      // Seamlessly fall back to deterministic parser
    }
  }

  // Fallback to deterministic regex & calendar arithmetic parser
  return parseSiteVisitIntentDeterministically(userMessage, options);
}

/**
 * Persists or updates a site visit booking into public.site_visits and updates lead status to 'SITE_VISIT'.
 */
export async function persistSiteVisitBooking(params: {
  supabase: SupabaseClient;
  leadId: string;
  propertyId: string;
  brokerId: string;
  scheduledAt: string; // ISO 8601 string
  intent: SiteVisitIntent;
  rawTimeExpression?: string | null;
  notes?: string | null;
}): Promise<{
  siteVisit: SiteVisit | null;
  isNew: boolean;
  error?: string;
}> {
  const {
    supabase,
    leadId,
    propertyId,
    brokerId,
    scheduledAt,
    intent,
    rawTimeExpression,
    notes,
  } = params;

  try {
    // 1. Check for existing SCHEDULED visit for this lead and property
    const { data: existingVisits, error: fetchError } = await supabase
      .from("site_visits")
      .select("*")
      .eq("lead_id", leadId)
      .eq("status", "SCHEDULED")
      .order("created_at", { ascending: false });

    if (fetchError) {
      console.warn("[Site Visit Query Warning]", fetchError.message);
    }

    const noteText = notes || (rawTimeExpression ? `Booked via WhatsApp: "${rawTimeExpression}"` : "Scheduled via AI SDR");
    let resultVisit: SiteVisit | null = null;
    let isNew = true;

    if (existingVisits && existingVisits.length > 0) {
      // If intent is reschedule or existing scheduled visit exists, update it
      const existing = existingVisits[0];
      const { data: updated, error: updateError } = await supabase
        .from("site_visits")
        .update({
          property_id: propertyId,
          scheduled_at: scheduledAt,
          status: "SCHEDULED" as SiteVisitStatus,
          notes: `${existing.notes ? existing.notes + " | " : ""}${intent === "RESCHEDULE_SITE_VISIT" ? "Rescheduled" : "Updated"}: ${noteText}`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .single();

      if (!updateError && updated) {
        resultVisit = updated;
        isNew = false;
      }
    }

    if (!resultVisit) {
      // Insert new site visit row
      const { data: inserted, error: insertError } = await supabase
        .from("site_visits")
        .insert({
          lead_id: leadId,
          property_id: propertyId,
          broker_id: brokerId,
          scheduled_at: scheduledAt,
          status: "SCHEDULED" as SiteVisitStatus,
          notes: noteText,
        })
        .select("*")
        .single();

      if (insertError) {
        console.error("[Site Visit Insert Error]", insertError.message);
        return { siteVisit: null, isNew: false, error: insertError.message };
      }

      resultVisit = inserted;
    }

    // 2. Deterministically update leads.status to 'SITE_VISIT'
    await supabase
      .from("leads")
      .update({
        status: "SITE_VISIT",
        property_id: propertyId,
      })
      .eq("id", leadId);

    return { siteVisit: resultVisit, isNew };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Persist Site Visit Exception]", err);
    return { siteVisit: null, isNew: false, error: msg };
  }
}
