import { useEffect, useRef, useState } from "react";
import {
  Ghost,
  FolderOpen,
  FileText,
  MousePointer2,
  Pause,
  Play,
  Square,
} from "lucide-react";
import { applyStep, Folder, Planned } from "./folder";

type Frame = {
  step: Planned;
  index: number;
  total: number;
  phase: string;
  replay: boolean;
};
const wait = (n: number) => new Promise((resolve) => setTimeout(resolve, n));

export function useGhost() {
  const [frame, show] = useState<Frame>();
  const [paused, pause] = useState(false);
  const [stopping, stop] = useState(false);
  const control = useRef({ paused: false, stop: false });
  const dialog = useRef<HTMLDialogElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      control.current.stop = true;
    };
  }, []);
  useEffect(() => {
    if (frame && !dialog.current?.open) dialog.current?.showModal();
  }, [frame]);
  function cancel() {
    control.current.stop = true;
    stop(true);
  }
  async function run(
    batch: Planned[],
    folder?: Folder,
    verified?: (s: Planned) => void,
  ) {
    if (!mounted.current) return 0;
    const state = (control.current = { paused: false, stop: false });
    pause(false);
    stop(false);
    let completed = 0;
    try {
      for (const [index, step] of batch.entries()) {
        const paint = (phase: string) =>
          show({ step, index, total: batch.length, phase, replay: !folder });
        paint(folder ? "Checking source" : "Recorded " + step.action);
        await wait(430);
        while (state.paused && !state.stop) await wait(100);
        if (state.stop) break;
        if (folder) {
          await applyStep(folder, step, paint);
          verified?.(step);
        } else {
          paint("Following file");
          await wait(510);
        }
        completed++;
        paint(folder ? "Verified" : "Previously verified");
        await wait(560);
        if (state.stop) break;
      }
      return completed;
    } finally {
      show(undefined);
    }
  }
  const view = frame && (
    <dialog
      className="pip-ghost"
      aria-label="Ghost Replay"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <div className="pip-row">
        <h2 className="pip-grow">
          <Ghost /> Ghost Replay
        </h2>
        <b>
          {frame.replay
            ? "Playback · read only"
            : "Live · " + frame.step.action}
        </b>
      </div>
      <div className="pg-track" data-paused={paused} key={frame.index}>
        <div className="pg-travel">
          <i className="pip-mini" />
          <FileText />
          <MousePointer2 />
        </div>
      </div>
      <div className="pg-path">
        <div>
          <small>
            <FileText /> From
          </small>
          {frame.step.source}
        </div>
        <div>
          <small>
            <FolderOpen /> To
          </small>
          {frame.step.target}
        </div>
      </div>
      <progress
        max={frame.total}
        value={
          frame.index + Number(frame.phase.toLowerCase().includes("verified"))
        }
      />
      <div className="pip-row">
        <strong className="pip-grow" role="status">
          {frame.index + 1} / {frame.total} ·{" "}
          {stopping
            ? "Stopping safely"
            : paused
              ? "Paused between operations"
              : frame.phase}
        </strong>
        <button
          disabled={stopping}
          onClick={() => {
            control.current.paused = !paused;
            pause(!paused);
          }}
        >
          {paused ? <Play /> : <Pause />}
          {paused ? "Resume" : "Pause"}
        </button>
        <button disabled={stopping} onClick={cancel}>
          <Square /> Stop
        </button>
      </div>
      <small>Pause and stop take effect before the next file operation.</small>
    </dialog>
  );
  return { run, view };
}
