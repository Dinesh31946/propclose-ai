"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Building2,
  MapPin,
  MessageSquare,
  RefreshCw,
  CalendarPlus,
  Flame,
  ArrowRight,
  Filter,
  Layers,
  ChevronDown,
  Sparkles,
  Loader2,
  UserX,
  Check,
} from "lucide-react";
import type { EnrichedSiteVisit, SiteVisitStatus } from "@/types/database";
import {
  formatISTDate,
  getISTDateTag,
  isTodayOrTomorrow,
  isThisWeekend,
  getGoogleCalendarUrl,
  type DateFilterType,
} from "@/lib/date-utils";

export interface SiteVisitFunnelBoardProps {
  onMetricRefresh?: () => void;
  onStatusChange?: (
    visitId: string,
    newStatus: SiteVisitStatus,
    prevStatus: SiteVisitStatus
  ) => void;
  embedded?: boolean;
}

interface ColumnConfig {
  id: "SCHEDULED" | "COMPLETED" | "RESCHEDULED" | "CANCELLED_NO_SHOW";
  title: string;
  subtitle: string;
  colorScheme: {
    border: string;
    headerBg: string;
    badgeBg: string;
    badgeText: string;
    icon: React.ReactNode;
  };
  statuses: SiteVisitStatus[];
  emptyTitle: string;
  emptySubtitle: string;
}

const COLUMNS: ColumnConfig[] = [
  {
    id: "SCHEDULED",
    title: "Scheduled Walkthroughs",
    subtitle: "Upcoming buyer appointments",
    colorScheme: {
      border: "border-emerald-500/30",
      headerBg: "bg-emerald-950/20",
      badgeBg: "bg-emerald-500/15 border-emerald-500/30",
      badgeText: "text-emerald-400",
      icon: <Calendar className="h-4 w-4 text-emerald-400" />,
    },
    statuses: ["SCHEDULED"],
    emptyTitle: "No Scheduled Visits",
    emptySubtitle: "Upcoming site visits will appear here.",
  },
  {
    id: "COMPLETED",
    title: "Conducted & Completed",
    subtitle: "Successfully toured properties",
    colorScheme: {
      border: "border-sky-500/30",
      headerBg: "bg-sky-950/20",
      badgeBg: "bg-sky-500/15 border-sky-500/30",
      badgeText: "text-sky-400",
      icon: <CheckCircle2 className="h-4 w-4 text-sky-400" />,
    },
    statuses: ["COMPLETED"],
    emptyTitle: "No Completed Visits",
    emptySubtitle: "Mark visits as completed once conducted.",
  },
  {
    id: "RESCHEDULED",
    title: "Rescheduled / Pending",
    subtitle: "Slots requiring re-confirmation",
    colorScheme: {
      border: "border-amber-500/30",
      headerBg: "bg-amber-950/20",
      badgeBg: "bg-amber-500/15 border-amber-500/30",
      badgeText: "text-amber-400",
      icon: <Clock className="h-4 w-4 text-amber-400" />,
    },
    statuses: ["RESCHEDULED"],
    emptyTitle: "No Pending Reschedules",
    emptySubtitle: "Visits needing rescheduled slots appear here.",
  },
  {
    id: "CANCELLED_NO_SHOW",
    title: "Cancelled / No-Show",
    subtitle: "Missed or declined appointments",
    colorScheme: {
      border: "border-rose-500/30",
      headerBg: "bg-rose-950/20",
      badgeBg: "bg-rose-500/15 border-rose-500/30",
      badgeText: "text-rose-400",
      icon: <UserX className="h-4 w-4 text-rose-400" />,
    },
    statuses: ["CANCELLED", "NO_SHOW"],
    emptyTitle: "No Missed or Cancelled",
    emptySubtitle: "No cancelled visits recorded in this view.",
  },
];

export function SiteVisitFunnelBoard({
  onMetricRefresh,
  onStatusChange,
  embedded = false,
}: SiteVisitFunnelBoardProps) {
  const [visits, setVisits] = useState<EnrichedSiteVisit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [updatingVisitId, setUpdatingVisitId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<DateFilterType>("ALL");
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Fetch site visits
  const fetchVisits = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsRefreshing(true);
    try {
      const res = await fetch("/api/site-visits", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.site_visits)) {
          setVisits(data.site_visits);
        }
      }
    } catch (err) {
      console.error("Error loading site visits for board:", err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  // Auto-clear notification after 4 seconds
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Handle status update with optimistic UI reflection
  const handleUpdateStatus = async (
    visitId: string,
    targetStatus: SiteVisitStatus
  ) => {
    const targetVisit = visits.find((v) => v.id === visitId);
    if (!targetVisit || targetVisit.status === targetStatus) return;

    const previousStatus = targetVisit.status;
    setUpdatingVisitId(visitId);

    // 1. Optimistic UI Update: immediately reflect change in board columns
    setVisits((prev) =>
      prev.map((v) =>
        v.id === visitId
          ? {
              ...v,
              status: targetStatus,
              updated_at: new Date().toISOString(),
            }
          : v
      )
    );

    // Call parent listener for immediate metrics recalculation
    if (onStatusChange) {
      onStatusChange(visitId, targetStatus, previousStatus);
    }

    try {
      const res = await fetch("/api/site-visits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: visitId, status: targetStatus }),
      });

      if (!res.ok) {
        throw new Error(`Server returned ${res.statusText}`);
      }

      setNotification({
        type: "success",
        message: `${targetVisit.lead_name || "Buyer"}'s walkthrough moved to ${targetStatus.replace("_", " ")}.`,
      });

      // Synchronize parent analytics metrics
      if (onMetricRefresh) {
        onMetricRefresh();
      }
    } catch (err: unknown) {
      console.error("Failed to update site visit status:", err);
      // Rollback optimistic update
      setVisits((prev) =>
        prev.map((v) =>
          v.id === visitId ? { ...v, status: previousStatus } : v
        )
      );

      setNotification({
        type: "error",
        message: `Failed to update status. Reverted to ${previousStatus}.`,
      });

      if (onMetricRefresh) {
        onMetricRefresh();
      }
    } finally {
      setUpdatingVisitId(null);
    }
  };

  // Filter visits based on active date filter
  const filteredVisits = useMemo(() => {
    if (dateFilter === "ALL") return visits;

    if (dateFilter === "TODAY_TOMORROW") {
      return visits.filter((v) => isTodayOrTomorrow(v.scheduled_at));
    }

    if (dateFilter === "WEEKEND") {
      return visits.filter((v) => isThisWeekend(v.scheduled_at));
    }

    return visits;
  }, [visits, dateFilter]);

  // Group visits into the 4 columns
  const columnData = useMemo(() => {
    const map: Record<string, EnrichedSiteVisit[]> = {
      SCHEDULED: [],
      COMPLETED: [],
      RESCHEDULED: [],
      CANCELLED_NO_SHOW: [],
    };

    for (const v of filteredVisits) {
      if (v.status === "SCHEDULED") {
        map.SCHEDULED.push(v);
      } else if (v.status === "COMPLETED") {
        map.COMPLETED.push(v);
      } else if (v.status === "RESCHEDULED") {
        map.RESCHEDULED.push(v);
      } else if (v.status === "CANCELLED" || v.status === "NO_SHOW") {
        map.CANCELLED_NO_SHOW.push(v);
      }
    }

    // Sort SCHEDULED by earliest scheduled_at first
    map.SCHEDULED.sort(
      (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
    );

    // Sort other columns with latest first
    map.COMPLETED.sort(
      (a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime()
    );
    map.RESCHEDULED.sort(
      (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
    );
    map.CANCELLED_NO_SHOW.sort(
      (a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime()
    );

    return map;
  }, [filteredVisits]);

  return (
    <div
      className={
        embedded
          ? "p-4 sm:p-6 space-y-6 flex flex-col"
          : "rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] shadow-2xl p-5 sm:p-6 space-y-6"
      }
    >
      {/* Board Top Header with Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Layers className="h-4 w-4" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              Site Visit Funnel & Pipeline Operations
            </h2>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20 uppercase tracking-wider">
              <Sparkles className="h-3 w-3" />
              Live Kanban
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Realtime walkthrough progression, buyer scheduling triage, and one-click status transitions.
          </p>
        </div>

        {/* Date Filters & Board Controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {/* Date Filter Buttons */}
          <div className="inline-flex rounded-xl bg-[#090D16] p-1 border border-[#1E293B]">
            <button
              type="button"
              onClick={() => setDateFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                dateFilter === "ALL"
                  ? "bg-[#0284C7] text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All Visits
            </button>
            <button
              type="button"
              onClick={() => setDateFilter("TODAY_TOMORROW")}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                dateFilter === "TODAY_TOMORROW"
                  ? "bg-[#0284C7] text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Flame className="h-3 w-3" />
              <span>Today & Tomorrow</span>
            </button>
            <button
              type="button"
              onClick={() => setDateFilter("WEEKEND")}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                dateFilter === "WEEKEND"
                  ? "bg-[#0284C7] text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Calendar className="h-3 w-3" />
              <span>This Weekend</span>
            </button>
          </div>

          {/* Sync Button */}
          <button
            type="button"
            onClick={() => fetchVisits(false)}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#090D16] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
            title="Refresh Site Visit Pipeline"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-sky-400 ${
                isRefreshing ? "animate-spin" : ""
              }`}
            />
            <span className="hidden sm:inline">Sync</span>
          </button>
        </div>
      </div>

      {/* Floating Feedback Notification */}
      {notification && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top duration-300 ${
            notification.type === "success"
              ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
              : "bg-rose-950/40 border-rose-500/40 text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <Check className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            )}
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white text-xs px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* 4 Responsive Kanban Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 items-start">
        {COLUMNS.map((column) => {
          const columnVisits = columnData[column.id] || [];

          return (
            <div
              key={column.id}
              className={`rounded-xl bg-[#090D16]/70 border ${column.colorScheme.border} flex flex-col overflow-hidden shadow-lg transition-all`}
            >
              {/* Column Header */}
              <div
                className={`p-3.5 border-b border-[#1E293B] ${column.colorScheme.headerBg} flex items-center justify-between`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {column.colorScheme.icon}
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-white tracking-tight truncate">
                      {column.title}
                    </h3>
                    <p className="text-[10px] text-slate-400 truncate">
                      {column.subtitle}
                    </p>
                  </div>
                </div>

                {/* Visit Count Badge */}
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${column.colorScheme.badgeBg} ${column.colorScheme.badgeText}`}
                >
                  {columnVisits.length}
                </span>
              </div>

              {/* Column Cards Container */}
              <div className="p-3 space-y-3 min-h-[220px] max-h-[640px] overflow-y-auto">
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-[#0F172A] border border-[#1E293B] p-4 animate-pulse space-y-2.5"
                      >
                        <div className="h-4 w-28 bg-slate-800 rounded"></div>
                        <div className="h-3 w-40 bg-slate-800/60 rounded"></div>
                        <div className="h-3 w-32 bg-slate-800/40 rounded"></div>
                      </div>
                    ))}
                  </div>
                ) : columnVisits.length === 0 ? (
                  /* Empty State Illustration */
                  <div className="h-44 border border-dashed border-[#1E293B] rounded-xl flex flex-col items-center justify-center p-4 text-center text-slate-500 space-y-2">
                    <div className="h-9 w-9 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
                      {column.colorScheme.icon}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-400">
                        {column.emptyTitle}
                      </p>
                      <p className="text-[10px] text-slate-500 max-w-[170px] mt-0.5">
                        {dateFilter !== "ALL"
                          ? `No visits for this filter (${dateFilter.toLowerCase()}).`
                          : column.emptySubtitle}
                      </p>
                    </div>
                  </div>
                ) : (
                  /* Visit Cards */
                  columnVisits.map((visit) => (
                    <SiteVisitCard
                      key={visit.id}
                      visit={visit}
                      isUpdating={updatingVisitId === visit.id}
                      onUpdateStatus={handleUpdateStatus}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface SiteVisitCardProps {
  visit: EnrichedSiteVisit;
  isUpdating: boolean;
  onUpdateStatus: (visitId: string, status: SiteVisitStatus) => void;
}

function SiteVisitCard({
  visit,
  isUpdating,
  onUpdateStatus,
}: SiteVisitCardProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const formattedIST = formatISTDate(visit.scheduled_at);
  const dateTag = getISTDateTag(visit.scheduled_at);

  const gcalUrl = getGoogleCalendarUrl({
    title: visit.property_title || "Residential Property",
    location: visit.property_location || "City Location",
    scheduledAt: visit.scheduled_at,
    buyerName: visit.lead_name || "Prospective Buyer",
    buyerPhone: visit.lead_phone || "",
    advisorName: "Senior Property Advisor",
  });

  const getTagClasses = (variant: string) => {
    switch (variant) {
      case "today":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
      case "tomorrow":
        return "bg-sky-500/20 text-sky-300 border-sky-500/30";
      case "weekend":
        return "bg-indigo-500/20 text-indigo-300 border-indigo-500/30";
      case "past":
        return "bg-slate-800 text-slate-400 border-slate-700";
      case "upcoming":
      default:
        return "bg-slate-800 text-slate-300 border-slate-700";
    }
  };

  return (
    <div
      className={`relative rounded-xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] hover:border-slate-600 p-3.5 transition-all duration-200 shadow-md group ${
        isUpdating ? "opacity-60 pointer-events-none" : ""
      }`}
    >
      {/* Loading Overlay */}
      {isUpdating && (
        <div className="absolute inset-0 bg-[#090D16]/70 rounded-xl flex items-center justify-center z-20 backdrop-blur-[1px]">
          <Loader2 className="h-5 w-5 text-sky-400 animate-spin" />
        </div>
      )}

      {/* Card Header: Lead Name & Chat Link */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className="text-xs sm:text-sm font-bold text-white truncate">
              {visit.lead_name || "Prospective Buyer"}
            </h4>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase tracking-wider ${getTagClasses(
                dateTag.variant
              )}`}
            >
              {dateTag.label}
            </span>
          </div>
          <p className="text-[11px] font-mono text-slate-400 mt-0.5">
            {visit.lead_phone || "Phone unverified"}
          </p>
        </div>

        {/* Link to Open Thread in /dashboard/inbox */}
        <Link
          href={`/dashboard/inbox?lead_id=${visit.lead_id}`}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0284C7]/15 hover:bg-[#0284C7]/30 border border-[#0284C7]/30 text-sky-400 text-[11px] font-semibold transition-colors shrink-0"
          title={`Open conversation thread with ${visit.lead_name || "Lead"}`}
        >
          <MessageSquare className="h-3 w-3" />
          <span className="hidden sm:inline">Chat</span>
        </Link>
      </div>

      {/* Property Title & Location */}
      <div className="mt-2.5 pt-2.5 border-t border-[#1E293B]/70 space-y-1">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 truncate">
          <Building2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="truncate">
            {visit.property_title || "Residential Property"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
          <MapPin className="h-3 w-3 text-slate-500 shrink-0" />
          <span className="truncate">
            {visit.property_location || "Prime Location"}
          </span>
        </div>
      </div>

      {/* Appointment Date & Time in IST */}
      <div className="mt-2.5 flex items-center justify-between text-[11px] bg-[#090D16]/80 px-2.5 py-1.5 rounded-lg border border-[#1E293B]">
        <div className="flex items-center gap-1.5 text-slate-300 truncate">
          <Calendar className="h-3 w-3 text-emerald-400 shrink-0" />
          <span className="font-medium truncate">{formattedIST}</span>
        </div>

        {/* Google Calendar Link */}
        <a
          href={gcalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-400 hover:text-sky-300 ml-1 shrink-0 transition-colors"
          title="Add to Google Calendar"
        >
          <CalendarPlus className="h-3 w-3" />
        </a>
      </div>

      {/* Notes preview if present */}
      {visit.notes && (
        <p className="mt-2 text-[10px] text-slate-400 italic bg-[#090D16]/50 p-1.5 rounded-md border border-[#1E293B]/60 line-clamp-2">
          &ldquo;{visit.notes}&rdquo;
        </p>
      )}

      {/* Interactive Status Quick-Actions */}
      <div className="mt-3 pt-2.5 border-t border-[#1E293B]/70">
        <div className="flex items-center justify-between gap-1 flex-wrap">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
            Quick Actions:
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="text-[10px] text-slate-300 hover:text-white flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700"
            >
              <span>Move</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {/* Dropdown Menu for All Stages */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div className="absolute right-0 bottom-full mb-1 w-36 rounded-xl bg-[#0F172A] border border-[#1E293B] shadow-2xl p-1 z-40 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onUpdateStatus(visit.id, "SCHEDULED");
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      visit.status === "SCHEDULED"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Calendar className="h-3 w-3 text-emerald-400" />
                    <span>Scheduled</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onUpdateStatus(visit.id, "COMPLETED");
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      visit.status === "COMPLETED"
                        ? "bg-sky-500/20 text-sky-300"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3 text-sky-400" />
                    <span>Completed</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onUpdateStatus(visit.id, "RESCHEDULED");
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      visit.status === "RESCHEDULED"
                        ? "bg-amber-500/20 text-amber-300"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Clock className="h-3 w-3 text-amber-400" />
                    <span>Rescheduled</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onUpdateStatus(visit.id, "NO_SHOW");
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      visit.status === "NO_SHOW"
                        ? "bg-rose-500/20 text-rose-300"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <UserX className="h-3 w-3 text-rose-400" />
                    <span>No-Show</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onUpdateStatus(visit.id, "CANCELLED");
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      visit.status === "CANCELLED"
                        ? "bg-rose-500/20 text-rose-300"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <XCircle className="h-3 w-3 text-rose-400" />
                    <span>Cancelled</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Primary Single-Click Action Buttons */}
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {visit.status === "SCHEDULED" && (
            <>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "COMPLETED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 text-sky-400 text-[10px] font-semibold transition-colors"
                title="Mark walkthrough as successfully completed"
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Completed</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "RESCHEDULED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-400 text-[10px] font-semibold transition-colors"
                title="Move slot to rescheduled"
              >
                <Clock className="h-3 w-3" />
                <span>Reschedule</span>
              </button>
            </>
          )}

          {visit.status === "COMPLETED" && (
            <>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "SCHEDULED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold transition-colors"
                title="Re-open visit as scheduled"
              >
                <Calendar className="h-3 w-3" />
                <span>Re-schedule</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "RESCHEDULED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-400 text-[10px] font-semibold transition-colors"
              >
                <Clock className="h-3 w-3" />
                <span>Modify</span>
              </button>
            </>
          )}

          {visit.status === "RESCHEDULED" && (
            <>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "SCHEDULED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold transition-colors"
                title="Confirm new slot and mark as scheduled"
              >
                <Check className="h-3 w-3" />
                <span>Confirm Slot</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "NO_SHOW")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 text-[10px] font-semibold transition-colors"
              >
                <UserX className="h-3 w-3" />
                <span>No-Show</span>
              </button>
            </>
          )}

          {(visit.status === "CANCELLED" || visit.status === "NO_SHOW") && (
            <>
              <button
                type="button"
                onClick={() => onUpdateStatus(visit.id, "SCHEDULED")}
                className="flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold transition-colors col-span-2"
                title="Reactivate appointment slot"
              >
                <Calendar className="h-3 w-3" />
                <span>Reactivate Walkthrough</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

