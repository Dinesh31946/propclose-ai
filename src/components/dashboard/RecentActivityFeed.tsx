"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Flame,
  Calendar,
  CheckCircle2,
  Users,
  ArrowUpRight,
  Clock,
  Send,
} from "lucide-react";
import type { RecentActivityItem, ActivityBadgeVariant } from "@/types/database";

interface RecentActivityFeedProps {
  activities: RecentActivityItem[];
  isLoading: boolean;
}

function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Recent";
  }
}

function getBadgeClasses(variant: ActivityBadgeVariant): string {
  switch (variant) {
    case "rose":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    case "emerald":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    case "amber":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    case "sky":
      return "bg-sky-500/15 text-sky-400 border-sky-500/30";
    case "purple":
      return "bg-purple-500/15 text-purple-400 border-purple-500/30";
    case "slate":
    default:
      return "bg-slate-800 text-slate-400 border-slate-700/60";
  }
}

function getActivityIcon(activity: RecentActivityItem) {
  if (activity.type === "FOLLOWUP_SENT") {
    return (
      <div className="h-9 w-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
        <Send className="h-4 w-4" />
      </div>
    );
  }
  if (activity.type === "VISIT_COMPLETED") {
    return (
      <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
        <CheckCircle2 className="h-4 w-4" />
      </div>
    );
  }
  if (activity.type === "VISIT_SCHEDULED") {
    return (
      <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
        <Calendar className="h-4 w-4" />
      </div>
    );
  }
  if (activity.type === "LEAD_QUALIFIED" || activity.badge.label === "HOT") {
    return (
      <div className="h-9 w-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
        <Flame className="h-4 w-4 fill-rose-500/20" />
      </div>
    );
  }
  return (
    <div className="h-9 w-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 shrink-0">
      <Users className="h-4 w-4" />
    </div>
  );
}

export function RecentActivityFeed({ activities, isLoading }: RecentActivityFeedProps) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] shadow-xl overflow-hidden flex flex-col">
      {/* Feed Header */}
      <div className="p-5 border-b border-[#1E293B] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#0284C7]/15 border border-[#0284C7]/30 flex items-center justify-center text-sky-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Recent Pipeline Activity
            </h3>
            <p className="text-xs text-slate-400">
              Live updates on lead qualification and site visit bookings
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-[11px] font-medium text-emerald-400">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
            </span>
            Live Feed
          </span>
        </div>
      </div>

      {/* Activity List */}
      <div className="divide-y divide-[#1E293B]/70 flex-1">
        {isLoading ? (
          <div className="p-4 space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="h-9 w-9 bg-slate-800 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 bg-slate-800 rounded" />
                  <div className="h-3 w-64 bg-slate-800/60 rounded" />
                </div>
                <div className="h-6 w-16 bg-slate-800 rounded-full" />
              </div>
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <Clock className="h-8 w-8 text-slate-600" />
            <p>No recent activity recorded yet.</p>
            <p className="text-slate-500 text-[11px]">
              Simulate incoming WhatsApp buyer queries to see live activity.
            </p>
          </div>
        ) : (
          activities.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:px-5 flex items-start sm:items-center justify-between gap-3 hover:bg-[#1E293B]/30 transition-colors group"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                {getActivityIcon(item)}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-white transition-colors truncate">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 sm:gap-3 shrink-0">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border tracking-wide uppercase ${getBadgeClasses(
                    item.badge.variant
                  )}`}
                >
                  {item.badge.label}
                </span>
                <span className="text-[10px] sm:text-xs text-slate-500 font-medium whitespace-nowrap">
                  {formatRelativeTime(item.timestamp)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Feed Footer */}
      <div className="p-3.5 bg-[#090D16]/50 border-t border-[#1E293B] flex items-center justify-between text-xs text-slate-400 px-5">
        <span className="text-[11px]">Displaying top 5 pipeline state changes</span>
        <Link
          href="/dashboard/inbox"
          className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium transition-colors text-[11px]"
        >
          Open WhatsApp Inbox <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

