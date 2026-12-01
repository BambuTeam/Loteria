import type { LoteriaCard, StoredPlayerSession } from "@/types/game";

export const BOARD_SIZE = 9; // 3x3 rapid corporate format
export const PLAYER_SESSION_STORAGE_KEY = "tritech_fuchs_loteria_dynamo_3x3_v1";
export const PLAYER_DEVICE_ID_STORAGE_KEY = "tritech_fuchs_loteria_device_id_v1";

/**
 * All 8 winning 3-in-a-row line index triples on a 3x3 board.
 */
export const BOARD_WINNING_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/**
 * Unbiased Fisher-Yates shuffle using crypto.getRandomValues when available.
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      crypto.getRandomValues(buffer);
      val = buffer[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Canonical order-independent signature for a 3x3 (9-card) board:
 * sorts the 9 card IDs lexicographically and joins with "__" (`id1__id2__...__id9`).
 */
export function computeCanonicalSignature(cardIds: readonly string[]): string {
  return [...cardIds].sort((a, b) => a.localeCompare(b)).join("__");
}

/**
 * Extracts the 8 canonical sorted 3-card winning line signatures (`a__b__c`)
 * for a given 9-card 3x3 board.
 */
export function computeBoardLineSignatures(boardIds: readonly string[]): string[] {
  return BOARD_WINNING_LINES.map(([a, b, c]) =>
    [boardIds[a], boardIds[b], boardIds[c]]
      .sort((x, y) => x.localeCompare(y))
      .join("__")
  );
}

/**
 * Generates a single 3x3 carton candidate (9 unique cards + 8 line signatures) using Fisher-Yates.
 */
export function generateCandidateCarton(deck: readonly LoteriaCard[]): {
  grid: LoteriaCard[];
  board: string[];
  signature: string;
  lineSignatures: string[];
} {
  if (deck.length < BOARD_SIZE) {
    throw new Error(
      `Se requieren al menos ${BOARD_SIZE} elementos en /public/elementos para generar un cartón 3×3 (actualmente: ${deck.length}).`
    );
  }
  const shuffledCards = fisherYatesShuffle(deck);
  const grid = shuffledCards.slice(0, BOARD_SIZE);
  const board = grid.map((card) => card.id);
  const signature = computeCanonicalSignature(board);
  const lineSignatures = computeBoardLineSignatures(board);
  return { grid, board, signature, lineSignatures };
}

/**
 * Generates a 3x3 carton guaranteed to have:
 * 1) A 100% unique 9-card canonical signature (never in `usedBoardSignatures`)
 * 2) ZERO shared 3-in-a-row winning lines with any existing player (`strictDisjointLines: true`),
 *    eliminating simultaneous tie winners in 3-in-a-row mode.
 * If the room exceeds ~200+ simultaneous players where disjoint line space saturates,
 * gracefully falls back to minimum-overlap while STILL strictly enforcing unique 9-card board.
 */
export function generateDisjointUniqueCarton(params: {
  deck: readonly LoteriaCard[];
  usedBoardSignatures: ReadonlySet<string>;
  usedLineSignatures: ReadonlySet<string>;
  maxDisjointAttempts?: number;
}): {
  grid: LoteriaCard[];
  board: string[];
  signature: string;
  lineSignatures: string[];
  strictDisjointLines: boolean;
} {
  const maxAttempts = params.maxDisjointAttempts ?? 2500;
  let bestFallback: {
    grid: LoteriaCard[];
    board: string[];
    signature: string;
    lineSignatures: string[];
    overlapCount: number;
  } | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = generateCandidateCarton(params.deck);
    if (params.usedBoardSignatures.has(candidate.signature)) {
      continue;
    }

    let overlapCount = 0;
    for (const lineSig of candidate.lineSignatures) {
      if (params.usedLineSignatures.has(lineSig)) {
        overlapCount++;
      }
    }

    if (overlapCount === 0) {
      return { ...candidate, strictDisjointLines: true };
    }

    if (!bestFallback || overlapCount < bestFallback.overlapCount) {
      bestFallback = { ...candidate, overlapCount };
    }
  }

  if (bestFallback) {
    return {
      grid: bestFallback.grid,
      board: bestFallback.board,
      signature: bestFallback.signature,
      lineSignatures: bestFallback.lineSignatures,
      strictDisjointLines: false,
    };
  }

  throw new Error(
    "No se pudo generar un cartón 3×3 único sin duplicados en esta ronda."
  );
}

// ============================================================================
// Mobile localStorage Persistence & Device Identity Helpers
// ============================================================================

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(PLAYER_DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const fresh =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `dev_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(PLAYER_DEVICE_ID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return "";
  }
}

export function loadPlayerSessionLocal(
  expectedGameId?: string | null
): StoredPlayerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PLAYER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPlayerSession;
    if (
      !parsed?.playerId ||
      !parsed?.gameId ||
      !Array.isArray(parsed.board) ||
      parsed.board.length !== BOARD_SIZE ||
      !Array.isArray(parsed.grid) ||
      parsed.grid.length !== BOARD_SIZE ||
      typeof parsed.signature !== "string"
    ) {
      return null;
    }
    if (expectedGameId && parsed.gameId !== expectedGameId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePlayerSessionLocal(session: StoredPlayerSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(PLAYER_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        PLAYER_SESSION_STORAGE_KEY,
        JSON.stringify(session)
      );
    }
  } catch {
    // Ignore storage errors
  }
}
