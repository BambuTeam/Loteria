import type {
  ActiveModule,
  GuessSongItem,
  PartyModulesState,
  TeamNumber,
  TeamScoresMap,
  TriviaQuestion,
} from "@/types/game";

export const TEAM_NUMBERS: readonly TeamNumber[] = [1, 2, 3, 4, 5] as const;

export interface TeamVisualTheme {
  number: TeamNumber;
  label: string;
  shortLabel: string;
  hex: string;
  solidBg: string;
  solidHoverBg: string;
  softBg: string;
  border: string;
  ring: string;
  text: string;
}

export const TEAM_THEMES: Record<TeamNumber, TeamVisualTheme> = {
  1: {
    number: 1,
    label: "Equipo 1",
    shortLabel: "Eq. #1",
    hex: "#1D4ED8",
    solidBg: "bg-[#1D4ED8]",
    solidHoverBg: "hover:bg-[#1E40AF]",
    softBg: "bg-blue-50",
    border: "border-blue-300",
    ring: "ring-[#1D4ED8]/25",
    text: "text-[#1D4ED8]",
  },
  2: {
    number: 2,
    label: "Equipo 2",
    shortLabel: "Eq. #2",
    hex: "#C8102E",
    solidBg: "bg-[#C8102E]",
    solidHoverBg: "hover:bg-[#A50D26]",
    softBg: "bg-red-50",
    border: "border-red-300",
    ring: "ring-[#C8102E]/25",
    text: "text-[#C8102E]",
  },
  3: {
    number: 3,
    label: "Equipo 3",
    shortLabel: "Eq. #3",
    hex: "#059669",
    solidBg: "bg-emerald-600",
    solidHoverBg: "hover:bg-emerald-700",
    softBg: "bg-emerald-50",
    border: "border-emerald-300",
    ring: "ring-emerald-500/25",
    text: "text-emerald-700",
  },
  4: {
    number: 4,
    label: "Equipo 4",
    shortLabel: "Eq. #4",
    hex: "#D97706",
    solidBg: "bg-amber-500",
    solidHoverBg: "hover:bg-amber-600",
    softBg: "bg-amber-50",
    border: "border-amber-300",
    ring: "ring-amber-500/25",
    text: "text-amber-700",
  },
  5: {
    number: 5,
    label: "Equipo 5",
    shortLabel: "Eq. #5",
    hex: "#7C3AED",
    solidBg: "bg-violet-600",
    solidHoverBg: "hover:bg-violet-700",
    softBg: "bg-violet-50",
    border: "border-violet-300",
    ring: "ring-violet-500/25",
    text: "text-violet-700",
  },
};

export function createEmptyTeamScores(): TeamScoresMap {
  return { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
}

export function normalizeActiveModule(raw?: string | null): ActiveModule {
  if (
    raw === "LOTERIA" ||
    raw === "TRIVIA" ||
    raw === "GUESS_SONG" ||
    raw === "RAFFLE"
  ) {
    return raw;
  }
  return "LOTERIA";
}

export const DEFAULT_GUESS_SONGS: GuessSongItem[] = [
  {
    id: "song-1",
    emojis: "🎄💔🚫👩‍❤️‍👨🌙",
    title: "Last Christmas",
    artist: "Wham!",
  },
  {
    id: "song-2",
    emojis: "🐟🐟🌊🏊‍♂️👶",
    title: "Los Peces en el Río",
    artist: "Villancico Tradicional",
  },
  {
    id: "song-3",
    emojis: "🎁❤️🙋‍♀️🎄💋",
    title: "All I Want for Christmas Is You",
    artist: "Mariah Carey",
  },
  {
    id: "song-4",
    emojis: "🎅🏻🏙️🎁🔔🚶",
    title: "Santa Claus Llegó a la Ciudad",
    artist: "Luis Miguel",
  },
  {
    id: "song-5",
    emojis: "🔔🎸🎶💃🎄",
    title: "Jingle Bell Rock",
    artist: "Bobby Helms",
  },
  {
    id: "song-6",
    emojis: "☃️❄️🌨️❤️🎶",
    title: "Let It Snow! Let It Snow! Let It Snow!",
    artist: "Dean Martin / Frank Sinatra",
  },
  {
    id: "song-7",
    emojis: "🐴🏜️🌟👑👶",
    title: "Mi Burrito Sabanero",
    artist: "Hugo Blanco / Juanes",
  },
  {
    id: "song-8",
    emojis: "🎸🥳🥂🎆🇪🇸",
    title: "Feliz Navidad",
    artist: "José Feliciano",
  },
  {
    id: "song-9",
    emojis: "❄️🌲🎁🎤🇲🇽",
    title: "Blanca Navidad",
    artist: "Luis Miguel",
  },
  {
    id: "song-10",
    emojis: "🎺🥁💃🏻🎉🇵🇷",
    title: "El Año Viejo",
    artist: "Tony Camargo",
  },
  {
    id: "song-11",
    emojis: "🔔⛪🎶✨👶",
    title: "Campana sobre Campana",
    artist: "Villancico Tradicional",
  },
  {
    id: "song-12",
    emojis: "🥂🍾🕛🍇🎊",
    title: "Un Año Más",
    artist: "Mecano",
  },
];

export const DEFAULT_TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    id: "trv-1",
    category: "Identidad Corporativa",
    question:
      "¿Cuántos años de trayectoria celebra el sello conmemorativo oficial de Grupo Tritech?",
    options: [
      "Más de 25 años",
      "Más de 35 años",
      "Más de 50 años",
      "Más de 70 años",
    ],
    correctIndex: 2,
  },
  {
    id: "trv-2",
    category: "Seguridad Industrial",
    question:
      "¿Cuál es el equipo de protección indispensable para proteger la cabeza en planta y campo?",
    options: [
      "Chaleco reflejante",
      "Casco de seguridad",
      "Guantes térmicos",
      "Botiquín portátil",
    ],
    correctIndex: 1,
  },
  {
    id: "trv-3",
    category: "Lubricación & Operaciones",
    question:
      "¿Cuál es la función principal de un lubricante industrial de alto rendimiento en un engranaje?",
    options: [
      "Aumentar la fricción entre metales",
      "Reducir fricción, desgaste y temperatura",
      "Aumentar el peso del equipo",
      "Pintar las piezas metálicas",
    ],
    correctIndex: 1,
  },
  {
    id: "trv-4",
    category: "Cultura de Equipo",
    question:
      "¿Qué área se encarga de velar por la Seguridad y Salud Ocupacional en la operación diaria?",
    options: ["SYSO", "Ventas", "IT", "Logística"],
    correctIndex: 0,
  },
  {
    id: "trv-5",
    category: "Industria & Laboratorio",
    question:
      "¿Qué instrumento de laboratorio permite analizar muestras con precisión milimétrica?",
    options: [
      "Montacargas",
      "Microscopio",
      "Cubeta industrial",
      "Cadena de transmisión",
    ],
    correctIndex: 1,
  },
  {
    id: "trv-6",
    category: "Convivio Navideño",
    question:
      "En la tradición navideña guatemalteca y centroamericana, ¿a qué hora exacta se celebra el abrazo de Nochebuena?",
    options: ["9:00 PM", "10:30 PM", "12:00 Medianoche", "6:00 AM"],
    correctIndex: 2,
  },
  {
    id: "trv-7",
    category: "Logística & Campo",
    question:
      "¿Qué equipo pesado facilita el traslado y estiba segura de barriles y tarimas en bodega?",
    options: [
      "Termómetro digital",
      "Montacargas",
      "Pasaporte",
      "Cojinete axial",
    ],
    correctIndex: 1,
  },
  {
    id: "trv-8",
    category: "Convivio Navideño",
    question:
      "¿Qué clásico platillo navideño envuelto en hoja es infaltable en el convivio de diciembre?",
    options: ["Tamal navideño", "Ceviche frío", "Lasagna verde", "Sopa fría"],
    correctIndex: 0,
  },
  {
    id: "trv-9",
    category: "Excelencia Operativa",
    question:
      "¿Qué permite el análisis predictivo de lubricantes en la industria pesada?",
    options: [
      "Detectar desgaste a tiempo y evitar paros no programados",
      "Apagar la maquinaria antes de cada turno",
      "Reemplazar completamente la energía eléctrica",
      "Eliminar la necesidad de mantenimiento",
    ],
    correctIndex: 0,
  },
  {
    id: "trv-10",
    category: "Espíritu Tritech",
    question:
      "¿Cuál es la clave que mantiene en movimiento a todas las áreas de Grupo Tritech durante todo el año?",
    options: [
      "Trabajar de forma aislada",
      "Trabajo en equipo, innovación y compromiso",
      "Dejar todo para el último día",
      "Evitar los nuevos retos",
    ],
    correctIndex: 1,
  },
];

export function createDefaultPartyModules(): PartyModulesState {
  return {
    trivia: {
      status: "IDLE",
      currentQuestionIndex: 0,
      questionStartedAt: null,
      durationSec: 20,
      questions: DEFAULT_TRIVIA_QUESTIONS.map((q) => ({
        ...q,
        options: [...q.options] as [string, string, string, string],
      })),
      answersByQuestion: {},
      scores: {},
    },
    guessSong: {
      status: "WAITING",
      currentSongIndex: 0,
      openedAt: null,
      songs: DEFAULT_GUESS_SONGS.map((s) => ({ ...s })),
      buzzQueue: [],
      dismissedTeams: [],
      winnerTeam: null,
      teamsAssigned: false,
      teamScores: createEmptyTeamScores(),
    },
    raffle: {
      status: "IDLE",
      prizeName: "Premio Especial Convivio Navideño",
      excludePreviousWinners: true,
      spinId: null,
      spinStartedAt: null,
      candidates: [],
      selectedWinner: null,
      previousWinnerIds: [],
    },
  };
}

export function normalizePartyModules(
  raw?: Partial<PartyModulesState> | null
): PartyModulesState {
  const defaults = createDefaultPartyModules();
  if (!raw) return defaults;

  const rawGuessSong = raw.guessSong;
  const rawTeamScores = rawGuessSong?.teamScores;
  const normalizedTeamScores: TeamScoresMap = {
    "1": Number(rawTeamScores?.["1"] ?? 0),
    "2": Number(rawTeamScores?.["2"] ?? 0),
    "3": Number(rawTeamScores?.["3"] ?? 0),
    "4": Number(rawTeamScores?.["4"] ?? 0),
    "5": Number(rawTeamScores?.["5"] ?? 0),
  };

  return {
    trivia: {
      ...defaults.trivia,
      ...(raw.trivia ?? {}),
      questions:
        raw.trivia?.questions && raw.trivia.questions.length > 0
          ? raw.trivia.questions
          : defaults.trivia.questions,
      answersByQuestion: raw.trivia?.answersByQuestion ?? {},
      scores: raw.trivia?.scores ?? {},
    },
    guessSong: {
      ...defaults.guessSong,
      ...(rawGuessSong ?? {}),
      songs:
        rawGuessSong?.songs && rawGuessSong.songs.length > 0
          ? rawGuessSong.songs
          : defaults.guessSong.songs,
      buzzQueue: rawGuessSong?.buzzQueue ?? [],
      dismissedTeams: rawGuessSong?.dismissedTeams ?? [],
      winnerTeam: rawGuessSong?.winnerTeam ?? null,
      teamsAssigned: Boolean(rawGuessSong?.teamsAssigned),
      teamScores: normalizedTeamScores,
    },
    raffle: {
      ...defaults.raffle,
      ...(raw.raffle ?? {}),
      candidates: raw.raffle?.candidates ?? [],
      previousWinnerIds: raw.raffle?.previousWinnerIds ?? [],
      selectedWinner: raw.raffle?.selectedWinner ?? null,
    },
  };
}

export const MODULE_ORDER: readonly ActiveModule[] = [
  "LOTERIA",
  "TRIVIA",
  "GUESS_SONG",
  "RAFFLE",
] as const;

export const MODULE_META: Record<
  ActiveModule,
  { label: string; shortLabel: string; description: string }
> = {
  LOTERIA: {
    label: "Lotería 3×3",
    shortLabel: "Lotería",
    description: "Tómbola tradicional con cartones únicos 3×3",
  },
  TRIVIA: {
    label: "Trivia en Vivo",
    shortLabel: "Trivia",
    description: "Preguntas cronometradas con podio Top 5",
  },
  GUESS_SONG: {
    label: "Adivina la Canción",
    shortLabel: "Adivina la Canción",
    description: "Competencia grupal por equipos 1 al 5 con emojis navideños",
  },
  RAFFLE: {
    label: "Rifa / Ruleta",
    shortLabel: "Rifa",
    description: "Sorteo animado entre los participantes conectados",
  },
};
