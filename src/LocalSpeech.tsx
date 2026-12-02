import { useRef, useState, useEffect } from "react";

export function LocalSpeech({token,onText}:{token:string;onText:(text:string)=>void}) {
  const [status,setStatus]=useState("");
  const [active,setActive]=useState(false);
  const [busy,setBusy]=useState(false);
  const stop=useRef<((send:boolean)=>void)|null>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;stop.current?.(false);};},[]);
  async function start(){
    setBusy(true);
    let stream:MediaStream|undefined;
    let ctx:AudioContext|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
      if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return;}
      ctx=new AudioContext({sampleRate:16000});await ctx.resume();
      if(ctx.sampleRate!==16000 || !mounted.current)throw Error("16 kHz capture unavailable");
      const node=ctx.createScriptProcessor(2048,1,1);
      const source=ctx.createMediaStreamSource(stream);
      const chunks:Int16Array[]=[];
      let frames=0;
      const timer=window.setTimeout(()=>stop.current?.(true),20000);
      node.onaudioprocess=e=>{
        const data=e.inputBuffer.getChannelData(0);
        const pcm=Int16Array.from(data.subarray(0,320000-frames),v=>Math.round(Math.max(-1,Math.min(1,v))*32767));
        if(pcm.length){chunks.push(pcm);frames+=pcm.length;}
      };
      stop.current=(send:boolean)=>{
        clearTimeout(timer);stop.current=null;node.disconnect();source.disconnect();stream?.getTracks().forEach(t=>t.stop());void ctx?.close();
        if(!send)return;
        setActive(false);setBusy(true);setStatus("Transcribing…");
        const samples=new Int16Array(frames);let offset=0;
        for(const chunk of chunks){samples.set(chunk,offset);offset+=chunk.length;}
        void fetch("/api/speech/transcribe",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/octet-stream"},body:samples.buffer})
          .then(async response=>{if(!response.ok)throw Error("Speech provider unavailable. Type the command or use browser recognition.");
            const data=await response.json();if(mounted.current){onText(data.transcript);setStatus("Detected language: "+data.language+". Review the transcript.");}})
          .catch(e=>{if(mounted.current)setStatus(String(e));}).finally(()=>{if(mounted.current)setBusy(false);});
      };
      source.connect(node);node.connect(ctx.destination);setActive(true);setBusy(false);setStatus("Recording, up to 20 seconds.");
    }catch{stream?.getTracks().forEach(t=>t.stop());void ctx?.close();if(mounted.current){setBusy(false);setStatus("Microphone unavailable. Type your command.");}}
  }
  return <div><button disabled={busy} onClick={()=>active?stop.current?.(true):void start()}>{active?"Stop and transcribe":"Record for server transcription"}</button>
    <p role="status">{status}</p></div>;
}
