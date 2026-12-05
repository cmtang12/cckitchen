import { useEffect, useRef, useState } from "react";
import { ListOrdered, Mic, Send, ShoppingBasket, X } from "lucide-react";
import type { Recipe } from "../types";
import { CatMark } from "./CatMark";
import { answerQuestion, forSpeech } from "../utils/kitchenHelper";

// A hands-free kitchen helper for one recipe. Two quick options (gather the
// ingredients, read the steps), or just ask: "how much salt?", "no basil, what
// can I use?". It talks back, then listens again, until you say "stop" or it's
// quiet for a minute. Uses the phone's own voice: nothing goes to an AI service.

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

/** Recipes are in English, so listen and speak in English even if the phone isn't. */
const ENGLISH =
  (typeof navigator !== "undefined" && navigator.languages?.find((l) => l.toLowerCase().startsWith("en"))) || "en-US";

// --- The voice -------------------------------------------------------------

/** The most natural English voice the phone has (enhanced voices first). */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  const liked = ["samantha", "ava", "allison", "susan", "zoe", "serena", "karen", "moira", "google us english", "aria", "jenny"];
  const score = (v: SpeechSynthesisVoice) => {
    const name = v.name.toLowerCase();
    let s = 0;
    if (/premium|enhanced|natural|neural/.test(name)) s += 4;
    const i = liked.findIndex((n) => name.includes(n));
    if (i >= 0) s += 3 - i * 0.1;
    if (v.lang.replace("_", "-").toLowerCase() === ENGLISH.toLowerCase()) s += 1;
    if (/compact|eloquence|bad news|bells|bubbles|cellos|jester|organ|trinoids|whisper|zarvox|superstar|wobble|albert|bahh|boing|fred|junior|ralph|grandma|grandpa|rocko|shelley|flo|reed|sandy|eddy/.test(name)) s -= 5;
    return s;
  };
  return english.sort((a, b) => score(b) - score(a))[0];
}

/** Set when the chosen voice made no sound, so the phone's default is used after that. */
let voiceBroken = false;

/** Loads the voice list early (some phones fill it in a moment later). */
export function primeSpeech() {
  try {
    window.speechSynthesis?.getVoices();
  } catch {}
}

// --- The panel -------------------------------------------------------------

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
  const [details, setDetails] = useState("");
  const [readingSteps, setReadingSteps] = useState(false);
  // Set (to the details) when the phone made no sound for an answer.
  const [silent, setSilent] = useState("");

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
  const greeted = useRef(false);
  const lastActive = useRef(Date.now());
  const recognition = useRef<any>(null);
  const restart = useRef<number | null>(null);
  const watchdog = useRef<number | null>(null);
  const failures = useRef(0);
  const speakRun = useRef(0);
  const utterances = useRef<SpeechSynthesisUtterance[]>([]);
  // True from a tap on the mic until the mic is really on, so a failure on the way gets explained.
  const tapped = useRef(false);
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

  const stopSpeaking = () => {
    speakRun.current += 1;
    utterances.current = [];
    const synth = window.speechSynthesis;
    // Only cancel when something is playing: on iPhone a cancel right before
    // speaking can swallow what comes next.
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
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
      note(`gave up: ${error}`);
      handsFree.current = false;
      stopListening();
      setHeard("");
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
      note(`error: ${e.error}${e.message ? ` (${e.message})` : ""}`);
      // Hearing nothing is normal while cooking: just listen again.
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
        ask(finalText, false);
        return;
      }
      if (failed) {
        failures.current += 1;
        // A one-off hiccup gets a retry; the same failure again means stop and say why.
        if (failures.current >= 2) return giveUp(failed);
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
      note(`start failed: ${`${err?.name || ""} ${err?.message || ""}`.trim()}`);
      giveUp(err?.name === "NotAllowedError" ? "not-allowed" : "no-start");
    }
  };

  /** Says the answer a line at a time (long text in one go gets cut off on some phones). */
  const speak = (text: string, then: () => void) => {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") return then();
    stopSpeaking();
    try { if (synth.paused) synth.resume(); } catch {}
    const run = speakRun.current;
    const lines = forSpeech(text).split("\n").map((l) => l.trim()).filter(Boolean);
    const voice = voiceBroken ? undefined : pickVoice();
    note(`voice: ${voice ? `${voice.name} (${voice.lang})` : "phone default"}`);
    setStatus("speaking");
    let anyHeard = false;

    // null means the phone's default voice (also after the chosen one made no sound).
    const sayLine = (i: number, withVoice: SpeechSynthesisVoice | null = voiceBroken ? null : voice ?? null) => {
      if (run !== speakRun.current || !isOpen.current) return;
      if (i >= lines.length) return then();
      let started = false;
      let done = false;
      const timers: number[] = [];
      const finish = () => {
        if (done) return;
        done = true;
        timers.forEach((t) => window.clearTimeout(t));
        // Wait until the phone has really stopped talking: turning the mic back on
        // while it's still talking cuts the voice off on iPhone.
        const waitStart = Date.now();
        const waitQuiet = () => {
          if (run !== speakRun.current || !isOpen.current) return;
          if (synth.speaking && Date.now() - waitStart < 20000) return void window.setTimeout(waitQuiet, 250);
          // A short breath between lines sounds less like a machine.
          window.setTimeout(() => sayLine(i + 1), 250);
        };
        waitQuiet();
      };
      const u = new SpeechSynthesisUtterance(lines[i]);
      utterances.current.push(u); // iPhones can lose track of an utterance nobody holds on to
      u.lang = withVoice?.lang || ENGLISH;
      if (withVoice) {
        try {
          u.voice = withVoice;
        } catch {
          note("couldn't use that voice");
          voiceBroken = true;
        }
      }
      u.rate = 1;
      u.pitch = 1;
      u.onstart = () => {
        started = anyHeard = true;
        setSilent("");
        if (i === 0) note("talking");
      };
      u.onend = finish;
      u.onerror = (e: any) => {
        note(`voice error: ${e?.error || "unknown"}`);
        finish();
      };
      try {
        synth.speak(u);
      } catch (e: any) {
        note(`couldn't talk: ${e?.name || e}`);
      }

      // Nothing after a moment: try the phone's default voice, then say we can't talk.
      timers.push(
        window.setTimeout(() => {
          if (done || started || synth.speaking) return;
          if (withVoice) {
            note("no sound with that voice, trying the default");
            voiceBroken = true;
            done = true;
            timers.forEach((t) => window.clearTimeout(t));
            try { synth.cancel(); } catch {}
            window.setTimeout(() => sayLine(i, null), 150);
            return;
          }
          if (!anyHeard) {
            note("no sound");
            setSilent(log.current.join(" → "));
          }
          finish();
        }, 2500),
      );
      // Some phones never report that speaking ended; don't get stuck.
      timers.push(window.setTimeout(finish, 4000 + lines[i].length * 110));
    };
    sayLine(0);
  };

  /** fromTap: asked with a tap (a button or typing), which also lets the phone talk. */
  const ask = (question: string, fromTap: boolean) => {
    const q = question.trim();
    if (!q) return;
    lastActive.current = Date.now();
    const wasListening = !!recognition.current;
    stopListening();
    setHeard("");
    setProblem("");
    setDetails("");
    const { recipe, onGoToStep, onStartTimer } = props.current;
    const answer = answerQuestion(recipe, q, { step: step.current, canStartTimer: !!onStartTimer });

    const action = answer.action;
    if (action?.type === "goToStep") {
      step.current = action.step;
      setReadingSteps(true);
      onGoToStep?.(action.step);
    } else if (action?.type === "timer") {
      onStartTimer?.(action.minutes);
    } else if (action?.type === "stop") {
      handsFree.current = false;
      setReadingSteps(false);
    }

    setExchange({ question: q, answer: answer.text });
    const after = () => {
      if (!isOpen.current) return;
      if (handsFree.current) listen();
      else setStatus(SpeechRecognitionImpl ? (blocked.current ? "blocked" : "idle") : "unsupported");
    };
    // Give the mic a moment to let go before talking, or the phone may stay silent.
    // A tap must speak right away, though: that's what lets the phone talk at all.
    if (wasListening && !fromTap) window.setTimeout(() => speak(answer.text, after), 300);
    else speak(answer.text, after);
  };

  /** One of the big buttons, or a typed question: answer and keep the conversation going. */
  const askFromTap = (question: string) => {
    blocked.current = false;
    failures.current = 0;
    greeted.current = true;
    handsFree.current = !!SpeechRecognitionImpl;
    ask(question, true);
  };

  const tapMic = () => {
    if (status === "listening" || status === "starting") {
      handsFree.current = false;
      stopListening();
      setHeard("");
      setStatus("idle");
      return;
    }
    stopSpeaking();
    blocked.current = false;
    failures.current = 0;
    setProblem("");
    setDetails("");
    log.current = [];
    tapped.current = true;
    handsFree.current = true;
    lastActive.current = Date.now();
    if (!greeted.current) {
      // Saying hello from the tap is what allows the phone to talk later,
      // and it feels more like someone's there. Then it listens.
      greeted.current = true;
      speak("Hi! What do you need?", () => isOpen.current && handsFree.current && listen());
      return;
    }
    listen();
  };

  // Reset when opened; stop everything when closed.
  useEffect(() => {
    isOpen.current = open;
    if (open) {
      primeSpeech();
      setExchange(null);
      setHeard("");
      setTyped("");
      setProblem("");
      setDetails("");
      setReadingSteps(false);
      blocked.current = false;
      greeted.current = false;
      failures.current = 0;
      lastActive.current = Date.now();
      // The mic starts from a tap (on the mic or an option): iPhones only allow it then.
      handsFree.current = false;
    } else {
      handsFree.current = false;
      stopListening();
      stopSpeaking();
      setStatus(SpeechRecognitionImpl ? "idle" : "unsupported");
    }
    return () => {
      isOpen.current = false;
      stopListening();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const statusText = {
    listening: readingSteps ? "Listening… say “next”, “repeat”, or ask anything" : "Listening…",
    starting: "Starting the mic…",
    speaking: "Talking… tap the mic to cut in",
    idle: exchange ? "Tap the mic to keep going" : "Tap the mic to talk",
    unsupported: "Voice isn't available in this browser. Type your question instead.",
    blocked: "Your phone isn't letting websites use speech recognition.",
  }[status];

  const submitTyped = () => {
    if (!typed.trim()) return;
    const q = typed;
    setTyped("");
    askFromTap(q);
  };

  const lines = exchange?.answer.split("\n") ?? [];

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[120] px-3 pointer-events-none"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-label="Kitchen helper"
        className="pointer-events-auto max-w-xl mx-auto bg-card rounded-3xl border border-border/60 shadow-[0_8px_32px_rgba(120,60,30,0.18)] p-5"
      >
        <div className="flex items-center gap-2.5">
          <CatMark className="w-8 h-8 text-primary shrink-0" counter={false} />
          <p className="font-semibold text-foreground flex-1 truncate">Kitchen helper</p>
          <button onClick={onClose} className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 max-h-[38vh] overflow-y-auto" aria-live="polite">
          {heard ? (
            <p className="text-lg text-muted-foreground italic">“{heard}”</p>
          ) : exchange ? (
            <>
              <p className="text-sm text-muted-foreground">“{exchange.question}”</p>
              <div className="mt-1 space-y-1.5">
                {lines.map((line, i) => (
                  <p key={i} className={`leading-snug text-foreground ${lines.length > 3 ? "text-base" : "text-lg"}`}>
                    {line}
                  </p>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-foreground">Hi! What would you like to do?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onClick={() => askFromTap("Gather the ingredients")}
                  className="flex flex-col items-start gap-1.5 rounded-2xl bg-primary/[0.07] hover:bg-primary/10 p-3.5 text-left"
                >
                  <ShoppingBasket className="w-5 h-5 text-primary" />
                  <span className="text-[15px] font-medium text-foreground leading-tight">Gather ingredients</span>
                  <span className="text-xs text-muted-foreground leading-snug">What to set out, no amounts</span>
                </button>
                <button
                  onClick={() => askFromTap("Read the steps")}
                  className="flex flex-col items-start gap-1.5 rounded-2xl bg-primary/[0.07] hover:bg-primary/10 p-3.5 text-left"
                >
                  <ListOrdered className="w-5 h-5 text-primary" />
                  <span className="text-[15px] font-medium text-foreground leading-tight">Read the steps</span>
                  <span className="text-xs text-muted-foreground leading-snug">One at a time, say “next”</span>
                </button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Or just ask, like “No basil, what can I use?”</p>
            </>
          )}
        </div>

        {exchange && !heard && (
          <div className="mt-3 flex gap-2">
            <button onClick={() => askFromTap("Gather the ingredients")} className="inline-flex items-center gap-1.5 text-sm rounded-full px-3 py-1.5 bg-muted/70 text-foreground hover:bg-muted">
              <ShoppingBasket className="w-4 h-4 text-primary" /> Gather ingredients
            </button>
            <button onClick={() => askFromTap("Read the steps")} className="inline-flex items-center gap-1.5 text-sm rounded-full px-3 py-1.5 bg-muted/70 text-foreground hover:bg-muted">
              <ListOrdered className="w-4 h-4 text-primary" /> Read the steps
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          {SpeechRecognitionImpl && (
            <button
              onClick={tapMic}
              className={`relative shrink-0 w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                status === "listening" || status === "starting" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
              }`}
              aria-label={status === "listening" ? "Stop listening" : "Talk"}
            >
              {status === "listening" && <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />}
              <Mic className="relative w-6 h-6" />
            </button>
          )}
          <div className="min-w-0">
            <p className={`text-sm ${problem ? "text-[#b4533c]" : "text-muted-foreground"}`}>{problem || statusText}</p>
            {status === "blocked" && (
              <p className="mt-1 text-sm text-muted-foreground">You can still talk: tap the box below, then the mic on your keyboard.</p>
            )}
            {problem && details && <p className="mt-1 text-xs text-muted-foreground break-words">Details: {details}</p>}
            {silent && (
              <>
                <p className="mt-1 text-sm text-[#b4533c]">
                  I can't talk out loud right now. Check that silent mode is off and the volume is up. You can still read my answers here.
                </p>
                <p className="mt-1 text-xs text-muted-foreground break-words">Details: {silent}</p>
              </>
            )}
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
              if (status === "listening" || status === "starting") setStatus("idle");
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
