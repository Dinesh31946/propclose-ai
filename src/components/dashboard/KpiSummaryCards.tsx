"use client";

import React from "react";
import Link from "next/link";
import { Users, Flame, Calendar, TrendingUp, ArrowUpRight, CheckCircle2 } from "lucide-react";
import type { AnalyticsMetrics } from "@/types/database";

interface KpiSummaryCardsProps {
  metrics: AnalyticsMetrics | null;
  isLoading: boolean;
}

export function KpiSummaryCards({ metrics, isLoading }: KpiSummaryCardsProps) {
  if (isLoading || !metrics) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-5 rounded-2xl bg-[#0F172A]/80 border border-[#1E293B] shadow-lg animate-pulse flex flex-col justify-between h-[190px]"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-28 bg-slate-800 rounded-md"></div>
              <div className="h-10 w-10 bg-slate-800 rounded-xl"></div>
            </div>
            <div className="space-y-2">
              <div className="h-9 w-20 bg-slate-800 rounded-md"></div>
              <div className="h-3 w-36 bg-slate-800 rounded-md"></div>
            </div>
            <div className="h-2 w-full bg-slate-800 rounded-full"></div>
          </div>
        ))}
      </div>
    );
  }

  const {
    total_leads,
    hot_leads_count,
    scheduled_visits_count,
    completed_visits_count,
    total_booked_visits,
    conversion_rate,
    qualification_breakdown,
  } = metrics;

  // Percentage distribution of qualifications for the mini progress bar
  const hotPct = total_leads > 0 ? (qualification_breakdown.hot / total_leads) * 100 : 0;
  const warmPct = total_leads > 0 ? (qualification_breakdown.warm / total_leads) * 100 : 0;
  const coldPct = total_leads > 0 ? (qualification_breakdown.cold / total_leads) * 100 : 0;

  // Conversion rate clamped for radial/gauge stroke
  const clampedRate = Math.min(Math.max(conversion_rate, 0), 100);
  const gaugeCircumference = 2 * Math.PI * 18; // radius = 18
  const gaugeOffset = gaugeCircumference - (clampedRate / 100) * gaugeCircumference;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
      {/* 1. Total Active Leads */}
      <div className="group relative p-5 rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] hover:border-sky-500/40 shadow-xl transition-all duration-300 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-slate-400">
              Total Active Leads
            </span>
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shadow-sm shadow-sky-500/10 group-hover:scale-105 transition-transform">
              <Users className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white tracking-tight">
              {total_leads}
            </span>
            <span className="text-xs text-slate-400 font-medium">pipeline leads</span>
          </div>

          {/* Qualification breakdown indicator */}
          <div className="mt-3">
            <div className="h-2 w-full bg-slate-800/80 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${hotPct}%` }}
                className="bg-rose-500 h-full transition-all duration-500"
                title={`HOT: ${qualification_breakdown.hot}`}
              />
              <div
                style={{ width: `${warmPct}%` }}
                className="bg-amber-400 h-full transition-all duration-500"
                title={`WARM: ${qualification_breakdown.warm}`}
              />
              <div
                style={{ width: `${coldPct}%` }}
                className="bg-slate-600 h-full transition-all duration-500"
                title={`COLD: ${qualification_breakdown.cold}`}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                <span className="text-slate-300 font-semibold">{qualification_breakdown.hot}</span> Hot
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400"></span>
                <span className="text-slate-300 font-semibold">{qualification_breakdown.warm}</span> Warm
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-slate-600"></span>
                <span className="text-slate-300 font-semibold">{qualification_breakdown.cold}</span> Cold
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#1E293B]/70 flex items-center justify-between text-[11px] text-slate-400">
          <span>Inbound WhatsApp & Portals</span>
          <Link
            href="/dashboard/inbox"
            className="text-sky-400 hover:text-sky-300 flex items-center gap-0.5 font-medium transition-colors"
          >
            Inbox <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 2. HOT Pipeline Leads (Rose/Red Flame Styling) */}
      <div className="group relative p-5 rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#15101E] to-rose-950/30 border border-rose-500/30 hover:border-rose-500/60 shadow-xl shadow-rose-950/20 transition-all duration-300 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-rose-300/90">
              HOT Pipeline Leads
            </span>
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shadow-md shadow-rose-500/20 group-hover:scale-105 transition-transform">
              <Flame className="h-5 w-5 fill-rose-500/20 text-rose-400" />
            </div>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300 tracking-tight">
              {hot_leads_count}
            </span>
            <span className="text-xs text-rose-300/80 font-medium">ready buyers</span>
          </div>

          {/* Urgent Readiness Status */}
          <div className="mt-3">
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              </span>
              <span className="text-[11px] font-semibold text-rose-300 truncate">
                Immediate Purchase (0-3 Mos)
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400 leading-tight">
              High budget verification & verified walkthrough requests
            </p>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-rose-500/20 flex items-center justify-between text-[11px] text-rose-300/80">
          <span>Prioritize follow-ups</span>
          <Link
            href="/dashboard/inbox"
            className="text-rose-400 hover:text-rose-300 flex items-center gap-0.5 font-semibold transition-colors"
          >
            Review HOT <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 3. Scheduled Site Visits (Emerald Calendar Styling) */}
      <div className="group relative p-5 rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#0E1A1A] to-emerald-950/30 border border-emerald-500/30 hover:border-emerald-500/60 shadow-xl shadow-emerald-950/20 transition-all duration-300 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-emerald-300/90">
              Scheduled Site Visits
            </span>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <Calendar className="h-5 w-5 text-emerald-400" />
            </div>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 tracking-tight">
              {scheduled_visits_count}
            </span>
            <span className="text-xs text-emerald-300/80 font-medium">upcoming visits</span>
          </div>

          {/* Walkthrough metrics */}
          <div className="mt-3">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-medium text-emerald-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>{completed_visits_count} Completed</span>
              </span>
              <span className="text-emerald-400 font-bold">{total_booked_visits} Total Booked</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400 leading-tight">
              Autonomous slot booking via WhatsApp & Google Calendar
            </p>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-emerald-500/20 flex items-center justify-between text-[11px] text-emerald-300/80">
          <span>Calendar Confirmed</span>
          <Link
            href="/dashboard/inbox"
            className="text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 font-semibold transition-colors"
          >
            View Schedule <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 4. Visit Conversion Rate (Percentage Gauge Styling) */}
      <div className="group relative p-5 rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#141226] to-violet-950/30 border border-violet-500/30 hover:border-violet-500/60 shadow-xl shadow-violet-950/20 transition-all duration-300 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-violet-300/90">
              Visit Conversion Rate
            </span>
            <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400 shadow-md shadow-violet-500/20 group-hover:scale-105 transition-transform">
              <TrendingUp className="h-5 w-5 text-violet-400" />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-violet-400 via-purple-300 to-indigo-300 tracking-tight">
                  {conversion_rate}%
                </span>
              </div>
              <span className="text-[11px] text-violet-300/80 font-medium">
                {total_booked_visits} of {total_leads} leads booked
              </span>
            </div>

            {/* Circular Gauge */}
            <div className="relative h-12 w-12 flex items-center justify-center shrink-0">
              <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="transparent"
                  stroke="#1E293B"
                  strokeWidth="3.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="transparent"
                  stroke="url(#conversionGradient)"
                  strokeWidth="3.5"
                  strokeDasharray={gaugeCircumference}
                  strokeDashoffset={gaugeOffset}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
                <defs>
                  <linearGradient id="conversionGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#A855F7" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute text-[10px] font-bold text-slate-200">
                {Math.round(clampedRate)}%
              </span>
            </div>
          </div>

          <div className="mt-3">
            <div className="px-2.5 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20 text-[11px] text-violet-300 font-medium">
              ⚡ AI SDR Benchmark: High Velocity
            </div>
            <p className="mt-2 text-[11px] text-slate-400 leading-tight">
              Formula: (Total Booked / Total Leads) × 100
            </p>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-violet-500/20 flex items-center justify-between text-[11px] text-violet-300/80">
          <span>Zero Hallucination</span>
          <span className="text-violet-400 font-semibold">Autonomous Funnel</span>
        </div>
      </div>
    </div>
  );
}

