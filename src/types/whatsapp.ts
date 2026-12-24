/**
 * WhatsApp Cloud API Webhook & Messaging Type Definitions
 * Based on official Meta Graph API v21.0 Webhook & Messaging Specifications
 * Zero paid dependencies, strict TypeScript typing.
 */

export interface MetaMetadata {
  display_phone_number: string;
  phone_number_id: string;
}

export interface MetaContactProfile {
  name: string;
}

export interface MetaContact {
  profile: MetaContactProfile;
  wa_id: string;
}

export interface MetaTextMessage {
  body: string;
}

export interface MetaInteractiveButtonReply {
  id: string;
  title: string;
}

export interface MetaInteractiveListReply {
  id: string;
  title: string;
  description?: string;
}

export interface MetaInteractiveReply {
  type: "button_reply" | "list_reply";
  button_reply?: MetaInteractiveButtonReply;
  list_reply?: MetaInteractiveListReply;
}

export interface MetaButtonReply {
  text: string;
  payload: string;
}

export interface MetaMediaMessage {
  id: string;
  mime_type?: string;
  sha256?: string;
  caption?: string;
  filename?: string;
}

export interface MetaLocationMessage {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface MetaMessageError {
  code: number;
  title: string;
  message?: string;
  error_data?: {
    details: string;
  };
}

export type MetaMessageType =
  | "text"
  | "interactive"
  | "button"
  | "image"
  | "document"
  | "audio"
  | "video"
  | "location"
  | "contacts"
  | "reaction"
  | "sticker"
  | "unknown";

export interface MetaMessage {
  from: string;
  id: string;
  timestamp: string;
  type: MetaMessageType | string;
  text?: MetaTextMessage;
  interactive?: MetaInteractiveReply;
  button?: MetaButtonReply;
  image?: MetaMediaMessage;
  document?: MetaMediaMessage;
  audio?: MetaMediaMessage;
  video?: MetaMediaMessage;
  location?: MetaLocationMessage;
  errors?: MetaMessageError[];
}

export type MetaDeliveryStatusType = "sent" | "delivered" | "read" | "failed";

export interface MetaConversationOrigin {
  type:
    | "user_initiated"
    | "business_initiated"
    | "referral_conversion"
    | "service"
    | "utility"
    | "marketing"
    | "authentication"
    | string;
}

export interface MetaConversation {
  id: string;
  origin?: MetaConversationOrigin;
  expiration_timestamp?: string;
}

export interface MetaPricing {
  billable: boolean;
  pricing_model: "CBP" | string;
  category: "service" | "marketing" | "utility" | "authentication" | string;
}

export interface MetaStatus {
  id: string;
  status: MetaDeliveryStatusType;
  timestamp: string;
  recipient_id: string;
  conversation?: MetaConversation;
  pricing?: MetaPricing;
  errors?: MetaMessageError[];
}

export interface MetaChangeValue {
  messaging_product: "whatsapp" | string;
  metadata: MetaMetadata;
  contacts?: MetaContact[];
  messages?: MetaMessage[];
  statuses?: MetaStatus[];
  errors?: MetaMessageError[];
}

export interface MetaChange {
  value: MetaChangeValue;
  field: "messages" | string;
}

export interface MetaEntry {
  id: string; // WhatsApp Business Account ID (WABA ID)
  changes: MetaChange[];
}

export interface MetaWebhookPayload {
  object: "whatsapp_business_account" | string;
  entry: MetaEntry[];
}

/**
 * Normalized representation of an inbound WhatsApp buyer message
 * extracted from Meta's nested webhook JSON for application handlers.
 */
export interface ParsedInboundMessage {
  messageId: string;
  from: string;
  text: string;
  timestamp: string;
  type: string;
  phoneNumberId: string;
  displayPhoneNumber?: string;
  contactName?: string;
  wabaId?: string;
  rawMessage: MetaMessage;
}

/**
 * Normalized representation of an outbound delivery receipt status update
 * extracted from Meta's nested webhook JSON.
 */
export interface ParsedStatusUpdate {
  statusId: string;
  status: MetaDeliveryStatusType;
  recipientId: string;
  timestamp: string;
  phoneNumberId: string;
  conversationId?: string;
  pricingCategory?: string;
  errors?: MetaMessageError[];
  rawStatus: MetaStatus;
}

/**
 * Consolidated parsed batch returned by the webhook payload extractor
 */
export interface ParsedWebhookBatch {
  messages: ParsedInboundMessage[];
  statuses: ParsedStatusUpdate[];
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  wabaId?: string;
  totalEventsCount: number;
}

/**
 * Meta Webhook Handshake Verification Result
 */
export interface WebhookVerificationResult {
  isValid: boolean;
  challenge?: string;
  reason?: string;
  statusCode: 200 | 403;
}

/**
 * Outbound Meta WhatsApp Cloud API Text Message Payload (Graph API v21.0)
 */
export interface WhatsAppTextMessagePayload {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  to: string;
  type: "text";
  text: {
    preview_url: boolean;
    body: string;
  };
}

/**
 * Outbound Message Dispatcher Options
 */
export interface SendWhatsAppTextMessageOptions {
  to: string;
  text: string;
  previewUrl?: boolean;
  phoneNumberId?: string;
  accessToken?: string;
}

/**
 * Meta Graph API Successful Dispatch Response
 */
export interface WhatsAppApiSuccessResponse {
  messaging_product: "whatsapp";
  contacts: Array<{
    input: string;
    wa_id: string;
  }>;
  messages: Array<{
    id: string;
    message_status?: string;
  }>;
}

/**
 * Meta Graph API Error Detail Structure
 */
export interface WhatsAppApiErrorDetail {
  message: string;
  type: string;
  code: number;
  error_subcode?: number;
  error_data?: {
    messaging_product?: string;
    details?: string;
  };
  fbtrace_id?: string;
}

/**
 * Meta Graph API Error Response
 */
export interface WhatsAppApiErrorResponse {
  error: WhatsAppApiErrorDetail;
}

/**
 * Normalized Result returned by the Outbound Dispatcher
 */
export interface SendWhatsAppMessageResult {
  success: boolean;
  messageId?: string;
  to: string;
  phoneNumberId: string;
  error?: WhatsAppApiErrorDetail | string;
  statusCode?: number;
  rawResponse?: WhatsAppApiSuccessResponse | WhatsAppApiErrorResponse | unknown;
}

/**
 * WhatsApp Health Check & Configuration API Response
 */
export type WhatsAppConnectionStatus =
  | "connected"
  | "not_configured"
  | "token_expired_or_error";

export interface WhatsAppHealthResponse {
  status: WhatsAppConnectionStatus;
  configured: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  qualityRating?: string | null;
  webhookUrl: string;
  webhookVerifyTokenConfigured: boolean;
  maskedAccessToken: string | null;
  liveCheckPerformed: boolean;
  liveCheckError?: string | null;
  details?: {
    metaApiVersion: string;
    checkedAt: string;
  };
}

/**
 * Result of updating message delivery status
 */
export interface DeliveryStatusUpdateResult {
  statusId: string;
  updated: boolean;
  reason?: string;
  messageId?: string;
  previousStatus?: string | null;
  newStatus?: MetaDeliveryStatusType;
}
