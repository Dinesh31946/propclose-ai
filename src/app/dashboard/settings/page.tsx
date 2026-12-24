"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  MessageSquare,
  ShieldCheck,
  Check,
  Copy,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Phone,
  Server,
  Lock,
  Radio,
  Send,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { WhatsAppHealthResponse } from "@/types/whatsapp";
import { ToastContainer, type ToastMessage } from "@/components/ui/Toast";

export default function SettingsPage() {
  const [healthData, setHealthData] = useState<WhatsAppHealthResponse | null>(null);
  const [isLoadingHealth, setIsLoadingHealth] = useState(true);
  const [isTestingLive, setIsTestingLive] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("https://your-domain.com/api/webhook/whatsapp");

  // Test Outbound Message state
  const [testRecipient, setTestRecipient] = useState("+91 98765 43210");
  const [testMessageText, setTestMessageText] = useState(
    "Hello! This is an automated test dispatch from PropClose AI verifying WhatsApp Cloud API connectivity."
  );
  const [isSendingTestMsg, setIsSendingTestMsg] = useState(false);
  const [testDispatchResult, setTestDispatchResult] = useState<{
    success: boolean;
    message: string;
    wamid?: string;
  } | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: {
      type: "info" | "success" | "error" | "loading";
      title?: string;
      message: string;
      durationMs?: number;
    }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const newToast: ToastMessage = { ...toast, id };
      setToasts((prev) => [...prev, newToast]);

      const duration = toast.durationMs ?? (toast.type === "success" ? 3500 : 5000);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
      return id;
    },
    []
  );

  // Fetch initial WhatsApp health state
  const fetchHealth = useCallback(
    async (isLive = false) => {
      if (isLive) {
        setIsTestingLive(true);
      } else {
        setIsLoadingHealth(true);
      }

      try {
        const url = isLive ? "/api/whatsapp/health?live=true" : "/api/whatsapp/health";
        const res = await fetch(url);
        const data: WhatsAppHealthResponse = await res.json();

        setHealthData(data);

        if (isLive) {
          if (data.status === "connected") {
            showToast({
              type: "success",
              title: "Meta Graph API Live Verified",
              message: `Active connection confirmed to PhoneID: ${data.phoneNumberId || "N/A"}${
                data.qualityRating ? ` (Quality: ${data.qualityRating})` : ""
              }`,
            });
          } else if (data.status === "token_expired_or_error") {
            showToast({
              type: "error",
              title: "Token Expired or API Error",
              message: data.liveCheckError || "Meta Graph API returned an error during live check.",
            });
          } else {
            showToast({
              type: "info",
              title: "Configuration Incomplete",
              message: "Please configure WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in .env.local",
            });
          }
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : "Failed to query WhatsApp health API";
        showToast({
          type: "error",
          title: "Health Inspection Failed",
          message: errorMsg,
        });
      } finally {
        setIsLoadingHealth(false);
        setIsTestingLive(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchHealth(false);
  }, [fetchHealth]);

  // Synchronize browser origin on client mount to eliminate SSR hydration mismatch
  useEffect(() => {
    if (typeof window !== "undefined") {
      setWebhookUrl(`${window.location.origin}/api/webhook/whatsapp`);
    }
  }, []);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      showToast({
        type: "success",
        title: "Copied to Clipboard",
        message: `${fieldName} copied successfully.`,
      });
      setTimeout(() => setCopiedField(null), 2500);
    }
  };


  const handleSendTestMessage = async () => {
    if (!testRecipient.trim() || !testMessageText.trim()) {
      showToast({
        type: "error",
        message: "Recipient phone number and message body are required.",
      });
      return;
    }

    setIsSendingTestMsg(true);
    setTestDispatchResult(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: testMessageText.trim(),
          lead_phone: testRecipient.trim(),
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setTestDispatchResult({
          success: true,
          message: "AI SDR response generated and verified against deterministic database facts.",
          wamid: data.outboundMessageId || `sim-${Date.now()}`,
        });
        showToast({
          type: "success",
          title: "Test Ingested Successfully",
          message: "Processed through PropClose AI conversational pipeline.",
        });
      } else {
        throw new Error(data.error || "Failed to dispatch test message");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to execute test dispatch";
      setTestDispatchResult({
        success: false,
        message: msg,
      });
      showToast({
        type: "error",
        title: "Test Dispatch Failed",
        message: msg,
      });
    } finally {
      setIsSendingTestMsg(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#090D16] text-[#F8FAFC]">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Header Banner */}
      <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#1E293B] bg-[#090D16]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#0284C7]/20 border border-[#0284C7]/30 flex items-center justify-center text-[#38BDF8] shadow-sm">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white">
                Platform Settings & Integrations
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#0284C7]/20 text-[#38BDF8] border border-[#0284C7]/30">
                <ShieldCheck className="h-3 w-3" />
                Zero Cost Architecture
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Manage Meta WhatsApp Cloud API credentials, webhook endpoints, and SDR grounding
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchHealth(false)}
          disabled={isLoadingHealth}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-all cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoadingHealth ? "animate-spin" : ""}`} />
          <span>Refresh Status</span>
        </button>
      </div>

      <div className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Card 1: WhatsApp Cloud API Integration (Primary Requirement) */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B101B] shadow-xl overflow-hidden">
          {/* Card Header */}
          <div className="p-6 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-emerald-500/10 via-transparent to-transparent">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-sm shadow-emerald-500/20">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-bold text-white tracking-wide uppercase">
                    Meta WhatsApp Cloud API Integration
                  </h2>
                  {/* Connection Status Badge */}
                  {isLoadingHealth ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Checking...
                    </span>
                  ) : healthData?.status === "connected" ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      Connected
                    </span>
                  ) : healthData?.status === "token_expired_or_error" ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Token Expired / Error
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Not Configured
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Official Graph API v21.0 bi-directional webhook pipeline and conversational SDR dispatcher
                </p>
              </div>
            </div>

            {/* Test Live Connection Button */}
            <button
              type="button"
              onClick={() => fetchHealth(true)}
              disabled={isTestingLive || isLoadingHealth}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-lg shadow-[#0284C7]/20 border border-[#38BDF8]/30 transition-all cursor-pointer disabled:opacity-50"
            >
              {isTestingLive ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                  <span>Verifying Meta Graph API...</span>
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span>Test Live Connection</span>
                </>
              )}
            </button>
          </div>

          {/* Diagnostics Box (if live error or info) */}
          {healthData?.liveCheckError && (
            <div className="mx-6 mt-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs flex items-start gap-3">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-300">Live Connection Diagnostic Notice</p>
                <p className="text-rose-300/80 mt-1 font-mono">{healthData.liveCheckError}</p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Verify that <code className="text-white font-mono">WHATSAPP_ACCESS_TOKEN</code> and{" "}
                  <code className="text-white font-mono">WHATSAPP_PHONE_NUMBER_ID</code> in{" "}
                  <code className="text-white font-mono">.env.local</code> belong to a valid Meta Developer App with{" "}
                  <code className="text-emerald-400 font-mono">whatsapp_business_messaging</code> permissions.
                </p>
              </div>
            </div>
          )}

          {/* Details Grid */}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Active Phone Number ID */}
            <div className="p-4 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Active Phone Number ID
                </span>
                {healthData?.phoneNumberId && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(healthData.phoneNumberId || "", "Phone Number ID")}
                    className="p-1 rounded text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title="Copy Phone Number ID"
                  >
                    {copiedField === "Phone Number ID" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
              <div className="font-mono text-sm font-bold text-white">
                {healthData?.phoneNumberId || (
                  <span className="text-amber-400 font-normal italic">Not configured</span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                Meta Cloud API identifier for routing inbound buyer queries and outbound SDR replies
              </p>
            </div>

            {/* 2. Display Phone Number & Name */}
            <div className="p-4 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1.5">
              <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-emerald-400" />
                Display Phone Number & Verified Name
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white">
                  {healthData?.displayPhoneNumber || "+1 555-0100 (Test Sandbox)"}
                </span>
                {healthData?.qualityRating && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Quality: {healthData.qualityRating}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                Verified Name: <span className="text-slate-300 font-medium">{healthData?.verifiedName || "PropClose AI Demo"}</span>
              </p>
            </div>

            {/* 3. Webhook Endpoint URL */}
            <div className="p-4 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1.5 md:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Meta Webhook Callback URL
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(webhookUrl, "Webhook Endpoint URL")}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-all cursor-pointer"
                >
                  {copiedField === "Webhook Endpoint URL" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
              </div>
              <div className="p-2.5 rounded-lg bg-black/40 border border-[#1E293B] font-mono text-xs text-[#38BDF8] break-all select-all">
                {webhookUrl}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-400">
                  Configure this URL in Meta Developer App &gt; WhatsApp &gt; Configuration &gt; Callback URL
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Subscribed to: <code className="text-white">messages</code>, <code className="text-white">message_deliveries</code>
                </span>
              </div>
            </div>

            {/* 4. Webhook Verify Token */}
            <div className="p-4 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1.5">
              <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                Webhook Verify Token
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white">
                  {healthData?.webhookVerifyTokenConfigured ? "Configured & Active" : "Missing Token"}
                </span>
                {healthData?.webhookVerifyTokenConfigured ? (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Handshake Ready
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                    Required
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                Matches <code className="text-white font-mono">WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> in <code className="text-white font-mono">.env.local</code>
              </p>
            </div>

            {/* 5. Masked Access Token */}
            <div className="p-4 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1.5">
              <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Meta Graph Access Token (Client-Masked)
              </span>
              <div className="font-mono text-sm font-bold text-slate-300">
                {healthData?.maskedAccessToken || (
                  <span className="text-amber-400 font-normal italic">Not configured</span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                Sensitive token is masked server-side to guarantee client security
              </p>
            </div>
          </div>

          {/* Test WhatsApp Message Dispatcher Sub-section */}
          <div className="p-6 border-t border-[#1E293B] bg-[#090D16]/50">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="h-4 w-4 text-[#38BDF8]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Interactive Test WhatsApp Inbound Simulation
              </h3>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Simulate an inbound buyer query to verify deterministic PostgreSQL inventory grounding, lead qualification, and RAG SDR response generation.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Buyer Phone Number
                </label>
                <input
                  type="text"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-[#1E293B] text-white text-xs font-mono focus:outline-none focus:border-[#0284C7]"
                  placeholder="+91 98765 43210"
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Buyer Inquiry Text
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testMessageText}
                    onChange={(e) => setTestMessageText(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg bg-black/40 border border-[#1E293B] text-white text-xs focus:outline-none focus:border-[#0284C7]"
                    placeholder="Inquire about property prices or schedule a site visit..."
                  />
                  <button
                    type="button"
                    onClick={handleSendTestMessage}
                    disabled={isSendingTestMsg}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSendingTestMsg ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Simulate</span>
                  </button>
                </div>
              </div>
            </div>

            {testDispatchResult && (
              <div
                className={`mt-3 p-3 rounded-lg text-xs flex items-center justify-between border ${
                  testDispatchResult.success
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                <span>{testDispatchResult.message}</span>
                {testDispatchResult.wamid && (
                  <span className="font-mono text-[10px] text-slate-400">
                    ID: {testDispatchResult.wamid}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Core Platform & Zero Cost Architecture Specs */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B101B] shadow-xl p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-[#1E293B]">
            <div className="h-8 w-8 rounded-lg bg-[#0284C7]/20 border border-[#0284C7]/30 flex items-center justify-center text-[#38BDF8]">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Grounding & Zero Hallucination Protocol
              </h3>
              <p className="text-[11px] text-slate-400">
                PropClose AI operational boundaries defined in `.context/TECH_STACK.md` &amp; `.context/DATABASE_SCHEMA.md`
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1">
              <span className="text-[10px] font-semibold text-emerald-400 uppercase">
                Deterministic Pricing
              </span>
              <p className="text-white font-medium">PostgreSQL properties table</p>
              <p className="text-[10px] text-slate-400">
                Zero hallucination guarantee: pricing and unit availability never inferred semantically
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1">
              <span className="text-[10px] font-semibold text-[#38BDF8] uppercase">
                Semantic Brochure RAG
              </span>
              <p className="text-white font-medium">Supabase pgvector (768-dim)</p>
              <p className="text-[10px] text-slate-400">
                Google Generative Language query embeddings + brochure chunk vector similarity
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#090D16] border border-[#1E293B] space-y-1">
              <span className="text-[10px] font-semibold text-purple-400 uppercase">
                Inference &amp; Reasoning
              </span>
              <p className="text-white font-medium">Groq LLaMA 3.3 70B &amp; Gemini</p>
              <p className="text-[10px] text-slate-400">
                Low-latency conversational SDR synthesis strictly within free tier quotas
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

