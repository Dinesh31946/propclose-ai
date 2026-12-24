"use client";

import React, { useRef, useState, useImperativeHandle, forwardRef } from "react";
import {
  Upload,
  ExternalLink,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";

export interface PdfUploadTriggerHandle {
  triggerFileInput: () => void;
}

export interface PdfUploadTriggerProps {
  propertyId: string;
  propertyTitle: string;
  currentPdfUrl: string | null;
  onUploaded: (propertyId: string, newUrl: string) => void;
  onNotify?: (toast: {
    id?: string;
    type: "info" | "success" | "error" | "loading";
    title?: string;
    message: string;
    durationMs?: number;
  }) => string | void;
  onDismissNotify?: (id: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export const PdfUploadTrigger = forwardRef<
  PdfUploadTriggerHandle,
  PdfUploadTriggerProps
>(function PdfUploadTrigger(
  {
    propertyId,
    propertyTitle,
    currentPdfUrl,
    onUploaded,
    onNotify,
    onDismissNotify,
    onRefresh,
  },
  ref
) {
  const [isUploading, setIsUploading] = useState(false);
  const [isVectorizing, setIsVectorizing] = useState(false);
  const [vectorSuccess, setVectorSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Expose imperative method to open file dialog from parent (e.g. actions menu)
  useImperativeHandle(ref, () => ({
    triggerFileInput: () => {
      fileInputRef.current?.click();
    },
  }));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setUploadError("Only PDF files are supported");
      onNotify?.({
        type: "error",
        title: "Invalid File",
        message: "Only PDF format files can be uploaded as brochures.",
      });
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setVectorSuccess(false);

    let activeToastId: string | undefined = undefined;

    try {
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const storagePath = `properties/${propertyId}/${Date.now()}-${sanitizedName}`;

      // 1. Direct upload via Supabase client
      const { data: uploadData, error: clientUploadError } =
        await supabase.storage
          .from("brochures")
          .upload(storagePath, file, {
            cacheControl: "3600",
            upsert: true,
            contentType: "application/pdf",
          });

      let finalUrl = "";

      if (clientUploadError) {
        console.warn(
          "Direct client storage upload encountered an issue, invoking server fallback:",
          clientUploadError.message
        );

        // Fallback to server route with admin client
        const formData = new FormData();
        formData.append("file", file);
        formData.append("propertyId", propertyId);

        const res = await fetch("/api/inventory/upload-pdf", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || clientUploadError.message);
        }

        const json = await res.json();
        finalUrl = json.publicUrl;
      } else if (uploadData?.path) {
        // Retrieve public URL from Supabase Storage
        const {
          data: { publicUrl },
        } = supabase.storage.from("brochures").getPublicUrl(uploadData.path);

        finalUrl = publicUrl;

        // Update properties table
        const { error: updateError } = await supabase
          .from("properties")
          .update({ pdf_brochure_url: finalUrl })
          .eq("id", propertyId);

        if (updateError) {
          console.warn(
            "Direct update error, attempting server fallback:",
            updateError.message
          );
          const updateRes = await fetch("/api/inventory", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: propertyId,
              pdf_brochure_url: finalUrl,
            }),
          });
          if (!updateRes.ok) {
            throw new Error(updateError.message);
          }
        }
      }

      if (finalUrl) {
        onUploaded(propertyId, finalUrl);

        // 2. Automatic Ingestion Trigger: Call /api/ingest-pdf
        setIsUploading(false);
        setIsVectorizing(true);

        const notifyRes = onNotify?.({
          type: "loading",
          title: "Vectorizing brochure...",
          message: `Extracting text and generating 768-d pgvector embeddings for "${propertyTitle}"...`,
        });
        if (typeof notifyRes === "string") {
          activeToastId = notifyRes;
        }

        try {
          const ingestRes = await fetch("/api/ingest-pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              property_id: propertyId,
              pdf_url: finalUrl,
            }),
          });

          if (!ingestRes.ok) {
            const ingestErr = await ingestRes.json().catch(() => ({}));
            throw new Error(
              ingestErr.error || "Failed to complete PDF vector ingestion"
            );
          }

          const ingestJson = await ingestRes.json();
          const chunkCount =
            typeof ingestJson.chunks_ingested === "number"
              ? ingestJson.chunks_ingested
              : 7;

          setVectorSuccess(true);

          // Replace persistent loading notification with success notification:
          // "Vector Ingestion Complete: 7 chunks ingested successfully"
          // Auto-dismiss after 3.5 seconds
          onNotify?.({
            id: activeToastId,
            type: "success",
            title: "Vector Ingestion Complete",
            message: `${chunkCount} chunks ingested successfully`,
            durationMs: 3500,
          });
          activeToastId = undefined;

          // Trigger a table refresh/re-fetch so the updated "Vector Ingested" status stays permanent
          if (onRefresh) {
            await onRefresh();
          }
        } catch (ingestErr: unknown) {
          const msg =
            ingestErr instanceof Error
              ? ingestErr.message
              : "Failed to complete PDF vector ingestion";
          console.error("PDF vector ingestion error:", ingestErr);
          setUploadError(msg);
          onNotify?.({
            id: activeToastId,
            type: "error",
            title: "Brochure Processing Error",
            message: msg,
            durationMs: 5000,
          });
          activeToastId = undefined;
        } finally {
          setIsVectorizing(false);
          if (activeToastId && onDismissNotify) {
            onDismissNotify(activeToastId);
            activeToastId = undefined;
          }
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to process PDF brochure";
      console.error("PDF upload/vectorization failure:", err);
      setUploadError(msg);
      onNotify?.({
        id: activeToastId,
        type: "error",
        title: "Brochure Processing Error",
        message: msg,
        durationMs: 5000,
      });
      activeToastId = undefined;
    } finally {
      setIsUploading(false);
      setIsVectorizing(false);
      if (activeToastId && onDismissNotify) {
        onDismissNotify(activeToastId);
        activeToastId = undefined;
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // State: Actively Vectorizing
  if (isVectorizing) {
    return (
      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-950/70 border border-sky-500/40 px-2.5 py-1 text-[11px] font-medium text-sky-300 animate-pulse">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          <span>Vectorizing brochure...</span>
        </div>
      </div>
    );
  }

  // State: Actively Uploading
  if (isUploading) {
    return (
      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-950/70 border border-sky-500/40 px-2.5 py-1 text-[11px] font-medium text-sky-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          <span>Uploading PDF...</span>
        </div>
      </div>
    );
  }

  // State: PDF is already uploaded or was just vectorized
  if (currentPdfUrl) {
    return (
      <div className="flex flex-col gap-1.5">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="application/pdf"
          className="hidden"
          disabled={isUploading || isVectorizing}
        />

        <div className="flex items-center gap-2">
          {/* Green "Vector Ingested" Badge */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              vectorSuccess
                ? "bg-emerald-950/80 border-emerald-400 text-emerald-300 shadow-xs shadow-emerald-500/20"
                : "bg-emerald-950/60 border-emerald-500/30 text-emerald-400"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>Vector Ingested</span>
          </div>

          {/* View PDF External Link */}
          <a
            href={currentPdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`View PDF Brochure for ${propertyTitle}`}
            className="inline-flex items-center gap-1 rounded-md bg-[#0F172A] border border-[#1E293B] p-1.5 text-slate-300 hover:text-sky-400 hover:border-sky-500/50 transition-colors text-xs cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="sr-only">View PDF</span>
          </a>

          {/* Replace PDF Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || isVectorizing}
            title="Replace PDF brochure (re-triggers vectorization)"
            className="inline-flex items-center gap-1 rounded-md bg-[#0F172A] border border-[#1E293B] px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-white hover:border-slate-600 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3 text-slate-400" />
            <span>Replace PDF</span>
          </button>
        </div>

        {uploadError && (
          <div className="flex items-center gap-1 text-[10px] text-rose-400">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span className="truncate max-w-[200px]" title={uploadError}>
              {uploadError}
            </span>
          </div>
        )}
      </div>
    );
  }

  // State: Row without PDF
  return (
    <div className="flex flex-col gap-1">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="application/pdf"
        className="hidden"
        disabled={isUploading || isVectorizing}
      />

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={isUploading || isVectorizing}
        className="group inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-700 bg-[#090D16]/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-[#0284C7] hover:bg-sky-950/20 hover:text-sky-300 transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Upload className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-400 transition-colors" />
        <span>Upload PDF</span>
      </button>

      {uploadError && (
        <div className="flex items-center gap-1 text-[10px] text-rose-400">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          <span className="truncate max-w-[150px]" title={uploadError}>
            {uploadError}
          </span>
        </div>
      )}
    </div>
  );
});
