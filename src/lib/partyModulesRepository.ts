import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { fisherYatesShuffle } from "@/lib/cartonGenerator";
import { TABLE_NAME } from "@/lib/dynamodb";
import {
  EVENT_WINNERS_PK,
  gamePk,
  getDynamoDocClient,
  getGameState,
  getMemPartition,
  getMemTable,
  listHistoricalWinners,
  sanitizeGameId,
} from "@/lib/dynamoRepository";
import {
  RAFFLE_GIFT_NUMBERS,
  TEAM_NUMBERS,
  clampRaffleGiftNumber,
  createEmptyTeamScores,
  formatRaffleGiftLabel,
  normalizeActiveModule,
  normalizePartyModules,
} from "@/lib/partyDefaults";
import { isMatchingSongAnswer } from "@/lib/songsManifest";
import {
  DEFAULT_TRIVIA_TIME_LIMIT_SEC,
  TRIVIA_BANK_VERSION,
  cloneDefaultTriviaQuestions,
  sanitizeTimeLimitSec,
  sanitizeTriviaQuestionInput,
} from "@/lib/triviaQuestions";
import { generateId } from "@/lib/utils";
import type {
  ActiveModule,
  GameMetadataItem,
  GameStateResponse,
  GuessSongBuzzEntry,
  GuessSongItem,
  HistoricalWinnerItem,
  PartyModulesState,
  PlayerItem,
  RaffleParticipant,
  SongAuditAction,
  SongAuditEvent,
  SongPodiumEntry,
  TeamNumber,
  TeamScoresMap,
  TriviaPlayerAnswer,
  TriviaQuestion,
  WinnerPlace,
} from "@/types/game";

const VALID_MODULES = new Set<ActiveModule>([
  "LOTERIA",
  "TRIVIA",
  "GUESS_SONG",
  "RAFFLE",
]);

async function loadMetadataAndPlayers(gameId: string): Promise<{
  cleanId: string;
  pk: string;
  meta: GameMetadataItem;
  players: PlayerItem[];
}> {
  const cleanId = sanitizeGameId(gameId);
  if (!cleanId) throw new Error("El ID de partida (gameId) es obligatorio.");

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  let meta: GameMetadataItem | null = null;
  const players: PlayerItem[] = [];

  if (doc) {
    // Targeted parallel Get(METADATA) + Query(PLAYER#) skips 400+ LINE#/SIG#/DEVICE# items
    const [metaRes, playersRes] = await Promise.all([
      doc.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: "METADATA" },
        })
      ),
      (async () => {
        const list: PlayerItem[] = [];
        let lastKey: Record<string, unknown> | undefined;
        do {
          const res = await doc.send(
            new QueryCommand({
              TableName: TABLE_NAME,
              KeyConditionExpression:
                "PK = :pk AND begins_with(SK, :playerPrefix)",
              ExpressionAttributeValues: {
                ":pk": pk,
                ":playerPrefix": "PLAYER#",
              },
              ExclusiveStartKey: lastKey,
            })
          );
          for (const item of res.Items ?? []) {
            list.push(item as PlayerItem);
          }
          lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
        } while (lastKey);
        return list;
      })(),
    ]);
    meta = (metaRes.Item as GameMetadataItem) ?? null;
    players.push(...playersRes);
  } else {
    const partition = getMemTable().get(pk);
    if (partition) {
      for (const [sk, item] of partition.entries()) {
        if (sk === "METADATA") meta = item as GameMetadataItem;
        else if (sk.startsWith("PLAYER#")) players.push(item as PlayerItem);
      }
    }
  }

  if (!meta) throw new Error("La partida no existe.");
  return { cleanId, pk, meta, players };
}

async function loadMetadataAndPlayer(
  gameId: string,
  playerId: string
): Promise<{
  cleanId: string;
  pk: string;
  meta: GameMetadataItem;
  player: PlayerItem;
}> {
  const cleanId = sanitizeGameId(gameId);
  const cleanPlayerId = playerId.trim();
  if (!cleanId || !cleanPlayerId) {
    throw new Error("gameId y playerId son obligatorios.");
  }

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const playerSk = `PLAYER#${cleanPlayerId}`;

  let meta: GameMetadataItem | null = null;
  let player: PlayerItem | null = null;

  if (doc) {
    const [metaRes, playerRes] = await Promise.all([
      doc.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: "METADATA" },
        })
      ),
      doc.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: playerSk },
        })
      ),
    ]);
    meta = (metaRes.Item as GameMetadataItem) ?? null;
    player = (playerRes.Item as PlayerItem) ?? null;
  } else {
    const partition = getMemTable().get(pk);
    meta = (partition?.get("METADATA") as GameMetadataItem) ?? null;
    player = (partition?.get(playerSk) as PlayerItem) ?? null;
  }

  if (!meta) throw new Error("La partida no existe.");
  if (!player) throw new Error("Jugador no encontrado en la partida.");
  return { cleanId, pk, meta, player };
}

async function persistMetadataModules(params: {
  pk: string;
  meta: GameMetadataItem;
  activeModule?: ActiveModule;
  modules: PartyModulesState;
  expectedUpdatedAt?: number;
}): Promise<void> {
  const doc = getDynamoDocClient();
  const now = Date.now();
  const nextActiveModule =
    params.activeModule ?? normalizeActiveModule(params.meta.activeModule);

  if (doc) {
    const useOptimisticLock = typeof params.expectedUpdatedAt === "number";
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: params.pk, SK: "METADATA" },
        UpdateExpression:
          "SET activeModule = :mod, modules = :modules, updatedAt = :now",
        ConditionExpression: useOptimisticLock
          ? "attribute_exists(PK) AND updatedAt = :expectedUpdatedAt"
          : "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":mod": nextActiveModule,
          ":modules": params.modules,
          ":now": now,
          ...(useOptimisticLock
            ? { ":expectedUpdatedAt": params.expectedUpdatedAt }
            : {}),
        },
      })
    );
  } else {
    const partition = getMemPartition(params.pk);
    const current = partition.get("METADATA") as GameMetadataItem | undefined;
    if (
      typeof params.expectedUpdatedAt === "number" &&
      current &&
      current.updatedAt !== params.expectedUpdatedAt
    ) {
      const err = new Error("ConditionalCheckFailedException");
      err.name = "ConditionalCheckFailedException";
      throw err;
    }
    partition.set("METADATA", {
      ...params.meta,
      activeModule: nextActiveModule,
      modules: params.modules,
      updatedAt: now,
    });
  }
}

function formatAuditTimeHHMMSS(timestampMs: number): string {
  try {
    return new Intl.DateTimeFormat("es-GT", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "America/Guatemala",
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toISOString().slice(11, 19);
  }
}

function appendSongAuditEvent(
  currentLog: SongAuditEvent[],
  params: {
    now: number;
    songNumber: number;
    songTitle: string;
    action: SongAuditAction;
    playerName?: string;
    teamNumber?: TeamNumber;
    pointsDelta: number;
    note?: string;
  }
): SongAuditEvent[] {
  const entry: SongAuditEvent = {
    id: generateId("aud"),
    timestamp: formatAuditTimeHHMMSS(params.now),
    timestampMs: params.now,
    songNumber: params.songNumber,
    songTitle: params.songTitle,
    action: params.action,
    ...(params.playerName ? { playerName: params.playerName } : {}),
    ...(params.teamNumber ? { teamNumber: params.teamNumber } : {}),
    pointsDelta: params.pointsDelta,
    ...(params.note ? { note: params.note } : {}),
  };
  return [...currentLog, entry].slice(-100);
}

async function autoAssignUnassignedPlayers(
  pk: string,
  players: PlayerItem[]
): Promise<boolean> {
  const unassigned = players.filter(
    (p) => !p.teamNumber || p.teamNumber < 1 || p.teamNumber > 5
  );
  if (unassigned.length === 0) return false;

  const counts: Record<TeamNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const p of players) {
    if (p.teamNumber && p.teamNumber >= 1 && p.teamNumber <= 5) {
      counts[p.teamNumber] += 1;
    }
  }

  const assignments: Array<{ player: PlayerItem; teamNumber: TeamNumber }> = [];
  for (const player of unassigned) {
    let bestTeam: TeamNumber = 1;
    let minCount = counts[1];
    for (const t of TEAM_NUMBERS) {
      if (counts[t] < minCount) {
        minCount = counts[t];
        bestTeam = t;
      }
    }
    counts[bestTeam] += 1;
    assignments.push({ player, teamNumber: bestTeam });
  }

  const doc = getDynamoDocClient();
  const now = Date.now();
  if (doc) {
    for (let i = 0; i < assignments.length; i += 25) {
      const batch = assignments.slice(i, i + 25);
      await Promise.all(
        batch.map(({ player, teamNumber }) =>
          doc.send(
            new UpdateCommand({
              TableName: TABLE_NAME,
              Key: { PK: pk, SK: player.SK },
              UpdateExpression: "SET teamNumber = :tn, updatedAt = :now",
              ExpressionAttributeValues: {
                ":tn": teamNumber,
                ":now": now,
              },
            })
          )
        )
      );
    }
  } else {
    const partition = getMemPartition(pk);
    for (const { player, teamNumber } of assignments) {
      partition.set(player.SK, {
        ...player,
        teamNumber,
        updatedAt: now,
      });
    }
  }
  return true;
}

export async function setActiveModule(
  gameId: string,
  activeModule: ActiveModule
): Promise<GameStateResponse> {
  if (!VALID_MODULES.has(activeModule)) {
    throw new Error(`Módulo inválido: ${String(activeModule)}`);
  }
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(gameId);
  const modules = normalizePartyModules(meta.modules);
  if (activeModule === "GUESS_SONG") {
    const assignedAny = await autoAssignUnassignedPlayers(pk, players);
    if (assignedAny || players.some((p) => Boolean(p.teamNumber))) {
      modules.guessSong = {
        ...modules.guessSong,
        teamsAssigned: true,
      };
    }
  }
  if (activeModule !== "GUESS_SONG" && modules.guessSong.audioCueSongId) {
    modules.guessSong = {
      ...modules.guessSong,
      audioStartedAt: null,
      audioPlayNonce: null,
      audioCueSongId: null,
      audioCueAtMs: null,
      audioStoppedAtMs: Date.now(),
    };
  }
  await persistMetadataModules({ pk, meta, activeModule, modules });
  return getGameState(cleanId, { includeAdminFields: true });
}

// ============================================================================
// TRIVIA — Admin & Player
// ============================================================================

export type TriviaAdminSubAction =
  | "SELECT_QUESTION"
  | "START_QUESTION"
  | "SET_TRIVIA_DEFAULT_SECONDS"
  | "UNLOCK_TRIVIA_QUESTION"
  | "REVEAL_ANSWER"
  | "SHOW_LEADERBOARD"
  | "SHOW_TRIVIA_PODIUM"
  | "HIDE_TRIVIA_PODIUM"
  | "NEXT_QUESTION"
  | "ADD_QUESTION"
  | "UPDATE_QUESTION"
  | "DELETE_QUESTION"
  | "REORDER_QUESTIONS"
  | "SAVE_QUESTIONS"
  | "RESTORE_DEFAULT_QUESTIONS"
  | "RESET_TRIVIA";

export interface TriviaQuestionPayload {
  id?: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  timeLimitSec?: number | null;
  category?: string;
  isBonus?: boolean;
}

export async function runTriviaAdminAction(params: {
  gameId: string;
  subAction: TriviaAdminSubAction;
  questionIndex?: number;
  durationSec?: number;
  triviaDefaultSeconds?: number;
  question?: TriviaQuestionPayload;
  questionId?: string;
  fromIndex?: number;
  toIndex?: number;
  orderedIds?: string[];
  questions?: TriviaQuestionPayload[];
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta } = await loadMetadataAndPlayers(params.gameId);
  const modules = normalizePartyModules(meta.modules);
  const trivia = {
    ...modules.trivia,
    playedQuestionIds: [...(modules.trivia.playedQuestionIds ?? [])],
  };
  const now = Date.now();

  switch (params.subAction) {
    case "SELECT_QUESTION": {
      if (trivia.questions.length === 0) {
        throw new Error("No hay preguntas configuradas en Trivia.");
      }
      const idx =
        typeof params.questionIndex === "number"
          ? Math.max(
              0,
              Math.min(trivia.questions.length - 1, Math.floor(params.questionIndex))
            )
          : trivia.currentQuestionIndex;
      const targetQ = trivia.questions[idx];
      trivia.currentQuestionIndex = idx;
      trivia.status = "IDLE";
      trivia.questionStartedAt = null;
      trivia.questionOpenedAt = null;
      trivia.triviaPodiumRevealed = false;
      trivia.durationSec = sanitizeTimeLimitSec(
        targetQ?.timeLimitSec ??
          trivia.triviaDefaultSeconds ??
          DEFAULT_TRIVIA_TIME_LIMIT_SEC
      );
      break;
    }

    case "SET_TRIVIA_DEFAULT_SECONDS": {
      const prevDefault = sanitizeTimeLimitSec(
        trivia.triviaDefaultSeconds,
        DEFAULT_TRIVIA_TIME_LIMIT_SEC
      );
      const nextDefault = sanitizeTimeLimitSec(
        params.triviaDefaultSeconds ?? params.durationSec,
        prevDefault
      );
      trivia.triviaDefaultSeconds = nextDefault;
      // Preserve explicit custom per-question overrides while migrating questions
      // that merely stored the previous default so they inherit the new global timer.
      trivia.questions = trivia.questions.map((q) => {
        if (q.timeLimitSec === prevDefault) {
          const { timeLimitSec: _inherited, ...rest } = q;
          void _inherited;
          return rest;
        }
        return q;
      });
      if (trivia.status === "IDLE") {
        const activeQ = trivia.questions[trivia.currentQuestionIndex];
        trivia.durationSec = sanitizeTimeLimitSec(
          activeQ?.timeLimitSec ?? nextDefault,
          nextDefault
        );
      }
      break;
    }

    case "UNLOCK_TRIVIA_QUESTION": {
      const targetId = (
        params.questionId ??
        trivia.questions[trivia.currentQuestionIndex]?.id ??
        ""
      ).trim();
      if (!targetId) {
        throw new Error("questionId es obligatorio para desbloquear la pregunta.");
      }
      trivia.playedQuestionIds = trivia.playedQuestionIds.filter(
        (id) => id !== targetId
      );
      const activeQ = trivia.questions[trivia.currentQuestionIndex];
      if (activeQ && activeQ.id === targetId && trivia.status === "REVEAL") {
        trivia.status = "IDLE";
        trivia.questionStartedAt = null;
        trivia.questionOpenedAt = null;
      }
      break;
    }

    case "START_QUESTION": {
      const idx =
        typeof params.questionIndex === "number"
          ? Math.max(
              0,
              Math.min(trivia.questions.length - 1, Math.floor(params.questionIndex))
            )
          : trivia.currentQuestionIndex;
      const targetQ = trivia.questions[idx];
      if (!targetQ) throw new Error("No hay preguntas configuradas en Trivia.");

      if (trivia.playedQuestionIds.includes(targetQ.id)) {
        throw new Error(
          "Esta pregunta ya fue proyectada. Usa 'Desbloquear' si necesitas proyectarla nuevamente."
        );
      }

      const nextAnswers = { ...trivia.answersByQuestion };
      // Initialize empty map so atomic per-player nested writes always find the parent path
      nextAnswers[targetQ.id] = {};

      trivia.currentQuestionIndex = idx;
      trivia.status = "QUESTION";
      trivia.questionStartedAt = now;
      trivia.questionOpenedAt = now;
      trivia.triviaPodiumRevealed = false;
      trivia.playedQuestionIds = [...trivia.playedQuestionIds, targetQ.id];
      const fallbackDefault = sanitizeTimeLimitSec(
        trivia.triviaDefaultSeconds,
        DEFAULT_TRIVIA_TIME_LIMIT_SEC
      );
      if (
        typeof params.durationSec === "number" &&
        params.durationSec >= 5 &&
        params.durationSec <= 120
      ) {
        trivia.durationSec = Math.floor(params.durationSec);
      } else {
        trivia.durationSec = sanitizeTimeLimitSec(
          targetQ.timeLimitSec ?? fallbackDefault,
          fallbackDefault
        );
      }
      trivia.answersByQuestion = nextAnswers;
      break;
    }

    case "REVEAL_ANSWER": {
      trivia.status = "REVEAL";
      trivia.triviaPodiumRevealed = false;
      break;
    }

    case "SHOW_LEADERBOARD": {
      trivia.status = "LEADERBOARD";
      trivia.triviaPodiumRevealed = false;
      break;
    }

    case "SHOW_TRIVIA_PODIUM": {
      trivia.status = "LEADERBOARD";
      trivia.triviaPodiumRevealed = true;
      trivia.triviaPodiumRevealedAtMs = now;
      break;
    }

    case "HIDE_TRIVIA_PODIUM": {
      trivia.triviaPodiumRevealed = false;
      trivia.status = "IDLE";
      break;
    }

    case "NEXT_QUESTION": {
      const playedSet = new Set(trivia.playedQuestionIds);
      const total = trivia.questions.length;
      let nextIdx = -1;

      // Prefer the next unplayed question after currentQuestionIndex
      for (let i = trivia.currentQuestionIndex + 1; i < total; i++) {
        if (!playedSet.has(trivia.questions[i].id)) {
          nextIdx = i;
          break;
        }
      }
      // If none after, wrap around to find any earlier skipped unplayed question
      if (nextIdx === -1) {
        for (let i = 0; i < trivia.currentQuestionIndex; i++) {
          if (!playedSet.has(trivia.questions[i].id)) {
            nextIdx = i;
            break;
          }
        }
      }

      if (nextIdx >= 0) {
        const nextQ = trivia.questions[nextIdx];
        trivia.currentQuestionIndex = nextIdx;
        trivia.status = "IDLE";
        trivia.questionStartedAt = null;
        trivia.questionOpenedAt = null;
        trivia.triviaPodiumRevealed = false;
        trivia.durationSec = sanitizeTimeLimitSec(
          nextQ?.timeLimitSec ??
            trivia.triviaDefaultSeconds ??
            DEFAULT_TRIVIA_TIME_LIMIT_SEC
        );
      }
      break;
    }

    case "ADD_QUESTION": {
      const q = params.question;
      if (!q) {
        throw new Error("La pregunta y las 4 opciones son obligatorias.");
      }
      const created = sanitizeTriviaQuestionInput({
        id: generateId("trv"),
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        timeLimitSec: q.timeLimitSec,
        category: q.category,
        isBonus: q.isBonus,
      });
      trivia.questions = [...trivia.questions, created];
      trivia.questionsCustomized = true;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "UPDATE_QUESTION": {
      const q = params.question;
      const targetId = (params.questionId ?? q?.id ?? "").trim();
      if (!targetId || !q) {
        throw new Error("questionId y los datos de la pregunta son obligatorios.");
      }
      const existingIdx = trivia.questions.findIndex((item) => item.id === targetId);
      if (existingIdx < 0) {
        throw new Error("La pregunta que intentas editar no existe.");
      }
      const updated = sanitizeTriviaQuestionInput({
        id: targetId,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        timeLimitSec: q.timeLimitSec,
        category: q.category,
        isBonus: q.isBonus,
      });
      const nextQuestions = [...trivia.questions];
      nextQuestions[existingIdx] = updated;
      trivia.questions = nextQuestions;
      if (existingIdx === trivia.currentQuestionIndex && trivia.status === "IDLE") {
        trivia.durationSec = sanitizeTimeLimitSec(
          updated.timeLimitSec ??
            trivia.triviaDefaultSeconds ??
            DEFAULT_TRIVIA_TIME_LIMIT_SEC
        );
      }
      trivia.questionsCustomized = true;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "DELETE_QUESTION": {
      if (!params.questionId) {
        throw new Error("questionId es obligatorio.");
      }
      if (trivia.questions.length <= 1) {
        throw new Error("Debe quedar al menos una pregunta en el banco.");
      }
      const currentActiveId = trivia.questions[trivia.currentQuestionIndex]?.id;
      const nextQuestions = trivia.questions.filter(
        (q) => q.id !== params.questionId
      );
      if (nextQuestions.length === trivia.questions.length) {
        throw new Error("Pregunta no encontrada en el banco.");
      }

      const nextAnswers = { ...trivia.answersByQuestion };
      delete nextAnswers[params.questionId];
      trivia.answersByQuestion = nextAnswers;
      trivia.playedQuestionIds = trivia.playedQuestionIds.filter(
        (id) => id !== params.questionId
      );
      trivia.questions = nextQuestions;

      const preservedIdx = currentActiveId
        ? nextQuestions.findIndex((q) => q.id === currentActiveId)
        : -1;
      if (preservedIdx >= 0) {
        trivia.currentQuestionIndex = preservedIdx;
      } else {
        trivia.currentQuestionIndex = Math.max(
          0,
          Math.min(trivia.currentQuestionIndex, nextQuestions.length - 1)
        );
        if (trivia.status === "QUESTION" || trivia.status === "REVEAL") {
          trivia.status = "IDLE";
          trivia.questionStartedAt = null;
        }
      }
      trivia.questionsCustomized = true;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "REORDER_QUESTIONS": {
      const currentActiveId = trivia.questions[trivia.currentQuestionIndex]?.id;
      let reordered: TriviaQuestion[] = [...trivia.questions];

      if (
        Array.isArray(params.orderedIds) &&
        params.orderedIds.length > 0
      ) {
        const byId = new Map(reordered.map((q) => [q.id, q]));
        const seen = new Set<string>();
        const next: TriviaQuestion[] = [];
        for (const id of params.orderedIds) {
          const item = byId.get(id);
          if (item && !seen.has(id)) {
            next.push(item);
            seen.add(id);
          }
        }
        for (const item of reordered) {
          if (!seen.has(item.id)) next.push(item);
        }
        reordered = next;
      } else if (
        typeof params.fromIndex === "number" &&
        typeof params.toIndex === "number"
      ) {
        const from = Math.floor(params.fromIndex);
        const to = Math.floor(params.toIndex);
        if (
          from < 0 ||
          from >= reordered.length ||
          to < 0 ||
          to >= reordered.length
        ) {
          throw new Error("Índices de reordenamiento fuera de rango.");
        }
        if (from !== to) {
          const [moved] = reordered.splice(from, 1);
          reordered.splice(to, 0, moved);
        }
      } else {
        throw new Error(
          "Se requiere fromIndex/toIndex u orderedIds para reordenar preguntas."
        );
      }

      trivia.questions = reordered;
      if (currentActiveId) {
        const newIdx = reordered.findIndex((q) => q.id === currentActiveId);
        if (newIdx >= 0) trivia.currentQuestionIndex = newIdx;
      }
      trivia.questionsCustomized = true;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "SAVE_QUESTIONS": {
      if (!Array.isArray(params.questions) || params.questions.length === 0) {
        throw new Error("Debes enviar al menos una pregunta válida.");
      }
      if (params.questions.length > 50) {
        throw new Error("El máximo permitido son 50 preguntas por banco.");
      }
      const sanitized = params.questions.map((item) =>
        sanitizeTriviaQuestionInput({
          id: item.id?.trim() || generateId("trv"),
          question: item.question,
          options: item.options,
          correctIndex: item.correctIndex,
          timeLimitSec: item.timeLimitSec,
          category: item.category,
          isBonus: item.isBonus,
        })
      );
      trivia.questions = sanitized;
      trivia.currentQuestionIndex = Math.max(
        0,
        Math.min(trivia.currentQuestionIndex, sanitized.length - 1)
      );
      trivia.questionsCustomized = true;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "RESTORE_DEFAULT_QUESTIONS": {
      trivia.questions = cloneDefaultTriviaQuestions();
      trivia.currentQuestionIndex = 0;
      trivia.status = "IDLE";
      trivia.questionStartedAt = null;
      trivia.questionOpenedAt = null;
      trivia.durationSec = sanitizeTimeLimitSec(
        trivia.triviaDefaultSeconds,
        DEFAULT_TRIVIA_TIME_LIMIT_SEC
      );
      trivia.playedQuestionIds = [];
      trivia.triviaPodiumRevealed = false;
      trivia.triviaPodiumRevealedAtMs = null;
      trivia.answersByQuestion = {};
      trivia.questionsCustomized = false;
      trivia.bankVersion = TRIVIA_BANK_VERSION;
      break;
    }

    case "RESET_TRIVIA": {
      const globalDefault = sanitizeTimeLimitSec(
        trivia.triviaDefaultSeconds,
        DEFAULT_TRIVIA_TIME_LIMIT_SEC
      );
      trivia.status = "IDLE";
      trivia.currentQuestionIndex = 0;
      trivia.questionStartedAt = null;
      trivia.questionOpenedAt = null;
      trivia.durationSec = sanitizeTimeLimitSec(
        trivia.questions[0]?.timeLimitSec ?? globalDefault,
        globalDefault
      );
      trivia.playedQuestionIds = [];
      trivia.triviaPodiumRevealed = false;
      trivia.triviaPodiumRevealedAtMs = null;
      trivia.answersByQuestion = {};
      trivia.scores = {};
      break;
    }
  }

  modules.trivia = trivia;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId, { includeAdminFields: true });
}

export async function submitTriviaAnswer(params: {
  gameId: string;
  playerId: string;
  optionIndex: number;
}): Promise<{ answer: TriviaPlayerAnswer; state: GameStateResponse }> {
  const { cleanId, pk, meta, player } = await loadMetadataAndPlayer(
    params.gameId,
    params.playerId
  );
  const modules = normalizePartyModules(meta.modules);
  const trivia = { ...modules.trivia };

  if (normalizeActiveModule(meta.activeModule) !== "TRIVIA") {
    throw new Error("El módulo de Trivia no está activo en este momento.");
  }
  if (trivia.status !== "QUESTION") {
    throw new Error("El tiempo para responder esta pregunta ya cerró.");
  }

  const question = trivia.questions[trivia.currentQuestionIndex];
  if (!question) throw new Error("Pregunta no disponible.");

  const optIdx = Math.floor(Number(params.optionIndex));
  if (!Number.isFinite(optIdx) || optIdx < 0 || optIdx > 3) {
    throw new Error("Opción seleccionada inválida.");
  }

  const existingQuestionAnswers = {
    ...(trivia.answersByQuestion[question.id] ?? {}),
  };
  if (existingQuestionAnswers[player.playerId]) {
    return {
      answer: existingQuestionAnswers[player.playerId],
      state: await getGameState(cleanId),
    };
  }

  const now = Date.now();
  const openedAt = trivia.questionOpenedAt ?? trivia.questionStartedAt ?? now;
  const timeLimitSec = sanitizeTimeLimitSec(
    trivia.durationSec || question.timeLimitSec || DEFAULT_TRIVIA_TIME_LIMIT_SEC
  );
  const durationMs = Math.max(5000, timeLimitSec * 1000);
  const responseTimeMs = Math.max(50, now - openedAt);

  // Small 2.5s grace window for mobile network latency
  if (responseTimeMs > durationMs + 2500) {
    throw new Error("Se agotó el tiempo para esta pregunta.");
  }

  const isCorrect = optIdx === question.correctIndex;
  const speedBonus = isCorrect
    ? Math.round(1000 * Math.max(0, 1 - responseTimeMs / durationMs))
    : 0;
  const baseWithSpeed = isCorrect ? 1000 + speedBonus : 0;
  const pointsAwarded = isCorrect
    ? question.isBonus
      ? baseWithSpeed * 2
      : baseWithSpeed
    : 0;

  const answer: TriviaPlayerAnswer = {
    playerId: player.playerId,
    playerName: player.playerName,
    department: player.department,
    optionIndex: optIdx,
    answeredAt: now,
    responseTimeMs,
    isCorrect,
    pointsAwarded,
  };

  existingQuestionAnswers[player.playerId] = answer;
  trivia.answersByQuestion = {
    ...trivia.answersByQuestion,
    [question.id]: existingQuestionAnswers,
  };

  const prevScore = trivia.scores[player.playerId] ?? {
    playerId: player.playerId,
    playerName: player.playerName,
    department: player.department,
    points: 0,
    correctCount: 0,
    totalCorrectTimeMs: 0,
  };
  const nextScoreEntry = {
    ...prevScore,
    playerName: player.playerName,
    department: player.department,
    points: prevScore.points + pointsAwarded,
    correctCount: prevScore.correctCount + (isCorrect ? 1 : 0),
    totalCorrectTimeMs:
      (prevScore.totalCorrectTimeMs ?? 0) + (isCorrect ? responseTimeMs : 0),
  };

  const doc = getDynamoDocClient();
  if (doc) {
    // Atomic per-player nested map update: 50+ concurrent players never clobber each other
    const executeAtomicPlayerWrite = () =>
      doc.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: "METADATA" },
          UpdateExpression:
            "SET modules.trivia.answersByQuestion.#qId.#pid = :ans, modules.trivia.scores.#pid = :scoreEntry, updatedAt = :now",
          ConditionExpression:
            "attribute_exists(PK) AND modules.trivia.#st = :questionStatus AND attribute_not_exists(modules.trivia.answersByQuestion.#qId.#pid)",
          ExpressionAttributeNames: {
            "#qId": question.id,
            "#pid": player.playerId,
            "#st": "status",
          },
          ExpressionAttributeValues: {
            ":ans": answer,
            ":scoreEntry": nextScoreEntry,
            ":now": now,
            ":questionStatus": "QUESTION",
          },
        })
      );

    try {
      await executeAtomicPlayerWrite();
    } catch (err) {
      const errName = (err as { name?: string })?.name;
      if (errName === "ValidationException") {
        // Parent map `answersByQuestion[qId]` missing on legacy metadata -> initialize atomically & retry
        await doc.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { PK: pk, SK: "METADATA" },
            UpdateExpression:
              "SET modules.trivia.answersByQuestion.#qId = if_not_exists(modules.trivia.answersByQuestion.#qId, :emptyMap)",
            ConditionExpression: "attribute_exists(PK)",
            ExpressionAttributeNames: { "#qId": question.id },
            ExpressionAttributeValues: { ":emptyMap": {} },
          })
        );
        try {
          await executeAtomicPlayerWrite();
        } catch (retryErr) {
          if (
            (retryErr as { name?: string })?.name ===
            "ConditionalCheckFailedException"
          ) {
            const freshState = await getGameState(cleanId);
            const savedAns =
              freshState.metadata?.modules.trivia.answersByQuestion[question.id]?.[
                player.playerId
              ];
            if (savedAns) return { answer: savedAns, state: freshState };
            throw new Error("El tiempo para responder esta pregunta ya cerró.");
          }
          throw retryErr;
        }
      } else if (errName === "ConditionalCheckFailedException") {
        const freshState = await getGameState(cleanId);
        const savedAns =
          freshState.metadata?.modules.trivia.answersByQuestion[question.id]?.[
            player.playerId
          ];
        if (savedAns) return { answer: savedAns, state: freshState };
        throw new Error("El tiempo para responder esta pregunta ya cerró.");
      } else {
        throw err;
      }
    }
  } else {
    // In-memory dev fallback: patch ONLY this player's answer & score on current metadata
    const partition = getMemPartition(pk);
    const currentMeta =
      (partition.get("METADATA") as GameMetadataItem | undefined) ?? meta;
    const currentModules = normalizePartyModules(currentMeta.modules);
    const currentQAnswers = {
      ...(currentModules.trivia.answersByQuestion[question.id] ?? {}),
    };
    if (currentQAnswers[player.playerId]) {
      return {
        answer: currentQAnswers[player.playerId],
        state: await getGameState(cleanId),
      };
    }
    currentQAnswers[player.playerId] = answer;
    currentModules.trivia = {
      ...currentModules.trivia,
      answersByQuestion: {
        ...currentModules.trivia.answersByQuestion,
        [question.id]: currentQAnswers,
      },
      scores: {
        ...currentModules.trivia.scores,
        [player.playerId]: nextScoreEntry,
      },
    };
    partition.set("METADATA", {
      ...currentMeta,
      modules: currentModules,
      updatedAt: now,
    });
  }

  return { answer, state: await getGameState(cleanId) };
}

// ============================================================================
// GUESS_SONG ("Adivina la Canción") — Team Assignment, Admin & Player Buzz Queue
// ============================================================================

/**
 * ASSIGN_TEAMS (Admin):
 * Group game rule: includes ALL connected players without exception (regardless of
 * `prizeEligible`), shuffles randomly, and assigns them evenly into teams 1..5
 * (`1, 2, 3, 4, 5, 1, 2...`), persisting `teamNumber` on each `PLAYER#${playerId}`.
 * Any team member who answers correctly in GUESS_SONG earns +100 pts normally for
 * their team and can win the group game alongside their teammates.
 */
export async function assignTeamsToPlayers(
  gameId: string
): Promise<GameStateResponse> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(gameId);
  const doc = getDynamoDocClient();
  const now = Date.now();

  const shuffled = fisherYatesShuffle(players);

  if (doc) {
    // Update in parallel batches of 25 to avoid throttling on large rooms
    for (let i = 0; i < shuffled.length; i += 25) {
      const batch = shuffled.slice(i, i + 25);
      await Promise.all(
        batch.map((player, offset) => {
          const teamNumber = (((i + offset) % 5) + 1) as TeamNumber;
          return doc.send(
            new UpdateCommand({
              TableName: TABLE_NAME,
              Key: { PK: pk, SK: player.SK },
              UpdateExpression: "SET teamNumber = :tn, updatedAt = :now",
              ExpressionAttributeValues: {
                ":tn": teamNumber,
                ":now": now,
              },
            })
          );
        })
      );
    }
  } else {
    const partition = getMemPartition(pk);
    shuffled.forEach((player, idx) => {
      const teamNumber = ((idx % 5) + 1) as TeamNumber;
      partition.set(player.SK, {
        ...player,
        teamNumber,
        updatedAt: now,
      });
    });
  }

  const modules = normalizePartyModules(meta.modules);
  modules.guessSong = {
    ...modules.guessSong,
    teamsAssigned: true,
    buzzedBy: null,
    buzzQueue: [],
    blockedTeamsForCurrentSong: [],
    dismissedTeams: [],
    winnerTeam: null,
  };

  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId, { includeAdminFields: true });
}

/**
 * REASSIGN_PLAYER_TEAM (Admin):
 * Moves a specific connected player to another team (1..5) in DynamoDB.
 */
export async function reassignPlayerTeam(params: {
  gameId: string;
  playerId: string;
  teamNumber: TeamNumber;
}): Promise<GameStateResponse> {
  const tn = Math.floor(Number(params.teamNumber)) as TeamNumber;
  if (!Number.isFinite(tn) || tn < 1 || tn > 5) {
    throw new Error("El número de equipo debe estar entre 1 y 5.");
  }
  const { cleanId, pk, player } = await loadMetadataAndPlayer(
    params.gameId,
    params.playerId
  );
  const doc = getDynamoDocClient();
  const now = Date.now();

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: player.SK },
        UpdateExpression: "SET teamNumber = :tn, updatedAt = :now",
        ExpressionAttributeValues: {
          ":tn": tn,
          ":now": now,
        },
      })
    );
  } else {
    getMemPartition(pk).set(player.SK, {
      ...player,
      teamNumber: tn,
      updatedAt: now,
    });
  }

  return getGameState(cleanId, { includeAdminFields: true });
}

export type GuessSongAdminSubAction =
  | "SELECT_SONG"
  | "NEXT_SONG"
  | "OPEN_BUZZ"
  | "REVEAL_SONG"
  | "REVEAL_AND_AWARD"
  | "MARK_CORRECT"
  | "REJECT_BUZZ_AND_REOPEN"
  | "PASS_TURN"
  | "TOGGLE_SAME_TEAM_RETRY"
  | "SHOW_SONG_PODIUM"
  | "HIDE_SONG_PODIUM"
  | "PLAY_AUDIO_CUE"
  | "STOP_AUDIO_CUE"
  | "ADJUST_TEAM_SCORE"
  | "RESET_SCORES";

function computeGuessSongTeamRanking(
  teamScores: TeamScoresMap,
  auditLog: SongAuditEvent[],
  players: PlayerItem[]
): SongPodiumEntry[] {
  const roundsWonByTeam: Record<TeamNumber, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  for (const ev of auditLog) {
    if (
      ev.action === "REVEALED" &&
      ev.pointsDelta > 0 &&
      ev.teamNumber &&
      ev.teamNumber >= 1 &&
      ev.teamNumber <= 5
    ) {
      roundsWonByTeam[ev.teamNumber] += 1;
    }
  }

  const membersByTeam: Record<TeamNumber, SongPodiumEntry["members"]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
  };
  for (const p of players) {
    if (p.teamNumber && p.teamNumber >= 1 && p.teamNumber <= 5) {
      membersByTeam[p.teamNumber].push({
        playerId: p.playerId,
        name: p.playerName,
        playerName: p.playerName,
        department: p.department || "",
      });
    }
  }
  for (const t of TEAM_NUMBERS) {
    membersByTeam[t].sort((a, b) =>
      a.playerName.localeCompare(b.playerName, "es", { sensitivity: "base" })
    );
  }

  const ranked = TEAM_NUMBERS.map((teamNumber) => ({
    teamNumber,
    score:
      Number(
        teamScores[String(teamNumber) as "1" | "2" | "3" | "4" | "5"] ?? 0
      ) || 0,
    roundsWon: roundsWonByTeam[teamNumber],
    members: membersByTeam[teamNumber],
  })).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.roundsWon !== a.roundsWon) return b.roundsWon - a.roundsWon;
    return a.teamNumber - b.teamNumber;
  });

  return ranked.map((entry, idx) => ({
    ...entry,
    place: (idx + 1) as 1 | 2 | 3 | 4 | 5,
  }));
}

export async function runGuessSongAdminAction(params: {
  gameId: string;
  subAction: GuessSongAdminSubAction;
  songIndex?: number;
  teamNumber?: TeamNumber;
  delta?: number;
  allowSameTeamRetry?: boolean;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(
    params.gameId
  );
  const modules = normalizePartyModules(meta.modules);
  const guessSong = {
    ...modules.guessSong,
    teamScores: { ...modules.guessSong.teamScores },
    blockedTeamsForCurrentSong: [
      ...(modules.guessSong.blockedTeamsForCurrentSong ?? []),
    ],
    dismissedTeams: [...(modules.guessSong.dismissedTeams ?? [])],
    songAuditLog: [...(modules.guessSong.songAuditLog ?? [])],
  };
  const now = Date.now();

  const currentSongMeta = () => {
    const s = guessSong.songs[guessSong.currentSongIndex];
    return {
      songNumber: guessSong.currentSongIndex + 1,
      songTitle: s?.title ?? `Canción #${guessSong.currentSongIndex + 1}`,
    };
  };

  switch (params.subAction) {
    case "SELECT_SONG":
    case "NEXT_SONG": {
      const totalSongs = guessSong.songs.length;
      const idx =
        params.subAction === "NEXT_SONG"
          ? Math.min(totalSongs - 1, guessSong.currentSongIndex + 1)
          : typeof params.songIndex === "number"
            ? Math.max(0, Math.min(totalSongs - 1, Math.floor(params.songIndex)))
            : guessSong.currentSongIndex;
      guessSong.currentSongIndex = idx;
      guessSong.status = "WAITING";
      guessSong.openedAt = null;
      guessSong.revealedSongId = null;
      guessSong.revealedAtMs = null;
      guessSong.audioStartedAt = null;
      guessSong.audioPlayNonce = null;
      guessSong.audioCueSongId = null;
      guessSong.audioCueAtMs = null;
      guessSong.audioStoppedAtMs = now;
      guessSong.lastWrittenGuess = null;
      guessSong.buzzedBy = null;
      guessSong.buzzQueue = [];
      guessSong.blockedTeamsForCurrentSong = [];
      guessSong.dismissedTeams = [];
      guessSong.winnerTeam = null;
      guessSong.songPodiumRevealed = false;
      break;
    }

    case "OPEN_BUZZ": {
      const assignedAny = await autoAssignUnassignedPlayers(pk, players);
      if (assignedAny || players.some((p) => Boolean(p.teamNumber))) {
        guessSong.teamsAssigned = true;
      }
      const totalSongs = guessSong.songs.length;
      if (typeof params.songIndex === "number") {
        guessSong.currentSongIndex = Math.max(
          0,
          Math.min(totalSongs - 1, Math.floor(params.songIndex))
        );
      }
      guessSong.status = "OPEN";
      guessSong.openedAt = now;
      guessSong.revealedSongId = null;
      guessSong.revealedAtMs = null;
      guessSong.audioStartedAt = null;
      guessSong.audioPlayNonce = null;
      guessSong.audioCueSongId = null;
      guessSong.audioCueAtMs = null;
      guessSong.audioStoppedAtMs = now;
      guessSong.lastWrittenGuess = null;
      guessSong.buzzedBy = null;
      guessSong.buzzQueue = [];
      guessSong.blockedTeamsForCurrentSong = [];
      guessSong.dismissedTeams = [];
      guessSong.winnerTeam = null;
      guessSong.songPodiumRevealed = false;
      const metaInfo = currentSongMeta();
      guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
        now,
        ...metaInfo,
        action: "OPENED",
        pointsDelta: 0,
      });
      break;
    }

    case "REVEAL_SONG": {
      const currentSong = guessSong.songs[guessSong.currentSongIndex];
      guessSong.status = "REVEALED";
      if (currentSong) {
        guessSong.revealedSongId = currentSong.id;
        guessSong.revealedAtMs = now;
        guessSong.audioStartedAt = now;
        guessSong.audioPlayNonce = generateId("play");
        guessSong.audioCueSongId = currentSong.id;
        guessSong.audioCueAtMs = now;
      }
      const metaInfo = currentSongMeta();
      guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
        now,
        ...metaInfo,
        action: "REVEALED",
        pointsDelta: 0,
        note: "Revelada sin ganador",
      });
      break;
    }

    case "REVEAL_AND_AWARD":
    case "MARK_CORRECT": {
      const head = guessSong.buzzedBy ?? guessSong.buzzQueue[0];
      const winningTeam = params.teamNumber ?? head?.teamNumber;
      if (!winningTeam || winningTeam < 1 || winningTeam > 5) {
        throw new Error(
          "Selecciona un equipo ganador (1 al 5) para asignar los puntos."
        );
      }
      const key = String(winningTeam) as "1" | "2" | "3" | "4" | "5";
      const bonus =
        typeof params.delta === "number" ? Math.trunc(params.delta) : 100;
      guessSong.teamScores[key] = (guessSong.teamScores[key] ?? 0) + bonus;
      guessSong.winnerTeam = winningTeam;
      guessSong.status = "REVEALED";
      const currentSong = guessSong.songs[guessSong.currentSongIndex];
      if (currentSong) {
        guessSong.revealedSongId = currentSong.id;
        guessSong.revealedAtMs = now;
        guessSong.audioStartedAt = now;
        guessSong.audioPlayNonce = generateId("play");
        guessSong.audioCueSongId = currentSong.id;
        guessSong.audioCueAtMs = now;
      }
      const metaInfo = currentSongMeta();
      guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
        now,
        ...metaInfo,
        action: "REVEALED",
        playerName:
          head && head.teamNumber === winningTeam ? head.playerName : undefined,
        teamNumber: winningTeam,
        pointsDelta: bonus,
      });
      break;
    }

    case "REJECT_BUZZ_AND_REOPEN":
    case "PASS_TURN": {
      const rejected = guessSong.buzzedBy ?? guessSong.buzzQueue[0] ?? null;
      const blockedSet = new Set<TeamNumber>(
        guessSong.blockedTeamsForCurrentSong
      );
      if (rejected?.teamNumber && !guessSong.allowSameTeamRetry) {
        blockedSet.add(rejected.teamNumber);
      }
      const nextBlocked = Array.from(blockedSet);
      guessSong.blockedTeamsForCurrentSong = nextBlocked;
      guessSong.dismissedTeams = nextBlocked;
      guessSong.buzzedBy = null;
      guessSong.buzzQueue = [];
      guessSong.lastWrittenGuess = null;
      guessSong.status = "OPEN";

      if (rejected) {
        const metaInfo = currentSongMeta();
        guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
          now,
          ...metaInfo,
          action: "REJECTED",
          playerName: rejected.playerName,
          teamNumber: rejected.teamNumber,
          pointsDelta: 0,
        });
      }
      break;
    }

    case "TOGGLE_SAME_TEAM_RETRY": {
      const nextRetry =
        typeof params.allowSameTeamRetry === "boolean"
          ? params.allowSameTeamRetry
          : !guessSong.allowSameTeamRetry;
      guessSong.allowSameTeamRetry = nextRetry;
      if (nextRetry) {
        guessSong.blockedTeamsForCurrentSong = [];
        guessSong.dismissedTeams = [];
      }
      break;
    }

    case "SHOW_SONG_PODIUM": {
      const ranking = computeGuessSongTeamRanking(
        guessSong.teamScores,
        guessSong.songAuditLog,
        players
      );
      guessSong.songPodium = ranking;
      guessSong.songPodiumRevealed = true;
      guessSong.songPodiumRevealedAtMs = now;
      guessSong.audioStartedAt = null;
      guessSong.audioPlayNonce = null;
      guessSong.audioCueSongId = null;
      guessSong.audioCueAtMs = null;
      guessSong.audioStoppedAtMs = now;

      // Save Top 3 group podium summary in EVENT#TRITECH_LOTERIA (Admin "Ganadores" tab)
      const top3 = ranking.slice(0, 3);
      const doc = getDynamoDocClient();
      const placeLabels: Record<1 | 2 | 3, string> = {
        1: "1er Lugar",
        2: "2do Lugar",
        3: "3er Lugar",
      };

      for (const entry of top3) {
        const place = entry.place as WinnerPlace;
        const memberNames =
          entry.members.length > 0
            ? entry.members.map((m) => m.playerName).join(", ")
            : "Sin integrantes asignados";
        const sk = `WINNER#GUESS_SONG#${cleanId}#P${place}`;
        const historicalRecord: HistoricalWinnerItem = {
          PK: EVENT_WINNERS_PK,
          SK: sk,
          entityType: "HISTORICAL_WINNER",
          playerId: `team-${entry.teamNumber}`,
          playerName: `Equipo #${entry.teamNumber} (${entry.score} pts)`,
          department: memberNames.slice(0, 220),
          gameId: cleanId,
          roundNumber: Number(meta.roundNumber ?? 1),
          winMode: meta.winMode ?? "FULL_CARD",
          cartonNumber: entry.teamNumber,
          place,
          wonAt: new Date(now - (place - 1)).toISOString(),
          prizeDelivered: false,
          sourceModule: "GUESS_SONG",
          prizeLabel: `Adivina la Canción · ${placeLabels[place]}`,
        };

        if (doc) {
          await doc.send(
            new PutCommand({
              TableName: TABLE_NAME,
              Item: historicalRecord,
            })
          );
        } else {
          getMemPartition(EVENT_WINNERS_PK).set(sk, historicalRecord);
        }
      }
      break;
    }

    case "HIDE_SONG_PODIUM": {
      guessSong.songPodiumRevealed = false;
      break;
    }

    case "PLAY_AUDIO_CUE": {
      const totalSongs = guessSong.songs.length;
      const idx =
        typeof params.songIndex === "number"
          ? Math.max(0, Math.min(totalSongs - 1, Math.floor(params.songIndex)))
          : guessSong.currentSongIndex;
      const targetSong = guessSong.songs[idx];
      if (!targetSong) throw new Error("Canción no encontrada.");
      guessSong.audioStartedAt = now;
      guessSong.audioPlayNonce = generateId("play");
      guessSong.audioCueSongId = targetSong.id;
      guessSong.audioCueAtMs = now;
      break;
    }

    case "STOP_AUDIO_CUE": {
      guessSong.audioStartedAt = null;
      guessSong.audioPlayNonce = null;
      guessSong.audioCueSongId = null;
      guessSong.audioCueAtMs = null;
      guessSong.audioStoppedAtMs = now;
      break;
    }

    case "ADJUST_TEAM_SCORE": {
      const tn = params.teamNumber;
      if (!tn || tn < 1 || tn > 5 || typeof params.delta !== "number") {
        throw new Error("teamNumber (1-5) y delta son obligatorios.");
      }
      const deltaInt = Math.trunc(params.delta);
      const key = String(tn) as "1" | "2" | "3" | "4" | "5";
      const prevScore = guessSong.teamScores[key] ?? 0;
      const nextScore = Math.max(0, prevScore + deltaInt);
      const actualDelta = nextScore - prevScore;
      guessSong.teamScores[key] = nextScore;
      const metaInfo = currentSongMeta();
      guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
        now,
        ...metaInfo,
        action: "POINTS_ADJUSTED",
        teamNumber: tn,
        pointsDelta: actualDelta,
        note: "Ajuste manual del coordinador",
      });
      if (guessSong.songPodiumRevealed) {
        guessSong.songPodium = computeGuessSongTeamRanking(
          guessSong.teamScores,
          guessSong.songAuditLog,
          players
        );
      }
      break;
    }

    case "RESET_SCORES": {
      const metaInfo = currentSongMeta();
      guessSong.status = "WAITING";
      guessSong.currentSongIndex = 0;
      guessSong.openedAt = null;
      guessSong.revealedSongId = null;
      guessSong.revealedAtMs = null;
      guessSong.audioStartedAt = null;
      guessSong.audioPlayNonce = null;
      guessSong.audioCueSongId = null;
      guessSong.audioCueAtMs = null;
      guessSong.audioStoppedAtMs = now;
      guessSong.lastWrittenGuess = null;
      guessSong.buzzedBy = null;
      guessSong.buzzQueue = [];
      guessSong.blockedTeamsForCurrentSong = [];
      guessSong.dismissedTeams = [];
      guessSong.winnerTeam = null;
      guessSong.teamScores = createEmptyTeamScores();
      guessSong.songPodiumRevealed = false;
      guessSong.songPodium = [];
      guessSong.songPodiumRevealedAtMs = null;
      guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
        now,
        ...metaInfo,
        action: "RESET",
        pointsDelta: 0,
        note: "Reinicio de marcadores",
      });
      break;
    }
  }

  modules.guessSong = guessSong;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId, { includeAdminFields: true });
}

/**
 * POST /api/game/guess-song:
 * Validates a written song title submitted by the team currently holding the floor
 * (`buzzedBy.teamNumber === player.teamNumber`).
 * On match: awards +100 pts to the team, reveals the song, logs audit, and triggers synced playback.
 */
export async function submitWrittenSongGuess(params: {
  gameId: string;
  playerId: string;
  answer: string;
}): Promise<{
  matched: boolean;
  song?: GuessSongItem;
  state: GameStateResponse;
}> {
  const { cleanId, pk, meta, player } = await loadMetadataAndPlayer(
    params.gameId,
    params.playerId
  );

  const cleanAnswer = params.answer.trim().slice(0, 120);
  if (!cleanAnswer) {
    throw new Error("Escribe el nombre de la canción antes de enviar.");
  }

  const modules = normalizePartyModules(meta.modules);
  const guessSong = {
    ...modules.guessSong,
    teamScores: { ...modules.guessSong.teamScores },
    songAuditLog: [...(modules.guessSong.songAuditLog ?? [])],
  };

  if (normalizeActiveModule(meta.activeModule) !== "GUESS_SONG") {
    throw new Error("El juego Adivina la Canción no está activo.");
  }
  if (guessSong.status !== "BUZZED" && guessSong.status !== "OPEN") {
    throw new Error("Esta ronda ya no está recibiendo respuestas.");
  }

  const activeSpeaker = guessSong.buzzedBy ?? guessSong.buzzQueue[0];
  if (!activeSpeaker || !player.teamNumber) {
    throw new Error("Primero pide la palabra para responder.");
  }
  if (activeSpeaker.teamNumber !== player.teamNumber) {
    throw new Error(
      `En este momento tiene la palabra el Equipo #${activeSpeaker.teamNumber}.`
    );
  }

  const currentSong = guessSong.songs[guessSong.currentSongIndex];
  if (!currentSong) {
    throw new Error("No hay una canción activa seleccionada.");
  }

  const now = Date.now();
  const matched = isMatchingSongAnswer(cleanAnswer, currentSong);

  guessSong.lastWrittenGuess = {
    playerId: player.playerId,
    playerName: player.playerName,
    teamNumber: player.teamNumber,
    text: cleanAnswer,
    matched,
    atMs: now,
  };

  if (matched) {
    const key = String(player.teamNumber) as "1" | "2" | "3" | "4" | "5";
    guessSong.teamScores[key] = (guessSong.teamScores[key] ?? 0) + 100;
    guessSong.winnerTeam = player.teamNumber;
    guessSong.status = "REVEALED";
    guessSong.revealedSongId = currentSong.id;
    guessSong.revealedAtMs = now;
    guessSong.audioStartedAt = now;
    guessSong.audioPlayNonce = generateId("play");
    guessSong.audioCueSongId = currentSong.id;
    guessSong.audioCueAtMs = now;
    guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
      now,
      songNumber: guessSong.currentSongIndex + 1,
      songTitle: currentSong.title,
      action: "REVEALED",
      playerName: player.playerName,
      teamNumber: player.teamNumber,
      pointsDelta: 100,
      note: "Acierto escrito verificado",
    });
  }

  modules.guessSong = guessSong;
  await persistMetadataModules({ pk, meta, modules });
  return {
    matched,
    song: matched ? currentSong : undefined,
    state: await getGameState(cleanId),
  };
}

/**
 * POST /api/game/buzz-song:
 * Atomic anti-collision buzzer using DynamoDB ConditionExpression (`updatedAt = :expectedUpdatedAt`).
 * Only the first player to buzz while `status === "OPEN"` wins `buzzedBy` (`status = "BUZZED"`).
 * Simultaneous callers receive the authoritative winning state without overwriting the winner.
 */
export async function submitSongBuzz(params: {
  gameId: string;
  playerId: string;
}): Promise<{
  wonTurn: boolean;
  entry: GuessSongBuzzEntry | null;
  position: number;
  state: GameStateResponse;
}> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(
    params.gameId
  );
  const cleanPlayerId = params.playerId.trim();
  const player = players.find((p) => p.playerId === cleanPlayerId);
  if (!player) {
    throw new Error("Jugador no encontrado en la partida.");
  }

  const modules = normalizePartyModules(meta.modules);
  const guessSong = {
    ...modules.guessSong,
    buzzQueue: [...modules.guessSong.buzzQueue],
    blockedTeamsForCurrentSong: [
      ...(modules.guessSong.blockedTeamsForCurrentSong ?? []),
    ],
    dismissedTeams: [...modules.guessSong.dismissedTeams],
    songAuditLog: [...(modules.guessSong.songAuditLog ?? [])],
  };

  if (normalizeActiveModule(meta.activeModule) !== "GUESS_SONG") {
    throw new Error("El juego Adivina la Canción no está activo.");
  }

  // If another team already won the floor, return authoritative state cleanly without overwriting
  if (guessSong.status === "BUZZED" || guessSong.buzzedBy) {
    const winner = guessSong.buzzedBy ?? guessSong.buzzQueue[0] ?? null;
    const isSamePlayer = winner?.playerId === player.playerId;
    return {
      wonTurn: isSamePlayer,
      entry: winner,
      position: isSamePlayer ? 1 : 2,
      state: await getGameState(cleanId),
    };
  }

  if (guessSong.status !== "OPEN") {
    throw new Error(
      "El micrófono aún está cerrado. Espera la señal del organizador."
    );
  }

  // Latecomer auto-assignment: assign to smallest team (1..5) whenever teamNumber is missing/invalid
  let teamNumber = player.teamNumber;
  if (!teamNumber || teamNumber < 1 || teamNumber > 5) {
    const counts: Record<TeamNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const p of players) {
      if (p.teamNumber && p.teamNumber >= 1 && p.teamNumber <= 5) {
        counts[p.teamNumber] += 1;
      }
    }
    let bestTeam: TeamNumber = 1;
    let minCount = counts[1];
    for (const t of TEAM_NUMBERS) {
      if (counts[t] < minCount) {
        minCount = counts[t];
        bestTeam = t;
      }
    }
    teamNumber = bestTeam;
    guessSong.teamsAssigned = true;

    const doc = getDynamoDocClient();
    const nowAssign = Date.now();
    if (doc) {
      await doc.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: player.SK },
          UpdateExpression: "SET teamNumber = :tn, updatedAt = :now",
          ExpressionAttributeValues: {
            ":tn": teamNumber,
            ":now": nowAssign,
          },
        })
      );
    } else {
      getMemPartition(pk).set(player.SK, {
        ...player,
        teamNumber,
        updatedAt: nowAssign,
      });
    }
  }

  // Prevent teams blocked on this song from buzzing again (unless admin allowed same-team retry)
  if (
    !guessSong.allowSameTeamRetry &&
    guessSong.blockedTeamsForCurrentSong.includes(teamNumber)
  ) {
    throw new Error(
      `El Equipo #${teamNumber} ya intentó en esta canción. ¡Prepárense para la siguiente!`
    );
  }

  const now = Date.now();
  const newEntry: GuessSongBuzzEntry = {
    playerId: player.playerId,
    playerName: player.playerName,
    department: player.department,
    teamNumber,
    timestampMs: now,
    deltaMs: 0,
  };

  const currentSong = guessSong.songs[guessSong.currentSongIndex];
  guessSong.status = "BUZZED";
  guessSong.buzzedBy = newEntry;
  guessSong.buzzQueue = [newEntry];
  guessSong.songAuditLog = appendSongAuditEvent(guessSong.songAuditLog, {
    now,
    songNumber: guessSong.currentSongIndex + 1,
    songTitle:
      currentSong?.title ?? `Canción #${guessSong.currentSongIndex + 1}`,
    action: "BUZZED",
    playerName: player.playerName,
    teamNumber,
    pointsDelta: 0,
  });

  modules.guessSong = guessSong;

  try {
    await persistMetadataModules({
      pk,
      meta,
      modules,
      expectedUpdatedAt: meta.updatedAt,
    });
  } catch (err) {
    // Atomic collision: another player wrote first in the same millisecond
    if ((err as { name?: string })?.name === "ConditionalCheckFailedException") {
      const freshState = await getGameState(cleanId);
      const freshBuzzed = freshState.metadata?.modules.guessSong.buzzedBy ?? null;
      return {
        wonTurn: freshBuzzed?.playerId === player.playerId,
        entry: freshBuzzed,
        position: freshBuzzed?.playerId === player.playerId ? 1 : 2,
        state: freshState,
      };
    }
    throw err;
  }

  return {
    wonTurn: true,
    entry: newEntry,
    position: 1,
    state: await getGameState(cleanId),
  };
}

// ============================================================================
// RAFFLE — Admin (with automatic registration in EVENT#TRITECH_LOTERIA)
// ============================================================================

export type RaffleAdminSubAction =
  | "SELECT_GIFT"
  | "UPDATE_SETTINGS"
  | "SPIN_RAFFLE"
  | "REVEAL_RAFFLE_WINNER"
  | "RESET_RAFFLE"
  | "CLEAR_RAFFLE_GIFTS";

export async function runRaffleAdminAction(params: {
  gameId: string;
  subAction: RaffleAdminSubAction;
  giftNumber?: number;
  prizeName?: string;
  excludePreviousWinners?: boolean;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(
    params.gameId
  );
  const modules = normalizePartyModules(meta.modules);
  const raffle = {
    ...modules.raffle,
    raffleWinners: { ...modules.raffle.raffleWinners },
    previousWinnerIds: [...modules.raffle.previousWinnerIds],
  };
  const now = Date.now();

  switch (params.subAction) {
    case "SELECT_GIFT": {
      const giftNum = clampRaffleGiftNumber(params.giftNumber);
      raffle.currentRaffleGiftNumber = giftNum;
      raffle.prizeName =
        typeof params.prizeName === "string" && params.prizeName.trim()
          ? params.prizeName.trim().slice(0, 120)
          : formatRaffleGiftLabel(giftNum);
      raffle.status = "IDLE";
      raffle.spinId = null;
      raffle.spinStartedAt = null;
      raffle.selectedWinner = null;
      break;
    }

    case "UPDATE_SETTINGS": {
      if (typeof params.giftNumber === "number") {
        raffle.currentRaffleGiftNumber = clampRaffleGiftNumber(
          params.giftNumber
        );
      }
      if (typeof params.prizeName === "string") {
        raffle.prizeName =
          params.prizeName.trim().slice(0, 120) ||
          formatRaffleGiftLabel(raffle.currentRaffleGiftNumber);
      }
      if (typeof params.excludePreviousWinners === "boolean") {
        raffle.excludePreviousWinners = params.excludePreviousWinners;
      }
      break;
    }

    case "SPIN_RAFFLE": {
      const giftNum =
        typeof params.giftNumber === "number"
          ? clampRaffleGiftNumber(params.giftNumber)
          : clampRaffleGiftNumber(raffle.currentRaffleGiftNumber);
      const defaultGiftLabel = formatRaffleGiftLabel(giftNum);
      const prizeName =
        typeof params.prizeName === "string" && params.prizeName.trim()
          ? params.prizeName.trim().slice(0, 120)
          : defaultGiftLabel;
      const excludePrev =
        typeof params.excludePreviousWinners === "boolean"
          ? params.excludePreviousWinners
          : raffle.excludePreviousWinners;

      // Always exclude anyone who already won any gift (#1..#10) so no player wins twice
      const excludedIds = new Set<string>();
      for (const gw of Object.values(raffle.raffleWinners)) {
        if (gw?.playerId) excludedIds.add(gw.playerId);
      }
      for (const id of raffle.previousWinnerIds) excludedIds.add(id);

      if (excludePrev) {
        const historical = await listHistoricalWinners();
        for (const hw of historical) {
          if (hw.playerId) excludedIds.add(hw.playerId);
        }
      }

      const eligible: RaffleParticipant[] = players
        .filter((p) => !excludedIds.has(p.playerId))
        .map((p) => ({
          playerId: p.playerId,
          playerName: p.playerName,
          department: p.department,
          cartonNumber: p.cartonNumber,
        }));

      if (eligible.length === 0) {
        throw new Error(
          excludePrev
            ? "No quedan jugadores elegibles sin premio previo. Desactiva 'Excluir ganadores de Lotería' o revisa el listado."
            : "No quedan participantes disponibles sin regalo asignado."
        );
      }

      // Visually display connected candidates in the roulette, while selecting
      // the prize winner strictly from players with `prizeEligible !== false`.
      const playerById = new Map(players.map((p) => [p.playerId, p]));
      const prizeEligiblePool = eligible.filter(
        (c) => playerById.get(c.playerId)?.prizeEligible !== false
      );

      if (prizeEligiblePool.length === 0) {
        throw new Error(
          "No hay participantes disponibles para este sorteo."
        );
      }

      const winner =
        prizeEligiblePool[Math.floor(Math.random() * prizeEligiblePool.length)];

      raffle.currentRaffleGiftNumber = giftNum;
      raffle.prizeName = prizeName;
      raffle.excludePreviousWinners = excludePrev;
      raffle.status = "SPINNING";
      raffle.spinId = generateId("raf");
      raffle.spinStartedAt = now;
      raffle.candidates = eligible;
      raffle.selectedWinner = winner;
      break;
    }

    case "REVEAL_RAFFLE_WINNER": {
      if (!raffle.selectedWinner) {
        throw new Error("No hay un ganador seleccionado para revelar.");
      }
      if (raffle.status !== "WINNER") {
        const giftNum = clampRaffleGiftNumber(raffle.currentRaffleGiftNumber);
        const giftLabel = formatRaffleGiftLabel(giftNum);
        const customPrize =
          raffle.prizeName &&
          raffle.prizeName.trim().toUpperCase() !== giftLabel
            ? `${giftLabel} · ${raffle.prizeName.trim()}`
            : giftLabel;

        raffle.status = "WINNER";
        const winner = raffle.selectedWinner;

        raffle.raffleWinners[giftNum] = {
          giftNumber: giftNum,
          playerId: winner.playerId,
          playerName: winner.playerName,
          department: winner.department,
          wonAt: now,
        };

        if (!raffle.previousWinnerIds.includes(winner.playerId)) {
          raffle.previousWinnerIds = [
            ...raffle.previousWinnerIds,
            winner.playerId,
          ];
        }

        // Persist winner in EVENT#TRITECH_LOTERIA for official prize delivery tracking
        const historicalRecord: HistoricalWinnerItem = {
          PK: EVENT_WINNERS_PK,
          SK: `WINNER#${now}#${winner.playerId}`,
          entityType: "HISTORICAL_WINNER",
          playerId: winner.playerId,
          playerName: winner.playerName,
          department: winner.department,
          gameId: cleanId,
          roundNumber: Number(meta.roundNumber ?? 1),
          winMode: meta.winMode ?? "FULL_CARD",
          cartonNumber: winner.cartonNumber ?? 0,
          place: 1,
          wonAt: new Date(now).toISOString(),
          prizeDelivered: false,
          sourceModule: "RAFFLE",
          prizeLabel: customPrize,
        };

        const doc = getDynamoDocClient();
        if (doc) {
          await doc.send(
            new PutCommand({
              TableName: TABLE_NAME,
              Item: historicalRecord,
            })
          );
        } else {
          getMemPartition(EVENT_WINNERS_PK).set(
            historicalRecord.SK,
            historicalRecord
          );
        }
      }
      break;
    }

    case "RESET_RAFFLE": {
      raffle.status = "IDLE";
      raffle.spinId = null;
      raffle.spinStartedAt = null;
      raffle.selectedWinner = null;

      // Auto-advance to the next unassigned gift (#1..#10) for smooth live hosting
      const nextOpen =
        RAFFLE_GIFT_NUMBERS.find((n) => !raffle.raffleWinners[n]) ??
        clampRaffleGiftNumber(raffle.currentRaffleGiftNumber);
      raffle.currentRaffleGiftNumber = nextOpen;
      raffle.prizeName = formatRaffleGiftLabel(nextOpen);
      break;
    }

    case "CLEAR_RAFFLE_GIFTS": {
      raffle.status = "IDLE";
      raffle.currentRaffleGiftNumber = 1;
      raffle.prizeName = formatRaffleGiftLabel(1);
      raffle.raffleWinners = {};
      raffle.previousWinnerIds = [];
      raffle.spinId = null;
      raffle.spinStartedAt = null;
      raffle.selectedWinner = null;
      break;
    }
  }

  modules.raffle = raffle;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId, { includeAdminFields: true });
}
