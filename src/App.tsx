import { useState } from "react";

type Farm = { id: string; name: string; district: string };
type Recognition = {
  lang: string; start(): void; stop(): void;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};

export default function App() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [farms, setFarms] = useState<Farm[]>([]);
  const [message, setMessage] = useState("");
  const [command, setCommand] = useState("");
  const [lang, setLang] = useState("en-IN");
  const [mic, setMic] = useState<Recognition | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{name: string; district: string; key: string} | null>(null);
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
      if (result.action === "farm.create") setPending({...result.entities,key:crypto.randomUUID()});
      setMessage(result.reply);
    }
  }
  function listen() {
    const browser = window as Window & {SpeechRecognition?:new()=>Recognition; webkitSpeechRecognition?:new()=>Recognition};
    const Provider = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Provider) {setMessage("Speech recognition unavailable. Type your command below."); return;}
    const recognition = new Provider(); recognition.lang = lang;
    recognition.onresult = event => {const value = event.results[0][0].transcript; setCommand(value);};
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
    <section><h2>Farmer workspace</h2>
      <button disabled={busy} onClick={()=>void run(async()=>{await api("me","PUT",{role:"farmer"}); setMessage("Farmer enrollment confirmed.");})}>Confirm farmer enrollment</button>
      <button disabled={busy} onClick={()=>{mic?.stop(); location.reload();}}>Sign out</button>
      <h2>KrishiVoice</h2><label>Command language <select disabled={!!mic || busy} value={lang} onChange={e=>{setLang(e.target.value);setCommand("");setPending(null);setMessage("");}}>
      <option value="en-IN">English</option><option value="mr-IN">मराठी</option></select></label>
      <p>{lang==="mr-IN" ? "माझी शेते दाखवा · शेत नोंदवा सह्याद्री जिल्हा नाशिक" : "List my farms · Create farm Sahyadri in Nashik"}</p>
      <p>Your browser may send microphone audio to its speech provider. Review the transcript before submitting.</p>
      <button disabled={busy} onClick={()=>mic ? mic.stop() : listen()}>{mic ? "Recording · stop" : "Use microphone"}</button>
      <form onSubmit={e=>{e.preventDefault();void run(()=>submit(command));}}><label>Command <input required maxLength={300} value={command} onChange={e=>{setCommand(e.target.value);setPending(null);}}/></label><button disabled={busy || !!mic}>Submit command</button></form>
      {pending && <button disabled={busy} onClick={()=>void run(async()=>{await api("farms","POST",{name:pending.name,district:pending.district},pending.key);setPending(null);setMessage(lang==="mr-IN"?"शेत नोंदवले.":"Farm registered.");})}>{lang==="mr-IN"?"नोंदणीची पुष्टी करा":"Confirm registration"}</button>}
      <ul>{farms.map(f=><li key={f.id}>{f.name} · {f.district}</li>)}</ul>
      <button disabled={!message} onClick={()=>{const synth=window.speechSynthesis;const voice=synth?.getVoices().find(v=>v.lang.split("-")[0]===lang.split("-")[0]);if(!voice){setMessage("Selected speech voice unavailable. Use the text response.");return;}const speech=new SpeechSynthesisUtterance(message);speech.voice=voice;speech.lang=lang;synth.cancel();synth.speak(speech);}}>Read response</button>
    </section>}<p role="status">{message}</p></main>;
}

