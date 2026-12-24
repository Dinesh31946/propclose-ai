import type {
  MetaWebhookPayload,
  MetaMessage,
  MetaStatus,
  ParsedInboundMessage,
  ParsedStatusUpdate,
  ParsedWebhookBatch,
  WebhookVerificationResult,
} from "@/types/whatsapp";

/**
 * Verifies the incoming Meta WhatsApp Webhook handshake (GET request).
 * Meta sends `hub.mode`, `hub.verify_token`, and `hub.challenge`.
 */
export function verifyMetaWebhookHandshake(
  searchParams: URLSearchParams | { get: (key: string) => string | null } | Record<string, string | null>,
  customExpectedToken?: string
): WebhookVerificationResult {
  const getParam = (key: string): string | null => {
    if ("get" in searchParams && typeof searchParams.get === "function") {
      return searchParams.get(key);
    }
    const record = searchParams as Record<string, string | null>;
    return record[key] ?? null;
  };

  const mode = getParam("hub.mode");
  const token = getParam("hub.verify_token");
  const challenge = getParam("hub.challenge");

  const expectedToken = customExpectedToken || process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

  if (!expectedToken) {
    return {
      isValid: false,
      reason: "Server configuration missing WHATSAPP_WEBHOOK_VERIFY_TOKEN",
      statusCode: 403,
    };
  }

  if (mode !== "subscribe") {
    return {
      isValid: false,
      reason: `Invalid hub.mode: expected 'subscribe', received '${mode || "undefined"}'`,
      statusCode: 403,
    };
  }

  if (!token) {
    return {
      isValid: false,
      reason: "Missing hub.verify_token parameter",
      statusCode: 403,
    };
  }

  if (token !== expectedToken) {
    return {
      isValid: false,
      reason: "Verification token mismatch",
      statusCode: 403,
    };
  }

  if (!challenge || !challenge.trim()) {
    return {
      isValid: false,
      reason: "Missing or empty hub.challenge parameter",
      statusCode: 403,
    };
  }

  return {
    isValid: true,
    challenge: challenge.trim(),
    statusCode: 200,
  };
}

/**
 * Extracts normalized textual body from diverse Meta message formats:
 * - standard text messages (`text.body`)
 * - interactive quick reply button taps (`interactive.button_reply.title`)
 * - interactive list option selections (`interactive.list_reply.title`)
 * - template action button clicks (`button.text`)
 * - location attachments (`location.name` or `location.address`)
 */
export function extractMessageText(message: MetaMessage): string {
  if (message.text?.body && typeof message.text.body === "string") {
    return message.text.body.trim();
  }

  if (message.interactive?.button_reply?.title) {
    return message.interactive.button_reply.title.trim();
  }

  if (message.interactive?.list_reply?.title) {
    return message.interactive.list_reply.title.trim();
  }

  if (message.button?.text) {
    return message.button.text.trim();
  }

  if (message.type === "location" && message.location) {
    const loc = message.location;
    return loc.name || loc.address || `Location: (${loc.latitude}, ${loc.longitude})`;
  }

  if (message.image?.caption) {
    return message.image.caption.trim();
  }

  if (message.document?.caption) {
    return message.document.caption.trim();
  }

  return "";
}

/**
 * Safely parses the nested Meta Cloud API Webhook payload into a consolidated batch
 * containing extracted inbound messages and delivery status updates.
 */
export function parseMetaWebhookPayload(payload: unknown): ParsedWebhookBatch {
  const result: ParsedWebhookBatch = {
    messages: [],
    statuses: [],
    totalEventsCount: 0,
  };

  if (!payload || typeof payload !== "object") {
    return result;
  }

  const raw = payload as MetaWebhookPayload;
  if (!Array.isArray(raw.entry)) {
    return result;
  }

  for (const entry of raw.entry) {
    if (!entry || typeof entry !== "object") continue;
    const wabaId = entry.id;
    if (wabaId && !result.wabaId) {
      result.wabaId = wabaId;
    }

    if (!Array.isArray(entry.changes)) continue;

    for (const change of entry.changes) {
      if (!change || typeof change !== "object") continue;
      const val = change.value;
      if (!val || typeof val !== "object") continue;

      const phoneNumberId = val.metadata?.phone_number_id;
      const displayPhoneNumber = val.metadata?.display_phone_number;

      if (phoneNumberId && !result.phoneNumberId) {
        result.phoneNumberId = phoneNumberId;
      }
      if (displayPhoneNumber && !result.displayPhoneNumber) {
        result.displayPhoneNumber = displayPhoneNumber;
      }

      // Map contacts by wa_id to enrich message sender name
      const contactNameMap = new Map<string, string>();
      if (Array.isArray(val.contacts)) {
        for (const contact of val.contacts) {
          if (contact?.wa_id && contact.profile?.name) {
            contactNameMap.set(contact.wa_id, contact.profile.name);
          }
        }
      }

      // Extract Inbound Messages
      if (Array.isArray(val.messages)) {
        for (const msg of val.messages) {
          if (!msg || !msg.from || !msg.id) continue;

          const senderPhone = String(msg.from).trim();
          const textBody = extractMessageText(msg);
          const contactName = contactNameMap.get(senderPhone);

          const parsedMsg: ParsedInboundMessage = {
            messageId: msg.id,
            from: senderPhone,
            text: textBody,
            timestamp: msg.timestamp || String(Math.floor(Date.now() / 1000)),
            type: msg.type || "text",
            phoneNumberId: phoneNumberId || "",
            displayPhoneNumber: displayPhoneNumber || undefined,
            contactName: contactName || undefined,
            wabaId: wabaId || undefined,
            rawMessage: msg,
          };

          result.messages.push(parsedMsg);
          result.totalEventsCount++;
        }
      }

      // Extract Outbound Status Updates (sent, delivered, read, failed)
      if (Array.isArray(val.statuses)) {
        for (const status of val.statuses) {
          if (!status || !status.id || !status.status) continue;

          const parsedStatus: ParsedStatusUpdate = {
            statusId: status.id,
            status: status.status,
            recipientId: status.recipient_id || "",
            timestamp: status.timestamp || String(Math.floor(Date.now() / 1000)),
            phoneNumberId: phoneNumberId || "",
            conversationId: status.conversation?.id,
            pricingCategory: status.pricing?.category,
            errors: status.errors,
            rawStatus: status,
          };

          result.statuses.push(parsedStatus);
          result.totalEventsCount++;
        }
      }
    }
  }

  return result;
}

export {
  sendWhatsAppTextMessage,
  sendWhatsAppMessage,
  buildWhatsAppTextMessagePayload,
  cleanWhatsAppPhoneNumber,
  resolveWhatsAppCredentials,
  META_GRAPH_API_VERSION,
  META_GRAPH_API_BASE_URL,
} from "./whatsapp-cloud-api";

