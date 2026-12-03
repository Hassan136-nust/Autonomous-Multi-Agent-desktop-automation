"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, LayoutDashboard } from "lucide-react";

const navItems = [
  { id: "home", label: "Home", href: "#hero-section-root" },
  { id: "agents", label: "Agent Swarm", href: "#agent-swarm" },
  { id: "capabilities", label: "Workbench", href: "#capabilities" },
  { id: "state-machine", label: "State Machine", href: "#state-machine" },
];

export const Navbar: React.FC = () => {
  const [activeTab, setActiveTab] = useState("home");

  return (
    <div className="w-full relative z-30">
      <div className="w-full flex items-start justify-between">
        {/* Left White Notch Container */}
        <div className="relative bg-white pl-6 pr-6 py-3.5 rounded-br-[32px] flex items-center gap-6 z-20">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 cursor-pointer group">
            <div className="w-6 h-6 rounded-full bg-transparent flex items-center justify-center overflow-hidden">
              <img src="/logo.png" alt="HUNTR Logo" className="w-full h-full object-contain" />
            </div>
            <span className="font-semibold text-[#1C1921] tracking-tight text-sm">
              HUNTR
            </span>
          </Link>

          {/* Lavender Nav Pill */}
          <div className="hidden md:flex bg-[#D4C5E9] px-1.5 py-1 rounded-full items-center gap-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={(e) => {
                    e.preventDefault();
                    setActiveTab(item.id);
                    document
                      .querySelector(item.href)
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`relative px-4 py-1 rounded-full text-xs transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? "bg-white text-[#1C1921] font-medium shadow-xs"
                      : "text-[#1C1921]/80 hover:text-[#1C1921] hover:bg-white/25"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <div className="w-3.5 h-3.5 rounded-full border border-[#585066]/40 flex items-center justify-center bg-white">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#1C1921]" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Concave Inverted Curve */}
          <div className="absolute top-0 left-full w-8 h-8 pointer-events-none">
            <svg viewBox="0 0 32 32" className="w-8 h-8 fill-white">
              <path d="M 0 0 L 0 32 A 32 32 0 0 0 32 0 Z" />
            </svg>
          </div>
          <div className="absolute top-full left-0 w-8 h-8 pointer-events-none">
            <svg viewBox="0 0 32 32" className="w-8 h-8 fill-white">
              <path d="M 0 0 L 0 32 A 32 32 0 0 0 32 0 Z" />
            </svg>
          </div>
        </div>

        {/* Right CTA Pills */}
        <div className="p-4 sm:p-5 z-20 flex items-center gap-2.5">
          <Link
            href="/login"
            className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[#1C1921] hover:bg-white transition-all shadow-sm"
          >
            Sign In
          </Link>
          <Link
            href="/dashboard"
            className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-[#312B3B] transition-all shadow-sm"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Open Console</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};
