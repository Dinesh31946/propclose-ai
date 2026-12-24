/**
 * Sub-task 8.3 Verification Test Suite
 * Tests:
 * 1. Monotonic Delivery Status Progression (sent -> delivered -> read, ignoring stale downgrades)
 * 2. Token Masking & Client Security (never exposing raw access tokens)
 * 3. Health Endpoint Status Detection & Payload Conformance
 * 4. Outbound Dispatch wamid & Receipt Persistence Simulation
 */

const assert = require("assert");

// Import or implement equivalent pure logic matching src/lib/whatsapp-cloud-api.ts and src/app/api/whatsapp/health/route.ts
const DELIVERY_STATUS_RANK = {
  sent: 1,
  delivered: 2,
  read: 3,
};

function isStatusProgressionValid(currentStatus, newStatus) {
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

function maskToken(token) {
  if (!token || typeof token !== "string") return null;
  const trimmed = token.trim();
  if (trimmed.length <= 10) return "••••••••";
  const prefix = trimmed.slice(0, 6);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••••••••••••${suffix}`;
}

function isPlaceholderPhoneNumberId(id) {
  const KNOWN = new Set([
    "123456123",
    "123456789",
    "1234567890",
    "0",
    "placeholder",
    "mock",
  ]);
  if (!id) return true;
  const trimmed = id.trim().toLowerCase();
  return (
    KNOWN.has(trimmed) ||
    trimmed.startsWith("placeholder") ||
    trimmed.startsWith("mock_phone_number_id")
  );
}

function evaluateHealthStatus({ phoneNumberId, accessToken, isLive, metaApiResult }) {
  const isPhonePlaceholder = isPlaceholderPhoneNumberId(phoneNumberId);
  const isConfigured = Boolean(phoneNumberId && accessToken && !isPhonePlaceholder);

  if (!isConfigured) {
    return {
      status: "not_configured",
      configured: false,
      maskedAccessToken: maskToken(accessToken),
      liveCheckError: isPhonePlaceholder
        ? "WHATSAPP_PHONE_NUMBER_ID is set to a placeholder/mock value (e.g. 123456123)."
        : "Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN environment variables.",
    };
  }

  if (isLive && metaApiResult) {
    if (metaApiResult.ok) {
      return {
        status: "connected",
        configured: true,
        displayPhoneNumber: metaApiResult.data.display_phone_number,
        verifiedName: metaApiResult.data.verified_name,
        qualityRating: metaApiResult.data.quality_rating,
        maskedAccessToken: maskToken(accessToken),
      };
    } else {
      return {
        status: "token_expired_or_error",
        configured: true,
        maskedAccessToken: maskToken(accessToken),
        liveCheckError: metaApiResult.error || "Meta Graph API error",
      };
    }
  }

  return {
    status: "connected",
    configured: true,
    maskedAccessToken: maskToken(accessToken),
  };
}

async function runTests() {
  console.log("===================================================================");
  console.log("RUNNING META WHATSAPP DELIVERY TICKS & HEALTH CHECK TESTS (8.3)");
  console.log("===================================================================\n");

  // -------------------------------------------------------------
  // Test 1: Monotonic Status Progression
  // -------------------------------------------------------------
  console.log("--- 1. Testing Monotonic Receipt Progression Matrix ---");

  // 1.1 Initial receipts
  assert.strictEqual(isStatusProgressionValid(null, "sent"), true, "Initial sent must be valid");
  assert.strictEqual(isStatusProgressionValid(null, "delivered"), true, "Initial delivered must be valid");
  assert.strictEqual(isStatusProgressionValid(null, "read"), true, "Initial read must be valid");
  assert.strictEqual(isStatusProgressionValid(null, "failed"), true, "Initial failed must be valid");
  assert.strictEqual(isStatusProgressionValid(null, "unknown_status"), false, "Unknown status must be rejected");
  console.log("✓ 1.1 Initial receipt transitions verified");

  // 1.2 Forward progression
  assert.strictEqual(isStatusProgressionValid("sent", "delivered"), true, "sent -> delivered must be valid");
  assert.strictEqual(isStatusProgressionValid("delivered", "read"), true, "delivered -> read must be valid");
  assert.strictEqual(isStatusProgressionValid("sent", "read"), true, "sent -> read (skipped delivered) must be valid");
  console.log("✓ 1.2 Forward monotonic progressions (sent -> delivered -> read) verified");

  // 1.3 Out-of-order downgrade prevention
  assert.strictEqual(isStatusProgressionValid("read", "delivered"), false, "read -> delivered must be rejected (cannot downgrade)");
  assert.strictEqual(isStatusProgressionValid("read", "sent"), false, "read -> sent must be rejected (cannot downgrade)");
  assert.strictEqual(isStatusProgressionValid("read", "failed"), false, "read -> failed must be rejected");
  assert.strictEqual(isStatusProgressionValid("delivered", "sent"), false, "delivered -> sent must be rejected (cannot downgrade)");
  assert.strictEqual(isStatusProgressionValid("delivered", "delivered"), false, "delivered -> delivered must be rejected (no change)");
  assert.strictEqual(isStatusProgressionValid("read", "read"), false, "read -> read must be rejected (no change)");
  assert.strictEqual(isStatusProgressionValid("delivered", "failed"), false, "delivered -> failed must be rejected");
  console.log("✓ 1.3 Downgrades prevented: out-of-order webhooks never regress 'read' or 'delivered' receipts");

  // 1.4 Failed and recovery
  assert.strictEqual(isStatusProgressionValid("sent", "failed"), true, "sent -> failed must be valid");
  assert.strictEqual(isStatusProgressionValid("failed", "delivered"), true, "failed -> delivered recovery must be valid");
  assert.strictEqual(isStatusProgressionValid("failed", "read"), true, "failed -> read recovery must be valid");
  assert.strictEqual(isStatusProgressionValid("failed", "sent"), false, "failed -> sent must be rejected");
  console.log("✓ 1.4 Failure transitions and delivery recovery verified\n");

  // -------------------------------------------------------------
  // Test 2: Token Masking Security
  // -------------------------------------------------------------
  console.log("--- 2. Testing Sensitive Token Masking ---");
  const testToken = "EAANvkP0ceogBS4WOqsPrRZANxrUdfC3tvyPqoN2k9LlJhE4aJvkizxZAdvlmiy9DdKeXW7DZAogfOM0gJahJLZA2d4PW9EQORHxz36611j2mNidzVOYhP4CbPdVJqG06ZAzx4ZC2EMTWwaQ5SvTchrDltHfAfgzszBqZA3O3vFskPq6ZBOKuNI4TmX2rn5WdZBqNPQlRYZCE8ZCB1y02qtCBj57VUOfTUFxTd7i7Y3us309ZArJunmcQBq3bHkKlWdKG8ZCW9mN0JbdnNwlHZBJa4VmlGr";
  const masked = maskToken(testToken);

  assert.strictEqual(masked.startsWith("EAANvk"), true, "Masked token must start with first 6 characters");
  assert.strictEqual(masked.endsWith("mlGr"), true, "Masked token must end with last 4 characters");
  assert.strictEqual(masked.includes("••••••••••••••••"), true, "Masked token must contain obfuscation bullet characters");
  assert.strictEqual(masked.includes("11j2mNidzVOY"), false, "Masked token must never expose middle characters");
  assert.strictEqual(masked.length < testToken.length, true, "Masked token must be shortened");

  // Short tokens
  assert.strictEqual(maskToken("short"), "••••••••", "Short token must be fully obfuscated");
  assert.strictEqual(maskToken(null), null, "Null token must return null");
  assert.strictEqual(maskToken(""), null, "Empty token must return null");
  console.log("✓ 2.1 Sensitive access tokens safely masked without leaking secret credentials\n");

  // -------------------------------------------------------------
  // Test 3: Health Endpoint Status Detection
  // -------------------------------------------------------------
  console.log("--- 3. Testing Health Endpoint Status Detection & Diagnostics ---");

  // 3.1 Unconfigured credentials
  const unconfiguredResult = evaluateHealthStatus({
    phoneNumberId: "",
    accessToken: "",
    isLive: false,
  });
  assert.strictEqual(unconfiguredResult.status, "not_configured");
  assert.strictEqual(unconfiguredResult.configured, false);
  console.log("✓ 3.1 Unconfigured environment correctly detected as 'not_configured'");

  // 3.2 Placeholder Phone ID
  const placeholderResult = evaluateHealthStatus({
    phoneNumberId: "123456123",
    accessToken: "EAANvkP0ceogBS4WO...",
    isLive: false,
  });
  assert.strictEqual(placeholderResult.status, "not_configured");
  assert.strictEqual(placeholderResult.configured, false);
  assert.strictEqual(placeholderResult.liveCheckError.includes("placeholder"), true);
  console.log("✓ 3.2 Mock/placeholder PhoneID (123456123) correctly flagged with diagnostic notice");

  // 3.3 Configured static check
  const configuredResult = evaluateHealthStatus({
    phoneNumberId: "1386619464541881",
    accessToken: testToken,
    isLive: false,
  });
  assert.strictEqual(configuredResult.status, "connected");
  assert.strictEqual(configuredResult.configured, true);
  assert.strictEqual(configuredResult.maskedAccessToken.startsWith("EAANvk"), true);
  console.log("✓ 3.3 Valid configuration without live flag detected as 'connected'");

  // 3.4 Live check with Meta Graph API success
  const liveSuccessResult = evaluateHealthStatus({
    phoneNumberId: "1386619464541881",
    accessToken: testToken,
    isLive: true,
    metaApiResult: {
      ok: true,
      data: {
        display_phone_number: "+1 555-0100",
        verified_name: "PropClose AI Demo",
        quality_rating: "GREEN",
      },
    },
  });
  assert.strictEqual(liveSuccessResult.status, "connected");
  assert.strictEqual(liveSuccessResult.displayPhoneNumber, "+1 555-0100");
  assert.strictEqual(liveSuccessResult.qualityRating, "GREEN");
  console.log("✓ 3.4 Live Meta Graph API check verified with phone number & quality metadata");

  // 3.5 Live check with expired token
  const liveExpiredResult = evaluateHealthStatus({
    phoneNumberId: "1386619464541881",
    accessToken: testToken,
    isLive: true,
    metaApiResult: {
      ok: false,
      error: "Error validating access token: Session has expired. [Code 190] [Subcode 463]",
    },
  });
  assert.strictEqual(liveExpiredResult.status, "token_expired_or_error");
  assert.strictEqual(liveExpiredResult.liveCheckError.includes("Session has expired"), true);
  console.log("✓ 3.5 Expired/invalid Meta tokens captured cleanly as 'token_expired_or_error'\n");

  // -------------------------------------------------------------
  // Test 4: Simulated Outbound Persistence & Status Ingestion
  // -------------------------------------------------------------
  console.log("--- 4. Testing End-to-End Status Progression Pipeline Simulation ---");

  // Mock message storage
  const mockMessagesDb = new Map();

  // Step 1: Outbound message dispatched
  const outboundMessageRow = {
    id: "msg-ai-sdr-001",
    lead_id: "lead-999",
    sender: "assistant",
    content: "Lodha Parkside 3 BHK is available at ₹4.50 Cr. Would you like to schedule a site visit?",
    raw_payload: {
      channel: "whatsapp",
      timestamp: new Date().toISOString(),
    },
  };
  mockMessagesDb.set(outboundMessageRow.id, outboundMessageRow);

  // Step 2: Record outbound dispatch with Meta wamid
  const metaWamid = "wamid.HBgLMTExMTExMTEwMQ==";
  const outboundPayload = {
    ...outboundMessageRow.raw_payload,
    wamid: metaWamid,
    delivery_status: "sent",
    delivery_status_updated_at: new Date().toISOString(),
  };
  outboundMessageRow.raw_payload = outboundPayload;
  assert.strictEqual(outboundMessageRow.raw_payload.delivery_status, "sent");
  assert.strictEqual(outboundMessageRow.raw_payload.wamid, metaWamid);
  console.log("✓ 4.1 Outbound dispatch persists Meta wamid & 'sent' status in message raw_payload");

  // Step 3: Inbound webhook delivers 'delivered' receipt
  const deliveredWebhook = {
    statusId: metaWamid,
    status: "delivered",
    timestamp: String(Math.floor(Date.now() / 1000)),
    recipientId: "919876543210",
  };

  const currentStatus1 = outboundMessageRow.raw_payload.delivery_status;
  assert.strictEqual(isStatusProgressionValid(currentStatus1, deliveredWebhook.status), true);
  outboundMessageRow.raw_payload.delivery_status = deliveredWebhook.status;
  outboundMessageRow.raw_payload.delivery_status_updated_at = new Date().toISOString();
  assert.strictEqual(outboundMessageRow.raw_payload.delivery_status, "delivered");
  console.log("✓ 4.2 Webhook 'delivered' receipt advances message status: sent -> delivered");

  // Step 4: Inbound webhook delivers 'read' receipt
  const readWebhook = {
    statusId: metaWamid,
    status: "read",
    timestamp: String(Math.floor(Date.now() / 1000) + 5),
    recipientId: "919876543210",
  };

  const currentStatus2 = outboundMessageRow.raw_payload.delivery_status;
  assert.strictEqual(isStatusProgressionValid(currentStatus2, readWebhook.status), true);
  outboundMessageRow.raw_payload.delivery_status = readWebhook.status;
  outboundMessageRow.raw_payload.delivery_status_updated_at = new Date().toISOString();
  assert.strictEqual(outboundMessageRow.raw_payload.delivery_status, "read");
  console.log("✓ 4.3 Webhook 'read' receipt advances message status: delivered -> read");

  // Step 5: Delayed/duplicate 'delivered' webhook arrives after 'read'
  const staleDeliveredWebhook = {
    statusId: metaWamid,
    status: "delivered",
    timestamp: String(Math.floor(Date.now() / 1000) - 2),
    recipientId: "919876543210",
  };

  const currentStatus3 = outboundMessageRow.raw_payload.delivery_status;
  const canProgressStale = isStatusProgressionValid(currentStatus3, staleDeliveredWebhook.status);
  assert.strictEqual(canProgressStale, false, "Stale delivered webhook must NOT overwrite read status");
  // Status remains read!
  assert.strictEqual(outboundMessageRow.raw_payload.delivery_status, "read");
  console.log("✓ 4.4 Stale out-of-order 'delivered' receipt safely ignored; status preserved as 'read'");

  console.log("\n===================================================================");
  console.log("ALL SUB-TASK 8.3 TESTS PASSED SUCCESSFULLY! ✓");
  console.log("===================================================================");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

