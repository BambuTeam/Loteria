import type { LoteriaCard, StoredPlayerSession } from "@/types/game";

export const BOARD_SIZE = 9; // 3x3 rapid corporate format
export const PLAYER_SESSION_STORAGE_KEY = "tritech_fuchs_loteria_dynamo_3x3_v1";

/**
 * Unbiased Fisher-Yates shuffle using crypto.getRandomValues when available.
 * Guarantees uniform distribution and zero duplicate elements.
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
 * Generates a single 3x3 carton candidate (9 unique cards) using Fisher-Yates.
 */
export function generateCandidateCarton(deck: readonly LoteriaCard[]): {
  grid: LoteriaCard[];
  board: string[];
  signature: string;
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
  return { grid, board, signature };
}

// ============================================================================
// Mobile localStorage Persistence Helpers
// ============================================================================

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
