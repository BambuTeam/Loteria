"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSongById } from "@/lib/songsManifest";

// 1-sample silent WAV used to unlock HTMLAudioElement on iOS/Android first tap
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let globalAudioInstance: HTMLAudioElement | null = null;
let globalAudioUnlocked = false;
let globalIsPlayingTrack = false;

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!globalAudioInstance) {
    const el = new Audio();
    el.preload = "auto";
    globalAudioInstance = el;
  }
  return globalAudioInstance;
}

/**
 * Silently unlocks the shared HTMLAudioElement on the first user gesture
 * (registration submit, first touch, or pressing "Pedir la Palabra") so
 * synchronized playback works reliably on mobile Safari & Chrome.
 */
export function unlockSynchronizedAudio(): void {
  if (globalAudioUnlocked || globalIsPlayingTrack) return;
  const audio = getSharedAudioElement();
  if (!audio) return;

  try {
    audio.muted = true;
    audio.volume = 0;
    audio.src = SILENT_WAV_DATA_URI;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          if (!globalIsPlayingTrack) {
            audio.pause();
            audio.currentTime = 0;
          }
          audio.muted = false;
          globalAudioUnlocked = true;
        })
        .catch(() => {
          audio.muted = false;
        });
    } else {
      audio.pause();
      audio.muted = false;
      globalAudioUnlocked = true;
    }
  } catch {
    // Ignore browser autoplay restrictions silently
  }
}

export interface SynchronizedSongPlayerOptions {
  /** Whether playback should be active (e.g., activeModule === "GUESS_SONG") */
  active: boolean;
  /** Song ID to play (from `audioCueSongId` or `revealedSongId`) */
  songId: string | null;
  /** Server timestamp when this audio cue or reveal was triggered */
  triggerAtMs: number | null;
  /** Server timestamp when admin stopped audio or changed songs */
  stoppedAtMs: number | null;
  /** Maximum playback duration before automatic fade-out & stop (default 20s) */
  maxDurationMs?: number;
  /** Initial mute state (e.g. projector sound toggle) */
  externalMuted?: boolean;
}

export interface SynchronizedSongPlayerState {
  isPlaying: boolean;
  playingSongId: string | null;
  isMuted: boolean;
  audioUnavailable: boolean;
  needsUserTap: boolean;
  toggleMute: () => void;
  unlockAudio: () => void;
  retryPlay: () => void;
  stopAudio: () => void;
}

export function useSynchronizedSongPlayer({
  active,
  songId,
  triggerAtMs,
  stoppedAtMs,
  maxDurationMs = 20_000,
  externalMuted = false,
}: SynchronizedSongPlayerOptions): SynchronizedSongPlayerState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);
  const [localMuted, setLocalMuted] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const [needsUserTap, setNeedsUserTap] = useState(false);

  const effectiveMuted = localMuted || externalMuted;
  const effectiveMutedRef = useRef(effectiveMuted);
  useEffect(() => {
    effectiveMutedRef.current = effectiveMuted;
    const audio = getSharedAudioElement();
    if (audio && globalIsPlayingTrack) {
      audio.muted = effectiveMuted;
    }
  }, [effectiveMuted]);

  const lastPlayedCueKeyRef = useRef<string | null>(null);
  const lastPlayedTriggerAtRef = useRef<number>(0);
  const fadeIntervalRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const pendingSongIdRef = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    if (fadeIntervalRef.current) {
      window.clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
    if (stopTimeoutRef.current) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    clearTimers();
    const audio = getSharedAudioElement();
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    globalIsPlayingTrack = false;
    pendingSongIdRef.current = null;
    setIsPlaying(false);
    setPlayingSongId(null);
    setNeedsUserTap(false);
  }, [clearTimers]);

  const startTrack = useCallback(
    (targetSongId: string) => {
      const audio = getSharedAudioElement();
      if (!audio) return;

      const song = getSongById(targetSongId);
      const src = song?.audioUrl ?? `/audio/canciones/${targetSongId}.mp3`;

      clearTimers();
      setAudioUnavailable(false);
      setNeedsUserTap(false);
      pendingSongIdRef.current = targetSongId;

      const handleError = () => {
        // Gracefully ignore missing .mp3 files so no console errors or UI disruption occur
        clearTimers();
        globalIsPlayingTrack = false;
        setIsPlaying(false);
        setPlayingSongId(null);
        setAudioUnavailable(true);
        setNeedsUserTap(false);
      };

      const handleEnded = () => {
        clearTimers();
        globalIsPlayingTrack = false;
        setIsPlaying(false);
        setPlayingSongId(null);
      };

      audio.onerror = handleError;
      audio.onended = handleEnded;

      try {
        audio.pause();
        audio.src = src;
        audio.currentTime = 0;
        audio.muted = effectiveMutedRef.current;
        audio.volume = 0;
        globalIsPlayingTrack = true;

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              globalAudioUnlocked = true;
              setIsPlaying(true);
              setPlayingSongId(targetSongId);
              setAudioUnavailable(false);
              setNeedsUserTap(false);

              // Smooth 400ms fade-in (16 steps x 25ms)
              let step = 0;
              const totalSteps = 16;
              fadeIntervalRef.current = window.setInterval(() => {
                step += 1;
                const vol = Math.min(1, step / totalSteps);
                try {
                  audio.volume = vol;
                } catch {
                  // Ignore read-only volume on iOS Safari
                }
                if (step >= totalSteps && fadeIntervalRef.current) {
                  window.clearInterval(fadeIntervalRef.current);
                  fadeIntervalRef.current = null;
                }
              }, 25);

              // Auto-stop after 20 seconds
              stopTimeoutRef.current = window.setTimeout(() => {
                stopAudio();
              }, maxDurationMs);
            })
            .catch((err: unknown) => {
              globalIsPlayingTrack = false;
              setIsPlaying(false);
              setPlayingSongId(null);
              const errName =
                err && typeof err === "object" && "name" in err
                  ? String((err as { name?: string }).name)
                  : "";
              if (errName === "NotAllowedError") {
                setNeedsUserTap(true);
              } else {
                // Missing file (NotSupportedError) or aborted load
                setAudioUnavailable(true);
              }
            });
        }
      } catch {
        handleError();
      }
    },
    [clearTimers, maxDurationMs, stopAudio]
  );

  // Stop immediately when leaving module
  useEffect(() => {
    if (!active) {
      stopAudio();
    }
  }, [active, stopAudio]);

  // Stop immediately when admin sends a newer stop signal or switches song
  useEffect(() => {
    if (
      stoppedAtMs &&
      stoppedAtMs >= lastPlayedTriggerAtRef.current &&
      (isPlaying || needsUserTap)
    ) {
      stopAudio();
    }
  }, [stoppedAtMs, isPlaying, needsUserTap, stopAudio]);

  // Trigger synchronized playback whenever a fresh song cue or reveal arrives
  useEffect(() => {
    if (!active || !songId || !triggerAtMs) return;
    if (stoppedAtMs && stoppedAtMs >= triggerAtMs) return;

    const cueKey = `${songId}:${triggerAtMs}`;
    if (lastPlayedCueKeyRef.current === cueKey) return;

    // Ignore cues older than 22 seconds (e.g. opening the page much later)
    const ageMs = Date.now() - triggerAtMs;
    if (ageMs > 22_000) {
      lastPlayedCueKeyRef.current = cueKey;
      return;
    }

    lastPlayedCueKeyRef.current = cueKey;
    lastPlayedTriggerAtRef.current = triggerAtMs;
    startTrack(songId);
  }, [active, songId, triggerAtMs, stoppedAtMs, startTrack]);

  // Unlock automatically on first user gesture anywhere in the viewport
  useEffect(() => {
    const onFirstGesture = () => {
      unlockSynchronizedAudio();
    };
    window.addEventListener("pointerdown", onFirstGesture, {
      once: true,
      passive: true,
    });
    window.addEventListener("touchstart", onFirstGesture, {
      once: true,
      passive: true,
    });
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("touchstart", onFirstGesture);
    };
  }, []);

  // Cleanup timers on unmount (keep singleton audio paused cleanly)
  useEffect(() => {
    return () => {
      clearTimers();
      if (globalIsPlayingTrack) {
        const audio = getSharedAudioElement();
        try {
          audio?.pause();
        } catch {
          // Ignore
        }
        globalIsPlayingTrack = false;
      }
    };
  }, [clearTimers]);

  const toggleMute = useCallback(() => {
    setLocalMuted((prev) => !prev);
  }, []);

  const retryPlay = useCallback(() => {
    const target = pendingSongIdRef.current ?? songId;
    if (!target) return;
    startTrack(target);
  }, [songId, startTrack]);

  return {
    isPlaying,
    playingSongId,
    isMuted: effectiveMuted,
    audioUnavailable,
    needsUserTap,
    toggleMute,
    unlockAudio: unlockSynchronizedAudio,
    retryPlay,
    stopAudio,
  };
}
