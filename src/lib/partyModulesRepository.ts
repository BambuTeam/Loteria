import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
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
  createDefaultPartyModules,
  normalizePartyModules,
} from "@/lib/partyDefaults";
import { generateId } from "@/lib/utils";
import type {
  ActiveModule,
  BuzzerEntry,
  GameMetadataItem,
  GameStateResponse,
  HistoricalWinnerItem,
  PartyModulesState,
  PlayerItem,
  RaffleParticipant,
  TriviaPlayerAnswer,
  TriviaQuestion,
} from "@/types/game";

const VALID_MODULES = new Set<ActiveModule>([
  "LOTERIA",
  "TRIVIA",
  "BUZZER",
  "POLL",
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
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": pk },
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        const sk = String(item.SK ?? "");
        if (sk === "METADATA") meta = item as GameMetadataItem;
        else if (sk.startsWith("PLAYER#")) players.push(item as PlayerItem);
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);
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
}): Promise<void> {
  const doc = getDynamoDocClient();
  const now = Date.now();
  const nextActiveModule =
    params.activeModule ?? params.meta.activeModule ?? "LOTERIA";

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: params.pk, SK: "METADATA" },
        UpdateExpression:
          "SET activeModule = :mod, modules = :modules, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":mod": nextActiveModule,
          ":modules": params.modules,
          ":now": now,
        },
      })
    );
  } else {
    getMemPartition(params.pk).set("METADATA", {
      ...params.meta,
      activeModule: nextActiveModule,
      modules: params.modules,
      updatedAt: now,
    });
  }
}

export async function setActiveModule(
  gameId: string,
  activeModule: ActiveModule
): Promise<GameStateResponse> {
  if (!VALID_MODULES.has(activeModule)) {
    throw new Error(`Módulo inválido: ${String(activeModule)}`);
  }
  const { cleanId, pk, meta } = await loadMetadataAndPlayers(gameId);
  const modules = normalizePartyModules(meta.modules);
  await persistMetadataModules({ pk, meta, activeModule, modules });
  return getGameState(cleanId);
}

// ============================================================================
// TRIVIA — Admin & Player
// ============================================================================

export async function runTriviaAdminAction(params: {
  gameId: string;
  subAction:
    | "START_QUESTION"
    | "REVEAL_ANSWER"
    | "SHOW_LEADERBOARD"
    | "NEXT_QUESTION"
    | "ADD_QUESTION"
    | "DELETE_QUESTION"
    | "RESET_TRIVIA";
  questionIndex?: number;
  durationSec?: number;
  question?: {
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
    category?: string;
  };
  questionId?: string;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta } = await loadMetadataAndPlayers(params.gameId);
  const modules = normalizePartyModules(meta.modules);
  const trivia = { ...modules.trivia };
  const now = Date.now();

  switch (params.subAction) {
    case "START_QUESTION": {
      const idx =
        typeof params.questionIndex === "number"
          ? Math.max(0, Math.min(trivia.questions.length - 1, params.questionIndex))
          : trivia.currentQuestionIndex;
      const targetQ = trivia.questions[idx];
      if (!targetQ) throw new Error("No hay preguntas configuradas en Trivia.");

      const nextAnswers = { ...trivia.answersByQuestion };
      delete nextAnswers[targetQ.id];

      trivia.currentQuestionIndex = idx;
      trivia.status = "QUESTION";
      trivia.questionStartedAt = now;
      if (
        typeof params.durationSec === "number" &&
        params.durationSec >= 5 &&
        params.durationSec <= 90
      ) {
        trivia.durationSec = Math.floor(params.durationSec);
      }
      trivia.answersByQuestion = nextAnswers;
      break;
    }

    case "REVEAL_ANSWER": {
      trivia.status = "REVEAL";
      break;
    }

    case "SHOW_LEADERBOARD": {
      trivia.status = "LEADERBOARD";
      break;
    }

    case "NEXT_QUESTION": {
      const nextIdx =
        trivia.currentQuestionIndex + 1 < trivia.questions.length
          ? trivia.currentQuestionIndex + 1
          : 0;
      trivia.currentQuestionIndex = nextIdx;
      trivia.status = "IDLE";
      trivia.questionStartedAt = null;
      break;
    }

    case "ADD_QUESTION": {
      const q = params.question;
      if (
        !q ||
        !q.question.trim() ||
        !Array.isArray(q.options) ||
        q.options.length !== 4 ||
        q.options.some((opt) => !String(opt).trim())
      ) {
        throw new Error("La pregunta y las 4 opciones son obligatorias.");
      }
      const correctIndex = Math.max(0, Math.min(3, Math.floor(q.correctIndex)));
      const created: TriviaQuestion = {
        id: generateId("trv"),
        question: q.question.trim().slice(0, 220),
        options: q.options.map((o) => String(o).trim().slice(0, 120)) as [
          string,
          string,
          string,
          string,
        ],
        correctIndex,
        category: q.category?.trim().slice(0, 48) || "General",
      };
      trivia.questions = [...trivia.questions, created];
      break;
    }

    case "DELETE_QUESTION": {
      if (!params.questionId) {
        throw new Error("questionId es obligatorio.");
      }
      if (trivia.questions.length <= 1) {
        throw new Error("Debe quedar al menos una pregunta en el banco.");
      }
      trivia.questions = trivia.questions.filter(
        (q) => q.id !== params.questionId
      );
      if (trivia.currentQuestionIndex >= trivia.questions.length) {
        trivia.currentQuestionIndex = Math.max(0, trivia.questions.length - 1);
      }
      break;
    }

    case "RESET_TRIVIA": {
      trivia.status = "IDLE";
      trivia.currentQuestionIndex = 0;
      trivia.questionStartedAt = null;
      trivia.answersByQuestion = {};
      trivia.scores = {};
      break;
    }
  }

  modules.trivia = trivia;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId);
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

  if ((meta.activeModule ?? "LOTERIA") !== "TRIVIA") {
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
  const startedAt = trivia.questionStartedAt ?? now;
  const durationMs = Math.max(5000, (trivia.durationSec || 20) * 1000);
  const elapsedMs = Math.max(0, now - startedAt);

  // Small 2.5s grace window for mobile network latency
  if (elapsedMs > durationMs + 2500) {
    throw new Error("Se agotó el tiempo para esta pregunta.");
  }

  const isCorrect = optIdx === question.correctIndex;
  const speedRatio = Math.max(0, Math.min(1, 1 - elapsedMs / durationMs));
  const pointsAwarded = isCorrect ? 500 + Math.round(500 * speedRatio) : 0;

  const answer: TriviaPlayerAnswer = {
    playerId: player.playerId,
    playerName: player.playerName,
    department: player.department,
    optionIndex: optIdx,
    answeredAt: now,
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
  };
  trivia.scores = {
    ...trivia.scores,
    [player.playerId]: {
      ...prevScore,
      playerName: player.playerName,
      department: player.department,
      points: prevScore.points + pointsAwarded,
      correctCount: prevScore.correctCount + (isCorrect ? 1 : 0),
    },
  };

  modules.trivia = trivia;
  await persistMetadataModules({ pk, meta, modules });
  return { answer, state: await getGameState(cleanId) };
}

// ============================================================================
// BUZZER — Admin & Player
// ============================================================================

export async function runBuzzerAdminAction(params: {
  gameId: string;
  subAction: "SET_PROMPT" | "OPEN_BUZZER" | "RESET_BUZZER" | "AWARD_POINTS";
  promptText?: string;
  playerId?: string;
  playerName?: string;
  department?: string;
  delta?: number;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta } = await loadMetadataAndPlayers(params.gameId);
  const modules = normalizePartyModules(meta.modules);
  const buzzer = { ...modules.buzzer };
  const now = Date.now();

  switch (params.subAction) {
    case "SET_PROMPT": {
      buzzer.promptText = (params.promptText ?? "").trim().slice(0, 180);
      break;
    }

    case "OPEN_BUZZER": {
      buzzer.status = "OPEN";
      buzzer.openedAt = now;
      buzzer.buzzes = [];
      if (typeof params.promptText === "string") {
        buzzer.promptText = params.promptText.trim().slice(0, 180);
      }
      break;
    }

    case "RESET_BUZZER": {
      buzzer.status = "LOCKED";
      buzzer.openedAt = null;
      buzzer.buzzes = [];
      break;
    }

    case "AWARD_POINTS": {
      if (!params.playerId || typeof params.delta !== "number") {
        throw new Error("playerId y delta son obligatorios.");
      }
      const prev = buzzer.scores[params.playerId] ?? {
        playerId: params.playerId,
        playerName: params.playerName || "Participante",
        department: params.department || "General",
        points: 0,
      };
      buzzer.scores = {
        ...buzzer.scores,
        [params.playerId]: {
          ...prev,
          playerName: params.playerName || prev.playerName,
          department: params.department || prev.department,
          points: prev.points + Math.trunc(params.delta),
        },
      };
      break;
    }
  }

  modules.buzzer = buzzer;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId);
}

export async function submitBuzzerPress(params: {
  gameId: string;
  playerId: string;
}): Promise<{ entry: BuzzerEntry; isWinner: boolean; state: GameStateResponse }> {
  const { cleanId, pk, meta, player } = await loadMetadataAndPlayer(
    params.gameId,
    params.playerId
  );
  const modules = normalizePartyModules(meta.modules);
  const buzzer = { ...modules.buzzer };

  if ((meta.activeModule ?? "LOTERIA") !== "BUZZER") {
    throw new Error("El Timbre no está activo en este momento.");
  }
  if (buzzer.status === "LOCKED") {
    throw new Error("El timbre está bloqueado. Espera la señal del anfitrión.");
  }

  const existing = buzzer.buzzes.find((b) => b.playerId === player.playerId);
  if (existing) {
    return {
      entry: existing,
      isWinner: buzzer.buzzes[0]?.playerId === player.playerId,
      state: await getGameState(cleanId),
    };
  }

  const now = Date.now();
  const firstBuzz = buzzer.buzzes[0];

  // Allow secondary reaction times within 3s of the first buzz so players see their +0.142s delta
  if (firstBuzz && now - firstBuzz.timestampMs > 3000) {
    throw new Error("Ya hay un ganador en este turno del timbre.");
  }

  const deltaMs = firstBuzz ? Math.max(1, now - firstBuzz.timestampMs) : 0;
  const entry: BuzzerEntry = {
    playerId: player.playerId,
    playerName: player.playerName,
    department: player.department,
    timestampMs: now,
    deltaMs,
  };

  const nextBuzzes = [...buzzer.buzzes, entry]
    .sort((a, b) => a.timestampMs - b.timestampMs)
    .slice(0, 12);

  // Recalculate deltas relative to absolute earliest timestamp
  const baseTs = nextBuzzes[0].timestampMs;
  buzzer.buzzes = nextBuzzes.map((b) => ({
    ...b,
    deltaMs: Math.max(0, b.timestampMs - baseTs),
  }));
  buzzer.status = "WINNER";

  modules.buzzer = buzzer;
  await persistMetadataModules({ pk, meta, modules });
  const finalEntry =
    buzzer.buzzes.find((b) => b.playerId === player.playerId) ?? entry;

  return {
    entry: finalEntry,
    isWinner: buzzer.buzzes[0]?.playerId === player.playerId,
    state: await getGameState(cleanId),
  };
}

// ============================================================================
// POLL — Admin & Player
// ============================================================================

export async function runPollAdminAction(params: {
  gameId: string;
  subAction: "START_POLL" | "CLOSE_POLL" | "REOPEN_POLL";
  question?: string;
  options?: string[];
  allowConnectedPlayersAsOptions?: boolean;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(
    params.gameId
  );
  const modules = normalizePartyModules(meta.modules);
  const poll = { ...modules.poll };

  switch (params.subAction) {
    case "START_POLL": {
      const cleanQuestion = (params.question ?? "").trim().slice(0, 180);
      if (!cleanQuestion) {
        throw new Error("Ingresa la pregunta de la votación.");
      }

      const usePlayers = Boolean(params.allowConnectedPlayersAsOptions);
      let finalOptions: string[];

      if (usePlayers) {
        finalOptions = players
          .slice()
          .sort((a, b) => a.playerName.localeCompare(b.playerName, "es"))
          .map((p) =>
            p.department && p.department !== "General"
              ? `${p.playerName} (${p.department})`
              : p.playerName
          );
        if (finalOptions.length < 2) {
          throw new Error(
            "Se necesitan al menos 2 jugadores conectados para votar entre el equipo."
          );
        }
      } else {
        finalOptions = (params.options ?? [])
          .map((o) => String(o).trim().slice(0, 80))
          .filter(Boolean);
        if (finalOptions.length < 2) {
          throw new Error("Agrega al menos 2 opciones para abrir la votación.");
        }
      }

      poll.pollId = generateId("poll");
      poll.status = "OPEN";
      poll.question = cleanQuestion;
      poll.options = finalOptions;
      poll.allowConnectedPlayersAsOptions = usePlayers;
      poll.votes = {};
      poll.playerVotes = {};
      break;
    }

    case "CLOSE_POLL": {
      poll.status = "CLOSED";
      break;
    }

    case "REOPEN_POLL": {
      poll.status = "OPEN";
      break;
    }
  }

  modules.poll = poll;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId);
}

export async function submitPollVote(params: {
  gameId: string;
  playerId: string;
  optionKey: string;
}): Promise<{ state: GameStateResponse }> {
  const { cleanId, pk, meta, player } = await loadMetadataAndPlayer(
    params.gameId,
    params.playerId
  );
  const modules = normalizePartyModules(meta.modules);
  const poll = { ...modules.poll };

  if ((meta.activeModule ?? "LOTERIA") !== "POLL") {
    throw new Error("La encuesta no está activa.");
  }
  if (poll.status !== "OPEN") {
    throw new Error("Esta votación ya se encuentra cerrada.");
  }

  const key = params.optionKey.trim();
  const idx = Number(key);
  if (!Number.isInteger(idx) || idx < 0 || idx >= poll.options.length) {
    throw new Error("Opción de voto inválida.");
  }

  if (poll.playerVotes[player.playerId] !== undefined) {
    return { state: await getGameState(cleanId) };
  }

  poll.votes = {
    ...poll.votes,
    [key]: (poll.votes[key] ?? 0) + 1,
  };
  poll.playerVotes = {
    ...poll.playerVotes,
    [player.playerId]: key,
  };

  modules.poll = poll;
  await persistMetadataModules({ pk, meta, modules });
  return { state: await getGameState(cleanId) };
}

// ============================================================================
// RAFFLE — Admin (with automatic registration in EVENT#TRITECH_LOTERIA)
// ============================================================================

export async function runRaffleAdminAction(params: {
  gameId: string;
  subAction:
    | "UPDATE_SETTINGS"
    | "SPIN_RAFFLE"
    | "REVEAL_RAFFLE_WINNER"
    | "RESET_RAFFLE";
  prizeName?: string;
  excludePreviousWinners?: boolean;
}): Promise<GameStateResponse> {
  const { cleanId, pk, meta, players } = await loadMetadataAndPlayers(
    params.gameId
  );
  const modules = normalizePartyModules(meta.modules);
  const raffle = { ...modules.raffle };
  const now = Date.now();

  switch (params.subAction) {
    case "UPDATE_SETTINGS": {
      if (typeof params.prizeName === "string") {
        raffle.prizeName =
          params.prizeName.trim().slice(0, 120) ||
          "Premio Especial Convivio Navideño";
      }
      if (typeof params.excludePreviousWinners === "boolean") {
        raffle.excludePreviousWinners = params.excludePreviousWinners;
      }
      break;
    }

    case "SPIN_RAFFLE": {
      const prizeName =
        typeof params.prizeName === "string" && params.prizeName.trim()
          ? params.prizeName.trim().slice(0, 120)
          : raffle.prizeName || "Premio Especial Convivio Navideño";
      const excludePrev =
        typeof params.excludePreviousWinners === "boolean"
          ? params.excludePreviousWinners
          : raffle.excludePreviousWinners;

      const excludedIds = new Set<string>();
      if (excludePrev) {
        for (const id of raffle.previousWinnerIds) excludedIds.add(id);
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
            ? "No quedan jugadores elegibles sin premio previo. Desactiva 'Excluir ganadores previos' si deseas incluir a todos."
            : "No hay jugadores conectados para girar la ruleta."
        );
      }

      const winner = eligible[Math.floor(Math.random() * eligible.length)];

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
        raffle.status = "WINNER";
        if (!raffle.previousWinnerIds.includes(raffle.selectedWinner.playerId)) {
          raffle.previousWinnerIds = [
            ...raffle.previousWinnerIds,
            raffle.selectedWinner.playerId,
          ];
        }

        // Persist winner in EVENT#TRITECH_LOTERIA for official prize delivery tracking
        const winner = raffle.selectedWinner;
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
          prizeLabel: raffle.prizeName,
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
      break;
    }
  }

  modules.raffle = raffle;
  await persistMetadataModules({ pk, meta, modules });
  return getGameState(cleanId);
}

export { createDefaultPartyModules };
