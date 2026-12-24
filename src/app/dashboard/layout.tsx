"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  MessageSquare,
  Settings,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Zap,
} from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "Inventory", href: "/dashboard/inventory", icon: Building2 },
  { name: "Leads", href: "/dashboard/leads", icon: Users },
  { name: "Inbox", href: "/dashboard/inbox", icon: MessageSquare },
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F8FAFC] flex flex-col font-sans selection:bg-[#0284C7] selection:text-white">
      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex flex-1 min-h-screen">
        {/* Collapsible 260px Sidebar */}
        <aside
          className={`fixed md:sticky top-0 z-50 h-screen flex flex-col justify-between border-r border-[#1E293B] bg-[#090D16] transition-all duration-300 ease-in-out ${
            collapsed ? "w-[76px]" : "w-[260px]"
          } ${
            mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          }`}
        >
          {/* Top Brand / Logo */}
          <div className="flex items-center justify-between h-16 px-4 border-b border-[#1E293B]">
            <Link
              href="/dashboard"
              className="flex items-center gap-3 overflow-hidden group"
            >
              <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#0284C7] to-cyan-500 flex items-center justify-center shrink-0 shadow-lg shadow-[#0284C7]/20">
                <Zap className="h-5 w-5 text-white" />
              </div>
              {!collapsed && (
                <div className="flex flex-col truncate">
                  <span className="font-bold text-base tracking-tight text-white group-hover:text-sky-400 transition-colors">
                    PropClose<span className="text-[#0284C7]"> AI</span>
                  </span>
                  <span className="text-[10px] text-slate-400 uppercase tracking-widest font-medium">
                    Broker OS
                  </span>
                </div>
              )}
            </Link>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1 rounded-md text-slate-400 hover:text-white md:hidden"
              aria-label="Close mobile navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            <div
              className={`px-2 pb-2 text-[10px] uppercase tracking-wider text-slate-400 font-semibold ${
                collapsed ? "text-center" : ""
              }`}
            >
              {collapsed ? "•••" : "Main Navigation"}
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.name : undefined}
                  className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? "bg-[#0284C7]/15 text-[#38BDF8] border border-[#0284C7]/30 shadow-xs"
                      : "text-slate-400 hover:text-slate-200 hover:bg-[#0F172A]/80 border border-transparent"
                  } ${collapsed ? "justify-center" : ""}`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 transition-colors ${
                      isActive
                        ? "text-[#38BDF8]"
                        : "text-slate-400 group-hover:text-slate-200"
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.name}</span>}
                  {collapsed && (
                    <div className="absolute left-full ml-3 px-2 py-1 bg-[#0F172A] border border-[#1E293B] text-slate-200 text-xs rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg z-50">
                      {item.name}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Sidebar Footer Toggle */}
          <div className="p-3 border-t border-[#1E293B] bg-[#090D16]">
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden md:flex w-full items-center justify-center gap-2 p-2 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-[#0F172A] border border-transparent hover:border-[#1E293B] transition-all"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Canvas Shell */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar with active broker status badge */}
          <header className="sticky top-0 z-30 h-16 bg-[#090D16]/90 backdrop-blur-md border-b border-[#1E293B] px-4 sm:px-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#0F172A]"
                aria-label="Open sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                <span className="hidden sm:inline">Workspace</span>
                <span className="hidden sm:inline text-slate-600">/</span>
                <span className="text-slate-200 font-semibold">
                  {navItems.find(
                    (item) =>
                      item.href === "/dashboard"
                        ? pathname === "/dashboard"
                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                  )?.name || "Dashboard"}
                </span>
              </div>
            </div>

            {/* Topbar Actions & Broker Status */}
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Active Broker Status Badge */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 text-xs font-medium shadow-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>Active Broker</span>
              </div>

              {/* Broker Profile Overview */}
              <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-[#1E293B]">
                <div className="h-8 w-8 rounded-full bg-[#0F172A] border border-[#1E293B] flex items-center justify-center text-xs font-bold text-sky-400">
                  PB
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-semibold text-slate-200 leading-tight">
                    Prime Broker
                  </span>
                  <span className="text-[10px] text-slate-400 leading-tight">
                    WhatsApp AI Live
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Main Body View */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

