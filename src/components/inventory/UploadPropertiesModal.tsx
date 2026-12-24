"use client";

import React, { useState, useRef } from "react";
import {
  Upload,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ArrowRight,
  Download,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import {
  parsePropertiesFile,
  downloadExcelTemplate,
  formatINR,
  DEFAULT_DEMO_BROKER_ID,
  ParsedPropertyRow,
} from "@/lib/inventory-utils";

interface UploadPropertiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function UploadPropertiesModal({
  isOpen,
  onClose,
  onSuccess,
}: UploadPropertiesModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedPropertyRow[]>([]);
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestSuccessCount, setIngestSuccessCount] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetState = () => {
    setSelectedFile(null);
    setParseError(null);
    setParsedRows([]);
    setIsParsing(false);
    setIsIngesting(false);
    setIngestSuccessCount(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await processFile(e.target.files[0]);
    }
  };

  const processFile = async (file: File) => {
    const validExtensions = [".xlsx", ".xls", ".csv"];
    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");

    if (!validExtensions.includes(ext)) {
      setParseError("Invalid file type. Please upload an Excel (.xlsx, .xls) or CSV file.");
      setSelectedFile(null);
      setParsedRows([]);
      return;
    }

    setSelectedFile(file);
    setIsParsing(true);
    setParseError(null);
    setParsedRows([]);

    try {
      const rows = await parsePropertiesFile(file);
      setParsedRows(rows);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to parse file.";
      setParseError(msg);
      setParsedRows([]);
    } finally {
      setIsParsing(false);
    }
  };

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRowsCount = parsedRows.length - validRows.length;

  const handleIngest = async () => {
    if (validRows.length === 0) return;

    setIsIngesting(true);
    setParseError(null);

    try {
      // 1. Determine broker UUID:
      // Try active Supabase auth session, fallback to default demo broker UUID
      let brokerId = DEFAULT_DEMO_BROKER_ID;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user?.id) {
          brokerId = session.user.id;
        }
      } catch (authErr) {
        console.warn("Auth session check failed, using fallback demo broker ID:", authErr);
      }

      const recordsToInsert = validRows.map((r) => ({
        broker_id: brokerId,
        title: r.title,
        location: r.location,
        configuration: r.configuration,
        carpet_area_sqft: r.carpet_area_sqft,
        price_inr: r.price_inr,
        possession_date: r.possession_date,
        rera_id: r.rera_id,
        pdf_brochure_url: null,
      }));

      // 2. Direct client insert via Supabase client
      const { data: directData, error: clientInsertError } = await supabase
        .from("properties")
        .insert(recordsToInsert)
        .select();

      if (clientInsertError) {
        console.warn(
          "Direct client insert encountered an issue (likely RLS), invoking server admin route:",
          clientInsertError.message
        );

        // Fallback to server route which uses service role key
        const res = await fetch("/api/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ properties: recordsToInsert }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || clientInsertError.message);
        }

        const json = await res.json();
        setIngestSuccessCount(json.count || recordsToInsert.length);
      } else {
        setIngestSuccessCount(directData?.length || recordsToInsert.length);
      }

      // Notify parent to refresh listings table
      onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to insert properties.";
      console.error("Ingestion error:", err);
      setParseError(msg);
    } finally {
      setIsIngesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-4xl rounded-2xl border border-[#1E293B] bg-[#0F172A] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Upload Properties (Excel / CSV)
              </h2>
              <p className="text-xs text-slate-400">
                Deterministic catalog ingestion into Supabase PostgreSQL for AI WhatsApp automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadExcelTemplate}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              <span>Sample Template</span>
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
              aria-label="Close dialog"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {ingestSuccessCount !== null ? (
            /* Success confirmation screen */
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 shadow-lg shadow-emerald-950/50">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  Ingestion Successful!
                </h3>
                <p className="mt-1 text-sm text-slate-400 max-w-md">
                  Successfully imported{" "}
                  <span className="font-semibold text-emerald-400">
                    {ingestSuccessCount} properties
                  </span>{" "}
                  into the deterministic PostgreSQL catalog.
                </p>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={resetState}
                  className="rounded-lg border border-[#1E293B] bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  Upload Another File
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition-colors"
                >
                  View Inventory Table
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Dropzone Container */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`group relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
                  dragActive
                    ? "border-[#0284C7] bg-sky-950/20"
                    : selectedFile
                    ? "border-emerald-500/50 bg-[#090D16]/80"
                    : "border-slate-700/80 bg-[#090D16]/50 hover:border-slate-500 hover:bg-[#090D16]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileInput}
                  className="hidden"
                />

                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A] border border-[#1E293B] text-[#0284C7] group-hover:scale-105 transition-transform shadow-inner">
                  {isParsing ? (
                    <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                  ) : selectedFile ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <Upload className="h-6 w-6" />
                  )}
                </div>

                <div className="mt-4">
                  {selectedFile ? (
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {(selectedFile.size / 1024).toFixed(1)} KB • Click or drag to replace
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        Click to upload or drag and drop spreadsheet
                      </p>
                      <p className="text-xs text-slate-400">
                        Supports Excel (.xlsx, .xls) and CSV (.csv) with unit prices and carpet area
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Error Alert */}
              {parseError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-semibold">Error: </span>
                    {parseError}
                  </div>
                </div>
              )}

              {/* Parsed Rows Preview */}
              {parsedRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-200">
                        Found {parsedRows.length} properties
                      </span>
                      <span className="rounded-full bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                        {validRows.length} Ready to Ingest
                      </span>
                      {invalidRowsCount > 0 && (
                        <span className="rounded-full bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 text-[10px] font-medium text-rose-400">
                          {invalidRowsCount} Invalid Rows
                        </span>
                      )}
                    </div>
                    <span className="text-slate-400 text-[11px]">
                      Default Broker fallback: Active
                    </span>
                  </div>

                  {/* Preview Table */}
                  <div className="rounded-xl border border-[#1E293B] bg-[#090D16] overflow-hidden max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#0F172A] border-b border-[#1E293B] text-slate-400 font-semibold uppercase text-[10px] tracking-wider z-10">
                        <tr>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Property</th>
                          <th className="px-3 py-2">Location</th>
                          <th className="px-3 py-2">Config</th>
                          <th className="px-3 py-2">Area</th>
                          <th className="px-3 py-2">Price</th>
                          <th className="px-3 py-2">Possession</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B]/60 text-slate-300">
                        {parsedRows.map((row, idx) => (
                          <tr
                            key={idx}
                            className={`hover:bg-[#0F172A]/50 transition-colors ${
                              !row.isValid ? "bg-rose-950/10" : ""
                            }`}
                          >
                            <td className="px-3 py-2">
                              {row.isValid ? (
                                <span className="inline-flex items-center text-emerald-400 text-[10px] font-medium gap-1">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Valid</span>
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center text-rose-400 text-[10px] font-medium gap-1"
                                  title={row.errors.join(", ")}
                                >
                                  <AlertCircle className="h-3 w-3" />
                                  <span>Issue</span>
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-medium text-white max-w-[140px] truncate">
                              {row.title || <span className="text-rose-400 italic">Empty</span>}
                            </td>
                            <td className="px-3 py-2 max-w-[120px] truncate text-slate-400">
                              {row.location || <span className="text-rose-400 italic">Empty</span>}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {row.configuration}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {row.carpet_area_sqft > 0
                                ? `${row.carpet_area_sqft} sqft`
                                : <span className="text-rose-400 italic">Invalid</span>}
                            </td>
                            <td className="px-3 py-2 font-semibold text-emerald-400 font-mono">
                              {row.price_inr > 0
                                ? formatINR(row.price_inr)
                                : <span className="text-rose-400 italic">Invalid</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-400 text-[11px] truncate max-w-[100px]">
                              {row.possession_date}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {ingestSuccessCount === null && (
          <div className="flex items-center justify-between border-t border-[#1E293B] px-6 py-4 bg-[#090D16]">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              <span>Strict zero-hallucination sync into PostgreSQL</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={isIngesting}
                className="rounded-lg border border-[#1E293B] bg-[#0F172A] px-4 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleIngest}
                disabled={isIngesting || validRows.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isIngesting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                    <span>Ingesting {validRows.length} properties...</span>
                  </>
                ) : (
                  <>
                    <span>Ingest {validRows.length} Properties</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
