"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Hand, ShieldAlert, CheckCircle2 } from "lucide-react";

import { PhoneCamera } from "./PhoneCamera";
import { createPoseHold } from "./poseHold";
import { withVisionLogs } from "./visionLogs";

export type DetectedGesture =
  | "NONE"
  | "THUMBS_UP"
  | "CLOSED_FIST"
  | "OPEN_PALM"
  | "POINT"
  | "PINCH"
  | "TWO_FINGER_SCROLL";

export interface AirCursorState {
  active: boolean;
  /** Normalized 0..1 viewport coordinates */
  x: number;
  y: number;
  pinching: boolean;
  clicked: boolean;
  dragging: boolean;
  dragEnded: boolean;
  dragCanceled: boolean;
  scrollDeltaY: number;
  swipe: "left" | "right" | null;
  gesture: DetectedGesture;
}

interface MediaPipeHandTrackerProps {
  onGestureConfirmed: (gesture: "thumbs_up" | "open_palm") => void;
  onAirCursorUpdate?: (cursor: AirCursorState) => void;
  airCursorEnabled?: boolean;
  compact?: boolean;
  renderNavigation?: (view: {
    preview: React.ReactNode;
    start: () => void;
    starting: boolean;
    ready: boolean;
    gesture: DetectedGesture;
    progress: number;
    error: string;
  }) => React.ReactNode;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function classifyLandmarks(
  lm: { x: number; y: number; z: number }[],
  category: { categoryName: string; score: number } | undefined,
  airCursorEnabled: boolean,
  world?: {x:number;y:number;z:number}[]
): DetectedGesture {
  if (!lm || lm.length < 21) return "NONE";

  // Compare finger joint angles in 3D so camera tilt does not change extension.
  function straight(base: number) {
    if (!world || world.length < 21) return lm[base + 3].y < lm[base + 1].y;
    const [mcp, pip, , tip] = world.slice(base, base + 4);
    const ax=pip.x-mcp.x, ay=pip.y-mcp.y, az=pip.z-mcp.z;
    const bx=tip.x-pip.x, by=tip.y-pip.y, bz=tip.z-pip.z;
    return ax*bx+ay*by+az*bz > 0.72*Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz);
  }
  const [indexExtended,middleExtended,ringExtended,pinkyExtended] = [5,9,13,17].map(straight);
  const extended = [indexExtended,middleExtended,ringExtended,pinkyExtended].filter(Boolean).length;
  if (category?.categoryName === "Thumb_Up")
    return category.score >= 0.70 && extended <= 1 ? "THUMBS_UP" : "NONE";
  if (category?.categoryName === "Open_Palm")
    return category.score >= 0.70 && extended >= 3 ? "OPEN_PALM" : "NONE";
  if (category?.categoryName === "Closed_Fist" && category.score >= 0.70) return "CLOSED_FIST";

  // Pinch: thumb tip (4) + index tip (8) close together relative to palm size (0 -> 9)
  if (airCursorEnabled) {
    const palmSize = Math.max(0.05, Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y));
    const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
    if (pinchDist / palmSize < 0.42) {
      return "PINCH";
    }
    // Two-Finger Scroll: index + middle extended, ring & pinky curled
    if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
      return "TWO_FINGER_SCROLL";
    }
    // Safety Clutch: Point pose (only index extended, middle & ring curled)
    if (indexExtended && !middleExtended && !ringExtended) {
      return "POINT";
    }
  }

  return "NONE";
}

function mapCameraCoord(raw: number): number {
  const margin = 0.12;
  const norm = (raw - margin) / (1 - margin * 2);
  return Math.max(0, Math.min(1, norm));
}

export const MediaPipeHandTracker: React.FC<MediaPipeHandTrackerProps> = ({
  onGestureConfirmed,
  onAirCursorUpdate,
  airCursorEnabled = true,
  compact = false,
  renderNavigation,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const capture = useRef<AbortController | null>(null);
  const gestureCallback = useRef(onGestureConfirmed);
  useEffect(() => { gestureCallback.current = onGestureConfirmed; }, [onGestureConfirmed]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [gesture, setGesture] = useState<DetectedGesture>("NONE");
  const [dwellPct, setDwellPct] = useState(0);
  const [statusText, setStatusText] = useState(
    "Click Enable Webcam to start 21-landmark MediaPipe tracking."
  );



  // Air-Cursor smoothing & Pinch-Click / Pinch-Drag refs
  const smoothedCursorRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const pinchStartRef = useRef<number | null>(null);
  const pinchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const lastClickAtRef = useRef<number>(0);
  const lastScrollYRef = useRef<number | null>(null);
  const swipeSamplesRef = useRef<Array<{ x: number; t: number }>>([]);
  const lastSwipeAtRef = useRef<number>(0);
  const airCursorEnabledRef = useRef<boolean>(airCursorEnabled);
  const onAirCursorUpdateRef = useRef(onAirCursorUpdate);

  useEffect(() => {
    airCursorEnabledRef.current = airCursorEnabled;
    if (!airCursorEnabled && onAirCursorUpdateRef.current) {
      isDraggingRef.current = false;
      pinchStartRef.current = null;
      pinchOriginRef.current = null;
      onAirCursorUpdateRef.current({
        active: false,
        x: smoothedCursorRef.current.x,
        y: smoothedCursorRef.current.y,
        pinching: false,
        clicked: false,
        dragging: false,
        dragEnded: false,
        dragCanceled: false,
        scrollDeltaY: 0,
        swipe: null,
        gesture: "NONE",
      });
    }
  }, [airCursorEnabled]);

  useEffect(() => {
    onAirCursorUpdateRef.current = onAirCursorUpdate;
  }, [onAirCursorUpdate]);

  const startTracking = async (remote?: MediaStream) => {
    if (capture.current) return;
    const controller = new AbortController();
    capture.current = controller;
    setStarting(true);
    setError("");
    try {
      setStatusText("Loading MediaPipe GestureRecognizer Wasm...");
      const stream = remote ?? await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "user" }, width: { ideal: 960 }, height: { ideal: 720 } },
      });
      const stopStream = () => stream.getTracks().forEach(track => track.stop());
      if (controller.signal.aborted) { stopStream(); return; }
      controller.signal.addEventListener("abort", stopStream, {once:true});
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (controller.signal.aborted) return;
      setCameraActive(true);

      const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
      );
      if (controller.signal.aborted) return;
      const recognizer = await withVisionLogs(() => GestureRecognizer.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 1,
      }));

      if (controller.signal.aborted) { recognizer.close(); return; }
      controller.signal.addEventListener("abort", () => {cancelAnimationFrame(rafId); recognizer.close();}, {once:true});
      setStarting(false);
      setModelReady(true);
      setStatusText("MediaPipe Hands Active (21 Landmarks · 1.5s Dwell Gate)");

      let rafId: number;
      let lastFrameTime = -1;
      const hold = createPoseHold();
      const detectLoop = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2 || video.currentTime === lastFrameTime) {
          rafId = requestAnimationFrame(detectLoop);
          return;
        }

        const ctx = canvas.getContext("2d");
        if (video.videoWidth && canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
        if (video.videoHeight && canvas.height !== video.videoHeight) canvas.height = video.videoHeight;

        lastFrameTime = video.currentTime;
        const observedAt = performance.now();
        const results = withVisionLogs(() => recognizer.recognizeForVideo(video, observedAt));
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (results.landmarks && results.landmarks.length > 0) {
            const lm = results.landmarks[0];

            // Draw skeletal connections
            ctx.strokeStyle = "#A78BFA";
            ctx.lineWidth = 2.5;
            HAND_CONNECTIONS.forEach(([a, b]) => {
              ctx.beginPath();
              ctx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
              ctx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
              ctx.stroke();
            });

            // Draw all 21 landmarks
            lm.forEach((pt, idx) => {
              ctx.beginPath();
              ctx.arc(pt.x * canvas.width, pt.y * canvas.height, idx === 4 || idx === 8 ? 6 : 4, 0, Math.PI * 2);
              ctx.fillStyle = idx === 4 || idx === 8 ? "#10B981" : "#FFFFFF";
              ctx.fill();
            });

            const detected = classifyLandmarks(lm, results.gestures[0]?.[0], airCursorEnabledRef.current, results.worldLandmarks?.[0]);
            setGesture(detected);

            // Air-Cursor + Safety Clutch + Pinch-Click/Drag + 2-Finger Scroll + Air-Swipe
            if (onAirCursorUpdateRef.current) {
              const cursorCb = onAirCursorUpdateRef.current;
              const now = performance.now();

              // Detect horizontal air-swipe when not dragging
              let detectedSwipe: "left" | "right" | null = null;
              if (airCursorEnabledRef.current && !isDraggingRef.current && detected !== "THUMBS_UP") {
                const mirroredX = 1 - lm[9].x;
                swipeSamplesRef.current.push({ x: mirroredX, t: now });
                swipeSamplesRef.current = swipeSamplesRef.current.filter((s) => now - s.t <= 400);
                if (swipeSamplesRef.current.length >= 3 && now - lastSwipeAtRef.current >= 800) {
                  const oldest = swipeSamplesRef.current[0];
                  const dx = mirroredX - oldest.x;
                  if (Math.abs(dx) >= 0.15) {
                    detectedSwipe = dx > 0 ? "right" : "left";
                    lastSwipeAtRef.current = now;
                    swipeSamplesRef.current = [];
                  }
                }
              } else {
                swipeSamplesRef.current = [];
              }

              if (airCursorEnabledRef.current && detected === "TWO_FINGER_SCROLL") {
                pinchStartRef.current = null;
                pinchOriginRef.current = null;
                isDraggingRef.current = false;
                const curY = lm[8].y;
                let scrollDeltaY = 0;
                if (lastScrollYRef.current !== null) {
                  const dy = curY - lastScrollYRef.current;
                  if (Math.abs(dy) > 0.004) {
                    scrollDeltaY = Math.round(dy * 1500);
                  }
                }
                lastScrollYRef.current = curY;
                cursorCb({
                  active: false,
                  x: smoothedCursorRef.current.x,
                  y: smoothedCursorRef.current.y,
                  pinching: false,
                  clicked: false,
                  dragging: false,
                  dragEnded: false,
                  dragCanceled: false,
                  scrollDeltaY,
                  swipe: detectedSwipe,
                  gesture: detected,
                });
              } else if (airCursorEnabledRef.current && (detected === "POINT" || detected === "PINCH")) {
                lastScrollYRef.current = null;
                // Mirror X so moving hand right moves cursor right
                const targetX = mapCameraCoord(1 - lm[8].x);
                const targetY = mapCameraCoord(lm[8].y);
                const alpha = detected === "PINCH" && !isDraggingRef.current ? 0.14 : 0.28;
                smoothedCursorRef.current = {
                  x: smoothedCursorRef.current.x + alpha * (targetX - smoothedCursorRef.current.x),
                  y: smoothedCursorRef.current.y + alpha * (targetY - smoothedCursorRef.current.y),
                };

                let clicked = false;
                let dragEnded = false;

                if (detected === "PINCH") {
                  if (pinchStartRef.current === null) {
                    pinchStartRef.current = now;
                    pinchOriginRef.current = { ...smoothedCursorRef.current };
                    isDraggingRef.current = false;
                  } else if (!isDraggingRef.current && pinchOriginRef.current) {
                    const heldMs = now - pinchStartRef.current;
                    const movedDist = Math.hypot(
                      smoothedCursorRef.current.x - pinchOriginRef.current.x,
                      smoothedCursorRef.current.y - pinchOriginRef.current.y
                    );
                    if (heldMs >= 220 || movedDist > 0.02) {
                      isDraggingRef.current = true;
                    }
                  }
                } else {
                  // Released pinch back to POINT
                  if (pinchStartRef.current !== null) {
                    if (isDraggingRef.current) {
                      dragEnded = true;
                    } else if (now - lastClickAtRef.current >= 350) {
                      clicked = true;
                      lastClickAtRef.current = now;
                    }
                  }
                  pinchStartRef.current = null;
                  pinchOriginRef.current = null;
                  isDraggingRef.current = false;
                }

                cursorCb({
                  active: true,
                  x: smoothedCursorRef.current.x,
                  y: smoothedCursorRef.current.y,
                  pinching: detected === "PINCH",
                  clicked,
                  dragging: isDraggingRef.current,
                  dragEnded,
                  dragCanceled: false,
                  scrollDeltaY: 0,
                  swipe: detectedSwipe,
                  gesture: detected,
                });
              } else {
                lastScrollYRef.current = null;
                const wasDragging = isDraggingRef.current;
                pinchStartRef.current = null;
                pinchOriginRef.current = null;
                isDraggingRef.current = false;
                cursorCb({
                  active: false,
                  x: smoothedCursorRef.current.x,
                  y: smoothedCursorRef.current.y,
                  pinching: false,
                  clicked: false,
                  dragging: false,
                  dragEnded: false,
                  dragCanceled: wasDragging,
                  scrollDeltaY: 0,
                  swipe: detectedSwipe,
                  gesture: detected,
                });
              }
            }

            const decision = hold(detected, observedAt);
            setDwellPct(decision.progress);
            if (decision.confirmed) {
              gestureCallback.current(decision.confirmed === "THUMBS_UP" ? "thumbs_up" : "open_palm");
            }
          } else {
            setGesture("NONE");
            setDwellPct(hold("NONE", observedAt).progress);
            const wasDragging = isDraggingRef.current;
            pinchStartRef.current = null;
            pinchOriginRef.current = null;
            isDraggingRef.current = false;
            lastScrollYRef.current = null;
            swipeSamplesRef.current = [];
            if (onAirCursorUpdateRef.current) {
              onAirCursorUpdateRef.current({
                active: false,
                x: smoothedCursorRef.current.x,
                y: smoothedCursorRef.current.y,
                pinching: false,
                clicked: false,
                dragging: false,
                dragEnded: false,
                dragCanceled: wasDragging,
                scrollDeltaY: 0,
                swipe: null,
                gesture: "NONE",
              });
            }
          }
        }

        rafId = requestAnimationFrame(detectLoop);
      };
      rafId = requestAnimationFrame(detectLoop);
    } catch (err: any) {
      if (controller.signal.aborted) return;
      controller.abort();
      capture.current = null;
      setCameraActive(false);
      setModelReady(false);
      setStarting(false);
      setError(err?.name === "NotAllowedError" ? "Allow camera access in your browser, then retry." :
        "Camera or hand tracking unavailable. Check your camera and connection.");
      setStatusText(err?.message || "Webcam or MediaPipe initialization failed.");
    }
  };

  useEffect(() => {
    return () => {
      capture.current?.abort();
      capture.current = null;
    };
  }, []);

  const [phoneKey, setPhoneKey] = useState(0);
  const running = starting || cameraActive;
  const stopTracking = () => {
    capture.current?.abort();
    capture.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    pinchStartRef.current = pinchOriginRef.current = lastScrollYRef.current = null;
    isDraggingRef.current = false;
    swipeSamplesRef.current = [];
    onAirCursorUpdateRef.current?.({
      ...smoothedCursorRef.current, active: false, pinching: false, clicked: false,
      dragging: false, dragEnded: false, dragCanceled: true, scrollDeltaY: 0,
      swipe: null, gesture: "NONE",
    });
    setStarting(false);
    setCameraActive(false);
    setModelReady(false);
    setGesture("NONE");
    setDwellPct(0);
    setStatusText("Camera off");
  };
  const phoneCamera=<PhoneCamera key={phoneKey} disabled={running}
    onStream={stream=>{capture.current?.abort();capture.current=null;void startTracking(stream)}}
    onStop={stopTracking} />;
  if (renderNavigation) {
    return <>{phoneCamera}{renderNavigation({
      preview: <>
        <video ref={videoRef} autoPlay playsInline muted />
        <canvas ref={canvasRef} />
      </>,
      start: () => void startTracking(), starting, ready: modelReady, gesture, progress: dwellPct, error,
    })}</>;
  }

  return (
    <div className={compact ? "space-y-2.5" : "glass-card rounded-[28px] p-6 space-y-4"}>
      {phoneCamera}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-bold text-[#585066]">
          {compact ? "LIVE CAMERA (21 LANDMARKS)" : "MEDIAPIPE 21-LANDMARK HAND TRACKER"}
        </span>
        <button
          type="button"
          onClick={() => {
            if (!running) return void startTracking();
            stopTracking();
            setPhoneKey(k => k + 1);
          }}
          className="shrink-0 bg-[#1C1921] text-white px-3.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#312B3B]"
        >
          {running ? <CameraOff size={15} /> : <Camera size={15} />}
          {running ? "Close camera" : "Enable Webcam"}
        </button>
      </div>

      <div
        className={`relative ${
          compact ? "h-44 rounded-xl" : "h-72 rounded-2xl"
        } bg-[#0F0C18] overflow-hidden flex items-center justify-center border border-white/60`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraActive ? "opacity-80" : "hidden"}`}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {!cameraActive && (
          <div className="text-center text-slate-400 font-mono text-xs space-y-2">
            <Hand className="w-8 h-8 mx-auto text-purple-400" />
            <div>MediaPipe Hands Optical Reticle Standby</div>
          </div>
        )}

        <div className="absolute bottom-3 left-3 right-3 bg-black/65 backdrop-blur-md rounded-xl p-2.5 text-white font-mono text-[11px]">
          <div className="flex justify-between mb-1">
            <span className="flex items-center gap-1.5">
              {gesture === "THUMBS_UP" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : gesture === "OPEN_PALM" ? (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              ) : null}
              GESTURE: {gesture}
            </span>
            <span>DWELL: {dwellPct}%</span>
          </div>
          <div className="w-full h-1 bg-white/20 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                gesture === "OPEN_PALM" ? "bg-rose-400" : "bg-purple-400"
              }`}
              style={{ width: `${dwellPct}%` }}
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-[#585066] font-mono">{statusText}</p>
    </div>
  );
};
