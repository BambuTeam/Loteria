import type { GuessSongItem } from "@/types/game";

export const SONGS_MANIFEST: readonly GuessSongItem[] = [
  {
    id: "1",
    emojis: "🎄💔🎁➡️👩🏼‍❤️‍👨🏻",
    title: "Last Christmas",
    artist: "Wham!",
    aliases: ["last christmas", "navidad pasada"],
    audioUrl: "/audio/canciones/1.mp3",
  },
  {
    id: "2",
    emojis: "🐟🐟🌊💧👶🏻✨",
    title: "Los Peces en el Río",
    artist: "Villancico Tradicional",
    aliases: ["los peces en el rio", "peces en el rio"],
    audioUrl: "/audio/canciones/2.mp3",
  },
  {
    id: "3",
    emojis: "🫏🌟🎶🛤️👑👶🏻",
    title: "Mi Burrito Sabanero",
    artist: "Hugo Blanco / Juanes",
    aliases: ["mi burrito sabanero", "burrito sabanero", "tuki tuki"],
    audioUrl: "/audio/canciones/3.mp3",
  },
  {
    id: "4",
    emojis: "👴🏽📅🐐🐎🎶🎉",
    title: "El Año Viejo",
    artist: "Tony Camargo",
    aliases: ["el ano viejo", "ano viejo", "yo no olvido al ano viejo"],
    audioUrl: "/audio/canciones/4.mp3",
  },
  {
    id: "5",
    emojis: "🎅🏻👀📝🎁🏙️🔔",
    title: "Santa Claus Llegó a la Ciudad",
    artist: "Luis Miguel",
    aliases: [
      "santa claus llego a la ciudad",
      "santa claus is coming to town",
    ],
    audioUrl: "/audio/canciones/5.mp3",
  },
  {
    id: "6",
    emojis: "🔔⛪🔔✨👼🏻🎶",
    title: "Campana sobre Campana",
    artist: "Villancico Tradicional",
    aliases: ["campana sobre campana"],
    audioUrl: "/audio/canciones/6.mp3",
  },
  {
    id: "7",
    emojis: "🥁👦🏻🎶👑🐂🐑",
    title: "El Tamborilero",
    artist: "Raphael",
    aliases: ["el tamborilero", "tamborilero", "rom pom pom"],
    audioUrl: "/audio/canciones/7.mp3",
  },
  {
    id: "8",
    emojis: "🌙✨👼🏻👶🏻💤🕯️",
    title: "Noche de Paz",
    artist: "Villancico Tradicional",
    aliases: ["noche de paz"],
    audioUrl: "/audio/canciones/8.mp3",
  },
  {
    id: "9",
    emojis: "🥳🎄🎸🥂🎆🎶",
    title: "Feliz Navidad",
    artist: "José Feliciano",
    aliases: ["feliz navidad"],
    audioUrl: "/audio/canciones/9.mp3",
  },
  {
    id: "10",
    emojis: "🍇🕛🍾🥂😭🎆",
    title: "Un Año Más",
    artist: "Mecano",
    aliases: ["un ano mas"],
    audioUrl: "/audio/canciones/10.mp3",
  },
  {
    id: "11",
    emojis: "❄️🌲🤍✨🛷🎶",
    title: "Blanca Navidad",
    artist: "Luis Miguel",
    aliases: ["blanca navidad", "white christmas"],
    audioUrl: "/audio/canciones/11.mp3",
  },
  {
    id: "12",
    emojis: "🚪🎶🕯️🫔🎉🏠",
    title: "Ven a Mi Casa Esta Navidad",
    artist: "Luis Aguilé",
    aliases: ["ven a mi casa esta navidad", "ven a mi casa"],
    audioUrl: "/audio/canciones/12.mp3",
  },
] as const;

export function cloneSongsManifest(): GuessSongItem[] {
  return SONGS_MANIFEST.map((song) => ({
    ...song,
    aliases: [...song.aliases],
  }));
}

export function getSongById(songId: string | null | undefined): GuessSongItem | null {
  if (!songId) return null;
  return SONGS_MANIFEST.find((s) => s.id === songId) ?? null;
}

/**
 * Normalizes a song guess:
 * - removes diacritics / accents (á -> a, ñ -> n)
 * - lowercases
 * - strips punctuation and symbols
 * - collapses multiple spaces
 */
export function normalizeSongText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isMatchingSongAnswer(
  rawGuess: string,
  song: GuessSongItem
): boolean {
  const normalizedGuess = normalizeSongText(rawGuess);
  if (normalizedGuess.length < 3) return false;

  const candidates = [song.title, ...song.aliases]
    .map(normalizeSongText)
    .filter((c) => c.length >= 3);

  for (const candidate of candidates) {
    if (normalizedGuess === candidate) return true;
    // Allow minor conversational framing (e.g. "es mi burrito sabanero")
    if (
      normalizedGuess.length >= candidate.length &&
      normalizedGuess.includes(candidate)
    ) {
      return true;
    }
  }

  return false;
}
