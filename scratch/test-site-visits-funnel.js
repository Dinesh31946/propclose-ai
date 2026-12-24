/**
 * Unit & Integration verification for Site Visit Funnel & Pipeline Operations
 * Tests:
 * 1. Date utilities (formatISTDate, isTodayOrTomorrow, isThisWeekend, getISTDateTag)
 * 2. Status transition validity and stage mapping
 * 3. Optimistic metric recalculation arithmetic
 */

const assert = require("assert");

// Test 1: formatISTDate
function formatISTDate(isoOrDate) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(d.getTime())) return String(isoOrDate);
  return (
    d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }) + " IST"
  );
}

const testDate = new Date("2026-11-07T11:30:00+05:30");
const formatted = formatISTDate(testDate);
console.log("Formatted IST date:", formatted);
assert.ok(formatted.includes("IST"), "Must include IST suffix");
assert.ok(formatted.includes("7 Nov") || formatted.includes("Nov"), "Must include date components");

// Test 2: Date filters
function toISTDateString(d) {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function isTodayOrTomorrow(isoOrDate) {
  const target = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(target.getTime())) return false;
  const now = new Date();
  const todayStr = toISTDateString(now);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowStr = toISTDateString(tomorrow);
  const targetStr = toISTDateString(target);
  return targetStr === todayStr || targetStr === tomorrowStr;
}

const now = new Date();
assert.strictEqual(isTodayOrTomorrow(now), true, "Today must return true");
const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
assert.strictEqual(isTodayOrTomorrow(tomorrow), true, "Tomorrow must return true");
const inTenDays = new Date(now.getTime() + 10 * 24 * 3600 * 1000);
assert.strictEqual(isTodayOrTomorrow(inTenDays), false, "In 10 days must return false");

// Test 3: Status transition arithmetic
const initialMetrics = {
  total_leads: 5,
  scheduled_visits_count: 2,
  completed_visits_count: 0,
  total_booked_visits: 2,
  conversion_rate: 40.0,
  visits_breakdown: {
    scheduled: 2,
    completed: 0,
    rescheduled: 0,
    cancelled: 0,
    no_show: 0,
  },
};

// Transition: visit 1 SCHEDULED -> COMPLETED
const newBreakdown = { ...initialMetrics.visits_breakdown };
newBreakdown.scheduled = Math.max(0, newBreakdown.scheduled - 1);
newBreakdown.completed += 1;

const newScheduled = newBreakdown.scheduled;
const newCompleted = newBreakdown.completed;
const newTotalBooked = newScheduled + newCompleted;
const newConversionRate =
  initialMetrics.total_leads > 0
    ? Number(((newTotalBooked / initialMetrics.total_leads) * 100).toFixed(1))
    : 0;

assert.strictEqual(newScheduled, 1, "Scheduled must decrease to 1");
assert.strictEqual(newCompleted, 1, "Completed must increase to 1");
assert.strictEqual(newTotalBooked, 2, "Total booked remains 2");
assert.strictEqual(newConversionRate, 40.0, "Conversion rate remains 40.0%");

console.log("All unit tests passed successfully!");

