import type {
  SendWhatsAppMessageResult,
  SendWhatsAppTextMessageOptions,
  WhatsAppApiErrorResponse,
  WhatsAppApiSuccessResponse,
  WhatsAppTextMessagePayload,
  ParsedInboundMessage,
  ParsedStatusUpdate,
  DeliveryStatusUpdateResult,
  MetaDeliveryStatusType,
} from "@/types/whatsapp";
import { answerBuyerInquiry, type BuyerInquiryResult } from "./hybrid-rag";
import { createAdminClient } from "@/lib/supabase/server";
import { DEFAULT_DEMO_BROKER_ID } from "./inventory-utils";

export const META_GRAPH_API_VERSION = "v21.0";
export const META_GRAPH_API_BASE_URL = "https://graph.facebook.com";

/**
 * Known placeholder or mock phone number IDs sent by Meta Developer Console test pings
 * or testing harnesses (e.g., '123456123').
 */
export const KNOWN_PLACEHOLDER_PHONE_IDS = new Set([
  "123456123",
  "123456789",
  "1234567890",
  "0",
  "placeholder",
  "mock",
]);

/**
 * Checks if a given phone number ID is a mock or placeholder identifier.
 */
export function isPlaceholderPhoneNumberId(id?: string | null): boolean {
  if (!id) return true;
  const trimmed = id.trim().toLowerCase();
  return (
    KNOWN_PLACEHOLDER_PHONE_IDS.has(trimmed) ||
    trimmed.startsWith("placeholder") ||
    trimmed.startsWith("mock_phone_number_id")
  );
}

/**
 * Safely masks a sensitive token so the full credential is never exposed to the client.
 * Returns e.g. "EAANvk••••••••••••••••mlGr" or "••••••••" if short.
 */
export function maskToken(token?: string | null): string | null {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  if (trimmed.length <= 10) return "••••••••";
  const prefix = trimmed.slice(0, 6);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••••••••••••${suffix}`;
}

/**
 * Normalizes phone numbers to Meta WhatsApp Cloud API recipient format.
 * Meta strictly requires digits-only international format without '+' or leading zeros:
 * e.g., '+91 98765 43210' -> '919876543210'
 * 10-digit Indian numbers starting with 6-9 are auto-prefixed with 91.
 */
export function cleanWhatsAppPhoneNumber(phone: string): string {
  if (!phone || typeof phone !== "string") {
    return "";
  }

  let cleaned = phone.replace(/\D/g, "");

  // Remove leading 0 if 11 digits (e.g. Indian mobile dialed with leading 0)
  if (cleaned.length === 11 && cleaned.startsWith("0") && /^[6-9]/.test(cleaned.slice(1))) {
    cleaned = cleaned.slice(1);
  }

  // Auto-prefix 10-digit Indian mobile numbers starting with 6-9
  if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
    cleaned = `91${cleaned}`;
  }

  return cleaned;
}

/**
 * Constructs an official Meta Graph API v21.0 text message JSON payload.
 */
export function buildWhatsAppTextMessagePayload(
  to: string,
  text: string,
  previewUrl = false
): WhatsAppTextMessagePayload {
  const cleanedRecipient = cleanWhatsAppPhoneNumber(to);

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: cleanedRecipient,
    type: "text",
    text: {
      preview_url: previewUrl,
      body: text,
    },
  };
}

/**
 * Resolves active Meta Cloud API credentials, allowing broker-specific overrides
 * with fallback to server environment variables.
 *
 * If the passed phoneNumberId is a mock/placeholder (e.g. '123456123') or empty,
 * it strictly falls back to process.env.WHATSAPP_PHONE_NUMBER_ID and process.env.WHATSAPP_ACCESS_TOKEN.
 */
export function resolveWhatsAppCredentials(overrides?: {
  phoneNumberId?: string;
  accessToken?: string;
}): { phoneNumberId: string; accessToken: string; isConfigured: boolean } {
  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const envAccessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";

  const candidatePhoneId = overrides?.phoneNumberId?.trim();
  const isCandidateMock = isPlaceholderPhoneNumberId(candidatePhoneId);

  // If candidate is missing or a mock/placeholder (e.g. '123456123'), fall back to server env
  const phoneNumberId = !candidatePhoneId || isCandidateMock
    ? envPhoneId
    : candidatePhoneId;

  // Resolve access token: if candidate phone ID was a mock, strictly fall back to server env token
  const candidateToken = overrides?.accessToken?.trim();
  const accessToken =
    isCandidateMock || !candidateToken
      ? (envAccessToken || candidateToken || "")
      : candidateToken;

  const isConfigured = Boolean(phoneNumberId && accessToken);

  return {
    phoneNumberId,
    accessToken,
    isConfigured,
  };
}

/**
 * Dispatches an outbound WhatsApp text message to a buyer via official Meta Graph API v21.0.
 *
 * Resilient Error Boundaries:
 * - Logs Meta API error codes and subcodes cleanly without crashing.
 * - Handles missing credentials gracefully.
 * - Enforces request timeout to prevent hanging connections.
 */
export async function sendWhatsAppTextMessage(
  options: SendWhatsAppTextMessageOptions
): Promise<SendWhatsAppMessageResult> {
  const { to, text, previewUrl = false } = options;
  const cleanedTo = cleanWhatsAppPhoneNumber(to);

  const { phoneNumberId, accessToken, isConfigured } = resolveWhatsAppCredentials({
    phoneNumberId: options.phoneNumberId,
    accessToken: options.accessToken,
  });

  // 1. Validation: Recipient & Message Content
  if (!cleanedTo) {
    const errorMsg = `Invalid recipient phone number: '${to}'. Digits required.`;
    console.warn(`[WhatsApp Cloud API] ${errorMsg}`);
    return {
      success: false,
      to: cleanedTo,
      phoneNumberId,
      error: errorMsg,
    };
  }

  if (!text || !text.trim()) {
    const errorMsg = "Cannot dispatch empty text message body to WhatsApp.";
    console.warn(`[WhatsApp Cloud API] ${errorMsg}`);
    return {
      success: false,
      to: cleanedTo,
      phoneNumberId,
      error: errorMsg,
    };
  }

  // 2. Validation: Credentials
  if (!isConfigured) {
    const errorMsg =
      "Missing Meta WhatsApp credentials (WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN). Dispatch aborted.";
    console.warn(`[WhatsApp Cloud API Config Notice] ${errorMsg}`);
    return {
      success: false,
      to: cleanedTo,
      phoneNumberId,
      error: errorMsg,
    };
  }

  const endpoint = `${META_GRAPH_API_BASE_URL}/${META_GRAPH_API_VERSION}/${phoneNumberId}/messages`;
  const payload = buildWhatsAppTextMessagePayload(cleanedTo, text.trim(), previewUrl);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000), // 10s strict timeout
    });

    const rawData = await response.json().catch(() => null);

    // 3. Handle Success (HTTP 200 / 201)
    if (response.ok && rawData) {
      const successData = rawData as WhatsAppApiSuccessResponse;
      const messageId = successData.messages?.[0]?.id;

      console.log(
        `[WhatsApp Outbound Dispatch] SUCCESS | To: ${cleanedTo} | MsgID: ${messageId || "N/A"} | PhoneID: ${phoneNumberId}`
      );

      return {
        success: true,
        messageId,
        to: cleanedTo,
        phoneNumberId,
        statusCode: response.status,
        rawResponse: successData,
      };
    }

    // 4. Handle Meta Graph API Error Responses cleanly without crashing
    const errorPayload = rawData as WhatsAppApiErrorResponse | null;
    const errorDetail = errorPayload?.error;

    const errorCode = errorDetail?.code ?? response.status;
    const errorSubcode = errorDetail?.error_subcode ?? "N/A";
    const errorMessage = errorDetail?.message || "Unknown Meta Cloud API error";
    const errorType = errorDetail?.type || "MetaApiException";
    const fbTraceId = errorDetail?.fbtrace_id;

    console.error(
      `[WhatsApp Cloud API Outbound Error] HTTP ${response.status} | Code: ${errorCode} | Subcode: ${errorSubcode} | Type: ${errorType} | Trace: ${fbTraceId || "none"}`
    );
    console.error(`  Detail: "${errorMessage}"`);

    return {
      success: false,
      to: cleanedTo,
      phoneNumberId,
      statusCode: response.status,
      error: errorDetail || errorMessage,
      rawResponse: rawData,
    };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : "Network error or timeout reaching Meta Graph API";

    console.error(
      `[WhatsApp Cloud API Network Exception] To: ${cleanedTo} | PhoneID: ${phoneNumberId} | Error: ${errorMsg}`
    );

    return {
      success: false,
      to: cleanedTo,
      phoneNumberId,
      error: errorMsg,
    };
  }
}

/**
 * Convenient alias for sendWhatsAppTextMessage
 */
export const sendWhatsAppMessage = sendWhatsAppTextMessage;

/**
 * Monotonic rank of WhatsApp message delivery receipts.
 * Progression order: sent (1) -> delivered (2) -> read (3)
 */
export const DELIVERY_STATUS_RANK: Record<string, number> = {
  sent: 1,
  delivered: 2,
  read: 3,
};

/**
 * Validates whether an incoming Meta status receipt represents a valid monotonic progression.
 * Guarantees out-of-order Meta webhooks never downgrade a 'read' receipt back to 'delivered'
 * or 'delivered' back to 'sent'.
 */
export function isStatusProgressionValid(
  currentStatus?: string | null,
  newStatus?: string | null
): boolean {
  if (!newStatus) return false;
  const normalizedNew = newStatus.trim().toLowerCase();

  // If no current status exists, any initial valid status is accepted
  if (!currentStatus) {
    return ["sent", "delivered", "read", "failed"].includes(normalizedNew);
  }

  const normalizedCurrent = currentStatus.trim().toLowerCase();

  // Terminal state: read can NEVER be downgraded to sent, delivered, or failed
  if (normalizedCurrent === "read") {
    return false;
  }

  // Once delivered, can only advance to read. Cannot regress to sent, re-deliver, or fail
  if (normalizedCurrent === "delivered") {
    return normalizedNew === "read";
  }

  // Once sent, can progress to delivered, read, or fail
  if (normalizedCurrent === "sent") {
    return ["delivered", "read", "failed"].includes(normalizedNew);
  }

  // If currently failed, allow recovery if delivered or read arrives
  if (normalizedCurrent === "failed") {
    return ["delivered", "read"].includes(normalizedNew);
  }

  return false;
}

export interface RecordOutboundMessageDispatchOptions {
  messageId?: string | null;
  wamid?: string | null;
  deliveryStatus: "sent" | "failed";
  deliveryError?: string | null;
}

/**
 * Persists Meta wamid and initial delivery status ('sent' or 'failed') on the outbound message record.
 * Stores in existing JSONB raw_payload to ensure full zero-cost Supabase schema compatibility.
 */
export async function recordOutboundMessageDispatch(
  options: RecordOutboundMessageDispatchOptions
): Promise<{ success: boolean; error?: string }> {
  const { messageId, wamid, deliveryStatus, deliveryError } = options;
  if (!messageId && !wamid) {
    return { success: false, error: "Neither messageId nor wamid provided" };
  }

  const supabase = createAdminClient();

  try {
    let query = supabase.from("messages").select("id, raw_payload");
    if (messageId) {
      query = query.eq("id", messageId);
    } else if (wamid) {
      query = query.filter("raw_payload->>wamid", "eq", wamid);
    }

    const { data: row, error: fetchErr } = await query.maybeSingle();

    if (fetchErr || !row) {
      console.warn(
        `[WhatsApp Dispatch Record] Message row not found (id: ${messageId || "N/A"}, wamid: ${wamid || "N/A"})`
      );
      return { success: false, error: fetchErr?.message || "Message row not found" };
    }

    const existingPayload = (row.raw_payload as Record<string, unknown>) || {};
    const updatedPayload = {
      ...existingPayload,
      ...(wamid ? { wamid } : {}),
      delivery_status: deliveryStatus,
      delivery_status_updated_at: new Date().toISOString(),
      ...(deliveryError ? { delivery_error: deliveryError } : {}),
    };

    const { error: updateErr } = await supabase
      .from("messages")
      .update({ raw_payload: updatedPayload })
      .eq("id", row.id);

    if (updateErr) {
      console.warn(`[WhatsApp Dispatch Record] Failed to update message ${row.id}:`, updateErr.message);
      return { success: false, error: updateErr.message };
    }

    console.log(
      `[WhatsApp Dispatch Record] OUTBOUND RECORDED | MsgID: ${row.id} | wamid: ${wamid || "N/A"} | Status: ${deliveryStatus.toUpperCase()}`
    );
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[WhatsApp Dispatch Record Exception]", msg);
    return { success: false, error: msg };
  }
}

/**
 * Updates a message's delivery status by matching Meta wamid, enforcing monotonic progression
 * so out-of-order webhook deliveries never downgrade 'read' receipts.
 */
export async function updateMessageDeliveryStatusByWamid(
  statusUpdate: ParsedStatusUpdate
): Promise<DeliveryStatusUpdateResult> {
  const wamid = statusUpdate.statusId;
  const newStatus = statusUpdate.status;

  if (!wamid) {
    return {
      statusId: "",
      updated: false,
      reason: "Missing statusId (wamid)",
    };
  }

  const supabase = createAdminClient();

  try {
    // 1. Locate message by wamid inside raw_payload
    const { data: row, error: fetchErr } = await supabase
      .from("messages")
      .select("id, raw_payload")
      .filter("raw_payload->>wamid", "eq", wamid)
      .maybeSingle();

    if (fetchErr) {
      console.warn(`[WhatsApp Delivery Status] DB error looking up wamid '${wamid}':`, fetchErr.message);
      return {
        statusId: wamid,
        updated: false,
        reason: `DB query error: ${fetchErr.message}`,
      };
    }

    if (!row) {
      console.warn(`[WhatsApp Delivery Status] No matching message found for wamid '${wamid}'`);
      return {
        statusId: wamid,
        updated: false,
        reason: `Message with wamid not found`,
      };
    }

    const existingPayload = (row.raw_payload as Record<string, unknown>) || {};
    const currentStatus = (existingPayload.delivery_status as string) || null;

    // 2. Enforce monotonic status progression
    if (!isStatusProgressionValid(currentStatus, newStatus)) {
      console.log(
        `[WhatsApp Delivery Status] Ignored out-of-order transition: '${currentStatus || "none"}' -> '${newStatus}' for wamid '${wamid}'`
      );
      return {
        statusId: wamid,
        messageId: row.id,
        updated: false,
        previousStatus: currentStatus,
        newStatus,
        reason: `Ignored out-of-order transition: '${currentStatus || "none"}' -> '${newStatus}'`,
      };
    }

    // 3. Persist updated status
    const statusTimestamp = statusUpdate.timestamp
      ? new Date(parseInt(statusUpdate.timestamp) * 1000).toISOString()
      : new Date().toISOString();

    const updatedPayload = {
      ...existingPayload,
      delivery_status: newStatus,
      delivery_status_updated_at: statusTimestamp,
      ...(statusUpdate.pricingCategory ? { pricing_category: statusUpdate.pricingCategory } : {}),
      ...(statusUpdate.conversationId ? { conversation_id: statusUpdate.conversationId } : {}),
      ...(statusUpdate.errors ? { delivery_errors: statusUpdate.errors } : {}),
    };

    const { error: updateErr } = await supabase
      .from("messages")
      .update({ raw_payload: updatedPayload })
      .eq("id", row.id);

    if (updateErr) {
      console.warn(`[WhatsApp Delivery Status] DB update error for ${row.id}:`, updateErr.message);
      return {
        statusId: wamid,
        messageId: row.id,
        updated: false,
        reason: updateErr.message,
      };
    }

    console.log(
      `[WhatsApp Delivery Status] STATUS PROGRESSION APPLIED | Msg: ${row.id} | wamid: ${wamid} | ${
        currentStatus || "initial"
      } -> ${newStatus.toUpperCase()}`
    );

    return {
      statusId: wamid,
      messageId: row.id,
      updated: true,
      previousStatus: currentStatus,
      newStatus,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`[WhatsApp Delivery Status Exception] wamid '${wamid}':`, errorMsg);
    return {
      statusId: wamid,
      updated: false,
      reason: errorMsg,
    };
  }
}

/**
 * Asynchronously processes batch of delivery status updates from Meta Cloud API
 */
export async function processDeliveryStatusUpdates(
  statuses: ParsedStatusUpdate[]
): Promise<DeliveryStatusUpdateResult[]> {
  const results: DeliveryStatusUpdateResult[] = [];
  for (const status of statuses) {
    try {
      const res = await updateMessageDeliveryStatusByWamid(status);
      results.push(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        statusId: status.statusId,
        updated: false,
        reason: msg,
      });
    }
  }
  return results;
}

export interface InboundMessageProcessResult {
  inquiryResult: BuyerInquiryResult;
  dispatchResult: SendWhatsAppMessageResult;
}

/**
 * Processes a single inbound buyer message through the PropClose AI Hybrid RAG Engine
 * and dispatches the consultative SDR response back via Meta Cloud API.
 */
export async function handleSingleInboundMessage(
  msg: ParsedInboundMessage,
  fallbackPhoneNumberId?: string
): Promise<InboundMessageProcessResult | null> {
  const text = msg.text?.trim();
  if (!text) {
    console.log(`[WhatsApp Webhook] Inbound message ${msg.messageId} from ${msg.from} contains no text, skipping.`);
    return null;
  }

  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const envAccessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";

  // 1. Initial resolution: check if incoming phoneNumberId is a mock/placeholder
  const rawPhoneNumberId = msg.phoneNumberId || fallbackPhoneNumberId || "";
  let targetPhoneNumberId = isPlaceholderPhoneNumberId(rawPhoneNumberId)
    ? envPhoneId
    : rawPhoneNumberId;

  // 2. Resolve active broker from brokers table by whatsapp_phone_number_id, or fallback to default
  const supabase = createAdminClient();
  let activeBrokerId = DEFAULT_DEMO_BROKER_ID;
  let brokerAccessToken: string | undefined = undefined;
  let brokerLookupSucceeded = false;

  if (targetPhoneNumberId && !isPlaceholderPhoneNumberId(targetPhoneNumberId)) {
    try {
      const { data: broker } = await supabase
        .from("brokers")
        .select("id, whatsapp_phone_number_id, whatsapp_access_token")
        .eq("whatsapp_phone_number_id", targetPhoneNumberId)
        .maybeSingle();

      if (broker?.id) {
        activeBrokerId = broker.id;
        brokerLookupSucceeded = true;
        if (broker.whatsapp_access_token) {
          brokerAccessToken = broker.whatsapp_access_token;
        }
      }
    } catch (brokerErr: unknown) {
      console.warn("[WhatsApp Webhook] Error resolving broker, using demo fallback:", brokerErr);
    }
  }

  // If database broker lookup failed or target was a mock/placeholder, fall back directly to server env credentials
  if (!brokerLookupSucceeded) {
    targetPhoneNumberId = envPhoneId || targetPhoneNumberId;
    brokerAccessToken = envAccessToken || brokerAccessToken;
  }

  console.log(
    `[WhatsApp Webhook Bridge] Processing inquiry from ${msg.from} | Target PhoneID: ${targetPhoneNumberId} | Broker: ${activeBrokerId}...`
  );

  // 3. Execute consultative Hybrid RAG SDR Engine Bridge:
  // - Upserts/fetches lead in Supabase `leads`
  // - Performs deterministic inventory grounding & vector brochure search
  // - Detects calendar slot intent & persists site visits
  // - Generates human-like WhatsApp consultative reply
  // - Scores lead & evaluates status transitions
  // - Persists both inbound user message & outbound AI SDR reply to `messages` (syncs with /dashboard/inbox)
  const inquiryResult = await answerBuyerInquiry({
    message: text,
    leadPhone: msg.from,
    brokerId: activeBrokerId,
    contactName: msg.contactName,
    phoneNumberId: targetPhoneNumberId,
    source: "WHATSAPP",
    inboundMessageId: msg.messageId,
  });

  // 4. Dispatch the generated AI SDR reply back to the buyer's real WhatsApp number via Meta Cloud API
  const dispatchResult = await sendWhatsAppTextMessage({
    to: msg.from,
    text: inquiryResult.reply,
    phoneNumberId: targetPhoneNumberId,
    accessToken: brokerAccessToken,
  });

  if (dispatchResult.success) {
    console.log(
      `[WhatsApp Webhook Bridge] AI SDR reply successfully dispatched to ${dispatchResult.to} via PhoneID ${dispatchResult.phoneNumberId} (Meta ID: ${dispatchResult.messageId || "N/A"})`
    );

    // Persist Meta wamid & delivery_status: 'sent' on messages record
    if (inquiryResult.outboundMessageId) {
      await recordOutboundMessageDispatch({
        messageId: inquiryResult.outboundMessageId,
        wamid: dispatchResult.messageId || null,
        deliveryStatus: "sent",
      });
    }
  } else {
    console.warn(
      `[WhatsApp Webhook Bridge] Meta Cloud API dispatch failed to ${dispatchResult.to} via PhoneID ${dispatchResult.phoneNumberId}:`,
      dispatchResult.error
    );

    // Record delivery failure if message was inserted
    if (inquiryResult.outboundMessageId) {
      await recordOutboundMessageDispatch({
        messageId: inquiryResult.outboundMessageId,
        deliveryStatus: "failed",
        deliveryError:
          typeof dispatchResult.error === "object"
            ? JSON.stringify(dispatchResult.error)
            : String(dispatchResult.error || "Meta dispatch failure"),
      });
    }
  }

  return {
    inquiryResult,
    dispatchResult,
  };
}

/**
 * Asynchronously processes batch of inbound messages from Meta Cloud API
 */
export async function processInboundWhatsAppMessages(
  messages: ParsedInboundMessage[],
  batchPhoneNumberId?: string
): Promise<InboundMessageProcessResult[]> {
  const results: InboundMessageProcessResult[] = [];

  for (const msg of messages) {
    try {
      const processed = await handleSingleInboundMessage(msg, batchPhoneNumberId);
      if (processed) {
        results.push(processed);
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`[WhatsApp Webhook Bridge] Error processing message ${msg.messageId} from ${msg.from}:`, errorMsg);
    }
  }

  return results;
}
