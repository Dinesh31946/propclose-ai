"use client";

import React, { useState } from "react";
import { ShieldAlert, Copy, Check, X } from "lucide-react";

interface RlsNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RLS_SQL_SCRIPT = `-- Supabase Storage & Row Level Security (RLS) Setup for PropClose AI
-- Run this in your Supabase SQL Editor:

-- 1. Ensure Demo Broker exists
INSERT INTO public.brokers (id, email, full_name, phone_number)
VALUES ('00000000-0000-0000-0000-000000000001', 'demo.broker@propclose.ai', 'Prime Broker (Demo)', '+919876543210')
ON CONFLICT (id) DO NOTHING;

-- 2. Configure RLS Policies for Properties Table
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read access to properties" ON public.properties FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow insert access to properties" ON public.properties FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow update access to properties" ON public.properties FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow delete access to properties" ON public.properties FOR DELETE TO anon, authenticated USING (true);

-- 3. Configure Supabase Storage Bucket ('brochures')
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('brochures', 'brochures', true, 52428800, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE POLICY "Public can view brochures" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'brochures');
CREATE POLICY "Public can upload brochures" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'brochures');
CREATE POLICY "Public can update brochures" ON storage.objects FOR UPDATE TO anon, authenticated USING (bucket_id = 'brochures');
CREATE POLICY "Public can delete brochures" ON storage.objects FOR DELETE TO anon, authenticated USING (bucket_id = 'brochures');`;

export function RlsNoticeModal({ isOpen, onClose }: RlsNoticeModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(RLS_SQL_SCRIPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-[#1E293B] bg-[#0F172A] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between border-b border-[#1E293B] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                Supabase Storage & RLS Setup Notice
              </h3>
              <p className="text-xs text-slate-400">
                Grant anonymous/authenticated access to the `brochures` bucket and `properties` table.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">
            By default, Supabase applies strict Row-Level Security (RLS) on newly created tables and storage buckets. PropClose AI includes an automatic server-admin proxy fallback, but for optimal performance and direct client-side storage uploads via <code className="rounded bg-[#090D16] px-1.5 py-0.5 text-sky-400 font-mono">supabase.storage.from(&apos;brochures&apos;).upload(...)</code>, execute this one-time SQL script in your Supabase dashboard:
          </p>

          <div className="relative rounded-lg border border-[#1E293B] bg-[#090D16] p-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#1E293B] mb-2 text-[11px] text-slate-400 font-mono">
              <span>SQL Editor Query</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded bg-[#1E293B] px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy SQL</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-60 overflow-y-auto text-[11px] text-slate-300 font-mono whitespace-pre-wrap leading-relaxed select-all">
              {RLS_SQL_SCRIPT}
            </pre>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-500">
              File reference: <code className="text-slate-400">supabase/migrations/20261103_inventory_rls_setup.sql</code>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
