"use client";

import React, { useState, useRef } from "react";
import {
  Building2,
  Trash2,
  MapPin,
  Calendar,
  Layers,
  Sparkles,
  Plus,
  Loader2,
  AlertTriangle,
  Pencil,
  RefreshCw,
} from "lucide-react";
import type { Property } from "@/types/database";
import { formatINR } from "@/lib/inventory-utils";
import { PdfUploadTrigger, type PdfUploadTriggerHandle } from "./PdfUploadTrigger";

interface PropertiesTableProps {
  properties: Property[];
  isLoading: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenUploadModal: () => void;
  onPdfUploaded: (propertyId: string, newUrl: string) => void;
  onEditProperty: (property: Property) => void;
  onNotify?: (toast: {
    id?: string;
    type: "info" | "success" | "error" | "loading";
    title?: string;
    message: string;
    durationMs?: number;
  }) => string | void;
  onDismissNotify?: (id: string) => void;
}

export function PropertiesTable({
  properties,
  isLoading,
  onRefresh,
  onOpenUploadModal,
  onPdfUploaded,
  onEditProperty,
  onNotify,
  onDismissNotify,
}: PropertiesTableProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Map of refs to trigger PDF file selection from Actions column
  const pdfTriggerRefs = useRef<Record<string, PdfUploadTriggerHandle | null>>({});

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete "${title}"?`)) {
      return;
    }

    setDeletingId(id);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/inventory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Failed to delete property");
      }

      onNotify?.({
        type: "success",
        title: "Listing Removed",
        message: `Property "${title}" deleted from PostgreSQL database.`,
      });

      onRefresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete";
      setDeleteError(msg);
      onNotify?.({
        type: "error",
        title: "Delete Failed",
        message: msg,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleTriggerReplacePdf = (propertyId: string) => {
    const trigger = pdfTriggerRefs.current[propertyId];
    if (trigger) {
      trigger.triggerFileInput();
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-16 text-center shadow-xs">
        <div className="mx-auto flex flex-col items-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0284C7]" />
          <p className="mt-3 text-sm font-medium text-slate-300">
            Loading properties catalog...
          </p>
          <p className="text-xs text-slate-500">
            Querying deterministic Supabase PostgreSQL table
          </p>
        </div>
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-16 text-center shadow-xs">
        <div className="mx-auto flex max-w-md flex-col items-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#090D16] border border-[#1E293B] text-[#0284C7] shadow-inner">
            <Building2 className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            No properties found
          </h3>
          <p className="mt-1 text-xs text-slate-400 text-center leading-relaxed">
            Upload your real estate catalog or PDF project brochures. The system
            extracts unit specs, pricing, and amenities directly into PostgreSQL for
            hallucination-free WhatsApp conversations.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenUploadModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-500 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Upload Properties</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {deleteError && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-950/30 p-2.5 text-xs text-rose-300">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{deleteError}</span>
        </div>
      )}

      <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#090D16]/80 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th scope="col" className="px-6 py-3.5">
                  Property Name
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Location
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Config
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Carpet Area (sqft)
                </th>
                <th scope="col" className="px-6 py-3.5">
                  Price (INR)
                </th>
                <th scope="col" className="px-6 py-3.5">
                  PDF Brochure Status
                </th>
                <th scope="col" className="px-6 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60 text-slate-300">
              {properties.map((property) => (
                <tr
                  key={property.id}
                  className="hover:bg-[#090D16]/40 transition-colors group"
                >
                  {/* Property Name + RERA ID */}
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-semibold text-white text-sm group-hover:text-sky-300 transition-colors">
                        {property.title}
                      </span>
                      <div className="mt-1 flex items-center gap-2">
                        {property.rera_id ? (
                          <span
                            className="inline-flex items-center rounded-md bg-[#090D16] border border-[#1E293B] px-1.5 py-0.5 text-[10px] font-mono text-slate-400"
                            title={`RERA ID: ${property.rera_id}`}
                          >
                            RERA: {property.rera_id}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500 italic">
                            No RERA ID
                          </span>
                        )}
                        <span className="text-[10px] text-slate-500">•</span>
                        <span
                          className="inline-flex items-center gap-1 text-[10px] text-slate-400"
                          title="Possession Status"
                        >
                          <Calendar className="h-3 w-3 text-slate-500" />
                          <span>{property.possession_date}</span>
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Location */}
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="truncate max-w-[200px]" title={property.location}>
                        {property.location}
                      </span>
                    </div>
                  </td>

                  {/* Configuration */}
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#090D16] border border-[#1E293B] px-2.5 py-1 text-xs font-medium text-sky-400">
                      <Layers className="h-3 w-3" />
                      <span>{property.configuration}</span>
                    </span>
                  </td>

                  {/* Carpet Area (sqft) */}
                  <td className="px-6 py-4">
                    <span className="font-mono text-xs text-slate-200">
                      {property.carpet_area_sqft.toLocaleString("en-IN")}{" "}
                      <span className="text-slate-500 text-[11px]">sqft</span>
                    </span>
                  </td>

                  {/* Formatted Price (e.g. ₹1.25 Cr) */}
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-bold text-emerald-400 font-mono text-sm">
                        {formatINR(property.price_inr)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        ₹{(property.carpet_area_sqft > 0 ? Math.round(property.price_inr / property.carpet_area_sqft) : 0).toLocaleString("en-IN")}/sqft
                      </span>
                    </div>
                  </td>

                  {/* PDF Brochure Status */}
                  <td className="px-6 py-4">
                    <PdfUploadTrigger
                      ref={(el) => {
                        pdfTriggerRefs.current[property.id] = el;
                      }}
                      propertyId={property.id}
                      propertyTitle={property.title}
                      currentPdfUrl={property.pdf_brochure_url}
                      onUploaded={onPdfUploaded}
                      onNotify={onNotify}
                      onDismissNotify={onDismissNotify}
                      onRefresh={onRefresh}
                    />
                  </td>

                  {/* Actions Column */}
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {/* Edit (Pencil icon) button */}
                      <button
                        type="button"
                        onClick={() => onEditProperty(property)}
                        title="Edit property details"
                        className="rounded-lg p-1.5 text-slate-400 hover:text-sky-400 hover:bg-sky-950/30 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                        <span className="sr-only">Edit</span>
                      </button>

                      {/* Replace PDF option in Actions menu */}
                      {property.pdf_brochure_url && (
                        <button
                          type="button"
                          onClick={() => handleTriggerReplacePdf(property.id)}
                          title="Replace PDF brochure"
                          className="rounded-lg p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-emerald-950/30 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span className="sr-only">Replace PDF</span>
                        </button>
                      )}

                      {/* Delete button */}
                      <button
                        type="button"
                        onClick={() => handleDelete(property.id, property.title)}
                        disabled={deletingId === property.id}
                        title="Delete listing"
                        className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {deletingId === property.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        <span className="sr-only">Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Table Footer Summary */}
        <div className="flex items-center justify-between border-t border-[#1E293B] bg-[#090D16]/60 px-6 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            <span>
              Showing {properties.length} active listings
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            PostgreSQL deterministic catalog
          </span>
        </div>
      </div>
    </div>
  );
}
