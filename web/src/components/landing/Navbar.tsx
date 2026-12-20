"use client";

import { useViewer } from "@/components/auth/SessionGate";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import s from "./landing.module.css";

export function Navbar() {
  const viewer = useViewer();
  return <nav aria-label="Main" className={s.nav}>
    <Link href="/" className={s.brand}><img src="/orbii-crew.svg" width="34" height="34" alt=""/>Orbii</Link>
    <div className={s.links}>
      <a href="#agent-swarm">Meet the crew</a>
      <a href="#capabilities">Workbench</a>
      <a href="#state-machine">How it works</a>
    </div>
    <div className={s.account}>
      {viewer === "guest" && <Link href="/login">Sign in</Link>}
      <Link href="/dashboard" className={s.dark}>
        {viewer === "member" ? "My dashboard" : "Open console"} <ArrowUpRight size={17}/>
      </Link>
    </div>
  </nav>;
}
