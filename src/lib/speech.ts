/**
 * Spanish Web Speech API announcer (`es-MX` / `es-419`) for live Lotería calling.
 * Safely no-ops on SSR or browsers without SpeechSynthesis support.
 */

export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function pickBestSpanishVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const preferredLangs = ["es-MX", "es-419", "es-US", "es-ES"];
  for (const lang of preferredLangs) {
    const match = voices.find(
      (v) => v.lang.toLowerCase() === lang.toLowerCase()
    );
    if (match) return match;
  }

  return voices.find((v) => v.lang.toLowerCase().startsWith("es")) ?? null;
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

export function speakCardAnnouncement(
  cardName: string,
  options?: {
    phrase?: string;
    includePhrase?: boolean;
    enabled?: boolean;
  }
): void {
  const enabled = options?.enabled ?? true;
  if (!enabled || !isSpeechSupported() || !cardName.trim()) return;

  try {
    window.speechSynthesis.cancel();

    const text =
      options?.includePhrase && options.phrase
        ? `¡${cardName}! ${options.phrase}`
        : `¡${cardName}!`;

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickBestSpanishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = "es-MX";
    }
    utterance.rate = 0.96;
    utterance.pitch = 1.04;
    utterance.volume = 1;

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore blocked autoplay / synthesis errors
  }
}
