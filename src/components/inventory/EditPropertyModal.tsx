"use client";

import React, { useState } from "react";
import {
  X,
  Pencil,
  Building2,
  MapPin,
  Layers,
  Calendar,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Save,
} from "lucide-react";
import type { Property } from "@/types/database";
import { supabase } from "@/lib/supabase/client";
import { formatINR } from "@/lib/inventory-utils";

interface EditPropertyModalProps {
  isOpen: boolean;
  property: Property | null;
  onClose: () => void;
  onSuccess: (updatedProperty: Property) => void;
}

const COMMON_CONFIGS = ["1 BHK", "2 BHK", "3 BHK", "4 BHK", "5 BHK", "Penthouse", "Villa"];
const COMMON_POSSESSION = ["Ready to Move", "Under Construction", "Dec 2025", "Dec 2026", "Dec 2027"];

interface EditPropertyFormProps {
  property: Property;
  onClose: () => void;
  onSuccess: (updatedProperty: Property) => void;
}

function EditPropertyForm({ property, onClose, onSuccess }: EditPropertyFormProps) {
  const [title, setTitle] = useState(property.title || "");
  const [location, setLocation] = useState(property.location || "");
  const [configuration, setConfiguration] = useState(property.configuration || "");
  const [carpetAreaSqft, setCarpetAreaSqft] = useState<number | "">(property.carpet_area_sqft || "");
  const [priceInr, setPriceInr] = useState<number | "">(property.price_inr || "");
  const [possessionDate, setPossessionDate] = useState(property.possession_date || "");
  const [reraId, setReraId] = useState(property.rera_id || "");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Validation
    const trimmedTitle = title.trim();
    const trimmedLocation = location.trim();
    const trimmedConfig = configuration.trim();
    const areaNum = Number(carpetAreaSqft);
    const priceNum = Number(priceInr);
    const trimmedPossession = possessionDate.trim();
    const trimmedRera = reraId.trim() || null;

    if (!trimmedTitle) {
      setFormError("Property Title is required.");
      return;
    }
    if (!trimmedLocation) {
      setFormError("Property Location is required.");
      return;
    }
    if (!trimmedConfig) {
      setFormError("Configuration (e.g. 2 BHK, 3 BHK) is required.");
      return;
    }
    if (isNaN(areaNum) || areaNum <= 0) {
      setFormError("Carpet Area must be a positive number.");
      return;
    }
    if (isNaN(priceNum) || priceNum <= 0) {
      setFormError("Price (INR) must be a positive number.");
      return;
    }
    if (!trimmedPossession) {
      setFormError("Possession Date is required.");
      return;
    }

    setIsSubmitting(true);

    const updatePayload = {
      title: trimmedTitle,
      location: trimmedLocation,
      configuration: trimmedConfig,
      carpet_area_sqft: Math.round(areaNum),
      price_inr: Math.round(priceNum),
      possession_date: trimmedPossession,
      rera_id: trimmedRera,
    };

    try {
      // 1. Attempt direct update via Supabase client
      const { data: directData, error: directError } = await supabase
        .from("properties")
        .update(updatePayload)
        .eq("id", property.id)
        .select()
        .single();

      if (!directError && directData) {
        onSuccess(directData as Property);
        onClose();
        return;
      }

      // 2. Fall back to server route with admin client
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: property.id,
          ...updatePayload,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Failed to update property");
      }

      const resData = await res.json();
      const updated = resData.property || {
        ...property,
        ...updatePayload,
      };

      onSuccess(updated as Property);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update property";
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const calculatedRatePerSqft =
    Number(carpetAreaSqft) > 0 && Number(priceInr) > 0
      ? Math.round(Number(priceInr) / Number(carpetAreaSqft))
      : 0;

  return (
    <div className="relative w-full max-w-2xl rounded-2xl border border-[#1E293B] bg-[#0F172A] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#090D16]/80 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-950/60 border border-sky-500/30 text-sky-400">
            <Pencil className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Edit Property Details
            </h2>
            <p className="text-xs text-slate-400">
              Update deterministic listing specs stored in Supabase PostgreSQL
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-[#1E293B] transition-colors"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
        {formError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* Title */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-sky-400" />
            <span>Property Title / Project Name *</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Lodha Parkside, Godrej Woods"
            required
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden"
          />
        </div>

        {/* Location */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            <span>Location / Micro-market *</span>
          </label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Worli, Mumbai or Sector 43, Noida"
            required
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden"
          />
        </div>

        {/* Configuration + Quick Select */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-sky-400" />
              <span>Configuration *</span>
            </label>
            <div className="flex flex-wrap gap-1">
              {COMMON_CONFIGS.map((cfg) => (
                <button
                  key={cfg}
                  type="button"
                  onClick={() => setConfiguration(cfg)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    configuration === cfg
                      ? "bg-[#0284C7] text-white"
                      : "bg-[#090D16] text-slate-400 border border-[#1E293B] hover:text-slate-200"
                  }`}
                >
                  {cfg}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={configuration}
            onChange={(e) => setConfiguration(e.target.value)}
            placeholder="e.g. 2 BHK, 3 BHK Luxury, Penthouse"
            required
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden"
          />
        </div>

        {/* Carpet Area + Price Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Carpet Area (sqft) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              Carpet Area (sqft) *
            </label>
            <div className="relative">
              <input
                type="number"
                min="1"
                step="1"
                value={carpetAreaSqft}
                onChange={(e) =>
                  setCarpetAreaSqft(
                    e.target.value === "" ? "" : Number(e.target.value)
                  )
                }
                placeholder="e.g. 1450"
                required
                className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] pl-3.5 pr-12 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden font-mono"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-500">
                sqft
              </span>
            </div>
          </div>

          {/* Price (INR) with Live Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                Price (INR) *
              </label>
              {Number(priceInr) > 0 && (
                <span className="text-xs font-bold font-mono text-emerald-400">
                  {formatINR(Number(priceInr))}
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                ₹
              </span>
              <input
                type="number"
                min="1"
                step="1"
                value={priceInr}
                onChange={(e) =>
                  setPriceInr(
                    e.target.value === "" ? "" : Number(e.target.value)
                  )
                }
                placeholder="e.g. 45000000 (4.50 Cr)"
                required
                className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] pl-7 pr-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden font-mono"
              />
            </div>
            {calculatedRatePerSqft > 0 && (
              <p className="text-[10px] text-slate-500 text-right">
                Rate: ₹{calculatedRatePerSqft.toLocaleString("en-IN")}/sqft
              </p>
            )}
          </div>
        </div>

        {/* Possession Date + Quick Select */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-sky-400" />
              <span>Possession Status / Date *</span>
            </label>
            <div className="flex flex-wrap gap-1">
              {COMMON_POSSESSION.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPossessionDate(pos)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    possessionDate === pos
                      ? "bg-[#0284C7] text-white"
                      : "bg-[#090D16] text-slate-400 border border-[#1E293B] hover:text-slate-200"
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={possessionDate}
            onChange={(e) => setPossessionDate(e.target.value)}
            placeholder="e.g. Ready to Move, Dec 2026, March 2028"
            required
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden"
          />
        </div>

        {/* RERA ID */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>RERA Registration ID (Optional)</span>
          </label>
          <input
            type="text"
            value={reraId}
            onChange={(e) => setReraId(e.target.value)}
            placeholder="e.g. P51900001339, UPRERAPRJ704730"
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#0284C7] focus:outline-hidden font-mono"
          />
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E293B]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-[#1E293B] bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-500 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving Updates...</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export function EditPropertyModal({
  isOpen,
  property,
  onClose,
  onSuccess,
}: EditPropertyModalProps) {
  if (!isOpen || !property) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Modal Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Inner Form with key={property.id} for automatic state synchronization without useEffect */}
      <EditPropertyForm
        key={property.id}
        property={property}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    </div>
  );
}
