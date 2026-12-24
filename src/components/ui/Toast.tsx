"use client";

import React from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "info" | "success" | "error" | "loading";
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === "success";
        const isError = toast.type === "error";
        const isLoading = toast.type === "loading";

        let borderClass = "border-sky-500/30";
        const bgClass = "bg-[#0F172A]/95";
        let textClass = "text-sky-300";

        if (isSuccess) {
          borderClass = "border-emerald-500/30";
          textClass = "text-emerald-400";
        } else if (isError) {
          borderClass = "border-rose-500/30";
          textClass = "text-rose-400";
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${borderClass} ${bgClass} p-3.5 shadow-xl backdrop-blur-md transition-all duration-200 animate-in fade-in slide-in-from-bottom-2`}
          >
            <div className="shrink-0 mt-0.5">
              {isLoading && (
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              )}
              {isSuccess && (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
              {isError && <AlertCircle className="h-4 w-4 text-rose-400" />}
              {toast.type === "info" && (
                <Sparkles className="h-4 w-4 text-sky-400" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              {toast.title && (
                <h5 className="text-xs font-semibold text-white leading-tight">
                  {toast.title}
                </h5>
              )}
              <p className={`text-xs ${textClass} leading-snug mt-0.5`}>
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="shrink-0 p-1 rounded-md text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors cursor-pointer"
              aria-label="Dismiss toast"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

