"use client";

import { useEffect, useRef, useState } from "react";
import { useViewer } from "@/components/auth/SessionGate";
import { usePathname } from "next/navigation";
import { io, Socket } from "socket.io-client";
import { API_BASE_URL } from "./api";

export interface LiveSocketEvent {
  event: string;
  workflow_id?: string;
  payload?: any;
  timestamp: string;
}

export function useHuntrSocket(workflowId?: string) {
  const path = usePathname();
  const enabled = useViewer() === "member" && !["/", "/login", "/signup"].includes(path);
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<LiveSocketEvent[]>([]);

  useEffect(() => {
    setEvents([]);
    setConnected(false);
    if (!enabled) return;
    const proxied = process.env.NEXT_PUBLIC_ORBII_PROXY === "1";
    const socket = io(API_BASE_URL || window.location.origin, {
      withCredentials: true,
      transports: proxied ? ["polling"] : ["websocket", "polling"],
      ...(proxied ? { path: "/orbii-live", addTrailingSlash: false } : {}),
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    const pushEvent = (event: string, data: any) => {
      setEvents((prev) => [
        {
          event,
          workflow_id: data?.workflow_id,
          payload: data,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 29),
      ]);
    };

    socket.on("connect", () => {
      setConnected(true);
      if (workflowId) {
        socket.emit("join_workflow", { workflow_id: workflowId });
      }
    });

    socket.on("disconnect", () => setConnected(false));

    socket.onAny((eventName, data) => {
      pushEvent(eventName, data);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [workflowId, enabled]);

  return { connected, events };
}
