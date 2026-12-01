import type {
  AuditCellEvaluation,
  AuditSummary,
  AuditVerdictLabel,
  HistoricalWinnerItem,
  LoteriaCard,
  PlayerItem,
  WinMode,
  WinnerEntry,
  WinnerPlace,
} from "@/types/game";

const BOARD_SIZE = 9;

/**
 * All 8 winning 3-in-a-row patterns on a 3x3 board (indices 0..8):
 * - Rows: [0,1,2], [3,4,5], [6,7,8]
 * - Columns: [0,3,6], [1,4,7], [2,5,8]
 * - Diagonals: [0,4,8], [2,4,6]
 */
export const THREE_IN_A_ROW_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function formatWinModeLabel(winMode: WinMode): string {
  return winMode === "THREE_IN_A_ROW" ? "3 en Línea" : "Cartón Lleno";
}

export function formatWinModeDescription(winMode: WinMode): string {
  return winMode === "THREE_IN_A_ROW"
    ? "Completa cualquier fila, columna o diagonal (3 casillas)"
    : "Completa las 9 casillas de tu cartón 3×3";
}

/**
 * Evaluates the player's local marked cells against the active WinMode
 * to determine if their "¡CANTAR LOTERÍA!" button should light up as ready.
 */
export function evaluateLocalWinReadiness(
  board: readonly string[],
  markedIds: readonly string[],
  winMode: WinMode
): {
  isReady: boolean;
  completedLines: number[][];
  highlightedIndices: Set<number>;
  progressText: string;
} {
  const markedSet = new Set(markedIds);

  if (winMode === "FULL_CARD") {
    const markedCount = board.filter((id) => markedSet.has(id)).length;
    const isReady = board.length === BOARD_SIZE && markedCount === BOARD_SIZE;
    return {
      isReady,
      completedLines: isReady ? [[0, 1, 2, 3, 4, 5, 6, 7, 8]] : [],
      highlightedIndices: isReady
        ? new Set([0, 1, 2, 3, 4, 5, 6, 7, 8])
        : new Set(),
      progressText: `${markedCount}/${BOARD_SIZE}`,
    };
  }

  const completedLines: number[][] = [];
  const highlightedIndices = new Set<number>();

  for (const line of THREE_IN_A_ROW_LINES) {
    if (line.every((idx) => board[idx] && markedSet.has(board[idx]))) {
      completedLines.push([...line]);
      line.forEach((idx) => highlightedIndices.add(idx));
    }
  }

  const markedCount = board.filter((id) => markedSet.has(id)).length;
  return {
    isReady: completedLines.length > 0,
    completedLines,
    highlightedIndices,
    progressText:
      completedLines.length > 0
        ? `¡${completedLines.length} ${completedLines.length === 1 ? "línea" : "líneas"}!`
        : `${markedCount}/${BOARD_SIZE}`,
  };
}

/**
 * Real-time anti-cheat validator:
 * Compares the player's 9 server-authoritative board cards strictly against
 * `calledCards` stored in Firebase AND the active `winMode`.
 */
export function evaluatePlayerAudit(params: {
  board: readonly string[];
  markedIds: readonly string[];
  calledCards: readonly string[];
  deck: readonly LoteriaCard[];
  winMode: WinMode;
}): AuditSummary {
  const { board, markedIds, calledCards, deck, winMode } = params;

  const calledOrderMap = new Map<string, number>();
  calledCards.forEach((id, idx) => {
    calledOrderMap.set(id, idx + 1);
  });

  const cardMap = buildCardMap(deck);
  const markedSet = new Set<string>(markedIds);

  // Determine genuinely valid 3-in-a-row lines (all 3 cards MUST be in calledCards)
  const validLines: number[][] = [];
  const winningIndexSet = new Set<number>();

  if (winMode === "THREE_IN_A_ROW") {
    for (const line of THREE_IN_A_ROW_LINES) {
      const lineAllCalled = line.every(
        (idx) => board[idx] !== undefined && calledOrderMap.has(board[idx])
      );
      if (lineAllCalled) {
        validLines.push([...line]);
        line.forEach((idx) => winningIndexSet.add(idx));
      }
    }
  } else {
    const allNineCalled =
      board.length === BOARD_SIZE &&
      board.every((cardId) => calledOrderMap.has(cardId));
    if (allNineCalled) {
      for (let i = 0; i < BOARD_SIZE; i++) winningIndexSet.add(i);
    }
  }

  let validCount = 0;
  let invalidCount = 0;
  let falseMarkCount = 0;
  const missingCardNames: string[] = [];

  const cells: AuditCellEvaluation[] = board.map((cardId, index) => {
    const card = cardMap.get(cardId);
    const calledOrder = calledOrderMap.get(cardId) ?? null;
    const wasCalled = calledOrder !== null;
    const isMarked = markedSet.has(cardId);

    let verdict: AuditCellEvaluation["verdict"];
    if (wasCalled) {
      verdict = "valid";
      validCount++;
    } else {
      invalidCount++;
      missingCardNames.push(card?.nombre ?? cardId);
      if (isMarked) {
        verdict = "error_marked";
        falseMarkCount++;
      } else {
        verdict = "missing";
      }
    }

    return {
      index,
      cardId,
      card,
      wasCalled,
      isMarked,
      calledOrder,
      isPartOfWinningLine: winningIndexSet.has(index),
      verdict,
    };
  });

  const isValidLoteria =
    winMode === "THREE_IN_A_ROW"
      ? validLines.length > 0
      : board.length === BOARD_SIZE && validCount === BOARD_SIZE;

  let verdictLabel: AuditVerdictLabel;
  if (isValidLoteria) {
    verdictLabel =
      winMode === "THREE_IN_A_ROW"
        ? "GANADOR VÁLIDO - 3 EN LÍNEA"
        : "GANADOR VÁLIDO - CARTÓN LLENO";
  } else {
    verdictLabel = "INVÁLIDO / FALTAN CARTAS POR SALIR";
  }

  return {
    winMode,
    cells,
    validLines,
    winningCellIndices: Array.from(winningIndexSet),
    validCount,
    invalidCount,
    falseMarkCount,
    missingCardNames,
    isValidLoteria,
    verdictLabel,
  };
}

export function getNextAvailablePlace(
  winners: Record<string, WinnerEntry>
): WinnerPlace | null {
  const taken = new Set(Object.values(winners).map((w) => w.place));
  if (!taken.has(1)) return 1;
  if (!taken.has(2)) return 2;
  if (!taken.has(3)) return 3;
  return null;
}

export function buildCardMap(
  deck: readonly LoteriaCard[]
): Map<string, LoteriaCard> {
  const map = new Map<string, LoteriaCard>();
  for (const card of deck) {
    map.set(card.id, card);
  }
  return map;
}

function normalizePersonKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Checks the cross-round persistent history (`EVENT#TRITECH_LOTERIA`) to detect
 * if a player claiming Lotería has already won in a previous round.
 */
export function findPriorWinsForPlayer(
  player: Pick<PlayerItem, "playerId" | "playerName">,
  historicalWinners: readonly HistoricalWinnerItem[]
): HistoricalWinnerItem[] {
  const targetName = normalizePersonKey(player.playerName);
  return historicalWinners.filter((w) => {
    if (w.playerId === player.playerId) return true;
    return targetName.length > 0 && normalizePersonKey(w.playerName) === targetName;
  });
}
