import { useState } from "react";

type Specification = {fields:Record<string,{type:string;format?:string}>;confirmation:boolean};
type Catalog = Record<string,Specification>;
type Props = {api:(path:string,method?:string,body?:unknown)=>Promise<unknown>;locale:string};
type Speech = {lang:string;start:()=>void;onresult:(e:{results:{transcript:string}[][]})=>void;onerror:()=>void;onend:()=>void};

export function Commerce({api,locale}:Props) {
  const [catalog,setCatalog]=useState<Catalog>({});
  const [action,setAction]=useState("");
  const [values,setValues]=useState<Record<string,string>>({});
  const [review,setReview]=useState("");
  const [message,setMessage]=useState("");
  const [trace,setTrace]=useState("");
  const [busy,setBusy]=useState(false);
  const [recording,setRecording]=useState(false);
  const spec=catalog[action];
  function choose(name:string){
    setTrace("");setReview("");setValues({});setAction(name);setMessage("");
  }
  function dictate(receive:(value:string)=>void){
    const browser=window as Window & {SpeechRecognition?:new()=>Speech;webkitSpeechRecognition?:new()=>Speech};
    const Engine=browser.SpeechRecognition??browser.webkitSpeechRecognition;
    if(!Engine){setMessage("Microphone recognition unavailable. Use the form.");return;}
    const speech=new Engine();speech.lang=locale;
    speech.onresult=e=>receive(e.results[0][0].transcript.trim());
    speech.onerror=()=>setMessage("Recognition failed. Use the form or retry.");
    speech.onend=()=>setRecording(false);
    speech.start();setRecording(true);
  }
  async function load(){
    try{setCatalog(await api("commerce/actions") as Catalog);choose("");}
    catch{setMessage("Actions unavailable. Check enrollment and connection.");}
  }
  async function perform(){
    const inputs:Record<string,unknown>=Object.fromEntries(Object.entries(spec.fields).map(([key,field])=>
      [key,field.type==="integer"?Number(values[key]):values[key]]));
    if(action==="checkout cart"){
      if(!review){
        try{const items=await api("commerce/actions","POST",{action:"view cart",inputs:{},confirmed:false,request_key:crypto.randomUUID()});
          if(!Array.isArray(items)||items.length===0){setMessage("Your cart is empty.");return;}
          setValues({items:JSON.stringify(items)});setReview(crypto.randomUUID());return;
        }catch(e){setMessage(String(e));return;}
      }
      inputs.items=JSON.parse(values.items);
    }
    if(spec.confirmation && !review){setReview(crypto.randomUUID());return;}
    setBusy(true);
    try{
      const result=await api("commerce/actions","POST",{action,inputs,confirmed:!!review,request_key:review||crypto.randomUUID()});
      if(action==="trace purchase")setTrace(String(inputs.batch));
      setMessage(JSON.stringify(result,null,2));setReview("");
    }catch(e){setMessage(String(e));}finally{setBusy(false);}
  }
  return <section><h2>Trade workspace</h2><button onClick={load} disabled={busy}>Load my actions</button>
    {Object.keys(catalog).length>0 && <><label>Action<select aria-label="Trade action" value={action} disabled={busy||recording} onChange={e=>choose(e.target.value)}>
      <option value="">Choose action</option>{Object.keys(catalog).map(a=><option key={a}>{a}</option>)}</select></label>
      <button disabled={busy||recording} onClick={()=>dictate(value=>{const name=value.toLowerCase();if(catalog[name])choose(name);else setMessage("Choose one of the listed action names.");})}>Speak action name</button></>}
    {spec && <form onSubmit={e=>{e.preventDefault();void perform();}}>
      {Object.entries(spec.fields).filter(([key])=>key!=="items" || !!review).map(([key,field])=><label key={key}>{key.replaceAll("_"," ")}
        <input required disabled={busy||!!review} value={values[key]||""} type={field.type==="integer"?"number":field.format==="date"?"date":"text"}
         onChange={e=>setValues({...values,[key]:e.target.value})}/>
        {!review && <button type="button" disabled={busy||recording} onClick={()=>dictate(v=>setValues({...values,[key]:v}))}>Dictate {key}</button>}</label>)}
      {review && <><p>Confirm {action} with the values shown above.</p><button type="button" onClick={()=>setReview("")}>Edit details</button></>}
      <button disabled={busy||recording}>{review?"Confirm "+action:spec.confirmation?"Review details":"Run query"}</button>
    </form>}
    {trace && <a href={"/api/trace/"+trace+"/page"}><img alt="QR code linking to produce batch history" src={"/api/trace/"+trace+"/qr"}/>Open traceability record</a>}
    <p aria-live="polite">{recording?"Recording…":""}</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}} role="status">{message}</pre>
  </section>;
}
