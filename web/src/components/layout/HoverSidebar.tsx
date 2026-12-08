"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Workflow,
  Box,
  ShieldAlert,
  FileCheck2,
  Settings,
  Home,
  Mail,
  Github,
  FlaskConical,
  CalendarDays,
  FolderSync,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "dashboard", label: "Executive Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { id: "workflows", label: "Agent Workflows", href: "/workflows", icon: Workflow, badge: "LIVE" },
  { id: "github", label: "GitHub Workspace", href: "/github", icon: Github },
  { id: "verified", label: "Verified Fixes", href: "/github/verified-fix", icon: FlaskConical },
  { id: "email-triage", label: "Daily Email Triage", href: "/email-triage", icon: Mail, badge: "AUTO" },
  { id: "meetings", label: "Meeting Prep", href: "/meeting-prep", icon: CalendarDays },
  { id: "routines", label: "Desktop Routines", href: "/routines", icon: FolderSync },
  { id: "universe", label: "3D Agent Universe", href: "/universe", icon: Box, badge: "3D" },
  { id: "approvals", label: "Gesture & Risk Gate", href: "/approvals", icon: ShieldAlert, badge: "HITL" },
  { id: "audit", label: "SHA-256 Audit Ledger", href: "/audit", icon: FileCheck2 },
  { id: "settings", label: "Governance & Pairing", href: "/settings", icon: Settings },
];

export const HoverSidebar: React.FC = () => {
  const [isHovered, setIsHovered] = useState(false);
  const [isDesktopEmbed, setIsDesktopEmbed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const embedded =
      typeof window !== "undefined" &&
      (window.self !== window.top || window.location.search.includes("desktop=1"));
    setIsDesktopEmbed(embedded);
    if (embedded) {
      document.body.classList.add("desktop-embedded");
    } else {
      document.body.classList.remove("desktop-embedded");
    }
  }, []);

  if (isDesktopEmbed) {
    return null;
  }

  return (
    <motion.aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      initial={false}
      animate={{ width: isHovered ? 248 : 72 }}
      transition={{ type: "spring", stiffness: 350, damping: 32 }}
      className="fixed left-4 top-4 bottom-4 z-40 glass-card rounded-[28px] flex flex-col justify-between py-5 px-3 overflow-hidden"
    >
      <div className="min-h-0 flex flex-col">
        <Link href="/" className="flex items-center gap-3 px-2 mb-8">
          <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
            <img src="/logo.png" alt="HUNTR" className="w-6 h-6 object-contain" />
          </div>
          {isHovered && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="font-bold text-sm tracking-tight text-[#1C1921] whitespace-nowrap"
            >
              HUNTR Console
            </motion.span>
          )}
        </Link>

        <nav className="space-y-2 min-h-0 overflow-y-auto overflow-x-hidden">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`flex items-center justify-between px-3 py-2.5 rounded-2xl transition-all ${
                  active
                    ? "bg-[#EBE4F7] text-[#1C1921] font-semibold shadow-xs"
                    : "text-[#585066] hover:bg-white/60 hover:text-[#1C1921]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {isHovered && (
                    <span className="text-xs whitespace-nowrap">{item.label}</span>
                  )}
                </div>
                {isHovered && item.badge && (
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-white text-[#1C1921]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <Link
        href="/"
        className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[#585066] hover:bg-white/60 hover:text-[#1C1921] transition-all"
      >
        <Home className="w-4 h-4 shrink-0" />
        {isHovered && <span className="text-xs whitespace-nowrap">Landing Page</span>}
      </Link>
    </motion.aside>
  );
};
