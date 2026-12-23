"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/api";

type Viewer = "unknown" | "member" | "guest";
const ViewerContext = createContext<Viewer>("unknown");
export const useViewer = () => useContext(ViewerContext);

export function leaveWorkspace() {
  sessionStorage.removeItem("huntr:goal-draft");
  sessionStorage.removeItem("orbii:canvas-text");
  sessionStorage.removeItem("orbii:reply-review");
  sessionStorage.removeItem("orbii:reply-target");
  sessionStorage.removeItem("orrery:meeting-input");
  sessionStorage.removeItem("orrery:fix-context");
  localStorage.removeItem("huntr_active_project_id");
  window.location.replace("/login");
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const home = path === "/";
  const authPage = path === "/login" || path === "/signup";
  const [viewer, setViewer] = useState<Viewer>("unknown");
  const [status, setStatus] = useState<"checking" | "ready" | "offline">("checking");

  useEffect(() => {
    if (authPage) {
      setViewer("unknown");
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
        if (response.status === 401) {
          setViewer("guest");
          if (!home) leaveWorkspace();
          return;
        }
        if (response.ok) {
          setViewer("member");
          lastChecked = Date.now();
        }
        if (!home && !background) setStatus(response.ok ? "ready" : "offline");
      } catch {
        if (!home && !background && !controller.signal.aborted) setStatus("offline");
      } finally {
        checking = false;
      }
    }
    if (home) setStatus("checking");
    void check(home);
    const channel = new BroadcastChannel("huntr-auth");
    channel.onmessage = ({ data }) => {
      if (data !== "logout") return;
      if (!home) return leaveWorkspace();
      setViewer("guest");
    };
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) void check(); };
    window.addEventListener("pageshow", onShow);
    const recheck = () => void check(true);
    const renewIfActive = () => {
      if (!document.hidden && (home || Date.now() - lastChecked >= 6 * 60 * 60 * 1000)) recheck();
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
  }, [home, authPage]);

  if (home || authPage || status === "ready") {
    return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
  }
  return (
    <main className="m-auto text-sm text-[#585066]" role="status">
      {status === "checking" ? "Checking your session…" : (
        <>Cannot reach Orbii. <button className="underline" onClick={() => location.reload()}>Retry</button></>
      )}
    </main>
  );
}
