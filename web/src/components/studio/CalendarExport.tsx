"use client";
import {useState} from "react";
import {CalendarDays} from "lucide-react";
import {API_BASE_URL} from "@/lib/api";
import s from "./assist.module.css";

export function CalendarExport({text}:{text:string}) {
  const [title,name]=useState("");
  const [body,edit]=useState(text);
  const [start,schedule]=useState("");
  const [minutes,duration]=useState(30);
  const [status,message]=useState("");
  const [busy,wait]=useState(false);
  return <details className={s.calendar}>
    <summary className="cursor-pointer font-semibold">Review calendar draft</summary>
    <form className={s.stack} onSubmit={async e=>{
      e.preventDefault();
      if(busy||!title.trim())return;
      wait(true);message("");
      try{
        const response=await fetch(API_BASE_URL+"/api/v1/meeting-prep/calendar",{
          method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({title,description:body,starts:new Date(start).toISOString(),minutes})
        });
        if(!response.ok||!response.headers.get("content-type")?.includes("text/calendar"))throw new Error();
        const url=URL.createObjectURL(await response.blob());
        const link=document.createElement("a");
        link.href=url;link.download="orbii-meeting.ics";link.click();
        setTimeout(()=>URL.revokeObjectURL(url),10000);
        message("Draft created. Open the .ics file to review it in your calendar.");
      }catch{message("Could not create the draft. Check your session and meeting details.")}
      finally{wait(false)}
    }}>
      <p>Check the description for private notes. No invitations will be sent.</p>
      <label>Meeting title<input required maxLength={300} value={title} onChange={e=>name(e.target.value)}/></label>
      <label>Start in your local time<input required type="datetime-local" value={start} onChange={e=>schedule(e.target.value)}/></label>
      <label>Minutes<input required type="number" min={5} max={480} value={minutes||""} onChange={e=>duration(Number(e.target.value))}/></label>
      <label>Description<textarea rows={6} maxLength={20000} value={body} onChange={e=>edit(e.target.value)}/></label>
      <button disabled={busy||!title.trim()} className={s.primary}><CalendarDays size={18}/>Download .ics draft</button>
      <p role="status">{status}</p>
    </form>
  </details>;
}
