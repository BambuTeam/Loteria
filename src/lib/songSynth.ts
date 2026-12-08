"use client";

import { getSongById } from "@/lib/songsManifest";

// 1-sample silent WAV used to unlock HTMLAudioElement on iOS/Android first tap
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export type CelebrationPlaybackMode = "mp3" | "synth";

export interface PlaySongCelebrationOptions {
  muted?: boolean;
  /** Bypasses global mute state (used in Control Admin so the operator always hears audio) */
  forceUnmute?: boolean;
  maxDurationMs?: number;
  onStart?: (mode: CelebrationPlaybackMode) => void;
  onEnd?: () => void;
  onBlocked?: (reason: string) => void;
  onError?: (reason: string) => void;
}

// ============================================================================
// Pitch & Musical Arrangement Definitions (12 Festive Arrangements ~10-12s)
// ============================================================================

const NOTE_FREQS: Record<string, number> = {
  C3: 130.81,
  D3: 146.83,
  Eb3: 155.56,
  E3: 164.81,
  F3: 174.61,
  Fs3: 185.0,
  G3: 196.0,
  Gs3: 207.65,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  Gs4: 415.3,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
  Eb5: 622.25,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
};

/** [noteName or null for rest, duration in beats] */
type MelodyStep = readonly [string | null, number];
/** [chordNotes[], duration in beats] */
type ChordStep = readonly [readonly string[], number];

interface SongArrangement {
  bpm: number;
  rhythmStyle:
    | "synthpop"
    | "villancico"
    | "sabanero"
    | "cumbia"
    | "swing"
    | "bells"
    | "march"
    | "lullaby"
    | "latinpop"
    | "countdown"
    | "waltz"
    | "ballad";
  melody: readonly MelodyStep[];
  chords: readonly ChordStep[];
}

const ARRANGEMENTS: Record<number, SongArrangement> = {
  // 1. Last Christmas vibe — 80s warm holiday synth-pop (original festive progression, D major)
  1: {
    bpm: 112,
    rhythmStyle: "synthpop",
    melody: [
      ["Fs5", 1], ["E5", 0.5], ["D5", 0.5], ["A4", 1], ["D5", 1],
      ["E5", 1.5], ["D5", 0.5], ["B4", 2],
      ["E5", 1], ["D5", 0.5], ["Cs5", 0.5], ["A4", 1], ["Cs5", 1],
      ["D5", 1.5], ["E5", 0.5], ["Fs5", 2],
      ["G5", 1], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1], ["B4", 1],
      ["A4", 1], ["B4", 0.5], ["Cs5", 0.5], ["D5", 2],
      ["E5", 1], ["Fs5", 1], ["A5", 1], ["Fs5", 1],
      ["D5", 4],
    ],
    chords: [
      [["D3", "Fs4", "A4"], 4],
      [["B3", "D4", "Fs4"], 4],
      [["E3", "G4", "B4"], 4],
      [["A3", "Cs4", "E4"], 4],
      [["G3", "B3", "D4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["A3", "E4", "G4"], 4],
      [["D3", "Fs4", "A4"], 4],
    ],
  },

  // 2. Los Peces en el Río — Traditional public-domain villancico melody (D minor)
  2: {
    bpm: 120,
    rhythmStyle: "villancico",
    melody: [
      // "Pero mira cómo beben los peces en el río"
      ["A4", 0.5], ["A4", 0.5], ["A4", 0.5], ["G4", 0.5], ["A4", 0.5], ["Bb4", 0.5],
      ["A4", 0.5], ["G4", 0.5], ["F4", 0.5], ["G4", 0.5], ["A4", 1.5], [null, 0.5],
      // "Pero mira cómo beben por ver al Dios nacido"
      ["G4", 0.5], ["G4", 0.5], ["G4", 0.5], ["F4", 0.5], ["G4", 0.5], ["A4", 0.5],
      ["G4", 0.5], ["F4", 0.5], ["E4", 0.5], ["F4", 0.5], ["D4", 1.5], [null, 0.5],
      // "Beben y beben y vuelven a beber"
      ["D5", 0.5], ["D5", 0.5], ["C5", 0.5], ["Bb4", 0.5], ["A4", 1], ["A4", 0.5], ["Bb4", 0.5],
      ["A4", 0.5], ["G4", 0.5], ["F4", 0.5], ["G4", 0.5], ["A4", 2],
      // "Los peces en el río por ver a Dios nacer"
      ["A4", 0.5], ["Bb4", 0.5], ["A4", 0.5], ["G4", 0.5], ["F4", 0.5], ["G4", 0.5],
      ["A4", 0.5], ["G4", 0.5], ["F4", 0.5], ["E4", 0.5], ["D4", 2],
    ],
    chords: [
      [["D3", "F4", "A4"], 4],
      [["A3", "E4", "A4"], 4],
      [["A3", "Cs4", "G4"], 4],
      [["D3", "F4", "A4"], 4],
      [["G3", "Bb3", "D4"], 4],
      [["D3", "F4", "A4"], 4],
      [["A3", "Cs4", "G4"], 4],
      [["D3", "F4", "A4"], 4],
    ],
  },

  // 3. Mi Burrito Sabanero vibe — Joyful trotting Venezuelan aguinaldo (original, G major)
  3: {
    bpm: 132,
    rhythmStyle: "sabanero",
    melody: [
      ["G4", 0.5], ["B4", 0.5], ["D5", 0.5], ["B4", 0.5], ["C5", 0.5], ["A4", 0.5], ["B4", 1],
      ["G4", 0.5], ["A4", 0.5], ["B4", 0.5], ["C5", 0.5], ["D5", 1.5], [null, 0.5],
      ["E5", 0.5], ["D5", 0.5], ["C5", 0.5], ["B4", 0.5], ["A4", 0.5], ["B4", 0.5], ["C5", 1],
      ["D5", 0.5], ["C5", 0.5], ["B4", 0.5], ["A4", 0.5], ["G4", 1.5], [null, 0.5],
      ["D5", 0.5], ["D5", 0.5], ["E5", 0.5], ["D5", 0.5], ["B4", 0.5], ["G4", 0.5], ["A4", 1],
      ["C5", 0.5], ["C5", 0.5], ["D5", 0.5], ["C5", 0.5], ["A4", 0.5], ["Fs4", 0.5], ["G4", 1],
      ["B4", 0.5], ["D5", 0.5], ["G5", 1], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1],
      ["C5", 0.5], ["A4", 0.5], ["B4", 0.5], ["A4", 0.5], ["G4", 2],
    ],
    chords: [
      [["G3", "B3", "D4"], 4],
      [["G3", "B3", "D4"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["C3", "E4", "G4"], 4],
      [["G3", "B3", "D4"], 4],
    ],
  },

  // 4. El Año Viejo vibe — Joyful tropical cumbia in 2/4 (original festive groove, F major)
  4: {
    bpm: 108,
    rhythmStyle: "cumbia",
    melody: [
      ["F4", 0.5], ["A4", 0.5], ["C5", 0.5], ["A4", 0.5], ["D5", 1], ["C5", 1],
      ["Bb4", 0.5], ["A4", 0.5], ["G4", 0.5], ["A4", 0.5], ["F4", 1.5], [null, 0.5],
      ["G4", 0.5], ["Bb4", 0.5], ["D5", 0.5], ["C5", 0.5], ["E5", 1], ["D5", 1],
      ["C5", 0.5], ["Bb4", 0.5], ["A4", 0.5], ["G4", 0.5], ["F4", 1.5], [null, 0.5],
      ["C5", 0.5], ["C5", 0.5], ["D5", 0.5], ["C5", 0.5], ["A4", 1], ["F4", 1],
      ["Bb4", 0.5], ["Bb4", 0.5], ["C5", 0.5], ["Bb4", 0.5], ["G4", 1], ["E4", 1],
      ["F4", 0.5], ["A4", 0.5], ["C5", 0.5], ["F5", 0.5], ["E5", 0.5], ["D5", 0.5], ["C5", 1],
      ["A4", 0.5], ["G4", 0.5], ["F4", 2],
    ],
    chords: [
      [["F3", "A3", "C4"], 4],
      [["C3", "E4", "G4"], 4],
      [["Bb3", "D4", "F4"], 4],
      [["F3", "A3", "C4"], 4],
      [["F3", "A3", "C4"], 4],
      [["C3", "G4", "Bb4"], 4],
      [["Bb3", "D4", "F4"], 4],
      [["F3", "A3", "C4"], 4],
    ],
  },

  // 5. Santa Claus Llegó a la Ciudad vibe — Big-band holiday swing (original, C major)
  5: {
    bpm: 136,
    rhythmStyle: "swing",
    melody: [
      ["G4", 0.5], ["E4", 0.5], ["G4", 0.5], ["C5", 1], ["E5", 0.5], ["D5", 1],
      ["C5", 0.5], ["A4", 0.5], ["G4", 1], ["E4", 1.5], [null, 0.5],
      ["F4", 0.5], ["A4", 0.5], ["C5", 0.5], ["E5", 1], ["D5", 0.5], ["C5", 1],
      ["B4", 0.5], ["A4", 0.5], ["G4", 2], [null, 1],
      ["A4", 0.5], ["B4", 0.5], ["C5", 0.5], ["D5", 0.5], ["E5", 1], ["G5", 1],
      ["F5", 0.5], ["E5", 0.5], ["D5", 0.5], ["C5", 0.5], ["A4", 1], ["F4", 1],
      ["G4", 0.5], ["C5", 0.5], ["E5", 0.5], ["G5", 0.5], ["E5", 1], ["D5", 1],
      ["C5", 3],
    ],
    chords: [
      [["C3", "E4", "G4"], 4],
      [["A3", "C4", "E4"], 4],
      [["F3", "A3", "C4"], 4],
      [["G3", "B3", "D4"], 4],
      [["C3", "E4", "G4"], 4],
      [["F3", "A3", "C4"], 4],
      [["G3", "D4", "F4"], 4],
      [["C3", "E4", "G4"], 4],
    ],
  },

  // 6. Campana sobre Campana — Traditional public-domain villancico melody (C major)
  6: {
    bpm: 124,
    rhythmStyle: "bells",
    melody: [
      // "Campana sobre campana, y sobre campana una"
      ["G4", 0.5], ["G4", 0.5], ["G4", 0.5], ["G4", 0.5], ["F4", 0.5], ["G4", 0.5], ["A4", 1],
      ["G4", 0.5], ["G4", 0.5], ["G4", 0.5], ["F4", 0.5], ["E4", 0.5], ["F4", 0.5], ["D4", 1],
      // "Asómate a la ventana, verás al Niño en la cuna"
      ["F4", 0.5], ["F4", 0.5], ["F4", 0.5], ["F4", 0.5], ["E4", 0.5], ["F4", 0.5], ["G4", 1],
      ["F4", 0.5], ["F4", 0.5], ["F4", 0.5], ["E4", 0.5], ["D4", 0.5], ["E4", 0.5], ["C4", 1],
      // "Belén, campanas de Belén"
      ["E4", 1], ["G4", 1], ["C5", 1], ["B4", 0.5], ["A4", 0.5], ["G4", 1.5], [null, 0.5],
      // "Que los ángeles tocan, ¿qué nuevas me traéis?"
      ["A4", 0.5], ["A4", 0.5], ["G4", 0.5], ["F4", 0.5], ["E4", 1], ["G4", 1],
      ["F4", 0.5], ["E4", 0.5], ["D4", 0.5], ["E4", 0.5], ["F4", 0.5], ["D4", 0.5],
      ["C4", 2.5],
    ],
    chords: [
      [["C3", "E4", "G4"], 4],
      [["G3", "B3", "D4"], 4],
      [["G3", "D4", "F4"], 4],
      [["C3", "E4", "G4"], 4],
      [["C3", "E4", "G4"], 4],
      [["F3", "A3", "C4"], 4],
      [["G3", "B3", "D4"], 4],
      [["C3", "E4", "G4"], 4],
    ],
  },

  // 7. El Tamborilero vibe — Ceremonial holiday drum march (original fanfare, G major)
  7: {
    bpm: 96,
    rhythmStyle: "march",
    melody: [
      ["G4", 1.5], ["A4", 0.5], ["B4", 1], ["B4", 1],
      ["C5", 0.5], ["B4", 0.5], ["A4", 0.5], ["B4", 0.5], ["G4", 2],
      ["G4", 1], ["A4", 0.5], ["B4", 0.5], ["D5", 1], ["C5", 1],
      ["B4", 0.5], ["A4", 0.5], ["G4", 0.5], ["Fs4", 0.5], ["G4", 2],
      ["D5", 1], ["D5", 0.5], ["E5", 0.5], ["D5", 1], ["B4", 1],
      ["C5", 0.5], ["B4", 0.5], ["A4", 1], ["G4", 2],
    ],
    chords: [
      [["G3", "B3", "D4"], 4],
      [["G3", "B3", "D4"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
      [["G3", "B3", "D4"], 4],
    ],
  },

  // 8. Noche de Paz — Traditional public-domain melody (C major, 6/8 lullaby)
  8: {
    bpm: 88,
    rhythmStyle: "lullaby",
    melody: [
      // "Noche de paz, noche de amor"
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      // "Todo duerme en derredor"
      ["D5", 2], ["D5", 1], ["B4", 3],
      ["C5", 2], ["C5", 1], ["G4", 3],
      // "Entre los astros que esparcen su luz"
      ["A4", 2], ["A4", 1], ["C5", 1.5], ["B4", 0.5], ["A4", 1],
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
    ],
    chords: [
      [["C3", "E4", "G4"], 6],
      [["C3", "E4", "G4"], 6],
      [["G3", "B3", "D4"], 6],
      [["C3", "E4", "G4"], 6],
      [["F3", "A3", "C4"], 6],
      [["C3", "E4", "G4"], 6],
    ],
  },

  // 9. Feliz Navidad vibe — Upbeat sunny festive Latin pop (original, D major)
  9: {
    bpm: 146,
    rhythmStyle: "latinpop",
    melody: [
      ["A4", 0.5], ["D5", 0.5], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1], ["B4", 1],
      ["G4", 0.5], ["B4", 0.5], ["D5", 0.5], ["E5", 0.5], ["Fs5", 1.5], [null, 0.5],
      ["E5", 0.5], ["E5", 0.5], ["Fs5", 0.5], ["G5", 0.5], ["A5", 1], ["G5", 1],
      ["Fs5", 0.5], ["E5", 0.5], ["D5", 0.5], ["Cs5", 0.5], ["D5", 2],
      ["B4", 0.5], ["D5", 0.5], ["G5", 1], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1],
      ["Cs5", 0.5], ["E5", 0.5], ["A5", 1], ["G5", 0.5], ["Fs5", 0.5], ["E5", 1],
      ["Fs5", 0.5], ["G5", 0.5], ["A5", 1], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1],
      ["D5", 3],
    ],
    chords: [
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
      [["A3", "Cs4", "E4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
      [["A3", "Cs4", "E4"], 4],
      [["G3", "B3", "D4"], 4],
      [["D3", "Fs4", "A4"], 4],
    ],
  },

  // 10. Un Año Más vibe — 80s New Year synth-pop chimes (original, A major)
  10: {
    bpm: 122,
    rhythmStyle: "countdown",
    melody: [
      ["E5", 1], ["Cs5", 0.5], ["A4", 0.5], ["B4", 1], ["Cs5", 1],
      ["D5", 1], ["E5", 0.5], ["Fs5", 0.5], ["E5", 2],
      ["Fs5", 1], ["E5", 0.5], ["D5", 0.5], ["Cs5", 1], ["B4", 1],
      ["A4", 1.5], ["B4", 0.5], ["Cs5", 2],
      ["E5", 0.5], ["E5", 0.5], ["Fs5", 0.5], ["E5", 0.5], ["D5", 1], ["Cs5", 1],
      ["B4", 0.5], ["Cs5", 0.5], ["D5", 0.5], ["E5", 0.5], ["Cs5", 2],
      ["A5", 1], ["Gs4", 0.5], ["A5", 0.5], ["E5", 1], ["Cs5", 1],
      ["A4", 3],
    ],
    chords: [
      [["A3", "Cs4", "E4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["E3", "Gs4", "B4"], 4],
      [["A3", "Cs4", "E4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["E3", "Gs4", "B4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["A3", "Cs4", "E4"], 4],
    ],
  },

  // 11. Blanca Navidad vibe — Slow dreamy winter waltz in 3/4 (original, C major)
  11: {
    bpm: 82,
    rhythmStyle: "waltz",
    melody: [
      ["E5", 2], ["D5", 1], ["C5", 2], ["G4", 1],
      ["A4", 1.5], ["B4", 0.5], ["C5", 1], ["D5", 3],
      ["F5", 2], ["E5", 1], ["D5", 2], ["B4", 1],
      ["C5", 1.5], ["D5", 0.5], ["E5", 1], ["G5", 3],
      ["E5", 1.5], ["D5", 0.5], ["C5", 1], ["A4", 2], ["B4", 1],
      ["C5", 3],
    ],
    chords: [
      [["C3", "E4", "G4"], 3],
      [["C3", "E4", "G4"], 3],
      [["F3", "A3", "C4"], 3],
      [["G3", "B3", "D4"], 3],
      [["F3", "A3", "C4"], 3],
      [["G3", "B3", "D4"], 3],
      [["C3", "E4", "G4"], 3],
      [["A3", "C4", "E4"], 3],
      [["F3", "A3", "C4"], 3],
      [["G3", "B3", "D4"], 3],
      [["C3", "E4", "G4"], 3],
    ],
  },

  // 12. Ven a Mi Casa Esta Navidad vibe — Warm festive Latin ballad (original, G major)
  12: {
    bpm: 98,
    rhythmStyle: "ballad",
    melody: [
      ["D5", 1], ["B4", 0.5], ["G4", 0.5], ["A4", 1], ["B4", 1],
      ["C5", 1.5], ["B4", 0.5], ["A4", 2],
      ["E5", 1], ["D5", 0.5], ["C5", 0.5], ["B4", 1], ["A4", 1],
      ["G4", 1.5], ["A4", 0.5], ["B4", 2],
      ["D5", 1], ["E5", 0.5], ["Fs5", 0.5], ["G5", 1.5], ["E5", 0.5],
      ["D5", 1], ["C5", 0.5], ["B4", 0.5], ["A4", 2],
      ["B4", 1], ["C5", 0.5], ["D5", 0.5], ["A4", 1], ["Fs4", 1],
      ["G4", 3],
    ],
    chords: [
      [["G3", "B3", "D4"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
      [["E3", "G4", "B4"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "Fs4", "A4"], 4],
      [["G3", "B3", "D4"], 4],
    ],
  },
};

// ============================================================================
// Shared Runtime State (MP3 Element + Web Audio Polyphonic Synth)
// ============================================================================

let currentAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let activeMasterGain: GainNode | null = null;
let audioUnlocked = false;
let currentMuted = false;
let playbackToken = 0;

let activeOscillators: OscillatorNode[] = [];
let activeBufferSources: AudioBufferSourceNode[] = [];
let activeTimers: number[] = [];
const preloadedBlobUrls = new Map<number, string>();
const preloadingInFlight = new Set<number>();
const mp3FailedSet = new Set<string>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks BOTH HTMLAudioElement and Web Audio AudioContext on the first user
 * gesture (touch/click) so synchronized celebration music plays seamlessly on
 * desktop projectors, iOS Safari, and Android Chrome.
 */
export function unlockSongAudio(): void {
  if (typeof window === "undefined") return;

  // 1. Unlock Web Audio API context
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  // 2. Unlock HTMLAudioElement once silently (without disrupting active audio)
  if (!audioUnlocked && !currentAudio) {
    try {
      const unlockEl = new Audio(SILENT_WAV_DATA_URI);
      unlockEl.muted = true;
      unlockEl.volume = 0;
      const p = unlockEl.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          unlockEl.pause();
          audioUnlocked = true;
        }).catch(() => {});
      }
    } catch {
      // Ignore
    }
  }
}

export function setSongCelebrationMuted(muted: boolean): void {
  currentMuted = muted;

  if (currentAudio) {
    currentAudio.muted = muted;
  }

  if (activeMasterGain && sharedAudioCtx) {
    const now = sharedAudioCtx.currentTime;
    try {
      activeMasterGain.gain.cancelScheduledValues(now);
      activeMasterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.03);
    } catch {
      // Ignore
    }
  }
}

function clearTimers(): void {
  for (const id of activeTimers) {
    window.clearTimeout(id);
    window.clearInterval(id);
  }
  activeTimers = [];
}

/**
 * Cleanly stops both MP3 playback and any active Web Audio synthesizer notes.
 */
export function stopSongCelebration(): void {
  playbackToken += 1;
  clearTimers();

  if (currentAudio) {
    try {
      currentAudio.onerror = null;
      currentAudio.onended = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio.src = "";
    } catch {
      // Ignore
    }
    currentAudio = null;
  }

  if (activeMasterGain && sharedAudioCtx) {
    const now = sharedAudioCtx.currentTime;
    try {
      activeMasterGain.gain.cancelScheduledValues(now);
      activeMasterGain.gain.setTargetAtTime(0.0001, now, 0.025);
    } catch {
      // Ignore
    }
  }

  for (const osc of activeOscillators) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  }
  activeOscillators = [];

  for (const src of activeBufferSources) {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // Ignore
    }
  }
  activeBufferSources = [];
  activeMasterGain = null;
}

// ============================================================================
// Web Audio API Polyphonic Holiday Bell / Celesta Synthesizer
// ============================================================================

function scheduleBellTone(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  durationSec: number,
  velocity = 0.24
): void {
  // Fundamental warm celesta sine
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.type = "sine";
  osc1.frequency.setValueAtTime(freq, startTime);

  gain1.gain.setValueAtTime(0.0001, startTime);
  gain1.gain.linearRampToValueAtTime(velocity, startTime + 0.012);
  gain1.gain.exponentialRampToValueAtTime(
    0.0001,
    startTime + Math.max(0.18, durationSec * 1.15)
  );

  osc1.connect(gain1);
  gain1.connect(dest);
  osc1.start(startTime);
  osc1.stop(startTime + Math.max(0.22, durationSec * 1.25));
  activeOscillators.push(osc1);

  // Sparkling holiday bell overtone (octave up, triangle)
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  gain2.gain.setValueAtTime(0.0001, startTime);
  gain2.gain.linearRampToValueAtTime(velocity * 0.24, startTime + 0.008);
  gain2.gain.exponentialRampToValueAtTime(
    0.0001,
    startTime + Math.min(0.45, Math.max(0.14, durationSec * 0.6))
  );

  osc2.connect(gain2);
  gain2.connect(dest);
  osc2.start(startTime);
  osc2.stop(startTime + Math.min(0.5, Math.max(0.18, durationSec * 0.65)));
  activeOscillators.push(osc2);
}

function scheduleWarmChord(
  ctx: AudioContext,
  dest: AudioNode,
  notes: readonly string[],
  startTime: number,
  durationSec: number
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(950, startTime);
  filter.connect(dest);

  for (let i = 0; i < notes.length; i++) {
    const freq = NOTE_FREQS[notes[i]];
    if (!freq) continue;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, startTime);

    const peak = i === 0 ? 0.13 : 0.065;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + Math.max(0.25, durationSec * 0.96)
    );

    osc.connect(gain);
    gain.connect(filter);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.05);
    activeOscillators.push(osc);
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec = 0.06): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleShakerHit(
  ctx: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startTime: number,
  accent: boolean,
  isMarchDrum: boolean
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = isMarchDrum ? "bandpass" : "highpass";
  filter.frequency.setValueAtTime(isMarchDrum ? 1600 : 5800, startTime);

  const gain = ctx.createGain();
  const peak = isMarchDrum ? (accent ? 0.14 : 0.07) : accent ? 0.055 : 0.028;
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(startTime);
  src.stop(startTime + 0.06);
  activeBufferSources.push(src);
}

function startSynthArrangement(
  songId: number,
  token: number,
  options?: PlaySongCelebrationOptions,
  mutedOverride?: boolean
): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  const arrangement = ARRANGEMENTS[songId] ?? ARRANGEMENTS[9];
  const isMutedNow =
    typeof mutedOverride === "boolean" ? mutedOverride : currentMuted;

  const beginScheduling = () => {
    if (token !== playbackToken) return;

    const now = ctx.currentTime + 0.04;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.connect(ctx.destination);

    const masterGain = ctx.createGain();
    const targetVol = isMutedNow ? 0 : 0.72;
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, targetVol),
      now + 0.35
    );
    masterGain.connect(compressor);
    activeMasterGain = masterGain;

    const beatSec = 60 / arrangement.bpm;

    // Schedule melody
    let melodyCursor = now;
    for (const [note, beats] of arrangement.melody) {
      const dur = beats * beatSec;
      if (note && NOTE_FREQS[note]) {
        scheduleBellTone(ctx, masterGain, NOTE_FREQS[note], melodyCursor, dur);
      }
      melodyCursor += dur;
    }

    // Schedule warm chords
    let chordCursor = now;
    for (const [chordNotes, beats] of arrangement.chords) {
      const dur = beats * beatSec;
      scheduleWarmChord(ctx, masterGain, chordNotes, chordCursor, dur);
      chordCursor += dur;
    }

    const totalSec = Math.min(
      (options?.maxDurationMs ?? 14_000) / 1000,
      Math.max(melodyCursor - now, chordCursor - now) + 0.45
    );

    // Schedule light festive percussion (sleigh shaker, cumbia güiro, or drum march)
    if (arrangement.rhythmStyle !== "lullaby" && arrangement.rhythmStyle !== "waltz") {
      const noiseBuf = createNoiseBuffer(ctx, 0.06);
      const isMarch = arrangement.rhythmStyle === "march";
      const stepBeats =
        arrangement.rhythmStyle === "cumbia" || arrangement.rhythmStyle === "sabanero"
          ? 0.5
          : isMarch
            ? 0.5
            : 1;
      const totalBeats = Math.floor((totalSec - 0.3) / beatSec);
      for (let b = 0; b < totalBeats; b += stepBeats) {
        const t = now + b * beatSec;
        const accent = Math.abs(b - Math.round(b)) < 0.01 && Math.round(b) % 2 === 0;
        scheduleShakerHit(ctx, masterGain, noiseBuf, t, accent, isMarch);
      }
    }

    options?.onStart?.("synth");

    const endId = window.setTimeout(() => {
      if (token !== playbackToken) return;
      stopSongCelebration();
      options?.onEnd?.();
    }, Math.round(totalSec * 1000));
    activeTimers.push(endId);
  };

  if (ctx.state === "suspended") {
    ctx
      .resume()
      .then(() => {
        if (token !== playbackToken) return;
        beginScheduling();
      })
      .catch(() => {
        if (token !== playbackToken) return;
        options?.onBlocked?.(
          "El navegador bloqueó el audio automático. Haz clic nuevamente para activar el sonido."
        );
      });
  } else {
    beginScheduling();
  }

  return true;
}

// ============================================================================
// Silent Zero-Latency Preloader + MP3-First Hybrid Playback (Synth Fallback)
// ============================================================================

/**
 * Silently preloads the tiny (~176 KB) optimized MP3 for the active song into
 * an in-memory Blob URL while players are in WAITING / OPEN / BUZZED, so playback
 * starts with ~0 ms latency the instant the song is revealed.
 */
export function preloadSongAudio(songId: number, audioUrl?: string): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(songId) || songId <= 0) return;
  if (preloadedBlobUrls.has(songId) || preloadingInFlight.has(songId)) return;

  const song = getSongById(songId);
  const resolvedUrl =
    audioUrl ?? song?.audioUrl ?? `/audio/canciones/${songId}.mp3?v=3`;
  if (mp3FailedSet.has(resolvedUrl)) return;

  preloadingInFlight.add(songId);
  fetch(resolvedUrl, { cache: "force-cache" })
    .then(async (res) => {
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || contentType.includes("text/html")) {
        mp3FailedSet.add(resolvedUrl);
        return;
      }
      const blob = await res.blob();
      if (blob.size < 1024) {
        mp3FailedSet.add(resolvedUrl);
        return;
      }
      const objectUrl = URL.createObjectURL(blob);
      preloadedBlobUrls.set(songId, objectUrl);
    })
    .catch(() => {
      // Ignore transient network errors; live playback will retry or fall back to synth
    })
    .finally(() => {
      preloadingInFlight.delete(songId);
    });
}

/**
 * Plays a song celebration across Control Admin, `/proyector`, or connected phones:
 * 1. Creates a fresh `HTMLAudioElement` (`new Audio(src)`) and invokes `audio.play()`
 *    SYNCHRONOUSLY inside the current click/event turn (preserving browser user gesture).
 * 2. When `forceUnmute: true` is passed (Control Admin), ignores global mute so the
 *    operator always hears playback immediately.
 * 3. If the MP3 fails or returns 404, logs a clear `console.warn` and seamlessly falls
 *    back to the Web Audio API polyphonic holiday synthesizer (`ctx.resume()` first).
 */
export async function playSongCelebration(
  songId: number,
  audioUrl?: string,
  options?: PlaySongCelebrationOptions
): Promise<void> {
  if (typeof window === "undefined") return;

  stopSongCelebration();
  const token = playbackToken;

  const effectiveMuted = options?.forceUnmute
    ? false
    : typeof options?.muted === "boolean"
      ? options.muted
      : currentMuted;

  if (options?.forceUnmute) {
    currentMuted = false;
  } else if (typeof options?.muted === "boolean") {
    currentMuted = options.muted;
  }

  // Synchronously resume AudioContext inside user gesture in case synth fallback is needed
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const song = getSongById(songId);
  const resolvedUrl =
    audioUrl ?? song?.audioUrl ?? `/audio/canciones/${songId}.mp3?v=3`;
  const preloadedSrc = preloadedBlobUrls.get(songId);

  if (!preloadedSrc && mp3FailedSet.has(resolvedUrl)) {
    console.warn(
      `[songSynth] MP3 no disponible previamente (${resolvedUrl}), usando sintetizador Web Audio.`
    );
    const started = startSynthArrangement(
      songId,
      token,
      options,
      effectiveMuted
    );
    if (!started) options?.onEnd?.();
    return;
  }

  const maxDurationMs = options?.maxDurationMs ?? 20_000;
  const playSrc = preloadedSrc ?? resolvedUrl;

  const audio = new Audio(playSrc);
  audio.preload = "auto";
  audio.volume = 1.0;
  audio.muted = effectiveMuted;
  currentAudio = audio;

  const fallbackToSynth = (reason: string) => {
    if (token !== playbackToken) return;
    console.warn(`[songSynth] ${reason} -> activando sintetizador Web Audio.`);
    if (currentAudio === audio) {
      try {
        audio.onerror = null;
        audio.onended = null;
        audio.pause();
      } catch {
        // Ignore
      }
      currentAudio = null;
    }
    if (!preloadedSrc) {
      mp3FailedSet.add(resolvedUrl);
    }
    options?.onError?.(reason);
    const started = startSynthArrangement(
      songId,
      token,
      options,
      effectiveMuted
    );
    if (!started) options?.onEnd?.();
  };

  audio.onerror = () => {
    const code = audio.error?.code;
    const msg = audio.error?.message || `código ${code ?? "desconocido"}`;
    fallbackToSynth(`Error cargando MP3 (${resolvedUrl}): ${msg}`);
  };

  audio.onended = () => {
    if (token !== playbackToken) return;
    stopSongCelebration();
    options?.onEnd?.();
  };

  try {
    // Synchronous .play() inside the exact click turn to satisfy Chrome/Safari autoplay policies
    await audio.play();

    if (token !== playbackToken) {
      audio.pause();
      return;
    }

    audioUnlocked = true;
    options?.onStart?.("mp3");

    const stopId = window.setTimeout(() => {
      if (token !== playbackToken) return;
      stopSongCelebration();
      options?.onEnd?.();
    }, maxDurationMs);
    activeTimers.push(stopId);
  } catch (err: unknown) {
    if (token !== playbackToken) return;
    const errName =
      err && typeof err === "object" && "name" in err
        ? String((err as { name?: string }).name)
        : "";
    const errMsg =
      err instanceof Error ? err.message : String(err ?? "Error desconocido");

    if (errName === "NotAllowedError") {
      console.warn(
        `[songSynth] Autoplay bloqueado por el navegador para ${resolvedUrl}:`,
        errMsg
      );
      if (currentAudio === audio) {
        currentAudio = null;
      }
      options?.onBlocked?.(
        "El navegador bloqueó el audio automático. Presiona nuevamente el botón para activar el sonido."
      );
      return;
    }

    fallbackToSynth(`Fallo al reproducir MP3 (${resolvedUrl}): ${errMsg}`);
  }
}
