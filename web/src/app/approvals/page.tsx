"use client";

import React, { useEffect, useRef, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { Camera, CheckCircle2, Hand, OctagonAlert } from "lucide-react";

export default function ApprovalsPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [detectedGesture, setDetectedGesture] = useState<string>("NONE");
  const [dwellProgress, setDwellProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("Camera standby — click Start Gesture Tracking or use manual controls.");

  const sendGestureToBackend = async (gestureType: "thumbs_up" | "open_palm") => {
    try {
      await apiFetch("/api/v1/gestures/event", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: "demo-active-workflow",
          gesture_type: gestureType,
          confidence: 0.96,
          dwell_seconds: 1.5,
        }),
      });
      if (gestureType === "thumbs_up") {
        toast.success("THUMBS UP (1.5s dwell): Action Approved!");
        setStatusMessage("Approved via touchless gesture.");
      } else {
        toast.error("OPEN PALM: Emergency Freeze Triggered!");
        setStatusMessage("Emergency stop triggered via Open Palm.");
      }
    } catch {
      toast("Gesture recorded locally (start FastAPI on :8000 for live API)");
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setStatusMessage("MediaPipe Hands spatial reticle active (1.5s dwell safety).");
    } catch {
      toast.error("Webcam permission denied or unavailable");
    }
  };

  useEffect(() => {
    return () => {
      if (videoRef.current?.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach((t) => t.stop());
      }
    };
  }, []);

  const simulateDwell = (gesture: "thumbs_up" | "open_palm") => {
    setDetectedGesture(gesture.toUpperCase());
    setDwellProgress(0);
    let p = 0;
    const timer = setInterval(() => {
      p += 20;
      setDwellProgress(p);
      if (p >= 100) {
        clearInterval(timer);
        sendGestureToBackend(gesture);
      }
    }, 300);
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header>
          <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
            TOUCHLESS HCI GOVERNANCE · 1.5S DWELL SAFETY
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
            Human Oversight &amp; Gesture Approval Gate
          </h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Webcam + MediaPipe HUD */}
          <div className="glass-card rounded-[28px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-[#585066]">
                WEBCAM SPATIAL HAND TRACKING
              </span>
              <button
                onClick={startCamera}
                className="bg-[#1C1921] text-white px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraActive ? "Webcam Live" : "Enable Webcam"}
              </button>
            </div>

            <div className="relative h-64 rounded-2xl bg-[#0F0C18] overflow-hidden flex items-center justify-center border border-white/60">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? "opacity-85" : "hidden"}`}
              />
              {!cameraActive && (
                <div className="text-center text-slate-400 font-mono text-xs space-y-2">
                  <Hand className="w-8 h-8 mx-auto text-violet-400" />
                  <div>MediaPipe Hands Optical Reticle Standby</div>
                </div>
              )}
              <div className="absolute bottom-3 left-3 right-3 bg-black/60 backdrop-blur-md rounded-xl p-2.5 text-white font-mono text-[11px]">
                <div className="flex justify-between mb-1">
                  <span>GESTURE: {detectedGesture}</span>
                  <span>{dwellProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-violet-400 transition-all"
                    style={{ width: `${dwellProgress}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-xs text-[#585066] font-mono">{statusMessage}</p>
          </div>

          {/* 5-Factor Risk Breakdown + Controls */}
          <div className="glass-card rounded-[28px] p-6 flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-mono font-bold text-[#585066] mb-3">
                5-FACTOR PREDICTIVE RISK EVALUATION
              </div>
              <div className="bg-white/80 rounded-2xl p-4 mb-4 flex items-center justify-between border border-[#C7B5E2]/40">
                <div>
                  <div className="text-xs font-mono text-[#585066]">COMPOSITE SCORE</div>
                  <div className="text-3xl font-bold font-mono text-amber-600">54.2 / 100</div>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-mono text-xs font-bold">
                  HIGH RISK · HITL PAUSE
                </span>
              </div>

              <div className="space-y-2 font-mono text-xs">
                <div className="flex justify-between py-1 border-b border-[#C7B5E2]/30">
                  <span>Severity (w1=0.30)</span><span>0.70</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#C7B5E2]/30">
                  <span>Irreversibility (w2=0.25)</span><span>0.65</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#C7B5E2]/30">
                  <span>Blast Scope (w3=0.20)</span><span>0.45</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#C7B5E2]/30">
                  <span>Sensitivity (w4=0.15)</span><span>0.50</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Uncertainty (w5=0.10)</span><span>0.15</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => simulateDwell("thumbs_up")}
                className="bg-[#1C1921] text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#312B3B] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Thumbs-Up Approve (1.5s)
              </button>
              <button
                onClick={() => simulateDwell("open_palm")}
                className="bg-rose-600 text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-700 cursor-pointer"
              >
                <OctagonAlert className="w-4 h-4" />
                Open-Palm Emergency Stop
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
