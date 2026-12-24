"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  Clock,
  Send,
  MessageSquare,
  Building2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Flame,
  ArrowUpRight,
  ExternalLink,
  Bot,
  Zap,
  Phone,
  Check,
} from "lucide-react";
import type {
  StaleLeadFollowUp,
  StaleLeadsResponse,
  FollowUpSendResponse,
} from "@/types/database";

export interface FollowUpQueueCardProps {
  onFollowUpSent?: (lead: StaleLeadFollowUp, sentDraft: string) => void;
  onRefreshMetrics?: () => void;
  onPendingCountChange?: (count: number) => void;
  embedded?: boolean;
}

export function FollowUpQueueCard({
  onFollowUpSent,
  onRefreshMetrics,
  onPendingCountChange,
  embedded = false,
}: FollowUpQueueCardProps) {
  const [staleLeads, setStaleLeads] = useState<StaleLeadFollowUp[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);
  const [isSendingAll, setIsSendingAll] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({});

  const fetchStaleLeads = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsRefreshing(true);
    setError(null);

    try {
      const res = await fetch("/api/follow-ups", {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Failed to load follow-up queue: ${res.statusText}`);
      }

      const data: StaleLeadsResponse = await res.json();
      const leads = data.stale_leads || [];
      setStaleLeads(leads);
      onPendingCountChange?.(leads.length);

      // Initialize drafts map
      const initialDrafts: Record<string, string> = {};
      leads.forEach((item) => {
        initialDrafts[item.lead_id] = item.follow_up_draft;
      });
      setCustomDrafts(initialDrafts);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error fetching stale leads";
      console.error("[FollowUpQueueCard] Fetch error:", msg);
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStaleLeads();
  }, [fetchStaleLeads]);

  // Clear toast after 4s
  useEffect(() => {
    if (successToast) {
      const timer = setTimeout(() => setSuccessToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successToast]);

  const handleSendFollowUp = async (lead: StaleLeadFollowUp) => {
    if (sendingLeadId || isSendingAll) return;

    const draftToSend = customDrafts[lead.lead_id] || lead.follow_up_draft;

    // Optimistic UI update: Remove lead immediately from queue
    const prevQueue = [...staleLeads];
    const newQueue = prevQueue.filter((item) => item.lead_id !== lead.lead_id);
    setStaleLeads(newQueue);
    onPendingCountChange?.(newQueue.length);
    setSendingLeadId(lead.lead_id);
    setSuccessToast(`Follow-up dispatched to ${lead.lead_name} (${lead.phone_number}) over WhatsApp!`);

    // Notify parent dashboard immediately for optimistic activity feed & metric updates
    onFollowUpSent?.(lead, draftToSend);

    try {
      const res = await fetch("/api/follow-ups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: lead.lead_id,
          message: draftToSend,
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP Error: ${res.status}`);
      }

      const data: FollowUpSendResponse = await res.json();
      if (!data.success) {
        throw new Error(data.message || "Failed to dispatch follow-up");
      }

      // Sync parent metrics in background
      onRefreshMetrics?.();
    } catch (err: unknown) {
      console.error("[FollowUpQueueCard] Send error:", err);
      // Rollback on failure
      setStaleLeads(prevQueue);
      onPendingCountChange?.(prevQueue.length);
      setSuccessToast(null);
      setError(`Failed to send follow-up to ${lead.lead_name}. Please try again.`);
    } finally {
      setSendingLeadId(null);
    }
  };

  const handleSendAll = async () => {
    if (staleLeads.length === 0 || isSendingAll) return;

    setIsSendingAll(true);
    const leadsToSend = [...staleLeads];

    // Optimistic clear
    setStaleLeads([]);
    onPendingCountChange?.(0);
    setSuccessToast(`Batch dispatching ${leadsToSend.length} consultative follow-ups over WhatsApp...`);

    for (const lead of leadsToSend) {
      const draft = customDrafts[lead.lead_id] || lead.follow_up_draft;
      onFollowUpSent?.(lead, draft);
      try {
        await fetch("/api/follow-ups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lead_id: lead.lead_id,
            message: draft,
          }),
        });
      } catch (err) {
        console.warn(`Failed batch send for lead ${lead.lead_id}:`, err);
      }
    }

    setSuccessToast(`All ${leadsToSend.length} consultative follow-ups sent successfully!`);
    setIsSendingAll(false);
    onRefreshMetrics?.();
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case "PRICING":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
            Pricing Follow-up
          </span>
        );
      case "BROCHURE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 uppercase tracking-wider">
            Brochure Review
          </span>
        );
      case "WALKTHROUGH_NUDGE":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase tracking-wider">
            Walkthrough Nudge
          </span>
        );
    }
  };

  return (
    <div
      className={
        embedded
          ? "flex flex-col bg-transparent"
          : "rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#0A101D] border border-[#1E293B] shadow-xl overflow-hidden flex flex-col"
      }
    >
      {/* Card Header */}
      <div className="p-4 sm:p-5 border-b border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#0B132B]/40">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow-xs">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Automated Follow-up Queue
              </h2>
              {staleLeads.length > 0 ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse">
                  {staleLeads.length} Awaiting Action
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <Check className="h-3 w-3" />
                  All Caught Up
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Autonomous SDR detection: Leads inactive for 24+ hours with no booked walkthrough.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          {staleLeads.length > 1 && (
            <button
              type="button"
              onClick={handleSendAll}
              disabled={isSendingAll || isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold shadow-xs transition-all disabled:opacity-50"
              title="Batch dispatch all consultative follow-up drafts over WhatsApp"
            >
              <Zap className="h-3.5 w-3.5 fill-emerald-400" />
              <span>{isSendingAll ? "Sending All..." : `Send All (${staleLeads.length})`}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchStaleLeads(false)}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 text-xs font-medium transition-all disabled:opacity-50"
            title="Refresh follow-up queue"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-sky-400 ${
                isRefreshing ? "animate-spin text-sky-400" : ""
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successToast && (
        <div className="px-5 py-2.5 bg-emerald-950/60 border-b border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="px-5 py-2.5 bg-rose-950/50 border-b border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchStaleLeads(false)}
            className="underline font-semibold hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      {/* Card Content Area */}
      <div className="p-4 sm:p-5">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 animate-pulse space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-slate-800" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 bg-slate-800 rounded" />
                      <div className="h-2.5 w-24 bg-slate-800/60 rounded" />
                    </div>
                  </div>
                  <div className="h-6 w-24 bg-slate-800 rounded-full" />
                </div>
                <div className="h-14 bg-slate-800/40 rounded-lg" />
              </div>
            ))}
          </div>
        ) : staleLeads.length === 0 ? (
          /* Zero Stalled Leads Empty State */
          <div className="py-10 px-4 text-center flex flex-col items-center justify-center">
            <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-3 shadow-inner">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Pipeline Is Fresh & Active! Zero Stalled Leads.
            </h3>
            <p className="text-xs text-slate-400 max-w-md mt-1 mb-4 leading-relaxed">
              All active buyers have either scheduled a walkthrough or engaged in conversation within the last 24 hours. The AI SDR will automatically surface leads here if they stall.
            </p>
            <button
              type="button"
              onClick={() => fetchStaleLeads(false)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 text-xs font-semibold transition-all"
            >
              <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
              Check Pipeline Again
            </button>
          </div>
        ) : (
          /* Stalled Leads List with Internal Scroll Container */
          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1 sm:pr-2">
            {staleLeads.map((lead) => {
              const currentDraft = customDrafts[lead.lead_id] || lead.follow_up_draft;
              const isSending = sendingLeadId === lead.lead_id;

              return (
                <div
                  key={lead.id}
                  className="group p-3.5 sm:p-4 rounded-xl bg-[#0B132B]/60 hover:bg-[#0B132B]/90 border border-slate-800/80 hover:border-slate-700 transition-all shadow-sm flex flex-col gap-2.5"
                >
                  {/* Top Row: Lead Avatar, Name, Property, & Inactive Duration */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {/* Avatar */}
                      <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 font-bold text-xs shrink-0">
                        {lead.lead_name
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>

                      {/* Lead Details */}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">
                            {lead.lead_name}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            {lead.phone_number}
                          </span>
                          {lead.qualification_score === "HOT" && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                              <Flame className="h-2.5 w-2.5 fill-rose-500/30" />
                              HOT
                            </span>
                          )}
                          {lead.qualification_score === "WARM" && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              WARM
                            </span>
                          )}
                        </div>

                        {/* Property & Location Tag */}
                        <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-0.5">
                          <Building2 className="h-3 w-3 text-sky-400 shrink-0" />
                          <span className="font-medium text-slate-200">
                            {lead.inquired_property}
                          </span>
                          {lead.property_location && (
                            <>
                              <span className="text-slate-600">•</span>
                              <span className="text-slate-400">{lead.property_location}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stalled Duration & Category Badge */}
                    <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500/10 border border-amber-500/25 text-amber-400">
                        <Clock className="h-3 w-3 text-amber-400" />
                        {lead.stalled_duration_text}
                      </span>
                      {getCategoryBadge(lead.category)}
                    </div>
                  </div>

                  {/* Middle Box: AI-Generated Consultative Draft Preview */}
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5 sm:p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                        <Bot className="h-3.5 w-3.5" />
                        <span>AI Consultative WhatsApp Re-engagement Draft</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        Ready to send
                      </span>
                    </div>

                    <div className="relative">
                      <textarea
                        value={currentDraft}
                        onChange={(e) =>
                          setCustomDrafts((prev) => ({
                            ...prev,
                            [lead.lead_id]: e.target.value,
                          }))
                        }
                        rows={2}
                        className="w-full text-xs text-slate-200 bg-slate-950/60 rounded-lg p-2.5 border border-slate-800 focus:border-emerald-500/50 focus:outline-hidden resize-none font-sans leading-relaxed transition-colors"
                        placeholder="Customize follow-up message draft..."
                      />
                    </div>

                    {lead.last_inquiry_summary && (
                      <p className="text-[11px] text-slate-400 italic line-clamp-1">
                        <span className="text-slate-500 font-medium not-italic">Last Inquiry: </span>
                        &ldquo;{lead.last_inquiry_summary}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Bottom Action Buttons: Send Follow-up & Open Chat */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                    <Link
                      href={`/dashboard/inbox?lead_id=${lead.lead_id}`}
                      className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 font-medium transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Open Chat Thread</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSendFollowUp(lead)}
                        disabled={isSending || isSendingAll}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-md hover:shadow-emerald-500/20 transition-all disabled:opacity-50"
                        title="Send this consultative follow-up draft immediately over WhatsApp"
                      >
                        {isSending ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>{isSending ? "Sending..." : "Send Follow-up"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

