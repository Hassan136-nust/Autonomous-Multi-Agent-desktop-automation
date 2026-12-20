"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/api";

export function leaveWorkspace() {
  sessionStorage.removeItem("huntr:goal-draft");
  sessionStorage.removeItem("orbii:canvas-text");
  sessionStorage.removeItem("orrery:meeting-input");
  sessionStorage.removeItem("orrery:fix-context");
  localStorage.removeItem("huntr_active_project_id");
  window.location.replace("/login");
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const publicPage = ["/", "/login", "/signup"].includes(path);
  const [status, setStatus] = useState<"checking" | "ready" | "offline">("checking");

  useEffect(() => {
    if (publicPage) {
      setStatus("checking");
      return;
    }
    const controller = new AbortController();
    let checking = false;
    let lastChecked = 0;
    async function check(background = false) {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
          credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) return leaveWorkspace();
        if (response.ok) lastChecked = Date.now();
        if (!background) setStatus(response.ok ? "ready" : "offline");
      } catch {
        if (!background && !controller.signal.aborted) setStatus("offline");
      } finally {
        checking = false;
      }
    }
    void check();
    const channel = new BroadcastChannel("huntr-auth");
    channel.onmessage = ({ data }) => { if (data === "logout") leaveWorkspace(); };
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) void check(); };
    window.addEventListener("pageshow", onShow);
    const recheck = () => void check(true);
    const renewIfActive = () => {
      if (!document.hidden && Date.now() - lastChecked >= 6 * 60 * 60 * 1000) recheck();
    };
    const timer = window.setInterval(renewIfActive, 6 * 60 * 60 * 1000);
    document.addEventListener("visibilitychange", renewIfActive);
    window.addEventListener("huntr:check-session", recheck);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", renewIfActive);
      channel.close();
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("huntr:check-session", recheck);
    };
  }, [publicPage]);

  if (publicPage || status === "ready") return children;
  return (
    <main className="m-auto text-sm text-[#585066]" role="status">
      {status === "checking" ? "Checking your session…" : (
        <>Cannot reach Orbii. <button className="underline" onClick={() => location.reload()}>Retry</button></>
      )}
    </main>
  );
}
