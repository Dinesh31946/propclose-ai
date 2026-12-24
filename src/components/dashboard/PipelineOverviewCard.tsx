"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Building2,
  MessageSquare,
  ShieldCheck,
  Flame,
} from "lucide-react";
import type { AnalyticsMetrics } from "@/types/database";

interface PipelineOverviewCardProps {
  metrics: AnalyticsMetrics | null;
  isLoading: boolean;
}

export function PipelineOverviewCard({ metrics, isLoading }: PipelineOverviewCardProps) {
  if (isLoading || !metrics) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] p-5 shadow-xl animate-pulse space-y-4">
        <div className="h-5 w-40 bg-slate-800 rounded"></div>
        <div className="h-20 bg-slate-800 rounded-xl"></div>
        <div className="h-32 bg-slate-800 rounded-xl"></div>
      </div>
    );
  }

  const { visits_breakdown, qualification_breakdown, total_leads, total_booked_visits } = metrics;

  return (
    <div className="space-y-6">
      {/* 1. Walkthrough & Visit Status Distribution */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] p-5 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              Site Visits Breakdown
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/40 border border-emerald-500/20 px-2 py-0.5 rounded-md">
            {total_booked_visits} Total
          </span>
        </div>

        <div className="space-y-2.5">
          {/* Scheduled */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#090D16]/60 border border-[#1E293B]/70">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="text-xs text-slate-300 font-medium">Scheduled & Upcoming</span>
            </div>
            <span className="text-xs font-bold text-emerald-400">
              {visits_breakdown.scheduled}
            </span>
          </div>

          {/* Completed */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#090D16]/60 border border-[#1E293B]/70">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" />
              <span className="text-xs text-slate-300 font-medium">Walkthroughs Completed</span>
            </div>
            <span className="text-xs font-bold text-sky-400">
              {visits_breakdown.completed}
            </span>
          </div>

          {/* Rescheduled / Modified */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#090D16]/60 border border-[#1E293B]/70">
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs text-slate-300 font-medium">Rescheduled Slots</span>
            </div>
            <span className="text-xs font-bold text-amber-400">
              {visits_breakdown.rescheduled}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#1E293B]/70 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Deterministic Calendar Sync
          </span>
          <span className="text-slate-500">Google Cal + IST</span>
        </div>
      </div>

      {/* 2. Visual Pipeline Funnel Overview */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#101424] to-[#0A101D] border border-sky-500/20 p-5 shadow-xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              Pipeline Stage Velocity
            </h3>
          </div>
          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded uppercase tracking-wider">
            Live Funnel
          </span>
        </div>

        <p className="text-[11px] text-slate-400 mb-4 leading-relaxed">
          Lead triage across conversion stages with interactive site visit Kanban operations.
        </p>

        {/* Funnel Stage Flow preview */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#090D16]/70 border border-[#1E293B]">
            <span className="text-slate-300 font-medium flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-slate-500"></span> 1. Inbound Leads
            </span>
            <span className="font-bold text-slate-200">{total_leads}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#090D16]/70 border border-[#1E293B]">
            <span className="text-slate-300 font-medium flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400"></span> 2. Qualified (Warm/Hot)
            </span>
            <span className="font-bold text-amber-400">
              {qualification_breakdown.hot + qualification_breakdown.warm}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#090D16]/70 border border-[#1E293B]">
            <span className="text-slate-300 font-medium flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400"></span> 3. Site Visit Booked
            </span>
            <span className="font-bold text-emerald-400">{total_booked_visits}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#090D16]/70 border border-[#1E293B]">
            <span className="text-slate-300 font-medium flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-violet-400"></span> 4. Negotiation & Closing
            </span>
            <span className="font-bold text-violet-400">Active</span>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="mt-4 pt-4 border-t border-[#1E293B] grid grid-cols-2 gap-2">
          <Link
            href="/dashboard/inbox"
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0284C7]/15 hover:bg-[#0284C7]/25 border border-[#0284C7]/30 text-sky-400 text-xs font-semibold transition-colors"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Open Inbox</span>
          </Link>
          <Link
            href="/dashboard/inventory"
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Inventory</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export { SiteVisitFunnelBoard } from "./SiteVisitFunnelBoard";

