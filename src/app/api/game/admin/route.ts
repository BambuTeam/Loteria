import { NextRequest, NextResponse } from "next/server";
import {
  clearAllHistoricalWinners,
  createOrResetGame,
  deleteHistoricalWinner,
  drawNextGameCard,
  getGameState,
  hardResetEvent,
  removePlayerFromGame,
  resolvePlayerClaim,
  setGameQrVisible,
  setGameRoundNumber,
  setGameWinMode,
  toggleHistoricalWinnerPrize,
} from "@/lib/dynamoRepository";
import type { WinMode, WinnerPlace } from "@/types/game";

export const dynamic = "force-dynamic";

function isAuthorizedAdmin(request: NextRequest): boolean {
  const expectedPin = process.env.ADMIN_PIN?.trim() || "TRITECH2026";
  const providedPin = request.headers.get("x-admin-pin")?.trim() || "";
  return providedPin.length > 0 && providedPin === expectedPin;
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { error: "PIN de administrador inválido o no autorizado." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: string;
      gameId?: string;
      winMode?: WinMode;
      keepPlayers?: boolean;
      regenerateCartons?: boolean;
      playerId?: string;
      decision?: "approve" | "reject";
      place?: WinnerPlace;
      winnerSk?: string;
      prizeDelivered?: boolean;
      qrVisible?: boolean;
      roundNumber?: number;
      clearHistoricalWinners?: boolean;
    };

    const action = body.action;

    if (action === "VERIFY_PIN") {
      return NextResponse.json({ ok: true });
    }

    const gameId = body.gameId ?? "";

    switch (action) {
      case "CREATE_OR_RESET_GAME": {
        const state = await createOrResetGame({
          gameId,
          winMode: body.winMode,
          keepPlayers: Boolean(body.keepPlayers),
          regenerateCartons: Boolean(body.regenerateCartons),
        });
        return NextResponse.json({ ok: true, state });
      }

      case "START_NEW_ROUND":
      case "RESET_ROUND": {
        const state = await createOrResetGame({
          gameId,
          winMode: body.winMode,
          keepPlayers: true,
          regenerateCartons: true,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "SET_WIN_MODE": {
        if (body.winMode !== "THREE_IN_A_ROW" && body.winMode !== "FULL_CARD") {
          return NextResponse.json(
            { error: "winMode debe ser THREE_IN_A_ROW o FULL_CARD." },
            { status: 400 }
          );
        }
        const state = await setGameWinMode(gameId, body.winMode);
        return NextResponse.json({ ok: true, state });
      }

      case "DRAW_CARD": {
        const result = await drawNextGameCard(gameId);
        return NextResponse.json({
          ok: true,
          drawnCardId: result.drawnCardId,
          state: result.state,
        });
      }

      case "RESOLVE_CLAIM": {
        if (
          !body.playerId ||
          (body.decision !== "approve" && body.decision !== "reject")
        ) {
          return NextResponse.json(
            { error: "Parámetros inválidos para RESOLVE_CLAIM." },
            { status: 400 }
          );
        }
        const state = await resolvePlayerClaim({
          gameId,
          playerId: body.playerId,
          decision: body.decision,
          place: body.place,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "TOGGLE_PRIZE_DELIVERED": {
        if (!body.winnerSk || typeof body.prizeDelivered !== "boolean") {
          return NextResponse.json(
            { error: "winnerSk y prizeDelivered son obligatorios." },
            { status: 400 }
          );
        }
        await toggleHistoricalWinnerPrize({
          winnerSk: body.winnerSk,
          prizeDelivered: body.prizeDelivered,
        });
        const state = gameId ? await getGameState(gameId) : undefined;
        return NextResponse.json({ ok: true, state });
      }

      case "DELETE_WINNER": {
        if (!body.winnerSk) {
          return NextResponse.json(
            { error: "winnerSk es obligatorio para eliminar un ganador." },
            { status: 400 }
          );
        }
        const state = await deleteHistoricalWinner({
          winnerSk: body.winnerSk,
          gameId,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "CLEAR_ALL_WINNERS": {
        const state = await clearAllHistoricalWinners(gameId);
        return NextResponse.json({ ok: true, state });
      }

      case "REMOVE_PLAYER": {
        if (!gameId || !body.playerId) {
          return NextResponse.json(
            { error: "gameId y playerId son obligatorios." },
            { status: 400 }
          );
        }
        const state = await removePlayerFromGame({
          gameId,
          playerId: body.playerId,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "TOGGLE_QR": {
        if (!gameId || typeof body.qrVisible !== "boolean") {
          return NextResponse.json(
            { error: "gameId y qrVisible (boolean) son obligatorios." },
            { status: 400 }
          );
        }
        const state = await setGameQrVisible(gameId, body.qrVisible);
        return NextResponse.json({ ok: true, state });
      }

      case "SET_ROUND_NUMBER": {
        if (!gameId || typeof body.roundNumber !== "number") {
          return NextResponse.json(
            { error: "gameId y roundNumber son obligatorios." },
            { status: 400 }
          );
        }
        const state = await setGameRoundNumber(gameId, body.roundNumber);
        return NextResponse.json({ ok: true, state });
      }

      case "HARD_RESET_EVENT": {
        if (!gameId) {
          return NextResponse.json(
            { error: "gameId es obligatorio." },
            { status: 400 }
          );
        }
        const state = await hardResetEvent({
          gameId,
          winMode: body.winMode,
          clearHistoricalWinners: Boolean(body.clearHistoricalWinners),
        });
        return NextResponse.json({ ok: true, state });
      }

      default:
        return NextResponse.json(
          { error: `Acción no reconocida: ${String(action)}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("[POST /api/game/admin]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error ejecutando acción de administrador.",
      },
      { status: 500 }
    );
  }
}
