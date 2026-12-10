"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSongById } from "@/lib/songsManifest";
import {
  type CelebrationPlaybackMode,
  playSongCelebration,
  preloadSongAudio,
  setSongCelebrationMuted,
  stopSongCelebration,
  unlockSongAudio,
} from "@/lib/songSynth";

export function unlockSynchronizedAudio(): void {
  unlockSongAudio();
}

export interface SynchronizedSongPlayerOptions {
  /** Whether playback should be active (e.g., activeModule === "GUESS_SONG") */
  active: boolean;
  /** Currently selected song ID to silently preload into RAM while WAITING/OPEN/BUZZED */
  preloadSongId?: number | string | null;
  /** Song ID to play (numeric or stringified from DynamoDB) */
  songId: number | string | null;
  /** Unique playback nonce per reveal/cue to guarantee single play without re-render cuts */
  playNonce?: string | null;
  /** Server timestamp when this audio cue or reveal was triggered */
  triggerAtMs: number | null;
  /** Server timestamp when admin stopped audio or changed songs */
  stoppedAtMs: number | null;
  /** Maximum playback duration before automatic stop (default 20s for MP3 / ~12s synth) */
  maxDurationMs?: number;
  /** External mute state (e.g. projector sound toggle) */
  externalMuted?: boolean;
}

export interface SynchronizedSongPlayerState {
  isPlaying: boolean;
  playbackMode: CelebrationPlaybackMode | null;
  playingSongId: number | null;
  isMuted: boolean;
  needsUserTap: boolean;
  toggleMute: () => void;
  unlockAudio: () => void;
  retryPlay: () => void;
  stopAudio: () => void;
}

export function useSynchronizedSongPlayer({
  active,
  preloadSongId = null,
  songId,
  playNonce = null,
  triggerAtMs,
  stoppedAtMs,
  maxDurationMs = 19_500,
  externalMuted = false,
}: SynchronizedSongPlayerOptions): SynchronizedSongPlayerState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackMode, setPlaybackMode] =
    useState<CelebrationPlaybackMode | null>(null);
  const [playingSongId, setPlayingSongId] = useState<number | null>(null);
  const [localMuted, setLocalMuted] = useState(false);
  const [needsUserTap, setNeedsUserTap] = useState(false);

  const effectiveMuted = localMuted || externalMuted;
  const effectiveMutedRef = useRef(effectiveMuted);
  useEffect(() => {
    effectiveMutedRef.current = effectiveMuted;
    setSongCelebrationMuted(effectiveMuted);
  }, [effectiveMuted]);

  const lastPlayedCueKeyRef = useRef<string | null>(null);
  const lastPlayedTriggerAtRef = useRef<number>(0);
  const pendingSongIdRef = useRef<number | null>(null);

  const stopAudio = useCallback(() => {
    stopSongCelebration();
    pendingSongIdRef.current = null;
    setIsPlaying(false);
    setPlaybackMode(null);
    setPlayingSongId(null);
    setNeedsUserTap(false);
  }, []);

  const triggerSong = useCallback(
    (numericId: number) => {
      const song = getSongById(numericId);
      pendingSongIdRef.current = numericId;
      setNeedsUserTap(false);

      void playSongCelebration(numericId, song?.audioUrl, {
        muted: effectiveMutedRef.current,
        maxDurationMs,
        onStart: (mode) => {
          setIsPlaying(true);
          setPlaybackMode(mode);
          setPlayingSongId(numericId);
          setNeedsUserTap(false);
        },
        onEnd: () => {
          setIsPlaying(false);
          setPlaybackMode(null);
          setPlayingSongId(null);
        },
        onBlocked: () => {
          setIsPlaying(false);
          setPlaybackMode(null);
          setPlayingSongId(null);
          setNeedsUserTap(true);
        },
      });
    },
    [maxDurationMs]
  );

  // Silently preload active song MP3 while players are guessing for 0 ms reveal playback
  useEffect(() => {
    if (!active || preloadSongId === null || preloadSongId === undefined) return;
    const numericId = Number(preloadSongId);
    if (!Number.isFinite(numericId)) return;
    const song = getSongById(numericId);
    preloadSongAudio(numericId, song?.audioUrl);
  }, [active, preloadSongId]);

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
    if (!active || songId === null || songId === undefined || !triggerAtMs) {
      return;
    }
    const numericId = Number(songId);
    if (!Number.isFinite(numericId)) return;
    if (stoppedAtMs && stoppedAtMs >= triggerAtMs) return;

    const cueKey = playNonce
      ? `${numericId}:${playNonce}`
      : `${numericId}:${triggerAtMs}`;
    if (lastPlayedCueKeyRef.current === cueKey) return;

    // Ignore cues older than 22 seconds (e.g. joining late)
    if (Date.now() - triggerAtMs > 22_000) {
      lastPlayedCueKeyRef.current = cueKey;
      return;
    }

    lastPlayedCueKeyRef.current = cueKey;
    lastPlayedTriggerAtRef.current = triggerAtMs;
    triggerSong(numericId);
  }, [active, songId, playNonce, triggerAtMs, stoppedAtMs, triggerSong]);

  // Unlock AudioContext + HTMLAudioElement on first pointer/touch interaction
  useEffect(() => {
    const onFirstGesture = () => {
      unlockSongAudio();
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

  // Stop cleanly on unmount
  useEffect(() => {
    return () => {
      stopSongCelebration();
    };
  }, []);

  const toggleMute = useCallback(() => {
    setLocalMuted((prev) => !prev);
  }, []);

  const retryPlay = useCallback(() => {
    unlockSongAudio();
    const target =
      pendingSongIdRef.current ??
      (songId !== null && songId !== undefined ? Number(songId) : null);
    if (!target || !Number.isFinite(target)) return;
    triggerSong(target);
  }, [songId, triggerSong]);

  return {
    isPlaying,
    playbackMode,
    playingSongId,
    isMuted: effectiveMuted,
    needsUserTap,
    toggleMute,
    unlockAudio: unlockSongAudio,
    retryPlay,
    stopAudio,
  };
}
