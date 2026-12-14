"use client";
// Voice typing for the AI assistant, using the browser's built-in Web Speech API (SpeechRecognition).
// No extra service or API key: Chrome and Edge send the audio to their own speech service, Safari listens on the device.
// Firefox has no SpeechRecognition, so `supported` is false there and the mic button says so.
// Words appear in the question box while the user speaks; after a short pause listening stops by itself.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type VoiceLang = "bn-BD" | "en-US";
export const VOICE_LANGS: { key: VoiceLang; short: string; name: string }[] = [
  { key: "bn-BD", short: "বাং", name: "Bangla" },
  { key: "en-US", short: "EN", name: "English" },
];

// Just the parts of the Web Speech API we use (TypeScript's DOM types don't include it everywhere).
type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionClass(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Friendly messages for the browser's error codes.
const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it from the icon in the address bar, then tap the mic again.",
  "service-not-allowed": "This browser won't let the page use speech recognition. Try Chrome or Edge.",
  "no-speech": "I didn't hear anything. Tap the mic and speak a little closer to it.",
  "audio-capture": "No microphone was found. Plug one in or check your sound settings.",
  network: "Voice typing needs an internet connection (the browser's speech service is online).",
  "language-not-supported": "This browser can't recognise that language. Switch to the other language and try again.",
};

const SILENCE_MS = 2200; // stop listening after this long without new words

/** Speech language, remembered in localStorage. The server render and first paint use English. */
const LANG_KEY = "ll_voice_lang";
const LANG_EVENT = "ll-voice-lang";
function subscribeLang(notify: () => void) {
  window.addEventListener(LANG_EVENT, notify);
  return () => window.removeEventListener(LANG_EVENT, notify);
}
export function useVoiceLang() {
  const lang = useSyncExternalStore(
    subscribeLang,
    () => (localStorage.getItem(LANG_KEY) === "bn-BD" ? "bn-BD" : "en-US") as VoiceLang,
    () => "en-US" as VoiceLang,
  );
  function setLang(next: VoiceLang) {
    localStorage.setItem(LANG_KEY, next);
    window.dispatchEvent(new Event(LANG_EVENT));
  }
  return [lang, setLang] as const;
}

const noSubscribe = () => () => {};

/**
 * `start(textAlreadyTyped)` begins listening; every result calls `onText` with the typed text plus what was heard so far.
 * `onEnd` runs when listening stops (pause, Stop button or an error).
 */
export function useVoiceInput({ lang, onText, onEnd }: { lang: VoiceLang; onText: (text: string) => void; onEnd?: () => void }) {
  // Checked on the client only: during the server render there is no window, so the mic starts disabled.
  const supported = useSyncExternalStore(noSubscribe, () => recognitionClass() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState(false); // has any speech been recognised in this session?
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const silence = useRef<number | undefined>(undefined);
  // Always call the latest callbacks without restarting the recogniser.
  const callbacks = useRef({ onText, onEnd });
  useEffect(() => { callbacks.current = { onText, onEnd }; });

  // Leaving the page stops the microphone.
  useEffect(() => () => rec.current?.abort(), []);

  function start(typed: string) {
    const Ctor = recognitionClass();
    if (!Ctor || rec.current) return;
    setError("");
    setHeard(false);
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true; // keep listening across short breaths; we stop it ourselves after a pause
    r.interimResults = true; // show words while they are still being recognised
    r.maxAlternatives = 1;

    const restartSilenceTimer = () => {
      window.clearTimeout(silence.current);
      silence.current = window.setTimeout(() => r.stop(), SILENCE_MS);
    };

    r.onresult = (e) => {
      // Rebuild the whole transcript from every result of this session (finished ones and the one in progress).
      let spoken = "";
      for (let i = 0; i < e.results.length; i++) spoken += e.results[i][0].transcript;
      const base = typed.trim();
      callbacks.current.onText(base && spoken.trim() ? `${base} ${spoken.trim()}` : base || spoken.trim());
      setHeard(true);
      restartSilenceTimer();
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Voice input stopped (${e.error}). Please try again.`);
    };
    r.onend = () => {
      window.clearTimeout(silence.current);
      rec.current = null;
      setListening(false);
      callbacks.current.onEnd?.();
    };

    try {
      r.start();
      rec.current = r;
      setListening(true);
    } catch {
      setError("Couldn't start the microphone. Please try again.");
    }
  }

  const stop = () => rec.current?.stop(); // finishes the last words, then `onend` fires

  return { supported, listening, heard, error, clearError: () => setError(""), start, stop };
}
