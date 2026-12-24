import { NextResponse } from "next/server";
import {
  META_GRAPH_API_BASE_URL,
  META_GRAPH_API_VERSION,
  isPlaceholderPhoneNumberId,
  resolveWhatsAppCredentials,
  maskToken,
} from "@/lib/whatsapp-cloud-api";
import type { WhatsAppHealthResponse, WhatsAppConnectionStatus } from "@/types/whatsapp";

/**
 * GET /api/whatsapp/health
 * Meta WhatsApp Cloud API Health Check & Configuration Endpoint.
 *
 * Query Parameters:
 * - live: boolean ("true" | "false") - When true, triggers a lightweight Meta Graph API v21.0
 *   phone number metadata check (fields=display_phone_number,verified_name,quality_rating)
 *   to verify token validity and expiration.
 */
export async function GET(request: Request) {
  try {
    let isLive = false;
    try {
      if (request?.url) {
        const { searchParams } = new URL(request.url);
        isLive = searchParams.get("live") === "true";
      }
    } catch {
      isLive = false;
    }

    const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
    const envAccessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
    const verifyToken =
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() ||
      process.env.WHATSAPP_VERIFY_TOKEN?.trim() ||
      "";
    const businessAccountId =
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || null;

    const credentials = resolveWhatsAppCredentials();
    const isPhonePlaceholder = isPlaceholderPhoneNumberId(credentials.phoneNumberId);
    const isConfigured = Boolean(
      credentials.isConfigured &&
      !isPhonePlaceholder &&
      credentials.accessToken
    );

    let status: WhatsAppConnectionStatus = isConfigured ? "connected" : "not_configured";
    let displayPhoneNumber: string | null = null;
    let verifiedName: string | null = null;
    let qualityRating: string | null = null;
    let liveCheckError: string | null = null;

    if (!isConfigured) {
      status = "not_configured";
      liveCheckError = isPhonePlaceholder
        ? "WHATSAPP_PHONE_NUMBER_ID is set to a placeholder/mock value (e.g. 123456123)."
        : "Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN environment variables.";
    } else if (isLive) {
      // Execute lightweight Meta Graph API v21.0 check
      const endpoint = `${META_GRAPH_API_BASE_URL}/${META_GRAPH_API_VERSION}/${credentials.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`;

      try {
        const response = await fetch(endpoint, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(6000), // 6s timeout
        });

        const rawData = await response.json().catch(() => null);

        if (response.ok && rawData) {
          status = "connected";
          displayPhoneNumber = rawData.display_phone_number || null;
          verifiedName = rawData.verified_name || null;
          qualityRating = rawData.quality_rating || "GREEN";
        } else {
          status = "token_expired_or_error";
          const metaError = rawData?.error;
          const errorCode = metaError?.code ? ` [Code ${metaError.code}]` : "";
          const errorSubcode = metaError?.error_subcode ? ` [Subcode ${metaError.error_subcode}]` : "";
          const errorMsg = metaError?.message || `Meta Graph API returned HTTP ${response.status}`;
          liveCheckError = `${errorMsg}${errorCode}${errorSubcode}`;
        }
      } catch (networkErr: unknown) {
        status = "token_expired_or_error";
        liveCheckError =
          networkErr instanceof Error
            ? `Network error or timeout reaching Meta Graph API: ${networkErr.message}`
            : "Network error reaching Meta Graph API";
      }
    }

    const payload: WhatsAppHealthResponse = {
      status,
      configured: isConfigured,
      phoneNumberId: isConfigured ? credentials.phoneNumberId : envPhoneId || null,
      businessAccountId,
      displayPhoneNumber,
      verifiedName,
      qualityRating,
      webhookUrl: "/api/webhook/whatsapp",
      webhookVerifyTokenConfigured: Boolean(verifyToken),
      maskedAccessToken: maskToken(credentials.accessToken || envAccessToken),
      liveCheckPerformed: isLive,
      liveCheckError,
      details: {
        metaApiVersion: META_GRAPH_API_VERSION,
        checkedAt: new Date().toISOString(),
      },
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Health check inspection failed";
    console.error("[WhatsApp Health GET] Unexpected error:", message);

    const fallback: WhatsAppHealthResponse = {
      status: "token_expired_or_error",
      configured: false,
      phoneNumberId: null,
      businessAccountId: null,
      webhookUrl: "/api/webhook/whatsapp",
      webhookVerifyTokenConfigured: false,
      maskedAccessToken: null,
      liveCheckPerformed: false,
      liveCheckError: message,
      details: {
        metaApiVersion: META_GRAPH_API_VERSION,
        checkedAt: new Date().toISOString(),
      },
    };

    return NextResponse.json(fallback, { status: 500 });
  }
}
