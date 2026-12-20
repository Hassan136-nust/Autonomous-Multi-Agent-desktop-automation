import { API_BASE_URL, signalAuthFailure } from "@/lib/api";

export async function* scanStream<T>(endpoint:string, payload:object, signal?:AbortSignal):AsyncGenerator<T> {
  const response = await fetch(API_BASE_URL+endpoint, {
    method:"POST", credentials:"include", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload), signal
  });
  if (!response.ok) {
    signalAuthFailure(response);
    throw new Error(await response.text());
  }
  if (!response.body) throw new Error("The scan connection did not open.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) throw new Error("The scan ended before the result arrived. Please retry.");
      buffer += value;
      let end: number;
      while ((end=buffer.indexOf("\n")) !== -1) {
        const event = JSON.parse(buffer.slice(0,end));
        buffer = buffer.slice(end+1);
        if (event.type==="error") {
          if (event.code === "github_reconnect") window.dispatchEvent(new Event("huntr:github-reconnect"));
          throw new Error(event.message);
        }
        yield event as T;
      }
    }
  } finally { reader.releaseLock(); }
}
