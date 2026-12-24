import * as XLSX from "xlsx";
import type { Property } from "@/types/database";

/**
 * Loosely matches two property titles (case-insensitive, substring, and brand prefix match).
 * Allows matching demo rows, imported rows, and PDF metadata rows seamlessly.
 */
export function matchPropertyTitleLoosely(target: string, candidate: string): boolean {
  const t = target.toLowerCase().trim();
  const c = candidate.toLowerCase().trim();
  if (!t || !c) return false;

  // Exact match
  if (t === c) return true;

  // Substring match
  if (t.includes(c) || c.includes(t)) return true;

  // Brand prefix match (e.g. "Lodha", "Prestige", "Godrej", "DLF")
  const tWords = t.split(/\s+/).filter((w) => w.length > 2);
  const cWords = c.split(/\s+/).filter((w) => w.length > 2);

  if (tWords.length > 0 && cWords.length > 0) {
    if (tWords[0] === cWords[0]) return true;
  }

  return false;
}

export const DEFAULT_DEMO_BROKER_ID = "00000000-0000-0000-0000-000000000001";

export interface ParsedPropertyRow {
  title: string;
  location: string;
  configuration: string;
  carpet_area_sqft: number;
  price_inr: number;
  possession_date: string;
  rera_id: string | null;
  isValid: boolean;
  errors: string[];
}

/**
 * Formats an Indian Rupee amount into standard notation:
 * - >= 1 Cr: e.g. ₹1.25 Cr, ₹4.50 Cr
 * - >= 1 Lakh: e.g. ₹85 L, ₹75 L
 * - < 1 Lakh: formatted with standard Indian grouping
 */
export function formatINR(price: number): string {
  if (price === null || price === undefined || isNaN(price) || price === 0) {
    return "₹0";
  }

  if (price >= 10000000) {
    const cr = price / 10000000;
    return `₹${cr.toFixed(2).replace(/\.00$/, "")} Cr`;
  }

  if (price >= 100000) {
    const l = price / 100000;
    return `₹${l.toFixed(2).replace(/\.00$/, "")} L`;
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

/**
 * Parses user input into a numerical INR value.
 * Handles numbers, strings like "1.45 Cr", "85 Lakhs", "1,75,00,000", "₹45000000".
 */
export function parsePriceINR(val: unknown): number {
  if (typeof val === "number") {
    return isNaN(val) ? 0 : Math.round(val);
  }
  if (!val) return 0;

  const raw = String(val).trim().toLowerCase();

  // Match Crores: e.g. "1.45 Cr", "1.45 Crore", "1.45crores"
  const crMatch = raw.match(/([\d.]+)\s*(?:cr|crore|crores)/);
  if (crMatch && crMatch[1]) {
    const parsed = parseFloat(crMatch[1]);
    if (!isNaN(parsed)) return Math.round(parsed * 10000000);
  }

  // Match Lakhs: e.g. "85 Lakh", "85 L", "85lacs"
  const lMatch = raw.match(/([\d.]+)\s*(?:l|lakh|lakhs|lac|lacs)/);
  if (lMatch && lMatch[1]) {
    const parsed = parseFloat(lMatch[1]);
    if (!isNaN(parsed)) return Math.round(parsed * 100000);
  }

  // Match Thousands: e.g. "50k", "50 thousand"
  const kMatch = raw.match(/([\d.]+)\s*(?:k|thousand)/);
  if (kMatch && kMatch[1]) {
    const parsed = parseFloat(kMatch[1]);
    if (!isNaN(parsed)) return Math.round(parsed * 1000);
  }

  // Remove currency signs, commas, text
  const clean = raw.replace(/[₹,rs\.inr\s]/g, "");
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : Math.round(num);
}

/**
 * Parses carpet area number from input like "1450", "1,450 sqft", "1200 Sq Ft".
 */
export function parseCarpetArea(val: unknown): number {
  if (typeof val === "number") {
    return isNaN(val) ? 0 : Math.round(val);
  }
  if (!val) return 0;

  const s = String(val).replace(/[^0-9.]/g, "");
  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.round(n);
}

/**
 * Generates and triggers browser download of the standard Excel inventory template (.xlsx).
 */
export function downloadExcelTemplate(): void {
  const sampleTemplateRows = [
    {
      title: "Lodha Parkside",
      location: "Worli, Mumbai",
      configuration: "3 BHK",
      carpet_area_sqft: 1450,
      price_inr: 45000000,
      possession_date: "Ready to Move",
      rera_id: "P51900001339",
    },
    {
      title: "Godrej Woods",
      location: "Sector 43, Noida",
      configuration: "2 BHK",
      carpet_area_sqft: 1050,
      price_inr: 17500000,
      possession_date: "Dec 2026",
      rera_id: "UPRERAPRJ704730",
    },
    {
      title: "Prestige Falcon City",
      location: "Kanakapura Road, Bangalore",
      configuration: "3 BHK",
      carpet_area_sqft: 1580,
      price_inr: 21000000,
      possession_date: "Ready to Move",
      rera_id: "PRM/KA/RERA/1251/310/PR/170913/000114",
    },
    {
      title: "DLF The Arbour",
      location: "Sector 63, Gurgaon",
      configuration: "4 BHK Penthouse",
      carpet_area_sqft: 3950,
      price_inr: 78000000,
      possession_date: "March 2028",
      rera_id: "RC/REP/HARERA/GGM/680/412/2023/24",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleTemplateRows, {
    header: [
      "title",
      "location",
      "configuration",
      "carpet_area_sqft",
      "price_inr",
      "possession_date",
      "rera_id",
    ],
  });

  // Set standard column widths for clean readability
  worksheet["!cols"] = [
    { wch: 26 }, // title
    { wch: 30 }, // location
    { wch: 18 }, // configuration
    { wch: 18 }, // carpet_area_sqft
    { wch: 18 }, // price_inr
    { wch: 20 }, // possession_date
    { wch: 36 }, // rera_id
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Inventory Template");
  XLSX.writeFile(workbook, "propclose_inventory_template.xlsx");
}

/**
 * Normalizes header keys from Excel / CSV to standard schema field names.
 */
function normalizeHeaderKey(key: string): string {
  const clean = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (clean === "title" || clean === "propertyname" || clean === "name" || clean === "project") {
    return "title";
  }
  if (clean === "location" || clean === "address" || clean === "locality" || clean === "city") {
    return "location";
  }
  if (
    clean === "configuration" ||
    clean === "config" ||
    clean === "bhk" ||
    clean === "type" ||
    clean === "unittype"
  ) {
    return "configuration";
  }
  if (
    clean === "carpetareasqft" ||
    clean === "carpetarea" ||
    clean === "sqft" ||
    clean === "area" ||
    clean === "areasqft"
  ) {
    return "carpet_area_sqft";
  }
  if (
    clean === "priceinr" ||
    clean === "price" ||
    clean === "cost" ||
    clean === "amount" ||
    clean === "rate"
  ) {
    return "price_inr";
  }
  if (
    clean === "possessiondate" ||
    clean === "possession" ||
    clean === "completiondate" ||
    clean === "possessionstatus"
  ) {
    return "possession_date";
  }
  if (clean === "reraid" || clean === "rera" || clean === "reranumber") {
    return "rera_id";
  }
  return clean;
}

/**
 * Parses an Excel or CSV file into validated property objects.
 */
export async function parsePropertiesFile(file: File): Promise<ParsedPropertyRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("The uploaded file does not contain any worksheets.");
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: "",
    raw: false,
  });

  if (!rawRows || rawRows.length === 0) {
    throw new Error("No data rows found in the uploaded file.");
  }

  const parsedResults: ParsedPropertyRow[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rawRow = rawRows[i];
    const normalized: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(rawRow)) {
      normalized[normalizeHeaderKey(key)] = val;
    }

    const errors: string[] = [];
    const title = String(normalized.title || "").trim();
    const location = String(normalized.location || "").trim();
    const configuration = String(normalized.configuration || "").trim();
    const carpet_area_sqft = parseCarpetArea(normalized.carpet_area_sqft);
    const price_inr = parsePriceINR(normalized.price_inr);
    const possession_date = String(normalized.possession_date || "").trim();
    const reraRaw = normalized.rera_id ? String(normalized.rera_id).trim() : null;
    const rera_id = reraRaw && reraRaw.length > 0 ? reraRaw : null;

    if (!title) {
      errors.push("Missing property title");
    }
    if (!location) {
      errors.push("Missing location");
    }
    if (!configuration) {
      errors.push("Missing configuration (e.g. 2 BHK, 3 BHK)");
    }
    if (carpet_area_sqft <= 0) {
      errors.push("Carpet area must be a positive number");
    }
    if (price_inr <= 0) {
      errors.push("Price (INR) must be a positive amount");
    }
    if (!possession_date) {
      errors.push("Missing possession date (e.g. Ready to Move, Dec 2026)");
    }

    parsedResults.push({
      title,
      location,
      configuration,
      carpet_area_sqft,
      price_inr,
      possession_date,
      rera_id,
      isValid: errors.length === 0,
      errors,
    });
  }

  return parsedResults;
}

/**
 * Filter properties by query string (matching title, location, config, or rera_id).
 */
export function filterProperties(
  properties: Property[],
  query: string,
  filterStatus: "all" | "with-pdf" | "without-pdf" = "all"
): Property[] {
  const lowerQuery = query.toLowerCase().trim();

  return properties.filter((p) => {
    // Filter by PDF brochure status
    if (filterStatus === "with-pdf" && !p.pdf_brochure_url) {
      return false;
    }
    if (filterStatus === "without-pdf" && p.pdf_brochure_url) {
      return false;
    }

    // Filter by search query
    if (!lowerQuery) return true;

    return (
      p.title.toLowerCase().includes(lowerQuery) ||
      p.location.toLowerCase().includes(lowerQuery) ||
      p.configuration.toLowerCase().includes(lowerQuery) ||
      (p.rera_id && p.rera_id.toLowerCase().includes(lowerQuery)) ||
      p.possession_date.toLowerCase().includes(lowerQuery)
    );
  });
}

