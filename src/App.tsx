import { LocalSpeech } from "./LocalSpeech";
import { Commerce } from "./Commerce";
import { useState } from "react";

type Farm = { id: string; name: string; district: string };
type Pending = { path: string; body: Record<string, unknown>; key: string };
type Recognition = {
  lang: string; start(): void; stop(): void;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};

export default function App() {
  const [role,setRole]=useState("farmer");
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [farms, setFarms] = useState<Farm[]>([]);
  const [message, setMessage] = useState("");
  const [command, setCommand] = useState("");
  const [lang, setLang] = useState("en-IN");
  const [mic, setMic] = useState<Recognition | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [cycles,setCycles]=useState<{id:string;description:string;observed_on:string}[]>([]);
  const [cycleId,setCycleId]=useState("");
  const [farmId, setFarmId] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true);
    try { await task(); } catch (e) { setMessage(e instanceof Error ? e.message : "Request failed"); }
    finally { setBusy(false); }
  }
  async function api(path: string, method = "GET", body?: unknown, key?: string) {
    const response = await fetch("/api/" + path, { method, headers: {
      Authorization: "Bearer " + token, "Content-Type": "application/json",
      ...(key ? {"Idempotency-Key": key} : {})
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!response.ok) throw new Error("Request failed (" + response.status + "). Check sign-in, enrollment and connectivity.");
    return response.json();
  }
  async function signIn() {
    const issuer = import.meta.env.VITE_AUTH_ISSUER;
    const publicKey = import.meta.env.VITE_AUTH_PUBLIC_KEY;
    if (!issuer?.startsWith("https://") || !publicKey) throw new Error("Configure the verified identity provider first.");
    const response = await fetch(issuer + "/token?grant_type=password", {method:"POST",
      headers: {"Content-Type":"application/json", apikey:publicKey}, body: JSON.stringify({email,password})});
    setPassword("");
    if (!response.ok) throw new Error("Sign-in failed. Check your account details.");
    const data = await response.json();
    if (typeof data.access_token !== "string") throw new Error("Missing access token");
    setToken(data.access_token); setMessage("Signed in.");
  }
  async function submit(input: string) {
    setCommand(input);
    const result = await api("voice/resolve","POST",{transcript:input, language:lang});
    setPending(null);
    if (result.action === "farm.list") {
      const rows: Farm[] = await api("farms"); setFarms(rows);
      setMessage(rows.map(row => row.name + ", " + row.district).join(". ") || result.empty);
    } else {
      if (result.action === "forecast.save" || result.action === "forecast.visibility") {
        if (!farmId) {setMessage("Select the farm first.");return;}
        const timeline: {id:string;kind:string;description:string}[]=await api("farms/"+farmId+"/timeline");
        const cycles=timeline.filter(c=>(!cycleId || c.id===cycleId) && c.kind==="crop.create_cycle" && c.description.toLowerCase()===result.crop.toLowerCase());
        if(cycles.length!==1){setMessage("A single matching crop cycle is required for this command.");return;}
        const plans=await api("harvest-forecasts");
        const previous=plans.find((p:{cycle_id:string})=>p.cycle_id===cycles[0].id);
        if (!previous && result.action==="forecast.visibility"){setMessage("Save a forecast first.");return;}
        const key=crypto.randomUUID();
        const body={...previous,...result.entities,base_version:previous?.version??0,request_key:key,buyer_id:null};
        setPending({path:"cycles/"+cycles[0].id+"/forecast",body,key});
        setMessage([cycles[0].description,body.variety,body.earliest,body.latest,body.minimum_kg+" / "+body.expected_kg+" / "+body.maximum_kg+" kg",body.quality,body.assumptions,body.visibility].join(" · "));
        return;
      }
      if (result.action === "market.predict_price" || result.action === "twin.run_simulation") {
        const query=new URLSearchParams(result.entities);
        const simulate=result.action==="twin.run_simulation";
        if (simulate && !farmId) {setMessage("List your farms and select one first.");return;}
        if(simulate && cycleId)query.set("cycle_id",cycleId);
        const data=await api((simulate?"farms/"+farmId+"/simulation":"market/estimate")+"?"+query);
        const mr=lang==="mr-IN";
        if (data.status==="missing_history") setMessage(mr?"बाजारभावाची नोंद उपलब्ध नाही.":"No recorded market prices for this series.");
        else if (data.status!=="experimental_baseline") setMessage((mr?"शेवटची नोंद ":"Latest observation ")+data.as_of+" · ₹"+data.last_inr_per_kg+"/kg. "+(mr?"अंदाजासाठी पुरेशी ताजी माहिती नाही.":"Insufficient fresh history for an estimate."));
        else setMessage((mr?"प्रायोगिक अंदाज ":"Experimental estimate ")+data.as_of+" · ₹"+data.low+"–"+data.high+"/kg. "+
          (simulate?(mr?"नोंदवलेला खर्च वजा केल्यावर ":"After recorded farm expenses ")+ "₹"+data.margin_low+"–"+data.margin_high+". ":"")+
          (mr?"स्रोत ":"Sources ")+data.sources.join(", "));
        return;
      }
      if (result.action === "farm.create") setPending({path:"farms",body:result.entities,key:crypto.randomUUID()});
      if (["expense.record","crop.create_cycle","twin.timeline"].includes(result.action)) {
        const available: Farm[] = await api("farms"); setFarms(available);
        const selected = available.find(f=>f.id===farmId) ?? (available.length===1 ? available[0] : null);
        if (!selected) { setMessage("Select a registered farm, then submit again."); return; }
        if (result.action==="twin.timeline") {
          const events: {observed_on:string;description:string;amount_paise:number|null}[] = await api("farms/"+selected.id+"/timeline");
          setMessage(events.map(e=>e.observed_on+" "+e.description+(e.amount_paise===null?"":" ₹"+e.amount_paise/100)).join(". ") || "No recorded observations."); return;
        }
        if(result.action==="expense.record" && cycleId)result.entities.allocations={[cycleId]:result.entities.amount_paise};
        const key=crypto.randomUUID();
        setPending({path:"farm-events",body:{...result.entities,farm_id:selected.id,request_key:key},key});
        setMessage(selected.name+" · "+result.reply); return;
      }
      setMessage(result.reply);
    }
  }
  function listen() {
    const browser = window as Window & {SpeechRecognition?:new()=>Recognition; webkitSpeechRecognition?:new()=>Recognition};
    const Provider = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Provider) {setMessage("Speech recognition unavailable. Type your command below."); return;}
    const recognition = new Provider(); recognition.lang = lang;
    recognition.onresult = event => {setPending(null);const value = event.results[0][0].transcript; setCommand(value);};
    recognition.onerror = () => setMessage("Recognition failed. Type the command or try again.");
    recognition.onend = () => setMic(null);
    recognition.start(); setMic(recognition);
  }
  return <main style={{maxWidth:"42rem",margin:"3rem auto",padding:"1rem",fontFamily:"system-ui"}}>
    <h1>KrishiSync</h1><p>Every Voice. Every Farm. Every Opportunity.</p>
    {!token ? <form onSubmit={e=>{e.preventDefault();void run(signIn);}}>
      <label>Email <input required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Password <input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button disabled={busy}>Sign in</button></form> :
    <section><h2>Workspace</h2><label>Enrollment role<select value={role} onChange={e=>setRole(e.target.value)}><option value="farmer">Farmer</option><option value="buyer">Commercial buyer</option><option value="consumer">Consumer</option></select></label>
      <button disabled={busy} onClick={()=>void run(async()=>{await api("me","PUT",{role}); setMessage("Enrollment confirmed.");})}>Confirm enrollment</button>
      <button disabled={busy} onClick={()=>{mic?.stop(); location.reload();}}>Sign out</button>
      <Commerce api={api} locale={lang}/>
      {role==="farmer" && <><h2>KrishiVoice</h2><label>Command language <select disabled={!!mic || busy} value={lang} onChange={e=>{setLang(e.target.value);setCommand("");setPending(null);setMessage("");}}>
      <option value="en-IN">English</option><option value="mr-IN">मराठी</option></select></label>
      <p>{lang==="mr-IN" ? "माझी शेते दाखवा · शेत नोंदवा सह्याद्री जिल्हा नाशिक" : "List my farms · Create farm Sahyadri in Nashik"}</p>
      <p>{lang==="mr-IN" ? "पीक नोंदवा कांदा दिनांक 2026-01-01 · खर्च 3000 रुपये खत दिनांक 2026-01-02 · शेताची नोंद दाखवा" : "Record crop onion on 2026-01-01 · Record expense 3000 rupees fertilizer on 2026-01-02 · Show farm timeline"}</p>
      {farms.length>0 && <label>Active farm<select value={farmId} onChange={e=>{setFarmId(e.target.value);setCycleId("");setCycles([]);setPending(null);}}><option value="">Select farm</option>{farms.map(f=><option key={f.id} value={f.id}>{f.name} · {f.district}</option>)}</select></label>}
      <p>{lang==="mr-IN" ? "भाव onion बाजार nashik दिवस 7 · अंदाज 100 ते 120 किलो onion बाजार nashik दिवस 7" : "Price onion at Nashik in 7 days · Simulate 100 to 120 kg onion at Nashik in 7 days"}</p>
      {farmId && <><button disabled={busy} onClick={()=>void run(async()=>{const events=await api("farms/"+farmId+"/timeline");setCycles(events.filter((ev:{kind:string})=>ev.kind==="crop.create_cycle"));})}>Load crop cycles</button>
      <label>Expense and scenario scope<select value={cycleId} onChange={e=>{setCycleId(e.target.value);setPending(null);}}><option value="">Whole farm</option>{cycles.map(c=><option key={c.id} value={c.id}>{c.description} ? {c.observed_on}</option>)}</select></label></>}
      <details><summary>Harvest forecast commands</summary><p>Forecast onion variety red from 2027-01-01 to 2027-01-10 kg 100 120 150 quality unsorted assuming normal rainfall</p><p>Publish forecast onion · Withdraw forecast onion</p><p>कापणी अंदाज कांदा ते लाल दिनांक 2027-01-01 ते 2027-01-10 किलो 100 120 150 गुणवत्ता सामान्य गृहीतक नियमित पाऊस</p></details>
      <LocalSpeech token={token} onText={value=>{setCommand(value);setPending(null);}}/>
      <p>Your browser may send microphone audio to its speech provider. Review the transcript before submitting.</p>
      <button disabled={busy} onClick={()=>mic ? mic.stop() : listen()}>{mic ? "Recording · stop" : "Use microphone"}</button>
      <form onSubmit={e=>{e.preventDefault();void run(()=>submit(command));}}><label>Command <input required maxLength={300} value={command} onChange={e=>{setCommand(e.target.value);setPending(null);}}/></label><button disabled={busy || !!mic}>Submit command</button></form>
      {pending && <button disabled={busy} onClick={()=>void run(async()=>{await api(pending.path,"POST",pending.body,pending.key);setPending(null);setMessage(lang==="mr-IN"?"नोंद जतन केली.":"Record saved.");})}>{lang==="mr-IN"?"पुष्टी करा":"Confirm details"}</button>}
      <ul>{farms.map(f=><li key={f.id}>{f.name} · {f.district}</li>)}</ul>
      <button disabled={!message} onClick={()=>{const synth=window.speechSynthesis;const voice=synth?.getVoices().find(v=>v.lang.split("-")[0]===lang.split("-")[0]);if(!voice){setMessage("Selected speech voice unavailable. Use the text response.");return;}const speech=new SpeechSynthesisUtterance(message);speech.voice=voice;speech.lang=lang;synth.cancel();synth.speak(speech);}}>Read response</button></>}
    </section>}<p role="status">{message}</p></main>;
}
