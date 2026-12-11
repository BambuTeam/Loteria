import { cloneSongsManifest } from "@/lib/songsManifest";
import {
  DEFAULT_TRIVIA_QUESTIONS,
  DEFAULT_TRIVIA_TIME_LIMIT_SEC,
  TRIVIA_BANK_VERSION,
  cloneDefaultTriviaQuestions,
  isLegacyDefaultTriviaBank,
  sanitizeTimeLimitSec,
} from "@/lib/triviaQuestions";
import type {
  ActiveModule,
  PartyModulesState,
  TeamNumber,
  TeamScoresMap,
  TriviaQuestion,
} from "@/types/game";

export { DEFAULT_TRIVIA_QUESTIONS };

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

export const RAFFLE_GIFT_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function clampRaffleGiftNumber(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(10, n));
}

export function formatRaffleGiftLabel(giftNumber: number): string {
  return `REGALO #${clampRaffleGiftNumber(giftNumber)}`;
}

export function createDefaultPartyModules(): PartyModulesState {
  return {
    trivia: {
      status: "IDLE",
      currentQuestionIndex: 0,
      questionStartedAt: null,
      questionOpenedAt: null,
      triviaDefaultSeconds: DEFAULT_TRIVIA_TIME_LIMIT_SEC,
      durationSec: DEFAULT_TRIVIA_TIME_LIMIT_SEC,
      questions: cloneDefaultTriviaQuestions(),
      playedQuestionIds: [],
      triviaPodiumRevealed: false,
      triviaPodiumRevealedAtMs: null,
      bankVersion: TRIVIA_BANK_VERSION,
      questionsCustomized: false,
      answersByQuestion: {},
      scores: {},
    },
    guessSong: {
      status: "WAITING",
      currentSongIndex: 0,
      openedAt: null,
      revealedSongId: null,
      revealedAtMs: null,
      audioStartedAt: null,
      audioPlayNonce: null,
      audioCueSongId: null,
      audioCueAtMs: null,
      audioStoppedAtMs: null,
      lastWrittenGuess: null,
      songs: cloneSongsManifest(),
      buzzedBy: null,
      buzzQueue: [],
      blockedTeamsForCurrentSong: [],
      dismissedTeams: [],
      allowSameTeamRetry: false,
      winnerTeam: null,
      teamsAssigned: false,
      teamScores: createEmptyTeamScores(),
      songAuditLog: [],
      songPodiumRevealed: false,
      songPodium: [],
      songPodiumRevealedAtMs: null,
    },
    raffle: {
      status: "IDLE",
      prizeName: formatRaffleGiftLabel(1),
      currentRaffleGiftNumber: 1,
      raffleWinners: {},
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

  const rawTrivia = raw.trivia;
  const shouldUpgradeLegacyTrivia =
    !rawTrivia?.questionsCustomized &&
    (rawTrivia?.bankVersion ?? 1) < TRIVIA_BANK_VERSION &&
    isLegacyDefaultTriviaBank(rawTrivia?.questions);

  const normalizedTriviaDefaultSec = sanitizeTimeLimitSec(
    rawTrivia?.triviaDefaultSeconds,
    DEFAULT_TRIVIA_TIME_LIMIT_SEC
  );

  const normalizedTriviaQuestions: TriviaQuestion[] =
    rawTrivia?.questions &&
    rawTrivia.questions.length > 0 &&
    !shouldUpgradeLegacyTrivia
      ? rawTrivia.questions.map((q) => {
          const hasExplicitTime =
            typeof q.timeLimitSec === "number" && Number.isFinite(q.timeLimitSec);
          return {
            ...q,
            options: [
              String(q.options?.[0] ?? ""),
              String(q.options?.[1] ?? ""),
              String(q.options?.[2] ?? ""),
              String(q.options?.[3] ?? ""),
            ] as [string, string, string, string],
            correctIndex: Math.max(
              0,
              Math.min(3, Math.floor(Number(q.correctIndex) || 0))
            ),
            ...(hasExplicitTime
              ? { timeLimitSec: sanitizeTimeLimitSec(q.timeLimitSec) }
              : {}),
            ...(q.isBonus ? { isBonus: true } : {}),
          };
        })
      : defaults.trivia.questions;

  const clampedTriviaIndex = Math.max(
    0,
    Math.min(
      Math.max(0, normalizedTriviaQuestions.length - 1),
      Number(rawTrivia?.currentQuestionIndex ?? 0) || 0
    )
  );

  const normalizedTriviaScores = Object.fromEntries(
    Object.entries(rawTrivia?.scores ?? {}).map(([playerId, entry]) => [
      playerId,
      {
        ...entry,
        points: Number(entry.points) || 0,
        correctCount: Number(entry.correctCount) || 0,
        totalCorrectTimeMs: Math.max(0, Number(entry.totalCorrectTimeMs) || 0),
      },
    ])
  );

  const normalizedGiftNumber = clampRaffleGiftNumber(
    raw.raffle?.currentRaffleGiftNumber ?? 1
  );
  const rawRaffleWinners = raw.raffle?.raffleWinners ?? {};
  const normalizedRaffleWinners: PartyModulesState["raffle"]["raffleWinners"] = {};
  for (const [key, entry] of Object.entries(rawRaffleWinners)) {
    const num = clampRaffleGiftNumber(entry?.giftNumber ?? key);
    if (entry && entry.playerId && entry.playerName) {
      normalizedRaffleWinners[num] = {
        giftNumber: num,
        playerId: String(entry.playerId),
        playerName: String(entry.playerName),
        department: entry.department ? String(entry.department) : undefined,
        wonAt: Number(entry.wonAt) || 0,
      };
    }
  }

  return {
    trivia: {
      ...defaults.trivia,
      ...(rawTrivia ?? {}),
      triviaDefaultSeconds: normalizedTriviaDefaultSec,
      durationSec: sanitizeTimeLimitSec(
        rawTrivia?.durationSec,
        normalizedTriviaDefaultSec
      ),
      questionOpenedAt:
        rawTrivia?.questionOpenedAt ?? rawTrivia?.questionStartedAt ?? null,
      currentQuestionIndex: clampedTriviaIndex,
      questions: normalizedTriviaQuestions,
      playedQuestionIds: Array.isArray(rawTrivia?.playedQuestionIds)
        ? Array.from(new Set(rawTrivia.playedQuestionIds.map(String)))
        : [],
      triviaPodiumRevealed: Boolean(rawTrivia?.triviaPodiumRevealed),
      triviaPodiumRevealedAtMs: rawTrivia?.triviaPodiumRevealedAtMs ?? null,
      bankVersion: shouldUpgradeLegacyTrivia
        ? TRIVIA_BANK_VERSION
        : rawTrivia?.bankVersion ?? TRIVIA_BANK_VERSION,
      questionsCustomized: shouldUpgradeLegacyTrivia
        ? false
        : Boolean(rawTrivia?.questionsCustomized),
      answersByQuestion: rawTrivia?.answersByQuestion ?? {},
      scores: normalizedTriviaScores,
    },
    guessSong: {
      ...defaults.guessSong,
      ...(rawGuessSong ?? {}),
      // Always use the canonical 12-song Latin Christmas manifest with aliases & audioUrl
      songs: cloneSongsManifest(),
      currentSongIndex: Math.max(
        0,
        Math.min(
          defaults.guessSong.songs.length - 1,
          Number(rawGuessSong?.currentSongIndex ?? 0) || 0
        )
      ),
      revealedSongId: rawGuessSong?.revealedSongId ?? null,
      revealedAtMs: rawGuessSong?.revealedAtMs ?? null,
      audioStartedAt: rawGuessSong?.audioStartedAt ?? null,
      audioPlayNonce: rawGuessSong?.audioPlayNonce ?? null,
      audioCueSongId: rawGuessSong?.audioCueSongId ?? null,
      audioCueAtMs: rawGuessSong?.audioCueAtMs ?? null,
      audioStoppedAtMs: rawGuessSong?.audioStoppedAtMs ?? null,
      lastWrittenGuess: rawGuessSong?.lastWrittenGuess ?? null,
      buzzedBy: rawGuessSong?.buzzedBy ?? rawGuessSong?.buzzQueue?.[0] ?? null,
      buzzQueue: rawGuessSong?.buzzQueue ?? [],
      blockedTeamsForCurrentSong:
        rawGuessSong?.blockedTeamsForCurrentSong ??
        rawGuessSong?.dismissedTeams ??
        [],
      dismissedTeams:
        rawGuessSong?.dismissedTeams ??
        rawGuessSong?.blockedTeamsForCurrentSong ??
        [],
      allowSameTeamRetry: Boolean(rawGuessSong?.allowSameTeamRetry),
      winnerTeam: rawGuessSong?.winnerTeam ?? null,
      teamsAssigned: Boolean(rawGuessSong?.teamsAssigned),
      teamScores: normalizedTeamScores,
      songAuditLog: Array.isArray(rawGuessSong?.songAuditLog)
        ? rawGuessSong.songAuditLog.slice(-100)
        : [],
      songPodiumRevealed: Boolean(rawGuessSong?.songPodiumRevealed),
      songPodium: Array.isArray(rawGuessSong?.songPodium)
        ? rawGuessSong.songPodium
        : [],
      songPodiumRevealedAtMs: rawGuessSong?.songPodiumRevealedAtMs ?? null,
    },
    raffle: {
      ...defaults.raffle,
      ...(raw.raffle ?? {}),
      prizeName:
        raw.raffle?.prizeName &&
        raw.raffle.prizeName !== "Premio Especial Convivio Navideño"
          ? raw.raffle.prizeName
          : formatRaffleGiftLabel(normalizedGiftNumber),
      currentRaffleGiftNumber: normalizedGiftNumber,
      raffleWinners: normalizedRaffleWinners,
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
