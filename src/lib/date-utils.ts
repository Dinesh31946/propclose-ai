/**
 * Date and Time Utilities for PropClose AI Broker OS
 * All walkthrough appointments and site visits are deterministically localized
 * to Indian Standard Time (IST - Asia/Kolkata).
 */

export type DateFilterType = "ALL" | "TODAY_TOMORROW" | "WEEKEND";

/**
 * Formats appointment slot into localized Indian Standard Time (IST) string.
 * Example output: "Sat, 7 Nov, 11:30 AM IST"
 */
export function formatISTDate(isoOrDate: string | Date): string {
  try {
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
  } catch {
    return String(isoOrDate);
  }
}

/**
 * Extracts YYYY-MM-DD in Asia/Kolkata timezone.
 */
function toISTDateString(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/**
 * Checks whether an appointment falls on Today or Tomorrow in IST.
 */
export function isTodayOrTomorrow(isoOrDate: string | Date): boolean {
  try {
    const target = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    if (isNaN(target.getTime())) return false;

    const now = new Date();
    const todayStr = toISTDateString(now);

    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowStr = toISTDateString(tomorrow);

    const targetStr = toISTDateString(target);
    return targetStr === todayStr || targetStr === tomorrowStr;
  } catch {
    return false;
  }
}

/**
 * Checks whether an appointment falls on This Weekend (Saturday or Sunday) in IST.
 * Considers Saturday/Sunday within the current weekly cycle (-2 to +6 days from today).
 */
export function isThisWeekend(isoOrDate: string | Date): boolean {
  try {
    const target = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    if (isNaN(target.getTime())) return false;

    // Get day abbreviation in IST
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(target);

    if (weekday !== "Sat" && weekday !== "Sun") {
      return false;
    }

    const now = new Date();
    const diffMs = target.getTime() - now.getTime();
    const diffDays = diffMs / (24 * 60 * 60 * 1000);

    // If today is Friday, Sat is tomorrow (diffDays ~ 1), Sun is ~2.
    // If today is Saturday, Sat is 0, Sun is 1.
    // If today is Sunday, Sat was -1, Sun is 0.
    // If today is Monday-Thursday, upcoming Sat is within 2-5 days.
    return diffDays >= -2 && diffDays <= 6.5;
  } catch {
    return false;
  }
}

export type RelativeDateTag = {
  label: string;
  variant: "today" | "tomorrow" | "weekend" | "past" | "upcoming";
};

/**
 * Returns a quick classification badge for a visit date in IST.
 */
export function getISTDateTag(isoOrDate: string | Date): RelativeDateTag {
  try {
    const target = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    if (isNaN(target.getTime())) {
      return { label: "Scheduled", variant: "upcoming" };
    }

    const now = new Date();
    const todayStr = toISTDateString(now);
    const targetStr = toISTDateString(target);

    if (targetStr === todayStr) {
      return { label: "Today", variant: "today" };
    }

    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    if (targetStr === toISTDateString(tomorrow)) {
      return { label: "Tomorrow", variant: "tomorrow" };
    }

    if (isThisWeekend(target)) {
      return { label: "This Weekend", variant: "weekend" };
    }

    if (target.getTime() < now.getTime()) {
      return { label: "Past Slot", variant: "past" };
    }

    return { label: "Upcoming", variant: "upcoming" };
  } catch {
    return { label: "Upcoming", variant: "upcoming" };
  }
}

/**
 * Builds a direct web URL to schedule in Google Calendar (OAuth-free, Zero Cost).
 */
export function getGoogleCalendarUrl(params: {
  title: string;
  location: string;
  scheduledAt: string;
  buyerPhone?: string;
  buyerName?: string;
  advisorName?: string;
}): string {
  try {
    const startDate = new Date(params.scheduledAt);
    const validStart = isNaN(startDate.getTime())
      ? new Date(Date.now() + 24 * 60 * 60 * 1000)
      : startDate;
    const endDate = new Date(validStart.getTime() + 60 * 60 * 1000); // 1 hour duration

    const pad = (n: number) => String(n).padStart(2, "0");
    const toGCalDate = (d: Date) =>
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

    const text = encodeURIComponent(`Site Visit: ${params.title}`);
    const details = encodeURIComponent(
      `Confirmed site visit walkthrough with buyer ${params.buyerName || "Buyer"} (${params.buyerPhone || "Phone unverified"}). Escorted by ${params.advisorName || "Senior Property Advisor"}. Powered by PropClose AI.`
    );
    const location = encodeURIComponent(params.location);
    const dates = `${toGCalDate(validStart)}/${toGCalDate(endDate)}`;

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dates}&details=${details}&location=${location}`;
  } catch {
    return "https://calendar.google.com";
  }
}

