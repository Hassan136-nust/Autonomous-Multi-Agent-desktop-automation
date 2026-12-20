"use client";
import { useRef, useState } from "react";
import { Monitor, ImagePlus, ScanText } from "lucide-react";
import {
  Studio,
  Output,
  call,
  failure,
  ops,
  useLesson,
  type Air,
  type Op,
  type Trace,
} from "@/components/studio/Studio";
import s from "@/components/studio/studio.module.css";

type Point = { x: number; y: number };
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const full = { x: 0, y: 0, w: 1, h: 1 };
export default function MagicLens() {
  const guide = useLesson(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<Point | null>(null);
  const [image, setImage] = useState(false);
  const [region, select] = useState(full);
  const [cursor, point] = useState<Point>();
  const [busy, setBusy] = useState("");
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [op, setOp] = useState<Op>("summary");
  const [consent, setConsent] = useState(false);

  function draw(source: CanvasImageSource, w: number, h: number) {
    if (!w || !h) throw Error("No image available. Pick another window.");
    const target = canvas.current!;
    const scale = Math.min(1, 4096 / Math.max(w, h));
    target.width = Math.round(w * scale);
    target.height = Math.round(h * scale);
    target
      .getContext("2d")!
      .drawImage(source, 0, 0, target.width, target.height);
    setImage(true);
    select(full);
    setConsent(false);
    setText("");
    setResult("");
    void guide.advance(0);
  }
  async function capture() {
    let stream: MediaStream | undefined;
    setBusy("Choose a window");
    try {
      if (!navigator.mediaDevices?.getDisplayMedia)
        throw Error("This browser needs an image upload.");
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise<void>((resolve) => {
        video.requestVideoFrameCallback?.(() => resolve());
        setTimeout(resolve, 750);
      });
      if (canvas.current) draw(video, video.videoWidth, video.videoHeight);
    } catch {
      failure(
        Error(
          "Capture unavailable or cancelled. Choose a window or upload a screenshot.",
        ),
      );
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      setBusy("");
    }
  }
  async function upload(file?: File) {
    if (!file || busy) return;
    setBusy("Opening image");
    try {
      if (file.size > 15000000) throw Error();
      const bitmap = await createImageBitmap(file);
      try {
        draw(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close();
      }
    } catch {
      failure(Error("Choose a PNG or JPEG under 15 MB."));
    } finally {
      setBusy("");
    }
  }
  function move(p: Point) {
    const a = start.current;
    if (!a) return;
    select({
      x: Math.min(a.x, p.x),
      y: Math.min(a.y, p.y),
      w: Math.abs(a.x - p.x),
      h: Math.abs(a.y - p.y),
    });
  }
  function local(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  }
  function air(a: Air) {
    if (!image) return;
    point(a.active ? a : undefined);
    if (!a.pinching || !a.active) {
      start.current = null;
      return;
    }
    start.current ??= { x: a.x, y: a.y };
    move(a);
  }
  async function read() {
    if (!image || busy) return;
    const src = canvas.current!,
      w = src.width * region.w,
      h = src.height * region.h;
    if (w < 14 || h < 12) {
      failure(Error("Select a larger area."));
      return;
    }
    setBusy("Reading English text");
    setResult("");
    setConsent(false);
    setText("");
    let worker: import("tesseract.js").Worker | undefined;
    try {
      const crop = document.createElement("canvas"),
        scale = Math.min(2, 3000 / Math.max(w, h));
      crop.width = Math.round(w * scale);
      crop.height = Math.round(h * scale);
      const ctx = crop.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.drawImage(
        src,
        src.width * region.x,
        src.height * region.y,
        w,
        h,
        0,
        0,
        crop.width,
        crop.height,
      );
      const { createWorker } = await import("tesseract.js");
      const base = location.origin + "/ocr";
      worker = await createWorker("eng", 1, {
        workerPath: base + "/worker.min.js",
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        logger: (m) => {
          if (m.status === "recognizing text")
            setBusy("Reading · " + Math.round(100 * m.progress) + "%");
        },
      });
      const content = (await worker.recognize(crop)).data.text.trim();
      if (!content) throw Error("No text detected. Try a clearer crop.");
      setText(content);
      await guide.advance(1);
    } catch (e) {
      failure(e);
    } finally {
      setBusy("");
      void worker?.terminate();
    }
  }
  async function analyze() {
    setBusy("Analyzing");
    setConsent(false);
    setResult("");
    try {
      const response = await call<Trace>("/run", {
        text,
        steps: [op],
        allow_provider: consent,
      });
      setResult(response[0].text);
      if (op === "summary") await guide.advance(2);
    } catch (e) {
      failure(e);
    } finally {
      setBusy("");
    }
  }
  return (
    <Studio
      id={0}
      lesson={guide}
      busy={!!busy}
      air={air}
      hint="Pinch and drag a rectangle. Release, then hold thumbs up to read. Palm resets."
      pose={(p) => {
        if (p === "thumbs_up") void read();
        else select(full);
      }}
    >
      <div className={s.grid}>
        <section className={s.card}>
          <h2>Capture area</h2>
          <div data-guide="0" className={s.row}>
            <button className={s.dark} disabled={!!busy} onClick={capture}>
              <Monitor />
              Capture window
            </button>
            <label className={s.upload}>
              <ImagePlus />
              Upload image
              <input
                disabled={!!busy}
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <div className={s.surface}>
            {!image && (
              <div className={s.placeholder}>
                <ScanText />
                <b>Frame what matters</b>
                <p>
                  Capture one frame or drop in a screenshot using Upload image.
                </p>
              </div>
            )}
            <div className={s.picture} hidden={!image}>
              <canvas
                ref={canvas}
                onPointerDown={(e) => {
                  if (!busy) {
                    start.current = local(e);
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    move(local(e));
                }}
                onPointerUp={() => (start.current = null)}
                onPointerCancel={() => (start.current = null)}
              />
              <div
                className={s.crop}
                style={{
                  left: region.x * 100 + "%",
                  top: region.y * 100 + "%",
                  width: region.w * 100 + "%",
                  height: region.h * 100 + "%",
                }}
              />
              {cursor && (
                <i
                  className={s.cursor}
                  style={{
                    left: cursor.x * 100 + "%",
                    top: cursor.y * 100 + "%",
                  }}
                />
              )}
            </div>
          </div>
          <div className={s.row}>
            <button data-guide="1" disabled={!image || !!busy} onClick={read}>
              <ScanText />
              Read selection
            </button>
            {image && (
              <>
                <button disabled={!!busy} onClick={() => select(full)}>
                  Select all
                </button>
                <button
                  disabled={!!busy}
                  onClick={() => {
                    canvas.current!.width = 0;
                    setImage(false);
                    setResult("");
                    setConsent(false);
                    setText("");
                  }}
                >
                  Clear
                </button>
              </>
            )}
          </div>
          <p role="status">
            {busy ||
              "Drag to crop. English OCR runs in this browser. Screen sharing stops after capture."}
          </p>
        </section>
        <section className={s.card}>
          <h2>Review the text</h2>
          <textarea
            aria-label="Extracted text"
            disabled={!!busy}
            value={text}
            onChange={(e) => {
              setConsent(false);
              setText(e.target.value);
              setResult("");
            }}
            placeholder="Check extracted text here or paste your own…"
          />
          <div className={s.row}>
            {(
              ["summary", "tasks", "keywords", "outline", "explain"] as Op[]
            ).map((key) => (
              <button
                disabled={!!busy}
                aria-pressed={op === key}
                key={key}
                onClick={() => {
                  setOp(key);
                  setResult("");
                  setConsent(false);
                }}
              >
                {ops[key]}
              </button>
            ))}
          </div>
          {op === "explain" && (
            <label>
              <input
                type="checkbox"
                disabled={!!busy}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />{" "}
              Send this text to my configured AI provider.
            </label>
          )}
          <p>
            Remove private details before sending the text to Orbii. Limit
            12,000 characters.
          </p>
          <button
            className={s.dark}
            data-guide="2"
            disabled={
              !!busy ||
              !text.trim() ||
              text.length > 12000 ||
              (op === "explain" && !consent)
            }
            onClick={analyze}
          >
            Run {ops[op].toLowerCase()}
          </button>
          {result && <Output text={result} source="Magic Lens" />}
        </section>
      </div>
    </Studio>
  );
}
