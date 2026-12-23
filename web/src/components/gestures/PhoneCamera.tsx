"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2, X } from "lucide-react";
import styles from "./phoneCamera.module.css";
import { QRCodeSVG } from "qrcode.react";
import type Viewer from "@vdoninja/sdk";

function PairingDialog({ url, status, close }: { url: string; status: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  // Keep the QR outside workspace icon sizing rules and clipped camera panels.
  return createPortal(
    <dialog ref={dialog} className={styles.panel} data-large={large}
      aria-label="Pair your phone camera" onCancel={close}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.content}>
        <div className={styles.heading}>
          <img src="/orbii-crew.svg" alt="" width={44} height={44} />
          <h2>Pair your phone</h2>
          <button type="button" onClick={close} aria-label="Close pairing"><X size={22} /></button>
        </div>
        <p>Scan with your phone's camera. Open the VDO.Ninja link, allow camera access and tap <strong>Start</strong>.</p>
        <QRCodeSVG className={styles.code} size={360} marginSize={4} level="M"
          title="Phone camera pairing QR code" value={url} />
        <button type="button" className={styles.zoom} onClick={() => setLarge(v => !v)}>
          {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          {large ? "Standard size" : "Enlarge QR code"}
        </button>
        <p role="status">{status}</p>
      </div>
    </dialog>, document.body
  );
}

export function PhoneCamera({onStream,onStop,disabled}: {onStream:(stream:MediaStream)=>void;onStop:()=>void;disabled:boolean}) {
  const [pair,setPair]=useState<{id:string;password:string}>();
  const [status,setStatus]=useState("");
  const [connected,setConnected]=useState(false);
  const callbacks=useRef({onStream,onStop});
  callbacks.current={onStream,onStop};
  useEffect(()=>{
    if(!pair)return;
    let disposed=false;
    let viewer:Viewer|undefined;
    let track:MediaStreamTrack|undefined;
    async function connect(){
      try {
        const {default:VDONinja}=await import("@vdoninja/sdk/browser");
        if(disposed || !pair)return;
        viewer=new VDONinja({salt:"vdo.ninja",password:pair.password});
        viewer.addEventListener("track",event=>{
          const next=(event as CustomEvent<{track:MediaStreamTrack}>).detail.track;
          if(disposed || next.kind!=="video" || track)return;
          track=next;
          setConnected(true);
          setStatus("Phone camera connected");
          callbacks.current.onStream(new MediaStream([next]));
          next.addEventListener("ended",()=>{if(!disposed){setPair(undefined);setStatus("Phone disconnected. Scan a new code to reconnect.")}},{once:true});
        });
        await viewer.connect();
        if(disposed)return;
        await viewer.view(pair.id,{video:true,audio:false});
      }catch{if(!disposed)setStatus("Connection interrupted. Close pairing and try again. Check internet access on both devices.")}
    }
    void connect();
    return ()=>{disposed=true;track?.stop();if(track)callbacks.current.onStop();void viewer?.disconnect().catch(()=>{});};
  },[pair]);
  return <div className="rounded-xl bg-purple-50 p-3 text-sm text-purple-950">
    <button type="button" disabled={!pair&&disabled} onClick={()=>{
      if(pair){setPair(undefined);setStatus("");return}
      const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
      setConnected(false);setStatus("Waiting for your phone...");
      setPair({id:token(),password:token()});
    }} className="rounded-full bg-purple-900 px-4 py-2 font-semibold text-white disabled:opacity-50">{pair?(connected?"Disconnect phone":"Close pairing"):"Use phone camera"}</button>
    {pair&&!connected&&<PairingDialog status={status} close={()=>{setPair(undefined);setStatus("")}} url={"https://vdo.ninja/?push="+pair.id+"&password="+pair.password+"&webcam&autostart&noaudio"} />}
    {status&&(!pair||connected)&&<p role="status" className="mt-2">{status}</p>}
  </div>
}
