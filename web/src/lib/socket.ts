"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { API_BASE_URL } from "./api";

export interface LiveSocketEvent {
  event: string;
  workflow_id?: string;
  payload?: any;
  timestamp: string;
}

export function useHuntrSocket(workflowId?: string) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<LiveSocketEvent[]>([]);

  useEffect(() => {
    const socket = io(API_BASE_URL, {
      transports: ["websocket", "polling"],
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
    });

    socket.on("disconnect", () => setConnected(false));

    socket.onAny((eventName, data) => {
      pushEvent(eventName, data);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (connected && workflowId && socketRef.current) {
      socketRef.current.emit("join_workflow", { workflow_id: workflowId });
    }
  }, [connected, workflowId]);

  return { connected, events };
}
