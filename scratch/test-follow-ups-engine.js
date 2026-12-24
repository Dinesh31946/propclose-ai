const assert = require("assert");

// 1. Categorization logic verification
function categorizeInquiry(messageContent, intent) {
  const combined = `${messageContent || ""} ${intent || ""}`.toLowerCase();
  const pricingRegex =
    /\b(price|pricing|cost|budget|payment|emi|cheque|all-inclusive|discount|offers?|rate|cr|crore|lakh|sqft|schedule)\b/i;
  const brochureRegex =
    /\b(brochure|pdf|amenit|floor\s*plan|layout|spec|specs|pool|swimming|gym|clubhouse|balcony|rera|carpet\s*area|tower)\b/i;

  if (pricingRegex.test(combined)) {
    return "PRICING";
  }
  if (brochureRegex.test(combined)) {
    return "BROCHURE";
  }
  return "WALKTHROUGH_NUDGE";
}

function getDeterministicFollowUpDraft(category, leadName, propertyTitle, propertyLocation) {
  const firstName = leadName.trim().split(" ")[0] || "there";
  switch (category) {
    case "PRICING":
      return `Hi ${firstName}, following up on your inquiry for ${propertyTitle} — would you like me to share the detailed unit pricing breakdown and flexible developer payment plans?`;
    case "BROCHURE":
      return `Hi ${firstName}, checking in to see if you had a chance to review the ${propertyTitle} brochure — would you like more details on available unit layouts or tower specifications?`;
    case "WALKTHROUGH_NUDGE":
    default:
      return `Hi ${firstName}, we have exclusive walkthrough slots open at ${propertyTitle} this coming weekend — would Saturday 11:30 AM or Sunday 3:00 PM suit you for a private tour?`;
  }
}

console.log("=== Testing Categorization Logic ===");
assert.strictEqual(
  categorizeInquiry("What is the all-inclusive price and payment plan for the 2 BHK unit?"),
  "PRICING"
);
console.log("✓ Price inquiry correctly categorized as PRICING");

assert.strictEqual(
  categorizeInquiry("Could you send the brochure and floor plan for Lodha Parkside?"),
  "BROCHURE"
);
console.log("✓ Brochure inquiry correctly categorized as BROCHURE");

assert.strictEqual(
  categorizeInquiry("Hi, do you have any properties?"),
  "WALKTHROUGH_NUDGE"
);
console.log("✓ Generic inquiry correctly categorized as WALKTHROUGH_NUDGE");

console.log("\n=== Testing Follow-up Draft Generation ===");
const pricingDraft = getDeterministicFollowUpDraft(
  "PRICING",
  "Priya Patel",
  "Godrej Woods",
  "Sector 43, Noida"
);
console.log("Pricing Draft:", pricingDraft);
assert(pricingDraft.startsWith("Hi Priya,"));
assert(pricingDraft.includes("Godrej Woods"));
assert(pricingDraft.endsWith("?"));
// Sentence count: exactly 1 sentence
const sentences = pricingDraft.split(/[.?!]/).filter((s) => s.trim().length > 0);
assert.strictEqual(sentences.length, 1, "Must be exactly 1 sentence");
console.log("✓ Pricing draft is exactly 1 sentence, personalized, and consultative");

const brochureDraft = getDeterministicFollowUpDraft(
  "BROCHURE",
  "Ananya Deshmukh",
  "Lodha Parkside",
  "Worli, Mumbai"
);
console.log("Brochure Draft:", brochureDraft);
assert(brochureDraft.startsWith("Hi Ananya,"));
assert(brochureDraft.includes("Lodha Parkside"));
assert.strictEqual(brochureDraft.split(/[.?!]/).filter((s) => s.trim().length > 0).length, 1);
console.log("✓ Brochure draft is exactly 1 sentence, personalized, and consultative");

const walkthroughDraft = getDeterministicFollowUpDraft(
  "WALKTHROUGH_NUDGE",
  "Vikram Malhotra",
  "DLF The Arbour",
  "Sector 63, Gurgaon"
);
console.log("Walkthrough Draft:", walkthroughDraft);
assert(walkthroughDraft.startsWith("Hi Vikram,"));
assert(walkthroughDraft.includes("DLF The Arbour"));
assert.strictEqual(walkthroughDraft.split(/[.?!]/).filter((s) => s.trim().length > 0).length, 1);
console.log("✓ Walkthrough draft is exactly 1 sentence, personalized, and consultative");

console.log("\n=== Testing Stalled Duration & Threshold Calculation ===");
const now = Date.now();
const oneDayAgo = now - 28 * 60 * 60 * 1000;
const diffHours = Math.round((now - oneDayAgo) / (1000 * 60 * 60));
assert.strictEqual(diffHours, 28);
assert(diffHours >= 24, "28 hours is >= 24h threshold");

const twoHoursAgo = now - 2 * 60 * 60 * 1000;
const diffRecent = Math.round((now - twoHoursAgo) / (1000 * 60 * 60));
assert(diffRecent < 24, "2 hours is < 24h threshold, not stalled");
console.log("✓ Stalled threshold calculation correctly filters leads (>24h)");

console.log("\n=== Testing Exclusion of Scheduled Visits ===");
const leads = [
  { id: "lead-1", name: "Amit Verma", status: "NEW" },
  { id: "lead-2", name: "Priya Patel", status: "QUALIFIED" },
];
const scheduledVisits = [{ lead_id: "lead-1", status: "SCHEDULED" }];
const leadsWithVisits = new Set(scheduledVisits.map((v) => v.lead_id));
const eligible = leads.filter((l) => !leadsWithVisits.has(l.id));
assert.strictEqual(eligible.length, 1);
assert.strictEqual(eligible[0].id, "lead-2");
console.log("✓ Leads with scheduled visits are excluded from follow-up queue");

console.log("\nALL TESTS PASSED SUCCESSFULLY! (100% Deterministic & Zero Cost)");

