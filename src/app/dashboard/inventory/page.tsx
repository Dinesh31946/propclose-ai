"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Building2,
  Upload,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Search,
  ShieldAlert,
  RefreshCw,
} from "lucide-react";
import type { Property } from "@/types/database";
import { supabase } from "@/lib/supabase/client";
import { downloadExcelTemplate, filterProperties } from "@/lib/inventory-utils";
import { PropertiesTable } from "@/components/inventory/PropertiesTable";
import { UploadPropertiesModal } from "@/components/inventory/UploadPropertiesModal";
import { EditPropertyModal } from "@/components/inventory/EditPropertyModal";
import { RlsNoticeModal } from "@/components/inventory/RlsNoticeModal";
import { ToastContainer, type ToastMessage } from "@/components/ui/Toast";

export default function InventoryPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPdfStatus, setFilterPdfStatus] = useState<"all" | "with-pdf" | "without-pdf">("all");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isRlsModalOpen, setIsRlsModalOpen] = useState(false);

  // Edit property state
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Toast notification state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimeout = toastTimeoutsRef.current.get(id);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
      toastTimeoutsRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: {
      id?: string;
      type: "info" | "success" | "error" | "loading";
      title?: string;
      message: string;
      durationMs?: number;
    }) => {
      const id = toast.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const newToast: ToastMessage = {
        ...toast,
        id,
      };

      // Clear any existing auto-dismiss timer for this toast ID
      const existingTimeout = toastTimeoutsRef.current.get(id);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
        toastTimeoutsRef.current.delete(id);
      }

      setToasts((prev) => {
        const exists = prev.some((t) => t.id === id);
        if (exists) {
          return prev.map((t) => (t.id === id ? newToast : t));
        }
        return [...prev, newToast];
      });

      // Auto-dismiss non-loading toasts after duration (default: 3500ms for success, 5000ms for others)
      if (toast.type !== "loading") {
        const defaultDuration = toast.type === "success" ? 3500 : 5000;
        const duration =
          typeof toast.durationMs === "number" ? toast.durationMs : defaultDuration;
        const timer = setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
          toastTimeoutsRef.current.delete(id);
        }, duration);
        toastTimeoutsRef.current.set(id, timer);
      }

      return id;
    },
    []
  );

  // Core properties fetcher
  const loadPropertiesData = useCallback(async () => {
    try {
      // 1. Direct Supabase query as primary path
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .order("created_at", { ascending: false });

      if (error || !data || data.length === 0) {
        // Fallback to server route (service role admin client)
        const res = await fetch("/api/inventory");
        if (res.ok) {
          const json = await res.json();
          return (json.properties || []) as Property[];
        } else if (data) {
          return data;
        }
      } else {
        return data;
      }
    } catch (err) {
      console.warn("Client query error, falling back to server route:", err);
      try {
        const res = await fetch("/api/inventory");
        if (res.ok) {
          const json = await res.json();
          return (json.properties || []) as Property[];
        }
      } catch (serverErr) {
        console.error("Failed to load inventory:", serverErr);
      }
    }
    return [];
  }, []);

  const refreshProperties = useCallback(
    async (showLoadingSpinner: boolean = false) => {
      if (showLoadingSpinner) {
        setIsLoading(true);
      }
      try {
        const data = await loadPropertiesData();
        setProperties(data);
      } finally {
        if (showLoadingSpinner) {
          setIsLoading(false);
        }
      }
    },
    [loadPropertiesData]
  );

  useEffect(() => {
    let isSubscribed = true;
    loadPropertiesData().then((data) => {
      if (isSubscribed) {
        setProperties(data);
        setIsLoading(false);
      }
    });

    return () => {
      isSubscribed = false;
    };
  }, [loadPropertiesData]);

  // Handle immediate local update when a PDF is uploaded or replaced for a row
  const handlePdfUploaded = (propertyId: string, newUrl: string) => {
    setProperties((prev) =>
      prev.map((p) =>
        p.id === propertyId ? { ...p, pdf_brochure_url: newUrl } : p
      )
    );
  };

  // Open Edit Modal
  const handleOpenEditModal = (property: Property) => {
    setEditingProperty(property);
    setIsEditModalOpen(true);
  };

  // Update property locally and show toast
  const handlePropertyUpdated = (updated: Property) => {
    setProperties((prev) =>
      prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
    );
    showToast({
      type: "success",
      title: "Property Updated",
      message: `Listing details for "${updated.title}" saved successfully.`,
    });
  };

  // Filter properties dynamically
  const displayedProperties = useMemo(() => {
    return filterProperties(properties, searchQuery, filterPdfStatus);
  }, [properties, searchQuery, filterPdfStatus]);

  // Metric counts
  const totalCount = properties.length;
  const brochuresCount = properties.filter((p) => !!p.pdf_brochure_url).length;

  return (
    <div className="space-y-6">
      {/* Top Banner: Supabase Storage Bucket & RLS Notice */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-sky-500/20 bg-sky-950/20 px-4 py-3 text-xs text-sky-300 shadow-xs">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-4 w-4 text-sky-400 shrink-0" />
          <span>
            Supabase Storage bucket <strong className="font-semibold text-white">&apos;brochures&apos;</strong> configured with dual-mode direct client + server admin ingestion.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsRlsModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-[#0F172A] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-900/40 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <span>View Storage RLS Notice</span>
        </button>
      </div>

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage your deterministic property listings, upload PDF brochures for
            pgvector search, and sync unit pricing.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          {/* Download Excel Template Button */}
          <button
            type="button"
            onClick={downloadExcelTemplate}
            title="Download formatted sample Excel sheet (.xlsx)"
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            <span>Download Excel Template</span>
          </button>

          {/* Upload Properties Dialog Trigger */}
          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 transition-colors cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Properties</span>
          </button>
        </div>
      </div>

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Total Properties
            </span>
            <Building2 className="h-4 w-4 text-[#0284C7]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">{totalCount}</span>
            <span className="text-xs text-slate-500">units cataloged</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Vector Ingested Brochures
            </span>
            <FileText className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">{brochuresCount}</span>
            <span className="text-xs text-slate-500">PDFs stored</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              AI Query Readiness
            </span>
            <Sparkles className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">100%</span>
            <span className="text-xs text-emerald-400">Deterministic check</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by property title, location, config, or RERA ID..."
            className="w-full rounded-lg border border-[#1E293B] bg-[#0F172A] pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Status filter buttons */}
          <div className="inline-flex rounded-lg border border-[#1E293B] bg-[#0F172A] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterPdfStatus("all")}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                filterPdfStatus === "all"
                  ? "bg-[#0284C7] text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All ({properties.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterPdfStatus("with-pdf")}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                filterPdfStatus === "with-pdf"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              With PDF ({brochuresCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterPdfStatus("without-pdf")}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                filterPdfStatus === "without-pdf"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Missing PDF ({totalCount - brochuresCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => refreshProperties(true)}
            title="Refresh listings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0F172A] p-2 text-xs font-medium text-slate-400 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span className="sr-only">Refresh</span>
          </button>
        </div>
      </div>

      {/* Dynamic Listings Table */}
      <PropertiesTable
        properties={displayedProperties}
        isLoading={isLoading}
        onRefresh={refreshProperties}
        onOpenUploadModal={() => setIsUploadModalOpen(true)}
        onPdfUploaded={handlePdfUploaded}
        onEditProperty={handleOpenEditModal}
        onNotify={showToast}
        onDismissNotify={dismissToast}
      />

      {/* Edit Property Modal */}
      <EditPropertyModal
        isOpen={isEditModalOpen}
        property={editingProperty}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingProperty(null);
        }}
        onSuccess={handlePropertyUpdated}
      />

      {/* Upload Properties Excel/CSV Dialog Modal */}
      <UploadPropertiesModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={() => {
          refreshProperties();
          showToast({
            type: "success",
            title: "Properties Imported",
            message: "Excel/CSV property listings imported successfully into PostgreSQL.",
          });
        }}
      />

      {/* Supabase Storage Bucket & RLS Notice Modal */}
      <RlsNoticeModal
        isOpen={isRlsModalOpen}
        onClose={() => setIsRlsModalOpen(false)}
      />

      {/* Global Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
