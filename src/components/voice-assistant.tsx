import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mic, Play, Send, Square, Volume2, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useLanguage } from "@/lib/language-context";
import { languageByCode, languages, t } from "@/lib/languages";
import { useRole } from "@/lib/role-context";
import { useCart } from "@/lib/cart-context";
import { fetchHealth, type ProduceListing } from "@/lib/api";
import { encodeWav } from "@/lib/wav";

type Status = "idle" | "recording" | "thinking";

type VoiceApiResponse = {
  error?: string;
  stt_unavailable?: boolean;
  transcript?: string;
  intent?: string;
  reply?: string;
  reply_audio_base64?: string | null;
  ai_engine?: string;
  matches?: ProduceListing[];
  action?: { type: string; to?: string; query?: string };
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const LANG_SPEECH_LOCALE: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
  gu: "gu-IN",
};

const QUICK_PROMPTS = [
  "मुझे 150 किलो टमाटर 32 रुपये किलो में बेचना है",
  "200 kg कांदा भाव तपासा",
  "Show fresh Nashik onions to buy",
];

function getBrowserSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function speakBrowserFallback(text: string, langCode: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG_SPEECH_LOCALE[langCode] || "en-IN";
    window.speechSynthesis.speak(utter);
  } catch {
    /* ignore speech synthesis failures */
  }
}

export function VoiceAssistant() {
  const { lang, auto, setLang, setAuto } = useLanguage();
  const { farmer, setRole } = useRole();
  const { addItem, setDrawerOpen } = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    staleTime: 60_000,
  });

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [textCmd, setTextCmd] = useState("");
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [engineTag, setEngineTag] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<ProduceListing[]>([]);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nodeRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);

  const cleanup = useCallback(() => {
    nodeRef.current?.disconnect();
    nodeRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
  }, []);

  const handleServerResponse = useCallback(
    async (data: VoiceApiResponse) => {
      if (data.error) {
        setError(data.error);
        setStatus("idle");
        return;
      }
      setTranscript(data.transcript ?? "");
      setReply(data.reply ?? "");
      setEngineTag(data.ai_engine ?? "");
      setMatches(data.matches ?? []);
      setAudioSrc(data.reply_audio_base64 ?? null);
      setStatus("idle");

      if (data.reply_audio_base64) {
        const audio = new Audio(data.reply_audio_base64);
        void audio.play().catch(() => {});
      } else if (data.reply) {
        speakBrowserFallback(data.reply, lang);
      }

      if (data.intent === "sell_list" || data.intent === "pool_logistics") {
        await queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
      }

      const action = data.action;
      if (action?.type === "search") {
        setRole("customer");
        void navigate({ to: "/market", search: { q: action.query ?? "", intent: "buy" } });
      } else if (
        action?.type === "sell" ||
        action?.type === "arbitrage" ||
        action?.type === "weather"
      ) {
        setRole("farmer");
        void navigate({ to: "/farmer", search: {} });
      }
    },
    [lang, navigate, queryClient, setRole],
  );

  const runTextCommand = useCallback(
    async (cmd: string) => {
      const q = cmd.trim();
      if (!q) return;
      setError("");
      setStatus("thinking");
      try {
        const res = await fetch("/api/query", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Farmer-ID": String(farmer.id),
          },
          body: JSON.stringify({ query: q, lang }),
        });
        const data = (await res.json()) as VoiceApiResponse;
        if (!res.ok) {
          setError(data.error ?? t(lang, "tryAgain"));
          setStatus("idle");
          return;
        }
        setTextCmd("");
        await handleServerResponse(data);
      } catch {
        setError(t(lang, "tryAgain"));
        setStatus("idle");
      }
    },
    [farmer.id, handleServerResponse, lang],
  );

  const startBrowserSpeech = useCallback((): boolean => {
    const SpeechRec = getBrowserSpeechRecognition();
    if (!SpeechRec) return false;

    const rec = new SpeechRec();
    rec.lang = LANG_SPEECH_LOCALE[lang] || "en-IN";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    let finalText = "";
    let handled = false;

    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res[0]?.transcript || "";
        if (res.isFinal) finalText += piece + " ";
        else interim += piece;
      }
      const preview = (finalText + interim).trim();
      if (preview) setTranscript(preview);
      if (finalText.trim() && !handled) {
        handled = true;
        recognitionRef.current = null;
        void runTextCommand(finalText.trim());
      }
    };

    rec.onerror = (ev) => {
      recognitionRef.current = null;
      setStatus("idle");
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setError(t(lang, "micError"));
      } else if (ev.error === "no-speech") {
        setError(t(lang, "tryAgain"));
      } else {
        setError(`Speech recognition error (${ev.error}). You can type your command below.`);
      }
    };

    rec.onend = () => {
      recognitionRef.current = null;
      if (!handled) {
        if (finalText.trim()) {
          handled = true;
          void runTextCommand(finalText.trim());
        } else {
          setStatus("idle");
        }
      }
    };

    try {
      recognitionRef.current = rec;
      rec.start();
      setStatus("recording");
      return true;
    } catch {
      recognitionRef.current = null;
      return false;
    }
  }, [lang, runTextCommand]);

  const start = useCallback(async () => {
    setError("");
    setTranscript("");
    setReply("");
    setMatches([]);

    const sarvamReady = Boolean(health?.ai_capabilities?.sarvam_stt_and_tts);
    if (!sarvamReady) {
      // Use native Web Speech API directly in the browser so speaking works with zero server keys
      if (startBrowserSpeech()) return;
      setError(
        "Browser speech recognition is unavailable here. Type your command below or tap a quick prompt.",
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setError(t(lang, "micError"));
      return;
    }
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(4096, 1, 1);
    chunksRef.current = [];
    node.onaudioprocess = (e) => {
      chunksRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    source.connect(node);
    node.connect(ctx.destination);

    ctxRef.current = ctx;
    streamRef.current = stream;
    nodeRef.current = node;
    setStatus("recording");
  }, [health?.ai_capabilities?.sarvam_stt_and_tts, lang, startBrowserSpeech]);

  const stop = useCallback(async () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      return;
    }

    const ctx = ctxRef.current;
    const rate = ctx?.sampleRate ?? 48000;
    const chunks = chunksRef.current;
    cleanup();
    setStatus("thinking");

    const blob = encodeWav(chunks, rate);
    if (blob.size < 4096) {
      setStatus("idle");
      setError(t(lang, "tryAgain"));
      return;
    }

    const body = new FormData();
    body.append("file", blob, "recording.wav");
    body.append("lang", auto ? "unknown" : languageByCode(lang).iso);
    body.append("replyLanguage", languageByCode(lang).label);

    try {
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: {
          "X-Farmer-ID": String(farmer.id),
        },
        body,
      });
      const data = (await res.json()) as VoiceApiResponse;
      if (!res.ok) {
        setError(data.error ?? t(lang, "tryAgain"));
        setStatus("idle");
        return;
      }
      await handleServerResponse(data);
    } catch {
      setError(t(lang, "tryAgain"));
      setStatus("idle");
    }
  }, [auto, cleanup, farmer.id, handleServerResponse, lang]);

  return (
    <>
      {open && (
        <aside
          aria-label="Bharat Voice Co-Pilot"
          className="copilot-glow fixed bottom-24 right-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3 rounded-xl border border-primary/40 bg-command-panel p-4 text-on-command-panel"
        >
          {/* Header + Waveform */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="ks-pulse-dot h-2.5 w-2.5 rounded-full bg-primary" />
              <h2 className="font-title text-sm font-bold text-on-command-panel">
                Bharat Voice Co-Pilot
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-command-surface px-2 py-0.5 font-mono text-[10px] text-primary-container">
                {health?.ai_capabilities?.sarvam_stt_and_tts ? "Sarvam AI" : "Web Speech"}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close voice assistant"
                className="rounded-full p-1 text-on-command-surface/70 hover:bg-command-surface hover:text-on-command-panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 4-Language Pill Grid */}
          <div className="grid grid-cols-4 gap-1 rounded-full border border-on-command-surface/15 bg-command-surface p-1">
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                className={
                  "rounded-full px-2 py-1 text-center font-label text-[11px] font-semibold transition-colors " +
                  (lang === l.code
                    ? "bg-primary text-on-primary"
                    : "text-on-command-surface/75 hover:text-on-command-panel")
                }
              >
                {l.code === "en" ? "EN" : l.native}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-[11px] text-on-command-surface/75">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            {t(lang, "autoDetect")}
          </label>

          {/* Glowing Mic Button + Inline Command Input */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (status === "recording" ? void stop() : void start())}
              disabled={status === "thinking"}
              aria-label="Speak command"
              className="mic-glow grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {status === "thinking" ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : status === "recording" ? (
                <Square className="h-4 w-4" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runTextCommand(textCmd);
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5"
            >
              <input
                value={textCmd}
                onChange={(e) => setTextCmd(e.target.value)}
                placeholder="बोलें या लिखें... (Speak or type)"
                className="min-w-0 flex-1 rounded-full border border-on-command-surface/20 bg-command-surface px-3.5 py-2 text-xs text-on-command-panel placeholder:text-on-command-surface/50 focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "thinking" || !textCmd.trim()}
                aria-label="Send command"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-command-surface text-primary hover:bg-primary hover:text-on-primary disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* 3 Quick Multilingual Chips */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp, idx) => (
              <button
                key={qp}
                type="button"
                onClick={() => void runTextCommand(qp)}
                className={
                  "rounded-full border px-2.5 py-1 font-label text-[10px] font-medium transition-colors " +
                  (idx === 0
                    ? "border-primary/40 bg-command-surface text-primary-container hover:border-primary"
                    : "border-on-command-surface/20 bg-command-surface text-on-command-surface/85 hover:border-primary")
                }
              >
                {qp}
              </button>
            ))}
          </div>

          {status === "recording" && (
            <p className="flex items-center gap-1.5 font-mono text-xs text-primary">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              {t(lang, "listening")}
            </p>
          )}

          {error && <p className="text-xs font-medium text-red-400">{error}</p>}

          {transcript && (
            <div className="rounded-DEFAULT border border-on-command-surface/15 bg-command-surface/70 px-3 py-2">
              <span className="font-mono text-[10px] uppercase text-on-command-surface/60">
                {t(lang, "you")}
              </span>
              <p className="text-xs text-on-command-panel">{transcript}</p>
            </div>
          )}

          {reply && (
            <div className="flex flex-col gap-2 rounded-md border border-on-command-surface/15 bg-command-surface p-3">
              <div className="flex items-start gap-2">
                <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p className="flex-1 text-xs leading-relaxed text-on-command-panel">{reply}</p>
              </div>

              <div className="flex items-center gap-2 rounded-DEFAULT bg-command-panel/70 px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (audioSrc) void new Audio(audioSrc).play();
                    else speakBrowserFallback(reply, lang);
                  }}
                  aria-label="Replay reply"
                  className="text-primary hover:opacity-80"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
                <div className="flex flex-1 items-center gap-1" aria-hidden="true">
                  <span className="h-1 flex-1 rounded-full bg-primary" />
                  <span className="h-2 flex-1 rounded-full bg-primary" />
                  <span className="h-3 flex-1 rounded-full bg-primary" />
                  <span className="h-1.5 flex-1 rounded-full bg-primary" />
                  <span className="h-2.5 flex-1 rounded-full bg-primary" />
                  <span className="h-1 flex-1 rounded-full bg-on-command-surface/30" />
                </div>
                <span className="font-mono text-[10px] text-on-command-surface/70">
                  {engineTag || "AI"}
                </span>
              </div>
            </div>
          )}

          {matches.length > 0 && (
            <ul className="max-h-40 space-y-1.5 overflow-y-auto">
              {matches.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-DEFAULT border border-primary/35 bg-command-panel p-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-label text-xs font-semibold text-on-command-panel">
                      {m.crop_name} · {m.quality_grade}
                    </p>
                    <p className="font-mono text-[11px] text-primary tabular-nums">
                      ₹{m.price_per_kg}/{m.unit} · {m.village}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      addItem(m, Math.min(5, m.quantity_kg));
                      setOpen(false);
                      setDrawerOpen(true);
                    }}
                    className="shrink-0 rounded-full bg-primary px-3 py-1 font-label text-[11px] font-bold text-on-primary"
                  >
                    + Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t(lang, "title")}
        className="mic-glow fixed bottom-5 right-4 z-50 grid h-14 w-14 place-items-center rounded-full bg-command-panel text-primary shadow-xl transition-transform hover:scale-105"
      >
        <Mic className="h-6 w-6" />
      </button>
    </>
  );
}
