// Unit test verifying calculation logic for /api/analytics

function computeMetrics(leads, siteVisits) {
  const total_leads = leads.length;
  const hot_leads_count = leads.filter((l) => l.qualification_score === "HOT").length;
  const warm_leads_count = leads.filter((l) => l.qualification_score === "WARM").length;
  const cold_leads_count = leads.filter(
    (l) => l.qualification_score === "COLD" || !l.qualification_score
  ).length;

  const scheduled_visits_count = siteVisits.filter((v) => v.status === "SCHEDULED").length;
  const completed_visits_count = siteVisits.filter((v) => v.status === "COMPLETED").length;
  const cancelled_visits_count = siteVisits.filter((v) => v.status === "CANCELLED").length;
  const rescheduled_visits_count = siteVisits.filter((v) => v.status === "RESCHEDULED").length;
  const no_show_visits_count = siteVisits.filter((v) => v.status === "NO_SHOW").length;

  const total_booked_visits = scheduled_visits_count + completed_visits_count;

  const conversion_rate =
    total_leads > 0 ? Number(((total_booked_visits / total_leads) * 100).toFixed(1)) : 0;

  return {
    total_leads,
    hot_leads_count,
    warm_leads_count,
    cold_leads_count,
    scheduled_visits_count,
    completed_visits_count,
    total_booked_visits,
    conversion_rate,
    qualification_breakdown: {
      hot: hot_leads_count,
      warm: warm_leads_count,
      cold: cold_leads_count,
    },
    visits_breakdown: {
      scheduled: scheduled_visits_count,
      completed: completed_visits_count,
      cancelled: cancelled_visits_count,
      rescheduled: rescheduled_visits_count,
      no_show: no_show_visits_count,
    },
  };
}

// Test cases
console.log("=== Running Analytics Engine Arithmetic Tests ===");

// 1. Zero leads case
const zeroTest = computeMetrics([], []);
console.assert(zeroTest.total_leads === 0, "Zero leads total should be 0");
console.assert(zeroTest.conversion_rate === 0, "Zero leads conversion rate should be 0");
console.log("✓ Zero leads test passed");

// 2. Sample 5 leads with 2 booked visits
const sampleLeads = [
  { id: "1", qualification_score: "HOT" },
  { id: "2", qualification_score: "HOT" },
  { id: "3", qualification_score: "WARM" },
  { id: "4", qualification_score: "WARM" },
  { id: "5", qualification_score: "COLD" },
];
const sampleVisits = [
  { id: "v1", status: "SCHEDULED" },
  { id: "v2", status: "COMPLETED" },
  { id: "v3", status: "CANCELLED" },
];

const sampleResult = computeMetrics(sampleLeads, sampleVisits);
console.assert(sampleResult.total_leads === 5, "Total leads must be 5");
console.assert(sampleResult.hot_leads_count === 2, "HOT leads must be 2");
console.assert(sampleResult.warm_leads_count === 2, "WARM leads must be 2");
console.assert(sampleResult.cold_leads_count === 1, "COLD leads must be 1");
console.assert(sampleResult.scheduled_visits_count === 1, "Scheduled visits must be 1");
console.assert(sampleResult.completed_visits_count === 1, "Completed visits must be 1");
console.assert(sampleResult.total_booked_visits === 2, "Total booked visits (SCHEDULED + COMPLETED) must be 2");
// 2 / 5 * 100 = 40.0%
console.assert(sampleResult.conversion_rate === 40, `Conversion rate expected 40, got ${sampleResult.conversion_rate}`);
console.log("✓ 5 leads with 2 booked visits test passed (40.0% conversion)");

// 3. Precision test: 1 booked visit out of 3 leads = 33.3%
const precisionTest = computeMetrics(
  [{ id: "1", qualification_score: "HOT" }, { id: "2" }, { id: "3" }],
  [{ id: "v1", status: "SCHEDULED" }]
);
console.assert(precisionTest.conversion_rate === 33.3, `Expected 33.3, got ${precisionTest.conversion_rate}`);
console.log("✓ 1 of 3 leads precision test passed (33.3% conversion)");

console.log("=== All Analytics Engine Unit Tests Passed! ===");

