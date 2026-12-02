import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Mic, Send, Square, Volume2, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useLanguage } from "@/lib/language-context";
import { languageByCode, languages, t } from "@/lib/languages";
import { useRole } from "@/lib/role-context";
import { useCart } from "@/lib/cart-context";
import type { ProduceListing } from "@/lib/api";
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

const QUICK_PROMPTS = [
  "मुझे 150 किलो टमाटर 32 रुपये किलो में बेचना है",
  "Show fresh Nashik onions to buy",
  "Check mandi profit for 300 kg Tomato",
];

function speakBrowserFallback(text: string, langCode: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang =
      langCode === "hi" ? "hi-IN" : langCode === "mr" ? "mr-IN" : langCode === "gu" ? "gu-IN" : "en-IN";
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

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [textCmd, setTextCmd] = useState("");
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [engineTag, setEngineTag] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<ProduceListing[]>([]);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);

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
      } else if (action?.type === "sell" || action?.type === "arbitrage" || action?.type === "weather") {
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

  const start = useCallback(async () => {
    setError("");
    setTranscript("");
    setReply("");
    setMatches([]);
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
  }, [lang]);

  const stop = useCallback(async () => {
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
        <div className="fixed bottom-24 right-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-3xl border border-border bg-card p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-lg leading-tight">{t(lang, "title")}</p>
              <p className="text-xs text-muted-foreground">{t(lang, "hint")}</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close voice assistant"
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 items-center">
            <select
              id="assistant-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value as typeof lang)}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native} · {l.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              {t(lang, "autoDetect")}
            </label>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => (status === "recording" ? void stop() : void start())}
              disabled={status === "thinking"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              {status === "thinking" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : status === "recording" ? (
                <Square className="h-3.5 w-3.5" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
              {status === "thinking"
                ? "..."
                : status === "recording"
                  ? t(lang, "tapToStop")
                  : t(lang, "tapToSpeak")}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runTextCommand(textCmd);
              }}
              className="flex min-w-0 flex-1 items-center gap-1"
            >
              <input
                value={textCmd}
                onChange={(e) => setTextCmd(e.target.value)}
                placeholder="Or type command..."
                className="min-w-0 flex-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button
                type="submit"
                disabled={status === "thinking" || !textCmd.trim()}
                aria-label="Send command"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void runTextCommand(qp)}
                className="rounded-full border border-border bg-background px-2.5 py-1 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
              >
                {qp}
              </button>
            ))}
          </div>

          {status === "recording" && (
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-red-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
              {t(lang, "listening")}
            </p>
          )}

          {error && <p className="mt-2.5 text-xs font-medium text-red-600">{error}</p>}

          {transcript && (
            <div className="mt-3 rounded-xl bg-secondary/60 p-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {t(lang, "you")}
              </p>
              <p className="mt-0.5 text-xs text-foreground">{transcript}</p>
            </div>
          )}

          {reply && (
            <div className="mt-2.5 rounded-xl border border-border bg-background p-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs leading-relaxed text-foreground">{reply}</p>
                <button
                  type="button"
                  onClick={() => {
                    if (audioSrc) void new Audio(audioSrc).play();
                    else speakBrowserFallback(reply, lang);
                  }}
                  aria-label="Replay voice reply"
                  className="shrink-0 rounded-full p-1 text-primary hover:bg-secondary"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {engineTag && (
                <p className="mt-1 text-[10px] text-muted-foreground">Engine: {engineTag}</p>
              )}
            </div>
          )}

          {matches.length > 0 && (
            <ul className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
              {matches.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-2.5 rounded-xl border border-border bg-background p-2"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-base">
                    {m.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">
                      {m.crop_name} · {m.quality_grade}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      ₹{m.price_per_kg}/{m.unit} · {m.farmer_name}, {m.village}
                    </span>
                  </span>
                  <button
                    onClick={() => {
                      addItem(m, Math.min(5, m.quantity_kg));
                      setOpen(false);
                      setDrawerOpen(true);
                    }}
                    className="shrink-0 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t(lang, "title")}
        className="fixed bottom-5 right-4 z-50 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105"
      >
        <Mic className="h-6 w-6" />
      </button>
    </>
  );
}
