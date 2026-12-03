"use client";

import React from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { CheckCircle2, OctagonAlert } from "lucide-react";

export default function ApprovalsPage() {
  const sendGestureToBackend = async (gestureType: "thumbs_up" | "open_palm") => {
    try {
      await apiFetch("/api/v1/gestures/event", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: "demo-active-workflow",
          gesture_type: gestureType,
          confidence: 0.96,
          dwell_seconds: gestureType === "thumbs_up" ? 1.5 : 0.65,
        }),
      });
      if (gestureType === "thumbs_up") {
        toast.success("THUMBS UP (1.5s dwell): Action Approved!");
      } else {
        toast.error("OPEN PALM: Emergency Freeze Triggered!");
      }
    } catch {
      toast("Gesture captured locally (start FastAPI on :8000 for live API)");
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header>
          <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
            TOUCHLESS HCI GOVERNANCE · 21-LANDMARK EDGE VISION
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
            Human Oversight &amp; Gesture Approval Gate
          </h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Real 21-Landmark MediaPipe Hand Tracker */}
          <MediaPipeHandTracker onGestureConfirmed={sendGestureToBackend} />

          {/* 5-Factor Risk Breakdown + Fallback Controls */}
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
                onClick={() => sendGestureToBackend("thumbs_up")}
                className="bg-[#1C1921] text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#312B3B] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Manual Approve
              </button>
              <button
                onClick={() => sendGestureToBackend("open_palm")}
                className="bg-rose-600 text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-700 cursor-pointer"
              >
                <OctagonAlert className="w-4 h-4" />
                Manual Emergency Stop
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
