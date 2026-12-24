"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  RefreshCw,
  Sparkles,
  Zap,
  AlertCircle,
  Calendar,
  Check,
} from "lucide-react";
import type { AnalyticsMetrics, SiteVisitStatus, StaleLeadFollowUp, RecentActivityItem } from "@/types/database";
import { KpiSummaryCards } from "@/components/dashboard/KpiSummaryCards";
import { RecentActivityFeed } from "@/components/dashboard/RecentActivityFeed";
import { PipelineOverviewCard } from "@/components/dashboard/PipelineOverviewCard";
import { SiteVisitFunnelBoard } from "@/components/dashboard/SiteVisitFunnelBoard";
import { FollowUpQueueCard } from "@/components/dashboard/FollowUpQueueCard";

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<"pipeline" | "followups">("pipeline");
  const [pendingFollowUpsCount, setPendingFollowUpsCount] = useState<number>(0);

  const fetchFollowUpsCount = useCallback(async () => {
    try {
      const res = await fetch("/api/follow-ups", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const count = data.total_count ?? data.stale_leads?.length ?? 0;
        setPendingFollowUpsCount(count);
      }
    } catch (err) {
      console.error("Dashboard follow-ups count fetch error:", err);
    }
  }, []);

  const fetchMetrics = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const res = await fetch("/api/analytics", {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Failed to load analytics: ${res.statusText}`);
      }

      const data: AnalyticsMetrics = await res.json();
      setMetrics(data);
      setLastUpdated(new Date());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error fetching analytics data";
      console.error("Dashboard analytics error:", msg);
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchMetrics();
    fetchFollowUpsCount();
  }, [fetchMetrics, fetchFollowUpsCount]);

  // Real-time polling interval (every 30 seconds when enabled)
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const intervalId = setInterval(() => {
      fetchMetrics(true);
      fetchFollowUpsCount();
    }, 30000);

    return () => clearInterval(intervalId);
  }, [autoRefreshEnabled, fetchMetrics, fetchFollowUpsCount]);

  // Optimistic parent KPI updater on site visit status changes
  const handleSiteVisitStatusChange = useCallback(
    (
      visitId: string,
      newStatus: SiteVisitStatus,
      prevStatus: SiteVisitStatus
    ) => {
      setMetrics((prev) => {
        if (!prev) return prev;
        const newBreakdown = { ...prev.visits_breakdown };

        // Decrement previous status count
        if (prevStatus === "SCHEDULED") {
          newBreakdown.scheduled = Math.max(0, newBreakdown.scheduled - 1);
        } else if (prevStatus === "COMPLETED") {
          newBreakdown.completed = Math.max(0, newBreakdown.completed - 1);
        } else if (prevStatus === "RESCHEDULED") {
          newBreakdown.rescheduled = Math.max(0, newBreakdown.rescheduled - 1);
        } else if (prevStatus === "NO_SHOW") {
          newBreakdown.no_show = Math.max(0, newBreakdown.no_show - 1);
        } else if (prevStatus === "CANCELLED") {
          newBreakdown.cancelled = Math.max(0, newBreakdown.cancelled - 1);
        }

        // Increment new status count
        if (newStatus === "SCHEDULED") {
          newBreakdown.scheduled += 1;
        } else if (newStatus === "COMPLETED") {
          newBreakdown.completed += 1;
        } else if (newStatus === "RESCHEDULED") {
          newBreakdown.rescheduled += 1;
        } else if (newStatus === "NO_SHOW") {
          newBreakdown.no_show += 1;
        } else if (newStatus === "CANCELLED") {
          newBreakdown.cancelled += 1;
        }

        const scheduled_visits_count = newBreakdown.scheduled;
        const completed_visits_count = newBreakdown.completed;
        const total_booked_visits = scheduled_visits_count + completed_visits_count;
        const conversion_rate =
          prev.total_leads > 0
            ? Number(((total_booked_visits / prev.total_leads) * 100).toFixed(1))
            : 0;

        return {
          ...prev,
          scheduled_visits_count,
          completed_visits_count,
          total_booked_visits,
          conversion_rate,
          visits_breakdown: newBreakdown,
        };
      });

      // Synchronize with server metrics
      fetchMetrics(true);
    },
    [fetchMetrics]
  );

  // Optimistic handler for automated follow-up dispatches
  const handleFollowUpSent = useCallback(
    (lead: StaleLeadFollowUp, sentDraft: string) => {
      setPendingFollowUpsCount((prev) => Math.max(0, prev - 1));
      setMetrics((prev) => {
        if (!prev) return prev;
        const newActivity: RecentActivityItem = {
          id: `activity-followup-${Date.now()}`,
          type: "FOLLOWUP_SENT",
          title: `Re-engagement Dispatched: ${lead.lead_name}`,
          description: `${lead.inquired_property} • Consultative WhatsApp follow-up sent: "${sentDraft.slice(0, 70)}..."`,
          timestamp: new Date().toISOString(),
          badge: {
            label: "ENGAGED",
            variant: "purple",
          },
          metadata: {
            lead_id: lead.lead_id,
            lead_name: lead.lead_name,
            property_title: lead.inquired_property,
            qualification_score: lead.qualification_score,
            follow_up_category: lead.category,
          },
        };

        return {
          ...prev,
          recent_activity: [newActivity, ...(prev.recent_activity || []).slice(0, 9)],
        };
      });

      // Synchronize server metrics in background
      fetchMetrics(true);
    },
    [fetchMetrics]
  );

  const handleFollowUpCountChange = useCallback((count: number) => {
    setPendingFollowUpsCount(count);
  }, []);

  const formattedLastUpdated = lastUpdated
    ? lastUpdated.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      })
    : null;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-500 pb-12">
      {/* Dashboard Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#1E293B]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Broker Pipeline & Analytics OS
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0284C7]/15 text-[#38BDF8] border border-[#0284C7]/30 uppercase tracking-wider">
              <Zap className="h-3 w-3 fill-[#38BDF8]" />
              Realtime Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Autonomous SDR pipeline health, lead velocity scoring, and site visit conversion tracking.
          </p>
        </div>

        {/* Real-time Refresh Controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {metrics?.is_demo_fallback && (
            <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-300">
              Demo Seed Mode
            </span>
          )}

          {/* Auto-refresh indicator toggle */}
          <button
            type="button"
            onClick={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              autoRefreshEnabled
                ? "bg-emerald-950/40 border-emerald-500/30 text-emerald-400"
                : "bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200"
            }`}
            title={
              autoRefreshEnabled
                ? "Auto-refresh active (30s interval). Click to pause."
                : "Auto-refresh paused. Click to enable."
            }
          >
            <span className="relative flex h-2 w-2">
              {autoRefreshEnabled && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  autoRefreshEnabled ? "bg-emerald-500" : "bg-slate-500"
                }`}
              ></span>
            </span>
            <span>{autoRefreshEnabled ? "Live Sync 30s" : "Sync Paused"}</span>
          </button>

          {/* Manual Refresh Button */}
          <button
            type="button"
            onClick={() => fetchMetrics(false)}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-200 text-xs font-semibold shadow-xs transition-all disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-sky-400 ${
                isRefreshing ? "animate-spin text-sky-400" : ""
              }`}
            />
            <span>{isRefreshing ? "Syncing..." : "Refresh"}</span>
          </button>

          {formattedLastUpdated && (
            <span className="text-[11px] text-slate-500 hidden lg:inline">
              {formattedLastUpdated}
            </span>
          )}
        </div>
      </div>

      {/* Error alert with retry button */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchMetrics(false)}
            className="px-3 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 font-semibold transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 High-Impact KPI Metric Cards */}
      <section aria-label="Key Performance Indicators">
        <KpiSummaryCards metrics={metrics} isLoading={isLoading} />
      </section>

      {/* Unified Pipeline Operations & Automated Follow-up Command Center */}
      <section
        aria-label="Pipeline Operations and Follow-up Command Center"
        className="rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] shadow-2xl overflow-hidden"
      >
        {/* Segmented Tab Switch Bar Header */}
        <div className="p-3 sm:p-4 bg-[#090D16]/90 border-b border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Pipeline and follow-up view switcher"
            className="inline-flex items-center gap-1.5 p-1 bg-[#0B132B]/90 border border-[#1E293B] rounded-xl self-start sm:self-auto"
          >
            {/* Tab 1: Site Visit Pipeline */}
            <button
              id="tab-pipeline"
              role="tab"
              aria-selected={activeTab === "pipeline"}
              aria-controls="panel-pipeline"
              type="button"
              onClick={() => setActiveTab("pipeline")}
              className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === "pipeline"
                  ? "bg-[#0284C7] text-white shadow-md shadow-[#0284C7]/25"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Calendar className="h-4 w-4" />
              <span>Site Visit Pipeline</span>
              {metrics && metrics.scheduled_visits_count > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activeTab === "pipeline"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  }`}
                >
                  {metrics.scheduled_visits_count}
                </span>
              )}
            </button>

            {/* Tab 2: Stale Lead Follow-up Queue */}
            <button
              id="tab-followups"
              role="tab"
              aria-selected={activeTab === "followups"}
              aria-controls="panel-followups"
              type="button"
              onClick={() => setActiveTab("followups")}
              className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === "followups"
                  ? "bg-[#0284C7] text-white shadow-md shadow-[#0284C7]/25"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Zap
                className={`h-4 w-4 ${
                  activeTab === "followups"
                    ? "fill-white text-white"
                    : "fill-amber-400 text-amber-400"
                }`}
              />
              <span>Stale Lead Follow-up Queue</span>
              {pendingFollowUpsCount > 0 ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 ${
                    activeTab === "followups"
                      ? "bg-amber-400 text-slate-950 font-bold"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/35 animate-pulse"
                  }`}
                >
                  <Zap className="h-2.5 w-2.5 fill-current" />
                  {pendingFollowUpsCount} Awaiting Action
                </span>
              ) : (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                    activeTab === "followups"
                      ? "bg-emerald-400 text-slate-950 font-bold"
                      : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  }`}
                >
                  <Check className="h-3 w-3" />
                  All Caught Up
                </span>
              )}
            </button>
          </div>

          {/* Quick Context Summary pill */}
          <div className="hidden lg:flex items-center gap-3 text-xs text-slate-400">
            {activeTab === "pipeline" ? (
              <span className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>4-Stage Walkthrough Kanban • IST Scheduling</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>Autonomous AI SDR Lead Nurturing • WhatsApp Dispatches</span>
              </span>
            )}
          </div>
        </div>

        {/* Tab 1: Site Visit Pipeline View */}
        <div
          id="panel-pipeline"
          role="tabpanel"
          aria-labelledby="tab-pipeline"
          className={activeTab === "pipeline" ? "block" : "hidden"}
        >
          <SiteVisitFunnelBoard
            embedded
            onMetricRefresh={() => fetchMetrics(true)}
            onStatusChange={handleSiteVisitStatusChange}
          />
        </div>

        {/* Tab 2: Stale Lead Follow-up Queue View */}
        <div
          id="panel-followups"
          role="tabpanel"
          aria-labelledby="tab-followups"
          className={activeTab === "followups" ? "block" : "hidden"}
        >
          <FollowUpQueueCard
            embedded
            onFollowUpSent={handleFollowUpSent}
            onRefreshMetrics={() => fetchMetrics(true)}
            onPendingCountChange={handleFollowUpCountChange}
          />
        </div>
      </section>

      {/* Main Grid: Activity Feed & Supporting Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start">
        {/* Left Column (2 cols): Recent Pipeline Activity Feed */}
        <section className="lg:col-span-2" aria-label="Recent Activity">
          <RecentActivityFeed
            activities={metrics?.recent_activity || []}
            isLoading={isLoading}
          />
        </section>

        {/* Right Column (1 col): Walkthrough Distribution & Funnel Overview */}
        <section className="lg:col-span-1" aria-label="Pipeline Health Overview">
          <PipelineOverviewCard metrics={metrics} isLoading={isLoading} />
        </section>
      </div>
    </div>
  );
}
