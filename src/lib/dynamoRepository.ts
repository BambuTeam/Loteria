import {
  BatchWriteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { scanLocalAssets } from "@/lib/assetsScanner";
import {
  BOARD_SIZE,
  fisherYatesShuffle,
  generateCandidateCarton,
} from "@/lib/cartonGenerator";
import {
  AWS_REGION,
  TABLE_NAME,
  buildDynamoNotFoundDiagnostic,
  getDynamoDocClient as getRawDynamoDocClient,
} from "@/lib/dynamodb";
import { evaluatePlayerAudit } from "@/lib/gameLogic";
import { generateId, sanitizeName } from "@/lib/utils";
import type {
  GameMetadataItem,
  GameStateResponse,
  LoteriaCard,
  PlayerItem,
  SignatureItem,
  StorageBackendMode,
  WinMode,
  WinnerEntry,
  WinnerPlace,
} from "@/types/game";

const MAX_SIGNATURE_RETRIES = 40;

export function gamePk(gameId: string): string {
  return `GAME#${gameId}`;
}

export function sanitizeGameId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
}

/**
 * Wraps DynamoDBDocumentClient so any GetCommand / PutCommand / QueryCommand /
 * UpdateCommand / BatchWriteCommand that throws ResourceNotFoundException logs
 * the exact TABLE_NAME and AWS_REGION on the server and surfaces a clear message.
 */
function getDynamoDocClient(): DynamoDBDocumentClient | null {
  const raw = getRawDynamoDocClient();
  if (!raw) return null;

  return new Proxy(raw, {
    get(target, prop, receiver) {
      if (prop === "send") {
        return async (...args: Parameters<DynamoDBDocumentClient["send"]>) => {
          try {
            return await target.send(...args);
          } catch (err) {
            const name = (err as { name?: string })?.name;
            if (name === "ResourceNotFoundException") {
              const diag = await buildDynamoNotFoundDiagnostic();
              console.error(
                `[DynamoDB ResourceNotFoundException] TABLE_NAME="${TABLE_NAME}" AWS_REGION="${AWS_REGION}" DIAG="${diag}"`,
                err
              );
              throw new Error(diag);
            }
            throw err;
          }
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

export function getStorageMode(): StorageBackendMode {
  return getRawDynamoDocClient() ? "dynamodb" : "memory-dev";
}

// ============================================================================
// In-Memory Single-Table Dev Fallback (when AWS creds aren't set locally yet)
// Mirrors the exact PK / SK structure & ConditionExpression semantics of DynamoDB
// ============================================================================

type AnyTableItem = GameMetadataItem | PlayerItem | SignatureItem;

const globalForMem = globalThis as unknown as {
  __tritechSingleTableMem?: Map<string, Map<string, AnyTableItem>>;
};

function getMemTable(): Map<string, Map<string, AnyTableItem>> {
  if (!globalForMem.__tritechSingleTableMem) {
    globalForMem.__tritechSingleTableMem = new Map();
  }
  return globalForMem.__tritechSingleTableMem;
}

function getMemPartition(pk: string): Map<string, AnyTableItem> {
  const table = getMemTable();
  let partition = table.get(pk);
  if (!partition) {
    partition = new Map();
    table.set(pk, partition);
  }
  return partition;
}

// ============================================================================
// Core Single-Table Operations (AWS DynamoDB primary + dev fallback)
// ============================================================================

export async function getGameState(gameId: string): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(gameId);
  const { elementos } = scanLocalAssets();
  const doc = getDynamoDocClient();
  const storageMode = getStorageMode();
  const pk = gamePk(cleanId);

  if (!cleanId) {
    return {
      exists: false,
      gameId: cleanId,
      storageMode,
      metadata: null,
      players: [],
      claims: [],
      serverTime: Date.now(),
    };
  }

  let metadata: GameMetadataItem | null = null;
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

      for (const rawItem of res.Items ?? []) {
        const sk = String(rawItem.SK ?? "");
        if (sk === "METADATA") {
          metadata = rawItem as GameMetadataItem;
        } else if (sk.startsWith("PLAYER#")) {
          players.push(rawItem as PlayerItem);
        }
      }

      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);
  } else {
    const partition = getMemTable().get(pk);
    if (partition) {
      for (const [sk, item] of partition.entries()) {
        if (sk === "METADATA") {
          metadata = item as GameMetadataItem;
        } else if (sk.startsWith("PLAYER#")) {
          players.push(item as PlayerItem);
        }
      }
    }
  }

  if (!metadata) {
    return {
      exists: false,
      gameId: cleanId,
      storageMode,
      metadata: null,
      players: [],
      claims: [],
      serverTime: Date.now(),
    };
  }

  players.sort((a, b) => a.cartonNumber - b.cartonNumber);

  const claims = players
    .filter((p) => p.hasClaimedLoteria && p.claimStatus === "pending")
    .sort((a, b) => (a.claimedAt ?? 0) - (b.claimedAt ?? 0));

  const totalDeckCount =
    metadata.calledCards.length + metadata.remainingDeck.length ||
    elementos.length;

  return {
    exists: true,
    gameId: cleanId,
    storageMode,
    metadata: {
      gameId: metadata.gameId,
      sessionId: metadata.sessionId,
      activeRoundId: metadata.activeRoundId,
      status: metadata.status,
      winMode: metadata.winMode,
      calledCards: metadata.calledCards ?? [],
      remainingCount: (metadata.remainingDeck ?? []).length,
      totalDeckCount,
      currentCardId: metadata.currentCardId ?? null,
      winners: metadata.winners ?? {},
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
    },
    players,
    claims,
    serverTime: Date.now(),
  };
}

/**
 * CREATE_OR_RESET_GAME:
 * Initializes `PK: GAME#${gameId}, SK: METADATA` with freshly shuffled deck from /public/elementos
 * and cleans up previous PLAYER# and SIG# items (or keeps players if `keepPlayers === true`).
 */
export async function createOrResetGame(params: {
  gameId: string;
  winMode?: WinMode;
  keepPlayers?: boolean;
}): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(params.gameId);
  if (!cleanId) {
    throw new Error("El ID de partida (gameId) es obligatorio.");
  }

  const { elementos } = scanLocalAssets();
  if (elementos.length < BOARD_SIZE) {
    throw new Error(
      `Se requieren al menos ${BOARD_SIZE} imágenes en /public/elementos.`
    );
  }

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();
  const remainingDeck = fisherYatesShuffle(elementos.map((c) => c.id));

  // Read existing metadata if preserving winMode or players
  let existingMeta: GameMetadataItem | null = null;
  if (doc) {
    const existing = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
      })
    );
    existingMeta = (existing.Item as GameMetadataItem) ?? null;
  } else {
    existingMeta =
      (getMemTable().get(pk)?.get("METADATA") as GameMetadataItem) ?? null;
  }

  const nextWinMode: WinMode =
    params.winMode ?? existingMeta?.winMode ?? "THREE_IN_A_ROW";

  const keepPlayers = Boolean(params.keepPlayers && existingMeta);

  const newMeta: GameMetadataItem = {
    PK: pk,
    SK: "METADATA",
    entityType: "METADATA",
    gameId: cleanId,
    sessionId: keepPlayers && existingMeta ? existingMeta.sessionId : generateId("ses"),
    activeRoundId: generateId("rnd"),
    status: "WAITING",
    winMode: nextWinMode,
    calledCards: [],
    remainingDeck,
    currentCardId: null,
    nextCartonNumber:
      keepPlayers && existingMeta ? existingMeta.nextCartonNumber : 1,
    winners: {},
    createdAt: existingMeta?.createdAt ?? now,
    updatedAt: now,
  };

  if (doc) {
    // Query all existing items in this game partition
    const existingItems: AnyTableItem[] = [];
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
      existingItems.push(...((res.Items ?? []) as AnyTableItem[]));
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    if (keepPlayers) {
      // Clear marks & claims on existing players while preserving their 3x3 boards
      const playerItems = existingItems.filter((i) =>
        i.SK.startsWith("PLAYER#")
      ) as PlayerItem[];
      await Promise.all(
        playerItems.map((p) =>
          doc.send(
            new UpdateCommand({
              TableName: TABLE_NAME,
              Key: { PK: pk, SK: p.SK },
              UpdateExpression:
                "SET markedIds = :empty, hasClaimedLoteria = :f, claimStatus = :none, claimValid = :nullVal, claimReason = :emptyStr, claimedAt = :nullVal, resolvedAt = :nullVal, winnerPlace = :nullVal, updatedAt = :now",
              ExpressionAttributeValues: {
                ":empty": [],
                ":f": false,
                ":none": "none",
                ":nullVal": null,
                ":emptyStr": "",
                ":now": now,
              },
            })
          )
        )
      );
    } else {
      // Delete all previous PLAYER# and SIG# items in batches of 25
      const toDelete = existingItems.filter((i) => i.SK !== "METADATA");
      for (let i = 0; i < toDelete.length; i += 25) {
        const chunk = toDelete.slice(i, i + 25);
        await doc.send(
          new BatchWriteCommand({
            RequestItems: {
              [TABLE_NAME]: chunk.map((item) => ({
                DeleteRequest: {
                  Key: { PK: item.PK, SK: item.SK },
                },
              })),
            },
          })
        );
      }
    }

    await doc.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: newMeta,
      })
    );
  } else {
    const partition = getMemPartition(pk);
    if (keepPlayers) {
      for (const [sk, item] of partition.entries()) {
        if (sk.startsWith("PLAYER#")) {
          const p = item as PlayerItem;
          partition.set(sk, {
            ...p,
            markedIds: [],
            hasClaimedLoteria: false,
            claimStatus: "none",
            claimValid: null,
            claimReason: "",
            claimedAt: null,
            resolvedAt: null,
            winnerPlace: null,
            updatedAt: now,
          });
        }
      }
    } else {
      partition.clear();
    }
    partition.set("METADATA", newMeta);
  }

  return getGameState(cleanId);
}

/**
 * SET_WIN_MODE:
 * Switches between `THREE_IN_A_ROW` and `FULL_CARD` in DynamoDB.
 */
export async function setGameWinMode(
  gameId: string,
  winMode: WinMode
): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(gameId);
  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression: "SET winMode = :mode, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":mode": winMode,
          ":now": now,
        },
      })
    );
  } else {
    const meta = getMemTable().get(pk)?.get("METADATA") as
      | GameMetadataItem
      | undefined;
    if (!meta) throw new Error("La partida no existe.");
    getMemPartition(pk).set("METADATA", {
      ...meta,
      winMode,
      updatedAt: now,
    });
  }

  return getGameState(cleanId);
}

/**
 * DRAW_CARD:
 * Pops the next card from `remainingDeck`, appends it to `calledCards`, and persists to DynamoDB.
 */
export async function drawNextGameCard(gameId: string): Promise<{
  drawnCardId: string | null;
  state: GameStateResponse;
}> {
  const cleanId = sanitizeGameId(gameId);
  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();

  let meta: GameMetadataItem | null = null;
  if (doc) {
    const res = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
      })
    );
    meta = (res.Item as GameMetadataItem) ?? null;
  } else {
    meta =
      (getMemTable().get(pk)?.get("METADATA") as GameMetadataItem) ?? null;
  }

  if (!meta) {
    throw new Error("La partida no existe en DynamoDB.");
  }

  if (!meta.remainingDeck || meta.remainingDeck.length === 0) {
    return { drawnCardId: null, state: await getGameState(cleanId) };
  }

  const [nextCardId, ...restDeck] = meta.remainingDeck;
  const nextCalled = meta.calledCards.includes(nextCardId)
    ? meta.calledCards
    : [...meta.calledCards, nextCardId];
  const nextStatus = restDeck.length === 0 ? "FINISHED" : "PLAYING";

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression:
          "SET remainingDeck = :rem, calledCards = :called, currentCardId = :curr, #st = :status, updatedAt = :now",
        ExpressionAttributeNames: { "#st": "status" },
        ExpressionAttributeValues: {
          ":rem": restDeck,
          ":called": nextCalled,
          ":curr": nextCardId,
          ":status": nextStatus,
          ":now": now,
        },
      })
    );
  } else {
    getMemPartition(pk).set("METADATA", {
      ...meta,
      remainingDeck: restDeck,
      calledCards: nextCalled,
      currentCardId: nextCardId,
      status: nextStatus,
      updatedAt: now,
    });
  }

  return { drawnCardId: nextCardId, state: await getGameState(cleanId) };
}

/**
 * POST /api/game/join:
 * Generates a guaranteed 100% unique 3x3 carton using DynamoDB `PutCommand`
 * with `ConditionExpression: "attribute_not_exists(PK)"` on `SK: SIG#${signature}`.
 * Retries automatically with a fresh Fisher-Yates shuffle on `ConditionalCheckFailedException`.
 */
export async function joinGameWithUniqueCarton(params: {
  gameId: string;
  playerName: string;
  department?: string;
}): Promise<{
  player: PlayerItem;
  sessionId: string;
  activeRoundId: string;
}> {
  const cleanId = sanitizeGameId(params.gameId);
  const playerName = sanitizeName(params.playerName);
  const department = sanitizeName(params.department ?? "") || "General";

  if (!cleanId) throw new Error("Código de partida inválido.");
  if (!playerName) {
    throw new Error("Ingresa tu nombre completo para continuar.");
  }

  const { elementos } = scanLocalAssets();
  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();

  // Verify game exists and is open
  let meta: GameMetadataItem | null = null;
  if (doc) {
    const res = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
      })
    );
    meta = (res.Item as GameMetadataItem) ?? null;
  } else {
    meta =
      (getMemTable().get(pk)?.get("METADATA") as GameMetadataItem) ?? null;
  }

  if (!meta) {
    throw new Error("La partida no existe. Escanea el código QR oficial del evento.");
  }
  if (meta.status === "FINISHED") {
    throw new Error("Esta ronda ya finalizó. Espera la siguiente partida.");
  }

  const playerId = generateId("ply");
  let reservedGrid: LoteriaCard[] | null = null;
  let reservedBoard: string[] | null = null;
  let reservedSignature: string | null = null;

  // Atomic uniqueness reservation loop with `ConditionExpression: "attribute_not_exists(PK)"`
  for (let attempt = 0; attempt < MAX_SIGNATURE_RETRIES; attempt++) {
    const candidate = generateCandidateCarton(elementos);
    const sigSk = `SIG#${candidate.signature}`;
    const sigItem: SignatureItem = {
      PK: pk,
      SK: sigSk,
      entityType: "SIGNATURE",
      gameId: cleanId,
      signature: candidate.signature,
      playerId,
      createdAt: now,
    };

    if (doc) {
      try {
        await doc.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: sigItem,
            ConditionExpression: "attribute_not_exists(PK)",
          })
        );
        reservedGrid = candidate.grid;
        reservedBoard = candidate.board;
        reservedSignature = candidate.signature;
        break;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === "ConditionalCheckFailedException") {
          continue; // Collision detected -> retry with new Fisher-Yates shuffle
        }
        throw err;
      }
    } else {
      const partition = getMemPartition(pk);
      if (partition.has(sigSk)) {
        continue;
      }
      partition.set(sigSk, sigItem);
      reservedGrid = candidate.grid;
      reservedBoard = candidate.board;
      reservedSignature = candidate.signature;
      break;
    }
  }

  if (!reservedGrid || !reservedBoard || !reservedSignature) {
    throw new Error("No fue posible reservar un cartón único. Intenta nuevamente.");
  }

  // Atomically increment sequential cartonNumber on METADATA
  let cartonNumber = 1;
  if (doc) {
    const counterRes = await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression: "ADD nextCartonNumber :one SET updatedAt = :now",
        ExpressionAttributeValues: {
          ":one": 1,
          ":now": now,
        },
        ReturnValues: "UPDATED_OLD",
      })
    );
    const prevCounter = Number(counterRes.Attributes?.nextCartonNumber ?? 1);
    cartonNumber = prevCounter >= 1 ? prevCounter : 1;
  } else {
    const partition = getMemPartition(pk);
    const currentMeta = partition.get("METADATA") as GameMetadataItem;
    cartonNumber = currentMeta.nextCartonNumber || 1;
    partition.set("METADATA", {
      ...currentMeta,
      nextCartonNumber: cartonNumber + 1,
      updatedAt: now,
    });
  }

  const playerItem: PlayerItem = {
    PK: pk,
    SK: `PLAYER#${playerId}`,
    entityType: "PLAYER",
    gameId: cleanId,
    playerId,
    playerName,
    department,
    cartonNumber,
    grid: reservedGrid,
    board: reservedBoard,
    signature: reservedSignature,
    markedIds: [],
    hasClaimedLoteria: false,
    claimStatus: "none",
    claimValid: null,
    claimReason: "",
    claimedAt: null,
    resolvedAt: null,
    winnerPlace: null,
    joinedAt: now,
    updatedAt: now,
  };

  if (doc) {
    await doc.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: playerItem,
      })
    );
  } else {
    getMemPartition(pk).set(playerItem.SK, playerItem);
  }

  return {
    player: playerItem,
    sessionId: meta.sessionId,
    activeRoundId: meta.activeRoundId,
  };
}

/**
 * POST /api/game/mark:
 * Persists the player's markedIds on `PK: GAME#${gameId}, SK: PLAYER#${playerId}`.
 */
export async function updatePlayerMarks(params: {
  gameId: string;
  playerId: string;
  markedIds: string[];
}): Promise<void> {
  const cleanId = sanitizeGameId(params.gameId);
  const pk = gamePk(cleanId);
  const sk = `PLAYER#${params.playerId}`;
  const uniqueMarks = Array.from(new Set(params.markedIds.map(String)));
  const now = Date.now();
  const doc = getDynamoDocClient();

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: sk },
        UpdateExpression: "SET markedIds = :marks, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":marks": uniqueMarks,
          ":now": now,
        },
      })
    );
  } else {
    const partition = getMemTable().get(pk);
    const existing = partition?.get(sk) as PlayerItem | undefined;
    if (!existing) throw new Error("Jugador no encontrado.");
    partition!.set(sk, {
      ...existing,
      markedIds: uniqueMarks,
      updatedAt: now,
    });
  }
}

/**
 * POST /api/game/claim:
 * Server-side anti-cheat validation when player presses "¡CANTAR LOTERÍA!":
 * Verifies BOTH that the player's marked cells satisfy the active `winMode` (`THREE_IN_A_ROW` or `FULL_CARD`)
 * AND that every winning cell actually appeared in `calledCards` in DynamoDB.
 */
export async function submitAndValidateClaim(params: {
  gameId: string;
  playerId: string;
  markedIds?: string[];
}): Promise<{
  claimValid: boolean;
  claimReason: string;
  verdictLabel: string;
  player: PlayerItem;
}> {
  const cleanId = sanitizeGameId(params.gameId);
  const pk = gamePk(cleanId);
  const sk = `PLAYER#${params.playerId}`;
  const doc = getDynamoDocClient();
  const { elementos } = scanLocalAssets();
  const now = Date.now();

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
          Key: { PK: pk, SK: sk },
        })
      ),
    ]);
    meta = (metaRes.Item as GameMetadataItem) ?? null;
    player = (playerRes.Item as PlayerItem) ?? null;
  } else {
    const partition = getMemTable().get(pk);
    meta = (partition?.get("METADATA") as GameMetadataItem) ?? null;
    player = (partition?.get(sk) as PlayerItem) ?? null;
  }

  if (!meta) throw new Error("La partida no existe.");
  if (!player) throw new Error("Cartón de jugador no encontrado.");

  const finalMarkedIds = params.markedIds
    ? Array.from(new Set(params.markedIds.filter((id) => player!.board.includes(id))))
    : player.markedIds;

  // Strict server-side validation:
  // 1) All winning cells must genuinely be in `calledCards`
  // 2) And for user honesty check, also verify marked cells match the winning line / full card
  const calledSet = new Set(meta.calledCards);
  const markedSet = new Set(finalMarkedIds);
  const bothCalledAndMarked = player.board.filter(
    (id) => calledSet.has(id) && markedSet.has(id)
  );

  // Audit strictly against server `calledCards` intersected with player's marks
  const audit = evaluatePlayerAudit({
    board: player.board,
    markedIds: finalMarkedIds,
    calledCards: bothCalledAndMarked,
    deck: elementos,
    winMode: meta.winMode,
  });

  // Also compute pure server-only called audit to provide clear diagnostic reason
  const serverCalledAudit = evaluatePlayerAudit({
    board: player.board,
    markedIds: finalMarkedIds,
    calledCards: meta.calledCards,
    deck: elementos,
    winMode: meta.winMode,
  });

  const claimValid = audit.isValidLoteria;
  let claimReason: string = audit.verdictLabel;

  if (!claimValid) {
    if (serverCalledAudit.isValidLoteria) {
      claimReason =
        "Las cartas sí salieron en la tómbola, pero faltaron casillas por marcar en el cartón.";
    } else if (meta.winMode === "THREE_IN_A_ROW") {
      claimReason = `INVÁLIDO / FALTAN CARTAS POR SALIR — Ninguna línea de 3 tiene todas sus cartas cantadas (${serverCalledAudit.falseMarkCount} marcadas por error).`;
    } else {
      claimReason = `INVÁLIDO / FALTAN CARTAS POR SALIR — Faltan ${serverCalledAudit.invalidCount} de 9 cartas por salir para Cartón Lleno.`;
    }
  } else {
    claimReason = audit.verdictLabel;
  }

  const updatedPlayer: PlayerItem = {
    ...player,
    markedIds: finalMarkedIds,
    hasClaimedLoteria: true,
    claimStatus: "pending",
    claimValid,
    claimReason,
    claimedAt: now,
    updatedAt: now,
  };

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: sk },
        UpdateExpression:
          "SET markedIds = :marks, hasClaimedLoteria = :t, claimStatus = :pending, claimValid = :valid, claimReason = :reason, claimedAt = :now, updatedAt = :now",
        ExpressionAttributeValues: {
          ":marks": finalMarkedIds,
          ":t": true,
          ":pending": "pending",
          ":valid": claimValid,
          ":reason": claimReason,
          ":now": now,
        },
      })
    );
  } else {
    getMemPartition(pk).set(sk, updatedPlayer);
  }

  return {
    claimValid,
    claimReason,
    verdictLabel: audit.verdictLabel,
    player: updatedPlayer,
  };
}

/**
 * RESOLVE_CLAIM (Admin):
 * Approves a valid winner (assigns 1er, 2do, or 3er lugar on METADATA) OR rejects a false positive.
 */
export async function resolvePlayerClaim(params: {
  gameId: string;
  playerId: string;
  decision: "approve" | "reject";
  place?: WinnerPlace;
}): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(params.gameId);
  const pk = gamePk(cleanId);
  const sk = `PLAYER#${params.playerId}`;
  const doc = getDynamoDocClient();
  const now = Date.now();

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
          Key: { PK: pk, SK: sk },
        })
      ),
    ]);
    meta = (metaRes.Item as GameMetadataItem) ?? null;
    player = (playerRes.Item as PlayerItem) ?? null;
  } else {
    const partition = getMemTable().get(pk);
    meta = (partition?.get("METADATA") as GameMetadataItem) ?? null;
    player = (partition?.get(sk) as PlayerItem) ?? null;
  }

  if (!meta || !player) {
    throw new Error("Partida o jugador no encontrado.");
  }

  if (params.decision === "approve") {
    const place: WinnerPlace = params.place ?? 1;
    const winnerEntry: WinnerEntry = {
      place,
      playerId: player.playerId,
      playerName: player.playerName,
      department: player.department,
      cartonNumber: player.cartonNumber,
      winMode: meta.winMode,
      confirmedAt: now,
    };
    const nextWinners = {
      ...(meta.winners ?? {}),
      [String(place)]: winnerEntry,
    };

    if (doc) {
      await Promise.all([
        doc.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { PK: pk, SK: "METADATA" },
            UpdateExpression: "SET winners = :w, updatedAt = :now",
            ExpressionAttributeValues: {
              ":w": nextWinners,
              ":now": now,
            },
          })
        ),
        doc.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { PK: pk, SK: sk },
            UpdateExpression:
              "SET claimStatus = :approved, winnerPlace = :place, resolvedAt = :now, updatedAt = :now",
            ExpressionAttributeValues: {
              ":approved": "approved",
              ":place": place,
              ":now": now,
            },
          })
        ),
      ]);
    } else {
      const partition = getMemPartition(pk);
      partition.set("METADATA", {
        ...meta,
        winners: nextWinners,
        updatedAt: now,
      });
      partition.set(sk, {
        ...player,
        claimStatus: "approved",
        winnerPlace: place,
        resolvedAt: now,
        updatedAt: now,
      });
    }
  } else {
    if (doc) {
      await doc.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: sk },
          UpdateExpression:
            "SET hasClaimedLoteria = :f, claimStatus = :rejected, resolvedAt = :now, updatedAt = :now",
          ExpressionAttributeValues: {
            ":f": false,
            ":rejected": "rejected",
            ":now": now,
          },
        })
      );
    } else {
      getMemPartition(pk).set(sk, {
        ...player,
        hasClaimedLoteria: false,
        claimStatus: "rejected",
        resolvedAt: now,
        updatedAt: now,
      });
    }
  }

  return getGameState(cleanId);
}
