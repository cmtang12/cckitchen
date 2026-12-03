import { useEffect, useRef, useState } from "react";
import { Mic, Send, X } from "lucide-react";
import type { Recipe } from "../types";
import { CatMark } from "./CatMark";
import { answerQuestion, exampleQuestions, forSpeech, type HelperAnswer } from "../utils/kitchenHelper";

// Ask about the recipe out loud: "how much salt?", "what temperature?", "no basil,
// what can I use?". Uses the phone's own speech: nothing is sent to an AI service.
//
// Hands-free: once open, it listens, answers out loud, then listens again. It
// pauses after a minute of quiet, or when you say "stop" or tap the mic.

const QUIET_LIMIT = 60_000;

type Status = "idle" | "starting" | "listening" | "speaking" | "unsupported" | "blocked";

const isHomeScreenApp = () =>
  typeof window !== "undefined" &&
  ((navigator as any).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches);

/** What went wrong with the mic, in plain words. */
function problemText(error: string) {
  const app = isHomeScreenApp() ? " Voice may not work in the home screen app: try opening the site in Safari." : "";
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return `Your phone isn't letting websites use speech recognition.${app}`;
    case "audio-capture":
      return "Couldn't use the microphone. Another app may be using it.";
    case "network":
      return "Speech recognition needs an internet connection.";
    case "no-start":
      return `The microphone didn't start. Tap the mic to try again.${app}`;
    default:
      return `The microphone stopped (${error}). Tap the mic to try again.${app}`;
  }
}

const SpeechRecognitionImpl: any =
  typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;

/**
 * Call from the tap that opens the helper. Phones only let a page talk after a
 * tap, so this says nothing once to unlock speaking.
 */
/** Recipes are in English, so listen and speak in English even if the phone isn't. */
const ENGLISH =
  (typeof navigator !== "undefined" && navigator.languages?.find((l) => l.toLowerCase().startsWith("en"))) || "en-US";

let speechPrimed = false;
export function primeSpeech() {
  if (speechPrimed) return;
  speechPrimed = true;
  try {
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis?.speak(u);
  } catch {}
}

interface VoiceHelperProps {
  recipe: Recipe;
  open: boolean;
  onClose: () => void;
  /** The step on screen in Cooking Mode. */
  currentStep?: number;
  onGoToStep?: (step: number) => void;
  onStartTimer?: (minutes: number) => void;
}

export function VoiceHelper({ recipe, open, onClose, currentStep, onGoToStep, onStartTimer }: VoiceHelperProps) {
  const [status, setStatus] = useState<Status>(SpeechRecognitionImpl ? "idle" : "unsupported");
  const [heard, setHeard] = useState("");
  const [exchange, setExchange] = useState<{ question: string; answer: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");

  // Speech callbacks outlive renders, so they read the latest values from refs.
  const props = useRef({ recipe, onGoToStep, onStartTimer });
  props.current = { recipe, onGoToStep, onStartTimer };
  const step = useRef(currentStep ?? 0);
  useEffect(() => {
    if (currentStep !== undefined) step.current = Math.max(0, currentStep);
  }, [currentStep]);

  const isOpen = useRef(false);
  const handsFree = useRef(false);
  const blocked = useRef(false);
  const lastActive = useRef(Date.now());
  const recognition = useRef<any>(null);
  const restart = useRef<number | null>(null);
  const watchdog = useRef<number | null>(null);
  const failures = useRef(0);
  // True from a tap on the mic until the mic is really on, so a failure on the way gets explained.
  const tapped = useRef(false);
  const [details, setDetails] = useState("");
  const log = useRef<string[]>([]);
  const note = (event: string) => {
    log.current = [...log.current.slice(-7), event];
  };

  const stopListening = () => {
    if (restart.current) window.clearTimeout(restart.current);
    if (watchdog.current) window.clearTimeout(watchdog.current);
    restart.current = null;
    watchdog.current = null;
    const rec = recognition.current;
    recognition.current = null;
    if (rec) {
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try { rec.abort(); } catch {}
    }
  };

  const listen = () => {
    if (!SpeechRecognitionImpl || !isOpen.current || blocked.current) return;
    if (Date.now() - lastActive.current > QUIET_LIMIT) {
      handsFree.current = false;
      setStatus("idle");
      return;
    }
    stopListening();
    const rec = new SpeechRecognitionImpl();
    rec.lang = ENGLISH;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = "";
    let started = false;
    let failed = "";

    const giveUp = (error: string) => {
      handsFree.current = false;
      stopListening();
      setHeard("");
      note(`gave up: ${error}`);
      if (tapped.current || error === "not-allowed" || error === "service-not-allowed") {
        setProblem(problemText(error));
        setDetails(log.current.join(" → "));
      }
      tapped.current = false;
      if (error === "not-allowed" || error === "service-not-allowed") {
        blocked.current = true;
        setStatus("blocked");
      } else {
        setStatus("idle");
      }
    };

    // Some phones skip the "start" event, so any sign of life counts.
    const isOn = (event: string) => () => {
      note(event);
      if (started) return;
      started = true;
      tapped.current = false;
      if (watchdog.current) window.clearTimeout(watchdog.current);
      setProblem("");
      setDetails("");
      setStatus("listening");
    };
    rec.onstart = isOn("start");
    rec.onaudiostart = isOn("audio");
    rec.onsoundstart = isOn("sound");
    rec.onspeechstart = isOn("speech");
    rec.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += text;
        else interim += text;
      }
      if (!started) isOn("result")();
      lastActive.current = Date.now();
      failures.current = 0;
      setHeard(finalText || interim);
    };
    rec.onerror = (e: any) => {
      // Hearing nothing is normal while cooking: just listen again.
      note(`error: ${e.error}${e.message ? ` (${e.message})` : ""}`);
      if (e.error === "no-speech" || e.error === "aborted") return;
      failed = e.error || "unknown";
      // Permission refused: say so now. iPhones don't always send "end" after this.
      if (failed === "not-allowed" || failed === "service-not-allowed") giveUp(failed);
    };
    rec.onend = () => {
      note("end");
      recognition.current = null;
      if (!isOpen.current) return;
      if (finalText.trim()) {
        ask(finalText);
        return;
      }
      if (failed) {
        failures.current += 1;
        // A one-off hiccup gets a retry; the same failure again means stop and say why.
        if (failed === "not-allowed" || failed === "service-not-allowed" || failures.current >= 2) return giveUp(failed);
      }
      if (handsFree.current && !blocked.current) {
        restart.current = window.setTimeout(listen, 300);
      } else if (!blocked.current) {
        setStatus("idle");
      }
    };

    recognition.current = rec;
    try {
      note(`start (${rec.lang})`);
      rec.start();
      setHeard("");
      setStatus("starting");
      // If the mic never reports that it started, don't sit there looking busy.
      watchdog.current = window.setTimeout(() => {
        if (!started && recognition.current === rec) giveUp("no-start");
      }, 8000);
    } catch (err: any) {
      note(`start failed: ${err?.name || ""} ${err?.message || ""}`.trim());
      giveUp(err?.name === "NotAllowedError" ? "not-allowed" : "no-start");
    }
  };

  const speak = (text: string, then: () => void) => {
    const synth = window.speechSynthesis;
    if (!synth) return then();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      then();
    };
    synth.cancel();
    const u = new SpeechSynthesisUtterance(forSpeech(text));
    u.lang = ENGLISH;
    u.onend = finish;
    u.onerror = finish;
    setStatus("speaking");
    synth.speak(u);
    // Some phones never report that speaking ended; don't get stuck.
    window.setTimeout(finish, 2500 + text.length * 90);
  };

  const ask = (question: string) => {
    const q = question.trim();
    if (!q) return;
    lastActive.current = Date.now();
    stopListening();
    setHeard("");
    const { recipe, onGoToStep, onStartTimer } = props.current;
    const answer: HelperAnswer = answerQuestion(recipe, q, { step: step.current, canStartTimer: !!onStartTimer });

    const action = answer.action;
    if (action?.type === "goToStep") {
      step.current = action.step;
      onGoToStep?.(action.step);
    } else if (action?.type === "timer") {
      onStartTimer?.(action.minutes);
    } else if (action?.type === "stop") {
      handsFree.current = false;
    }

    setExchange({ question: q, answer: answer.text });
    speak(answer.text, () => {
      if (!isOpen.current) return;
      if (handsFree.current) listen();
      else setStatus(SpeechRecognitionImpl ? (blocked.current ? "blocked" : "idle") : "unsupported");
    });
  };

  const tapMic = () => {
    if (status === "listening" || status === "starting") {
      handsFree.current = false;
      stopListening();
      setHeard("");
      setStatus("idle");
      return;
    }
    window.speechSynthesis?.cancel();
    blocked.current = false;
    failures.current = 0;
    setProblem("");
    setDetails("");
    log.current = [];
    tapped.current = true;
    handsFree.current = true;
    lastActive.current = Date.now();
    // Start the mic right away, inside the tap: iPhones only allow it then.
    listen();
  };

  // Start listening when opened; stop everything when closed.
  useEffect(() => {
    isOpen.current = open;
    if (open) {
      setExchange(null);
      setHeard("");
      setTyped("");
      setProblem("");
      blocked.current = false;
      failures.current = 0;
      lastActive.current = Date.now();
      setDetails("");
      // The mic starts from a tap on the mic button: iPhones only allow it from
      // a tap, and starting it while the panel opens made it fail there.
      handsFree.current = false;
    } else {
      handsFree.current = false;
      stopListening();
      window.speechSynthesis?.cancel();
      setStatus(SpeechRecognitionImpl ? "idle" : "unsupported");
    }
    return () => {
      isOpen.current = false;
      stopListening();
      window.speechSynthesis?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const examples = exampleQuestions(recipe);
  const statusText = {
    listening: "Listening…",
    starting: "Starting the mic…",
    speaking: "Answering… tap the mic to cut in",
    idle: "Tap the mic to ask",
    unsupported: "Voice isn't available in this browser. Type your question instead.",
    blocked: "Allow the microphone to ask out loud, or type your question.",
  }[status];

  const submitTyped = () => {
    if (!typed.trim()) return;
    const q = typed;
    setTyped("");
    ask(q);
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[120] px-3 pointer-events-none"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-label="Ask about this recipe"
        className="pointer-events-auto max-w-xl mx-auto bg-card rounded-3xl border border-border/60 shadow-[0_8px_32px_rgba(120,60,30,0.18)] p-5"
      >
        <div className="flex items-center gap-2.5">
          <CatMark className="w-8 h-8 text-primary shrink-0" counter={false} />
          <p className="font-semibold text-foreground flex-1 truncate">Ask about this recipe</p>
          <button onClick={onClose} className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 min-h-[3.5rem]" aria-live="polite">
          {heard ? (
            <p className="text-lg text-muted-foreground italic">“{heard}”</p>
          ) : exchange ? (
            <>
              <p className="text-sm text-muted-foreground">“{exchange.question}”</p>
              <p className="mt-1 text-lg leading-snug text-foreground">{exchange.answer}</p>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              {examples.map((q) => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="text-sm rounded-full px-3 py-1.5 bg-muted/70 text-foreground hover:bg-muted"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          {SpeechRecognitionImpl && (
            <button
              onClick={tapMic}
              className={`relative shrink-0 w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                status === "listening" || status === "starting" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
              }`}
              aria-label={status === "listening" ? "Stop listening" : "Ask out loud"}
            >
              {status === "listening" && <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />}
              <Mic className="relative w-6 h-6" />
            </button>
          )}
          <div className="min-w-0">
            <p className={`text-sm ${problem ? "text-[#b4533c]" : "text-muted-foreground"}`}>{problem || statusText}</p>
            {status === "blocked" && (
              <p className="mt-1 text-sm text-muted-foreground">
                You can still talk: tap the box below, then the mic on your keyboard.
              </p>
            )}
            {problem && details && <p className="mt-1 text-xs text-muted-foreground break-words">Details: {details}</p>}
          </div>
        </div>

        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onFocus={() => {
              // Typing instead: stop listening so it doesn't hear the keyboard.
              handsFree.current = false;
              stopListening();
              if (status === "listening") setStatus("idle");
            }}
            placeholder="Or type a question"
            className="flex-1 h-10 rounded-full bg-muted/60 px-4 text-[16px] text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="submit"
            disabled={!typed.trim()}
            className="w-10 h-10 rounded-full flex items-center justify-center text-primary disabled:text-muted-foreground"
            aria-label="Ask"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
