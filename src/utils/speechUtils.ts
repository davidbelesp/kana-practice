/**
 * Plays real Japanese audio first and keeps the browser speech engine as an
 * offline fallback. The remote request contains only the generated Japanese
 * practice text—never account or progress data.
 */

let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudio: HTMLAudioElement | null = null;
let pendingSpeechTimer: number | null = null;
let playbackId = 0;

const japaneseAudioUrl = (text: string) =>
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q=${encodeURIComponent(text)}`;

const getSpeechApi = () => {
  if (typeof window === "undefined") return null;
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return null;
  return window.speechSynthesis;
};

const findJapaneseVoice = (synthesis: SpeechSynthesis) => {
  const japaneseVoices = synthesis.getVoices().filter((voice) =>
    voice.lang.toLowerCase().replace("_", "-").startsWith("ja"),
  );

  return japaneseVoices.find((voice) => voice.localService && voice.default)
    ?? japaneseVoices.find((voice) => voice.localService)
    ?? japaneseVoices.find((voice) => voice.default)
    ?? japaneseVoices[0];
};

interface SpeechCallbacks {
  onError?: () => void;
}

const speakWithBrowserVoice = (text: string, callbacks: SpeechCallbacks): boolean => {
  const synthesis = getSpeechApi();
  if (!synthesis) return false;

  const hasQueuedSpeech = synthesis.speaking || synthesis.pending || pendingSpeechTimer !== null;
  if (pendingSpeechTimer !== null) {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }

  if (hasQueuedSpeech) synthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const japaneseVoice = findJapaneseVoice(synthesis);
  utterance.lang = japaneseVoice?.lang ?? "ja-JP";
  utterance.voice = japaneseVoice ?? null;
  utterance.rate = 0.78;
  utterance.pitch = 1;
  utterance.volume = 1;

  const releaseUtterance = () => {
    if (activeUtterance === utterance) activeUtterance = null;
  };
  utterance.onend = releaseUtterance;
  utterance.onerror = () => {
    releaseUtterance();
    callbacks.onError?.();
  };
  activeUtterance = utterance;

  const play = () => {
    synthesis.resume();
    synthesis.speak(utterance);
  };

  if (hasQueuedSpeech) {
    pendingSpeechTimer = window.setTimeout(() => {
      pendingSpeechTimer = null;
      play();
    }, 40);
  } else {
    play();
  }

  return true;
};

export const speakJapanese = (text: string, callbacks: SpeechCallbacks = {}): boolean => {
  const normalizedText = text.trim();
  if (typeof window === "undefined" || !normalizedText) return false;

  playbackId += 1;
  const currentPlaybackId = playbackId;

  if (activeAudio) {
    activeAudio.pause();
    activeAudio.removeAttribute("src");
    activeAudio.load();
    activeAudio.remove();
    activeAudio = null;
  }

  if (pendingSpeechTimer !== null) {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }
  activeUtterance = null;

  const synthesis = getSpeechApi();
  if (synthesis) synthesis.cancel();

  if (typeof document === "undefined") return speakWithBrowserVoice(normalizedText, callbacks);

  const audio = document.createElement("audio");
  audio.src = japaneseAudioUrl(normalizedText);
  let fallbackStarted = false;
  activeAudio = audio;
  audio.preload = "auto";
  audio.volume = 1;
  audio.hidden = true;
  audio.setAttribute("aria-hidden", "true");
  audio.setAttribute("playsinline", "");
  document.body.append(audio);

  const releaseAudio = () => {
    audio.remove();
    if (activeAudio === audio) activeAudio = null;
  };

  const useBrowserFallback = () => {
    if (fallbackStarted || currentPlaybackId !== playbackId) return;
    fallbackStarted = true;
    releaseAudio();
    if (!speakWithBrowserVoice(normalizedText, callbacks)) callbacks.onError?.();
  };

  audio.addEventListener("ended", releaseAudio, { once: true });
  audio.addEventListener("error", useBrowserFallback, { once: true });

  const playRequest = audio.play();
  if (playRequest) void playRequest.catch(useBrowserFallback);

  return true;
};
