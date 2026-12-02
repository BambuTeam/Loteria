import {
  BatchWriteCommand,
  DeleteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { scanLocalAssets } from "@/lib/assetsScanner";
import {
  BOARD_SIZE,
  fisherYatesShuffle,
  generateDisjointUniqueCarton,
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
  DeviceLockItem,
  GameMetadataItem,
  GameStateResponse,
  HistoricalWinnerItem,
  LineSignatureItem,
  LoteriaCard,
  PlayerItem,
  SignatureItem,
  StorageBackendMode,
  WinMode,
  WinnerEntry,
  WinnerPlace,
} from "@/types/game";

const MAX_TX_RETRIES = 15;
export const EVENT_WINNERS_PK = "EVENT#TRITECH_LOTERIA" as const;

export function gamePk(gameId: string): string {
  return `GAME#${gameId}`;
}

export function sanitizeGameId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
}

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
// In-Memory Single-Table Dev Fallback
// ============================================================================

type AnyTableItem =
  | GameMetadataItem
  | PlayerItem
  | SignatureItem
  | LineSignatureItem
  | DeviceLockItem
  | HistoricalWinnerItem;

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
// Historical Winners (PK: EVENT#TRITECH_LOTERIA | SK: WINNER#${ts}#${playerId})
// Never erased when resetting a game round.
// ============================================================================

export async function listHistoricalWinners(): Promise<HistoricalWinnerItem[]> {
  const doc = getDynamoDocClient();
  const winners: HistoricalWinnerItem[] = [];

  if (doc) {
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
          ExpressionAttributeValues: {
            ":pk": EVENT_WINNERS_PK,
            ":prefix": "WINNER#",
          },
          ScanIndexForward: false, // newest first
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        winners.push(item as HistoricalWinnerItem);
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);
  } else {
    const partition = getMemTable().get(EVENT_WINNERS_PK);
    if (partition) {
      for (const [sk, item] of partition.entries()) {
        if (sk.startsWith("WINNER#")) {
          winners.push(item as HistoricalWinnerItem);
        }
      }
    }
    winners.sort((a, b) => b.wonAt.localeCompare(a.wonAt));
  }

  return winners;
}

export async function toggleHistoricalWinnerPrize(params: {
  winnerSk: string;
  prizeDelivered: boolean;
}): Promise<HistoricalWinnerItem[]> {
  const doc = getDynamoDocClient();
  if (!params.winnerSk.startsWith("WINNER#")) {
    throw new Error("Identificador de ganador histórico inválido.");
  }

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: EVENT_WINNERS_PK, SK: params.winnerSk },
        UpdateExpression: "SET prizeDelivered = :delivered",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":delivered": Boolean(params.prizeDelivered),
        },
      })
    );
  } else {
    const partition = getMemTable().get(EVENT_WINNERS_PK);
    const existing = partition?.get(params.winnerSk) as
      | HistoricalWinnerItem
      | undefined;
    if (!existing) {
      throw new Error("Ganador histórico no encontrado.");
    }
    partition!.set(params.winnerSk, {
      ...existing,
      prizeDelivered: Boolean(params.prizeDelivered),
    });
  }

  return listHistoricalWinners();
}

async function batchDeleteKeys(
  doc: DynamoDBDocumentClient,
  keys: Array<{ PK: string; SK: string }>
): Promise<void> {
  if (keys.length === 0) return;

  if (keys.length === 1) {
    await doc.send(
      new DeleteCommand({
        TableName: TABLE_NAME,
        Key: keys[0],
      })
    );
    return;
  }

  for (let i = 0; i < keys.length; i += 25) {
    const chunk = keys.slice(i, i + 25);
    await doc.send(
      new BatchWriteCommand({
        RequestItems: {
          [TABLE_NAME]: chunk.map((key) => ({
            DeleteRequest: { Key: key },
          })),
        },
      })
    );
  }
}

async function removePlayersFromGameWinners(params: {
  doc: DynamoDBDocumentClient | null;
  gameId: string;
  playerIdsToRemove: Set<string> | "ALL";
}): Promise<void> {
  const cleanId = sanitizeGameId(params.gameId);
  if (!cleanId) return;

  const pk = gamePk(cleanId);
  const now = Date.now();
  let meta: GameMetadataItem | null = null;

  if (params.doc) {
    const res = await params.doc.send(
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

  if (!meta) return;

  const currentWinners = meta.winners ?? {};
  const entries = Object.entries(currentWinners);
  if (entries.length === 0) return;

  const removeSet = params.playerIdsToRemove;
  const filteredEntries =
    removeSet === "ALL"
      ? []
      : entries.filter(([, entry]) => !removeSet.has(entry.playerId));

  if (filteredEntries.length === entries.length) return;

  const nextWinners: Record<string, WinnerEntry> = {};
  filteredEntries.forEach(([, entry], idx) => {
    const place = (idx + 1) as WinnerPlace;
    nextWinners[String(place)] = { ...entry, place };
  });

  const shouldReopen =
    Object.keys(nextWinners).length === 0 &&
    meta.status === "FINISHED" &&
    (meta.remainingDeck?.length ?? 0) > 0;
  const nextStatus = shouldReopen
    ? (meta.calledCards?.length ?? 0) > 0
      ? "PLAYING"
      : "WAITING"
    : meta.status;

  if (params.doc) {
    await params.doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression:
          "SET winners = :w, #st = :status, updatedAt = :now",
        ExpressionAttributeNames: { "#st": "status" },
        ExpressionAttributeValues: {
          ":w": nextWinners,
          ":status": nextStatus,
          ":now": now,
        },
      })
    );
  } else {
    getMemPartition(pk).set("METADATA", {
      ...meta,
      winners: nextWinners,
      status: nextStatus,
      updatedAt: now,
    });
  }
}

/**
 * DELETE_WINNER (Admin):
 * Deletes a single historical winner record from `EVENT#TRITECH_LOTERIA`
 * and removes them from `METADATA.winners` if they belong to the active round.
 */
export async function deleteHistoricalWinner(params: {
  winnerSk: string;
  gameId?: string;
}): Promise<GameStateResponse | undefined> {
  const winnerSk = params.winnerSk.trim();
  if (!winnerSk.startsWith("WINNER#")) {
    throw new Error("Identificador de ganador histórico inválido.");
  }

  const doc = getDynamoDocClient();
  let existingRecord: HistoricalWinnerItem | null = null;

  if (doc) {
    const existingRes = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: EVENT_WINNERS_PK, SK: winnerSk },
      })
    );
    existingRecord = (existingRes.Item as HistoricalWinnerItem) ?? null;

    await doc.send(
      new DeleteCommand({
        TableName: TABLE_NAME,
        Key: { PK: EVENT_WINNERS_PK, SK: winnerSk },
      })
    );
  } else {
    const partition = getMemTable().get(EVENT_WINNERS_PK);
    existingRecord =
      (partition?.get(winnerSk) as HistoricalWinnerItem | undefined) ?? null;
    partition?.delete(winnerSk);
  }

  const parts = winnerSk.split("#");
  const playerIdFromSk = parts.length >= 3 ? parts.slice(2).join("#") : "";
  const targetPlayerId = existingRecord?.playerId || playerIdFromSk;
  const targetGameId = sanitizeGameId(
    params.gameId || existingRecord?.gameId || ""
  );

  if (targetGameId && targetPlayerId) {
    await removePlayersFromGameWinners({
      doc,
      gameId: targetGameId,
      playerIdsToRemove: new Set([targetPlayerId]),
    });
  }

  return targetGameId ? getGameState(targetGameId) : undefined;
}

/**
 * CLEAR_ALL_WINNERS (Admin):
 * Deletes every historical winner record under `PK: EVENT#TRITECH_LOTERIA`
 * and cleans `METADATA.winners` for the current gameId (if provided).
 */
export async function clearAllHistoricalWinners(
  gameId?: string
): Promise<GameStateResponse | undefined> {
  const doc = getDynamoDocClient();

  if (doc) {
    const keysToDelete: Array<{ PK: string; SK: string }> = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
          ProjectionExpression: "PK, SK",
          ExpressionAttributeValues: {
            ":pk": EVENT_WINNERS_PK,
            ":prefix": "WINNER#",
          },
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        keysToDelete.push({
          PK: String(item.PK),
          SK: String(item.SK),
        });
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    await batchDeleteKeys(doc, keysToDelete);
  } else {
    const partition = getMemTable().get(EVENT_WINNERS_PK);
    if (partition) {
      for (const sk of Array.from(partition.keys())) {
        if (sk.startsWith("WINNER#")) {
          partition.delete(sk);
        }
      }
    }
  }

  const cleanId = sanitizeGameId(gameId ?? "");
  if (cleanId) {
    await removePlayersFromGameWinners({
      doc,
      gameId: cleanId,
      playerIdsToRemove: "ALL",
    });
    return getGameState(cleanId);
  }

  return undefined;
}

/**
 * REMOVE_PLAYER (Admin):
 * Deletes `PLAYER#${playerId}`, releases `SIG#${signature}`, frees all 8
 * `LINE#...` winning line locks and any `DEVICE#...` lock owned by that player,
 * and removes them from `METADATA.winners` if applicable.
 */
export async function removePlayerFromGame(params: {
  gameId: string;
  playerId: string;
}): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(params.gameId);
  const cleanPlayerId = params.playerId.trim();
  if (!cleanId || !cleanPlayerId) {
    throw new Error("gameId y playerId son obligatorios.");
  }

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const playerSk = `PLAYER#${cleanPlayerId}`;

  if (doc) {
    const playerRes = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: playerSk },
      })
    );
    const player = (playerRes.Item as PlayerItem | undefined) ?? null;

    const keysToDelete = new Map<string, { PK: string; SK: string }>();
    keysToDelete.set(playerSk, { PK: pk, SK: playerSk });
    if (player?.signature) {
      const sigSk = `SIG#${player.signature}`;
      keysToDelete.set(sigSk, { PK: pk, SK: sigSk });
    }

    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk",
          ProjectionExpression: "PK, SK, playerId",
          ExpressionAttributeValues: { ":pk": pk },
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        const sk = String(item.SK ?? "");
        const ownerId = String(item.playerId ?? "");
        if (
          ownerId === cleanPlayerId &&
          (sk.startsWith("SIG#") ||
            sk.startsWith("LINE#") ||
            sk.startsWith("DEVICE#"))
        ) {
          keysToDelete.set(sk, { PK: pk, SK: sk });
        }
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    await batchDeleteKeys(doc, Array.from(keysToDelete.values()));
  } else {
    const partition = getMemTable().get(pk);
    if (partition) {
      const player = partition.get(playerSk) as PlayerItem | undefined;
      partition.delete(playerSk);
      if (player?.signature) {
        partition.delete(`SIG#${player.signature}`);
      }
      for (const [sk, item] of Array.from(partition.entries())) {
        if (
          (sk.startsWith("SIG#") ||
            sk.startsWith("LINE#") ||
            sk.startsWith("DEVICE#")) &&
          "playerId" in item &&
          item.playerId === cleanPlayerId
        ) {
          partition.delete(sk);
        }
      }
    }
  }

  await removePlayersFromGameWinners({
    doc,
    gameId: cleanId,
    playerIdsToRemove: new Set([cleanPlayerId]),
  });

  return getGameState(cleanId);
}

// ============================================================================
// Core Single-Table Operations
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
      historicalWinners: [],
      serverTime: Date.now(),
    };
  }

  let metadata: GameMetadataItem | null = null;
  const players: PlayerItem[] = [];

  const [_, historicalWinners] = await Promise.all([
    (async () => {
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
    })(),
    listHistoricalWinners(),
  ]);

  void _;

  if (!metadata) {
    return {
      exists: false,
      gameId: cleanId,
      storageMode,
      metadata: null,
      players: [],
      claims: [],
      historicalWinners,
      serverTime: Date.now(),
    };
  }

  const resolvedMeta = metadata as GameMetadataItem;

  players.sort((a, b) => a.cartonNumber - b.cartonNumber);

  const claims = players
    .filter((p) => p.hasClaimedLoteria && p.claimStatus === "pending")
    .sort((a, b) => (a.claimedAt ?? 0) - (b.claimedAt ?? 0));

  const totalDeckCount =
    resolvedMeta.calledCards.length + resolvedMeta.remainingDeck.length ||
    elementos.length;

  return {
    exists: true,
    gameId: cleanId,
    storageMode,
    metadata: {
      gameId: resolvedMeta.gameId,
      sessionId: resolvedMeta.sessionId,
      activeRoundId: resolvedMeta.activeRoundId,
      roundNumber: Number(resolvedMeta.roundNumber ?? 1),
      status: resolvedMeta.status,
      winMode: resolvedMeta.winMode,
      calledCards: resolvedMeta.calledCards ?? [],
      remainingCount: (resolvedMeta.remainingDeck ?? []).length,
      totalDeckCount,
      currentCardId: resolvedMeta.currentCardId ?? null,
      winners: resolvedMeta.winners ?? {},
      qrVisible: resolvedMeta.qrVisible !== false,
      createdAt: resolvedMeta.createdAt,
      updatedAt: resolvedMeta.updatedAt,
    },
    players,
    claims,
    historicalWinners,
    serverTime: Date.now(),
  };
}

/**
 * CREATE_OR_RESET_GAME:
 * Starts or resets a round under `PK: GAME#${gameId}`, incrementing `roundNumber`
 * and clearing calledCards, remainingDeck, usedSignatures & players.
 * NEVER touches `PK: EVENT#TRITECH_LOTERIA` historical winner records.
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
  const nextRoundNumber = existingMeta
    ? Number(existingMeta.roundNumber ?? 1) + 1
    : 1;

  const newMeta: GameMetadataItem = {
    PK: pk,
    SK: "METADATA",
    entityType: "METADATA",
    gameId: cleanId,
    sessionId:
      keepPlayers && existingMeta ? existingMeta.sessionId : generateId("ses"),
    activeRoundId: generateId("rnd"),
    roundNumber: nextRoundNumber,
    status: "WAITING",
    winMode: nextWinMode,
    calledCards: [],
    remainingDeck,
    currentCardId: null,
    nextCartonNumber:
      keepPlayers && existingMeta ? existingMeta.nextCartonNumber : 1,
    winners: {},
    qrVisible: existingMeta?.qrVisible !== false,
    createdAt: existingMeta?.createdAt ?? now,
    updatedAt: now,
  };

  if (doc) {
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
 * TOGGLE_QR:
 * Persists `qrVisible` in `GAME#${gameId} | SK: METADATA` so `/proyector`
 * and `/control-admin` stay strictly synchronized across reloads and polls.
 */
export async function setGameQrVisible(
  gameId: string,
  qrVisible: boolean
): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(gameId);
  if (!cleanId) throw new Error("El ID de partida (gameId) es obligatorio.");

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();
  const value = Boolean(qrVisible);

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression: "SET qrVisible = :qr, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":qr": value,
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
      qrVisible: value,
      updatedAt: now,
    });
  }

  return getGameState(cleanId);
}

/**
 * SET_ROUND_NUMBER (Admin):
 * Manually sets `roundNumber` on `GAME#${gameId} | SK: METADATA`.
 */
export async function setGameRoundNumber(
  gameId: string,
  roundNumber: number
): Promise<GameStateResponse> {
  const cleanId = sanitizeGameId(gameId);
  if (!cleanId) throw new Error("El ID de partida (gameId) es obligatorio.");

  const parsed = Math.floor(Number(roundNumber));
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 999) {
    throw new Error("El número de ronda debe estar entre 1 y 999.");
  }

  const doc = getDynamoDocClient();
  const pk = gamePk(cleanId);
  const now = Date.now();

  if (doc) {
    await doc.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
        UpdateExpression: "SET roundNumber = :round, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":round": parsed,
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
      roundNumber: parsed,
      updatedAt: now,
    });
  }

  return getGameState(cleanId);
}

/**
 * HARD_RESET_EVENT (Admin):
 * Restores the event cleanly to Round 1:
 * 1. Sets `roundNumber = 1`, `status = "WAITING"`, `calledCards = []`, full shuffled 24-card deck, `winners = {}`, `qrVisible = true`.
 * 2. Deletes ALL `PLAYER#*`, `SIG#*`, `LINE#*` and `DEVICE#*` items in `GAME#${gameId}`.
 * 3. Optionally clears all historical winners under `EVENT#TRITECH_LOTERIA`.
 */
export async function hardResetEvent(params: {
  gameId: string;
  winMode?: WinMode;
  clearHistoricalWinners?: boolean;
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

  const freshMeta: GameMetadataItem = {
    PK: pk,
    SK: "METADATA",
    entityType: "METADATA",
    gameId: cleanId,
    sessionId: generateId("ses"),
    activeRoundId: generateId("rnd"),
    roundNumber: 1,
    status: "WAITING",
    winMode: nextWinMode,
    calledCards: [],
    remainingDeck,
    currentCardId: null,
    nextCartonNumber: 1,
    winners: {},
    qrVisible: true,
    createdAt: now,
    updatedAt: now,
  };

  if (doc) {
    const keysToDelete: Array<{ PK: string; SK: string }> = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk",
          ProjectionExpression: "PK, SK",
          ExpressionAttributeValues: { ":pk": pk },
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        const sk = String(item.SK ?? "");
        if (sk !== "METADATA") {
          keysToDelete.push({ PK: String(item.PK), SK: sk });
        }
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    await batchDeleteKeys(doc, keysToDelete);

    await doc.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: freshMeta,
      })
    );
  } else {
    const partition = getMemPartition(pk);
    partition.clear();
    partition.set("METADATA", freshMeta);
  }

  if (params.clearHistoricalWinners) {
    await clearAllHistoricalWinners();
  }

  return getGameState(cleanId);
}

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

async function loadUsedSignaturesAndLines(
  doc: DynamoDBDocumentClient | null,
  pk: string
): Promise<{
  usedBoardSignatures: Set<string>;
  usedLineSignatures: Set<string>;
}> {
  const usedBoardSignatures = new Set<string>();
  const usedLineSignatures = new Set<string>();

  if (doc) {
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "PK = :pk",
          ProjectionExpression: "SK",
          ExpressionAttributeValues: { ":pk": pk },
          ExclusiveStartKey: lastKey,
        })
      );
      for (const item of res.Items ?? []) {
        const sk = String(item.SK ?? "");
        if (sk.startsWith("SIG#")) {
          usedBoardSignatures.add(sk.slice(4));
        } else if (sk.startsWith("LINE#")) {
          usedLineSignatures.add(sk.slice(5));
        }
      }
      lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);
  } else {
    const partition = getMemTable().get(pk);
    if (partition) {
      for (const sk of partition.keys()) {
        if (sk.startsWith("SIG#")) {
          usedBoardSignatures.add(sk.slice(4));
        } else if (sk.startsWith("LINE#")) {
          usedLineSignatures.add(sk.slice(5));
        }
      }
    }
  }

  return { usedBoardSignatures, usedLineSignatures };
}

export async function joinGameWithUniqueCarton(params: {
  gameId: string;
  playerName: string;
  department?: string;
  deviceId?: string;
}): Promise<{
  player: PlayerItem;
  sessionId: string;
  activeRoundId: string;
}> {
  const cleanId = sanitizeGameId(params.gameId);
  const playerName = sanitizeName(params.playerName);
  const department = sanitizeName(params.department ?? "") || "General";
  const cleanDeviceId = (params.deviceId ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 48);

  if (!cleanId) throw new Error("Código de partida inválido.");
  if (!playerName) {
    throw new Error("Ingresa tu nombre completo para continuar.");
  }

  const { elementos } = scanLocalAssets();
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
    throw new Error("La partida no existe. Escanea el código QR oficial del evento.");
  }

  // Layer 3: Check if this physical device already owns a carton in this round
  const findExistingDevicePlayer = async (): Promise<PlayerItem | null> => {
    if (!cleanDeviceId) return null;
    const deviceSk = `DEVICE#${cleanDeviceId}`;
    let lock: DeviceLockItem | null = null;
    if (doc) {
      const lockRes = await doc.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: deviceSk },
        })
      );
      lock = (lockRes.Item as DeviceLockItem) ?? null;
    } else {
      lock = (getMemTable().get(pk)?.get(deviceSk) as DeviceLockItem) ?? null;
    }
    if (!lock?.playerId) return null;

    const playerSk = `PLAYER#${lock.playerId}`;
    if (doc) {
      const pRes = await doc.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: pk, SK: playerSk },
        })
      );
      return (pRes.Item as PlayerItem) ?? null;
    }
    return (getMemTable().get(pk)?.get(playerSk) as PlayerItem) ?? null;
  };

  const alreadyJoined = await findExistingDevicePlayer();
  if (alreadyJoined) {
    return {
      player: alreadyJoined,
      sessionId: meta.sessionId,
      activeRoundId: meta.activeRoundId,
    };
  }

  if (meta.status === "FINISHED") {
    throw new Error("Esta ronda ya finalizó. Espera la siguiente ronda.");
  }

  const playerId = generateId("ply");
  let reservedGrid: LoteriaCard[] | null = null;
  let reservedBoard: string[] | null = null;
  let reservedSignature: string | null = null;

  // Layers 1 + 2 + 3: Atomically reserve 1 unique 9-card board (SIG#),
  // all 8 unique 3-in-a-row winning lines (LINE#), and the device lock (DEVICE#)
  // in a single DynamoDB TransactWriteCommand.
  for (let attempt = 0; attempt < MAX_TX_RETRIES; attempt++) {
    const { usedBoardSignatures, usedLineSignatures } =
      await loadUsedSignaturesAndLines(doc, pk);

    const candidate = generateDisjointUniqueCarton({
      deck: elementos,
      usedBoardSignatures,
      usedLineSignatures,
    });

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

    const lineItems: LineSignatureItem[] = candidate.strictDisjointLines
      ? candidate.lineSignatures.map((lineSig) => ({
          PK: pk,
          SK: `LINE#${lineSig}`,
          entityType: "LINE_SIGNATURE",
          gameId: cleanId,
          lineSignature: lineSig,
          playerId,
          createdAt: now,
        }))
      : [];

    const deviceItem: DeviceLockItem | null = cleanDeviceId
      ? {
          PK: pk,
          SK: `DEVICE#${cleanDeviceId}`,
          entityType: "DEVICE_LOCK",
          gameId: cleanId,
          deviceId: cleanDeviceId,
          playerId,
          createdAt: now,
        }
      : null;

    if (doc) {
      const transactItems = [
        {
          Put: {
            TableName: TABLE_NAME,
            Item: sigItem,
            ConditionExpression:
              "attribute_not_exists(PK) AND attribute_not_exists(SK)",
          },
        },
        ...lineItems.map((lineItem) => ({
          Put: {
            TableName: TABLE_NAME,
            Item: lineItem,
            ConditionExpression:
              "attribute_not_exists(PK) AND attribute_not_exists(SK)",
          },
        })),
        ...(deviceItem
          ? [
              {
                Put: {
                  TableName: TABLE_NAME,
                  Item: deviceItem,
                  ConditionExpression:
                    "attribute_not_exists(PK) AND attribute_not_exists(SK)",
                },
              },
            ]
          : []),
      ];

      try {
        await doc.send(
          new TransactWriteCommand({
            TransactItems: transactItems,
          })
        );
        reservedGrid = candidate.grid;
        reservedBoard = candidate.board;
        reservedSignature = candidate.signature;
        break;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (
          name === "TransactionCanceledException" ||
          name === "ConditionalCheckFailedException"
        ) {
          // Check if concurrent double-tap from same device already succeeded
          const concurrentSelf = await findExistingDevicePlayer();
          if (concurrentSelf) {
            return {
              player: concurrentSelf,
              sessionId: meta.sessionId,
              activeRoundId: meta.activeRoundId,
            };
          }
          continue; // Board or line collided concurrently -> refresh & retry
        }
        throw err;
      }
    } else {
      const partition = getMemPartition(pk);
      if (partition.has(sigSk)) continue;
      if (lineItems.some((l) => partition.has(l.SK))) continue;
      if (deviceItem && partition.has(deviceItem.SK)) {
        const concurrentSelf = await findExistingDevicePlayer();
        if (concurrentSelf) {
          return {
            player: concurrentSelf,
            sessionId: meta.sessionId,
            activeRoundId: meta.activeRoundId,
          };
        }
        continue;
      }
      partition.set(sigSk, sigItem);
      for (const l of lineItems) partition.set(l.SK, l);
      if (deviceItem) partition.set(deviceItem.SK, deviceItem);
      reservedGrid = candidate.grid;
      reservedBoard = candidate.board;
      reservedSignature = candidate.signature;
      break;
    }
  }

  if (!reservedGrid || !reservedBoard || !reservedSignature) {
    throw new Error(
      "No fue posible reservar un cartón único sin líneas repetidas. Intenta nuevamente."
    );
  }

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

export class CardNotCalledError extends Error {
  constructor(message = "La carta aún no ha sido cantada") {
    super(message);
    this.name = "CardNotCalledError";
  }
}

/**
 * POST /api/game/mark:
 * Strictly verifies against `GAME#${gameId} / METADATA` in DynamoDB that the
 * tapped `cardId` (and every ID in `markedIds`) is genuinely inside `calledCards`.
 * Throws `CardNotCalledError` (HTTP 400) if any uncalled card is attempted.
 */
export async function updatePlayerMarks(params: {
  gameId: string;
  playerId: string;
  cardId?: string;
  markedIds: string[];
}): Promise<{ markedIds: string[] }> {
  const cleanId = sanitizeGameId(params.gameId);
  const pk = gamePk(cleanId);
  const sk = `PLAYER#${params.playerId}`;
  const uniqueMarks = Array.from(new Set(params.markedIds.map(String)));
  const now = Date.now();
  const doc = getDynamoDocClient();

  let meta: GameMetadataItem | null = null;
  if (doc) {
    const metaRes = await doc.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: pk, SK: "METADATA" },
      })
    );
    meta = (metaRes.Item as GameMetadataItem) ?? null;
  } else {
    meta =
      (getMemTable().get(pk)?.get("METADATA") as GameMetadataItem) ?? null;
  }

  if (!meta) {
    throw new Error("La partida no existe.");
  }

  const calledSet = new Set(meta.calledCards ?? []);

  // Strict server-side lock: reject if specific cardId or any markedId has not been called yet
  if (params.cardId && uniqueMarks.includes(params.cardId)) {
    if (!calledSet.has(params.cardId)) {
      throw new CardNotCalledError("La carta aún no ha sido cantada");
    }
  }

  for (const id of uniqueMarks) {
    if (!calledSet.has(id)) {
      throw new CardNotCalledError("La carta aún no ha sido cantada");
    }
  }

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

  return { markedIds: uniqueMarks };
}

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

  const calledSet = new Set(meta.calledCards);
  // Only allow marked IDs that are both on the player's board AND genuinely called
  const candidateMarks = params.markedIds ?? player.markedIds;
  const finalMarkedIds = Array.from(
    new Set(
      candidateMarks.filter(
        (id) => player!.board.includes(id) && calledSet.has(id)
      )
    )
  );

  const audit = evaluatePlayerAudit({
    board: player.board,
    markedIds: finalMarkedIds,
    calledCards: finalMarkedIds,
    deck: elementos,
    winMode: meta.winMode,
  });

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
        "Las piezas ya salieron, pero faltaron casillas por marcar en el cartón.";
    } else if (meta.winMode === "THREE_IN_A_ROW") {
      claimReason =
        "Ninguna fila, columna ni diagonal tiene sus 3 piezas cantadas.";
    } else {
      claimReason = `Faltan ${serverCalledAudit.invalidCount} de 9 piezas por salir para Cartón lleno.`;
    }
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
 * When approved, saves winner to both current round METADATA AND persistent
 * cross-round history (`PK: EVENT#TRITECH_LOTERIA`, `SK: WINNER#${ts}#${playerId}`).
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
    const existingWinners = Object.values(meta.winners ?? {});
    if (existingWinners.length > 0) {
      throw new Error(
        `Esta ronda ya tiene ganador único (${existingWinners[0].playerName}). Inicia una nueva ronda para continuar.`
      );
    }

    const place: WinnerPlace = 1;
    const roundNumber = Number(meta.roundNumber ?? 1);

    const winnerEntry: WinnerEntry = {
      place,
      playerId: player.playerId,
      playerName: player.playerName,
      department: player.department,
      cartonNumber: player.cartonNumber,
      winMode: meta.winMode,
      roundNumber,
      confirmedAt: now,
    };
    const nextWinners = {
      "1": winnerEntry,
    };

    const historicalRecord: HistoricalWinnerItem = {
      PK: EVENT_WINNERS_PK,
      SK: `WINNER#${now}#${player.playerId}`,
      entityType: "HISTORICAL_WINNER",
      playerId: player.playerId,
      playerName: player.playerName,
      department: player.department,
      gameId: cleanId,
      roundNumber,
      winMode: meta.winMode,
      cartonNumber: player.cartonNumber,
      place,
      wonAt: new Date(now).toISOString(),
      prizeDelivered: false,
    };

    if (doc) {
      // Find any other pending claims in this round and close them so strictly 1 winner exists
      const otherPendingPlayers: PlayerItem[] = [];
      let lastKey: Record<string, unknown> | undefined;
      do {
        const res = await doc.send(
          new QueryCommand({
            TableName: TABLE_NAME,
            KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
            ExpressionAttributeValues: { ":pk": pk, ":prefix": "PLAYER#" },
            ExclusiveStartKey: lastKey,
          })
        );
        for (const item of res.Items ?? []) {
          const p = item as PlayerItem;
          if (
            p.playerId !== player.playerId &&
            p.hasClaimedLoteria &&
            p.claimStatus === "pending"
          ) {
            otherPendingPlayers.push(p);
          }
        }
        lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
      } while (lastKey);

      await Promise.all([
        doc.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { PK: pk, SK: "METADATA" },
            UpdateExpression:
              "SET winners = :w, #st = :finished, updatedAt = :now",
            ExpressionAttributeNames: { "#st": "status" },
            ExpressionAttributeValues: {
              ":w": nextWinners,
              ":finished": "FINISHED",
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
        doc.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: historicalRecord,
          })
        ),
        ...otherPendingPlayers.map((other) =>
          doc.send(
            new UpdateCommand({
              TableName: TABLE_NAME,
              Key: { PK: pk, SK: other.SK },
              UpdateExpression:
                "SET hasClaimedLoteria = :f, claimStatus = :rejected, resolvedAt = :now, updatedAt = :now",
              ExpressionAttributeValues: {
                ":f": false,
                ":rejected": "rejected",
                ":now": now,
              },
            })
          )
        ),
      ]);
    } else {
      const partition = getMemPartition(pk);
      partition.set("METADATA", {
        ...meta,
        status: "FINISHED",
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
      for (const [itemSk, item] of partition.entries()) {
        if (itemSk.startsWith("PLAYER#") && itemSk !== sk) {
          const other = item as PlayerItem;
          if (other.hasClaimedLoteria && other.claimStatus === "pending") {
            partition.set(itemSk, {
              ...other,
              hasClaimedLoteria: false,
              claimStatus: "rejected",
              resolvedAt: now,
              updatedAt: now,
            });
          }
        }
      }
      getMemPartition(EVENT_WINNERS_PK).set(
        historicalRecord.SK,
        historicalRecord
      );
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
