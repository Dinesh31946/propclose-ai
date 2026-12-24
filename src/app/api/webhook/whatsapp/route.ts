import { NextResponse, after } from "next/server";
import { verifyMetaWebhookHandshake, parseMetaWebhookPayload } from "@/lib/whatsapp";
import {
  processInboundWhatsAppMessages,
  processDeliveryStatusUpdates,
  isPlaceholderPhoneNumberId,
} from "@/lib/whatsapp-cloud-api";
import type { MetaWebhookPayload } from "@/types/whatsapp";

/**
 * GET /api/webhook/whatsapp
 * Meta WhatsApp Cloud API Verification Handshake.
 *
 * Meta calls this endpoint when configuring or validating the webhook URL in the Developer App Dashboard.
 * Query Parameters:
 * - hub.mode: Expected to be 'subscribe'
 * - hub.verify_token: Must match process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
 * - hub.challenge: Challenge token that must be returned raw as text/plain with HTTP 200
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const verification = verifyMetaWebhookHandshake(searchParams);

    if (verification.isValid && verification.challenge) {
      console.log("[WhatsApp Webhook] Handshake verified successfully.");
      return new Response(verification.challenge, {
        status: 200,
        headers: {
          "Content-Type": "text/plain",
        },
      });
    }

    console.warn(`[WhatsApp Webhook] Handshake verification rejected: ${verification.reason}`);
    return new Response(verification.reason || "Forbidden", {
      status: 403,
      headers: {
        "Content-Type": "text/plain",
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Handshake verification error";
    console.error("[WhatsApp Webhook GET] Unexpected error:", message);
    return new Response("Internal Server Error", {
      status: 500,
      headers: {
        "Content-Type": "text/plain",
      },
    });
  }
}

/**
 * POST /api/webhook/whatsapp
 * Meta WhatsApp Cloud API Inbound Event Ingestion.
 *
 * Ingests incoming buyer messages, interactive selections, and delivery status receipts.
 * Strict SLA: Always returns HTTP 200 {"status": "EVENT_RECEIVED"} immediately to satisfy Meta's
 * low-latency webhook timeout SLA while delegating RAG processing asynchronously.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);

    if (!rawBody || typeof rawBody !== "object") {
      console.warn("[WhatsApp Webhook POST] Invalid or empty JSON payload received.");
      return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
    }

    const payload = rawBody as MetaWebhookPayload;

    // Verify it is a WhatsApp Business Account notification
    if (payload.object !== "whatsapp_business_account" && !Array.isArray(payload.entry)) {
      console.log(`[WhatsApp Webhook POST] Received non-WABA event (${payload.object}). Handled cleanly.`);
      return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
    }

    // Safely extract all messages and status updates
    const parsedBatch = parseMetaWebhookPayload(payload);

    // 1. Ingest Inbound Buyer Messages
    if (parsedBatch.messages.length > 0) {
      const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";

      // Verify metadata.phone_number_id: If missing or equal to '123456123' / placeholder, substitute with WHATSAPP_PHONE_NUMBER_ID
      const resolvedBatchPhoneId = isPlaceholderPhoneNumberId(parsedBatch.phoneNumberId)
        ? envPhoneId
        : (parsedBatch.phoneNumberId || envPhoneId);

      const resolvedMessages = parsedBatch.messages.map((msg) => ({
        ...msg,
        phoneNumberId: isPlaceholderPhoneNumberId(msg.phoneNumberId)
          ? resolvedBatchPhoneId
          : msg.phoneNumberId,
      }));

      for (const msg of resolvedMessages) {
        console.log(
          `[WhatsApp Inbound Message] MsgID: ${msg.messageId} | From: ${msg.from}${
            msg.contactName ? ` (${msg.contactName})` : ""
          } | PhoneID: ${msg.phoneNumberId} | Text: "${msg.text}"`
        );
      }

      // Execute Sub-task 8.2 Outbound Meta Dispatcher & Hybrid RAG Engine Bridge asynchronously
      const worker = async () => {
        try {
          const results = await processInboundWhatsAppMessages(
            resolvedMessages,
            resolvedBatchPhoneId
          );

          for (const item of results) {
            const senderPhone = item.dispatchResult.to || item.inquiryResult.lead?.phone_number || "Unknown";
            const outboundPhoneId = item.dispatchResult.phoneNumberId || resolvedBatchPhoneId;
            const replyPreview = item.inquiryResult.reply.replace(/\s+/g, " ").trim().slice(0, 120);
            const statusSummary = item.dispatchResult.success
              ? `SUCCESS (Meta MsgID: ${item.dispatchResult.messageId || "N/A"})`
              : `FAILED (${typeof item.dispatchResult.error === "object" ? JSON.stringify(item.dispatchResult.error) : item.dispatchResult.error})`;

            console.log(
              `[WhatsApp Webhook Pipeline Result]\n` +
              `  ├─ Inbound Sender Phone: ${senderPhone}\n` +
              `  ├─ Resolved Outbound PhoneID: ${outboundPhoneId}\n` +
              `  ├─ RAG Response Preview: "${replyPreview}..."\n` +
              `  └─ Meta Dispatch Status: ${statusSummary}`
            );
          }
        } catch (workerErr: unknown) {
          console.error("[WhatsApp Webhook Background Worker Exception]", workerErr);
        }
      };

      if (typeof after === "function") {
        try {
          after(worker);
        } catch {
          worker();
        }
      } else {
        worker();
      }
    }

    // 2. Ingest Delivery Status Receipts (sent, delivered, read, failed)
    if (parsedBatch.statuses.length > 0) {
      for (const status of parsedBatch.statuses) {
        console.log(
          `[WhatsApp Status Receipt] MsgID: ${status.statusId} | Status: ${status.status.toUpperCase()} | Recipient: ${
            status.recipientId
          }${status.pricingCategory ? ` | Category: ${status.pricingCategory}` : ""}`
        );
      }

      // Execute Sub-task 8.3 Monotonic Status Progression persistence asynchronously
      const statusWorker = async () => {
        try {
          const statusResults = await processDeliveryStatusUpdates(parsedBatch.statuses);
          for (const res of statusResults) {
            console.log(
              `[WhatsApp Status Progression Result] MsgID: ${res.statusId} | Updated: ${res.updated}${
                res.reason ? ` (${res.reason})` : ""
              }${res.previousStatus ? ` | Prev: ${res.previousStatus}` : ""}${
                res.newStatus ? ` -> ${res.newStatus}` : ""
              }`
            );
          }
        } catch (statusErr: unknown) {
          console.error("[WhatsApp Status Worker Exception]", statusErr);
        }
      };

      if (typeof after === "function") {
        try {
          after(statusWorker);
        } catch {
          statusWorker();
        }
      } else {
        statusWorker();
      }
    }

    if (parsedBatch.messages.length === 0 && parsedBatch.statuses.length === 0) {
      console.log("[WhatsApp Webhook POST] Webhook ping received with zero message/status changes.");
    }

    return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Inbound webhook processing error";
    console.error("[WhatsApp Webhook POST] Ingestion error:", message);
    // Always satisfy Meta's strict delivery SLA
    return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
  }
}
