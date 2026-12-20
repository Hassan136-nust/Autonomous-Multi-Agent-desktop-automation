"use client";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type Viewer from "@vdoninja/sdk";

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
      setConnected(false);setStatus("Scan with your phone, allow camera access and tap Start.");
      setPair({id:token(),password:token()});
    }} className="rounded-full bg-purple-900 px-4 py-2 font-semibold text-white disabled:opacity-50">{pair?(connected?"Disconnect phone":"Close pairing"):"Use phone camera"}</button>
    {pair&&!connected&&<QRCodeSVG className="mx-auto my-3" size={200} marginSize={4} value={"https://vdo.ninja/?push="+pair.id+"&password="+pair.password+"&webcam&autostart&noaudio"} />}
    {status&&<p role="status" className="mt-2">{status}</p>}
  </div>
}
