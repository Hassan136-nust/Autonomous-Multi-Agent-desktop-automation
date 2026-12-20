"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { apiFetch } from "@/lib/api";
import { leaveWorkspace } from "@/components/auth/SessionGate";
import { usePathname } from "next/navigation";
import s from "./sidebar.module.css";
import {
  ScanLine, Ghost, Sprout, Palette, Pin, PinOff, Sparkles,
  LayoutDashboard,
  Workflow,
  Gamepad2,
  Box,
  ShieldAlert,
  FileCheck2,
  Settings,
  Home,
  LogOut,
  Mail,
  Github,
  FlaskConical,
  CalendarDays,
  FolderSync,
} from "lucide-react";

const groups = [
  {name:"Workspace", links:[
    {label:"Dashboard", href:"/dashboard", icon:LayoutDashboard},
    {label:"Playground", href:"/playground", icon:Gamepad2},
    {label:"Workflows", href:"/workflows", icon:Workflow},
    {label:"Agent universe", href:"/universe", icon:Box},
  ]},
  {name:"Studio", links:[
    {label:"Magic Lens",href:"/magic-lens",icon:ScanLine},
    {label:"Ghost Hand",href:"/ghost-hand",icon:Ghost},
    {label:"Memory Garden",href:"/memory-garden",icon:Sprout},
    {label:"Air Canvas",href:"/air-canvas",icon:Palette},
  ]},
  {name:"Tools", links:[
    {label:"GitHub", href:"/github", icon:Github},
    {label:"Verified fixes", href:"/github/verified-fix", icon:FlaskConical},
    {label:"Email triage", href:"/email-triage", icon:Mail},
    {label:"Meeting prep", href:"/meeting-prep", icon:CalendarDays},
    {label:"Desktop routines", href:"/routines", icon:FolderSync},
  ]},
  {name:"Controls", links:[
    {label:"Approvals", href:"/approvals", icon:ShieldAlert},
    {label:"Audit log", href:"/audit", icon:FileCheck2},
    {label:"Settings & pairing", href:"/settings", icon:Settings},
  ]},
];

export const HoverSidebar: React.FC = () => {
  const pathname = usePathname();
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const expanded = pinned || hover || keyboard;

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!rail.current?.contains(event.target as Node)) {
        setKeyboard(false);
        if (event.pointerType !== "mouse") setPinned(false);
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setHover(false);
        setPinned(false);
        setKeyboard(false);
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  useEffect(() => {
    rail.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block:"nearest"});
  }, [pathname]);
  const [isDesktopEmbed, setIsDesktopEmbed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      const channel = new BroadcastChannel("huntr-auth");
      channel.postMessage("logout");
      channel.close();
      leaveWorkspace();
    } catch {
      toast.error("Could not sign out. Check your connection and try again.");
      setLoggingOut(false);
    }
  }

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
    <aside ref={rail} className={s.rail} data-expanded={expanded}
      onPointerEnter={e=>{if(e.pointerType==="mouse") setHover(true)}}
      onPointerLeave={()=>setHover(false)}
      onFocus={e=>setKeyboard(e.target.matches(":focus-visible"))}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) setKeyboard(false)}}>
      <button type="button" className={s.brand} aria-expanded={expanded} aria-pressed={pinned}
        aria-label={pinned?"Unpin Orbii sidebar":"Pin Orbii sidebar"} title={pinned?"Unpin sidebar":"Pin sidebar"}
        onClick={()=>{
          if(pinned){setHover(false);setKeyboard(false)}
          setPinned(!pinned);
        }}>
        <span className={s.mascot}><img src="/orbii-crew.svg" alt="Orbii"/><Sparkles size={14}/></span>
        <span className={s.wordmark}>Orbii</span>
        {pinned?<PinOff size={17}/>:<Pin size={17}/>}
      </button>
      <nav aria-label="Main navigation" data-lenis-prevent>
        {groups.map(({name,links})=>
          <div key={name} role="group" aria-label={name}>
            <div className={s.divider} aria-hidden="true"><span>{name}</span></div>
            {links.map(({href,label,icon:Icon})=>
              <Link key={href} href={href} className={s.item} aria-label={label}
                aria-current={pathname===href?"page":undefined}>
                <Icon size={20} strokeWidth={1.9}/><span>{label}</span>
              </Link>)}
          </div>)}
      </nav>
      <div className={s.bottom}>
        <Link href="/" className={s.item} aria-label="Homepage"><Home size={20}/><span>Homepage</span></Link>
        <button type="button" className={s.item} onClick={logout} disabled={loggingOut} aria-label="Log out">
          <LogOut size={20}/><span>{loggingOut?"Signing out…":"Log out"}</span>
        </button>
      </div>
    </aside>
  );
};
