import { NextRequest, NextResponse } from "next/server";
import {
  cleanupBotTestPlayers,
  clearAllHistoricalWinners,
  createOrResetGame,
  deleteHistoricalWinner,
  drawNextGameCard,
  getGameState,
  hardResetEvent,
  removePlayerFromGame,
  resolvePlayerClaim,
  setGameProjectorFocusMode,
  setGameProjectorQrExpanded,
  setGameQrVisible,
  setGameRoundNumber,
  setGameWinMode,
  setPlayerPrizeEligibility,
  toggleHistoricalWinnerPrize,
} from "@/lib/dynamoRepository";
import {
  assignTeamsToPlayers,
  reassignPlayerTeam,
  runGuessSongAdminAction,
  runRaffleAdminAction,
  runTriviaAdminAction,
  setActiveModule,
  type GuessSongAdminSubAction,
  type RaffleAdminSubAction,
  type TriviaAdminSubAction,
  type TriviaQuestionPayload,
} from "@/lib/partyModulesRepository";
import type {
  ActiveModule,
  TeamNumber,
  WinMode,
  WinnerPlace,
} from "@/types/game";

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
      projectorFocusMode?: boolean;
      projectorQrExpanded?: boolean;
      prizeEligible?: boolean;
      roundNumber?: number;
      clearHistoricalWinners?: boolean;
      activeModule?: ActiveModule;
      subAction?: string;
      questionIndex?: number;
      durationSec?: number;
      triviaDefaultSeconds?: number;
      question?: string | TriviaQuestionPayload;
      questionId?: string;
      fromIndex?: number;
      toIndex?: number;
      orderedIds?: string[];
      questions?: TriviaQuestionPayload[];
      songIndex?: number;
      teamNumber?: TeamNumber;
      delta?: number;
      allowSameTeamRetry?: boolean;
      giftNumber?: number;
      prizeName?: string;
      excludePreviousWinners?: boolean;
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

      case "CLEANUP_BOT_PLAYERS": {
        if (!gameId) {
          return NextResponse.json(
            { error: "gameId es obligatorio para CLEANUP_BOT_PLAYERS." },
            { status: 400 }
          );
        }
        const result = await cleanupBotTestPlayers(gameId);
        return NextResponse.json({
          ok: true,
          removedCount: result.removedCount,
          state: result.state,
        });
      }

      case "TOGGLE_PRIZE_ELIGIBILITY": {
        if (
          !gameId ||
          !body.playerId ||
          typeof body.prizeEligible !== "boolean"
        ) {
          return NextResponse.json(
            {
              error:
                "gameId, playerId y prizeEligible (boolean) son obligatorios.",
            },
            { status: 400 }
          );
        }
        const state = await setPlayerPrizeEligibility({
          gameId,
          playerId: body.playerId,
          prizeEligible: body.prizeEligible,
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

      case "TOGGLE_PROJECTOR_FOCUS_MODE": {
        if (!gameId || typeof body.projectorFocusMode !== "boolean") {
          return NextResponse.json(
            {
              error:
                "gameId y projectorFocusMode (boolean) son obligatorios.",
            },
            { status: 400 }
          );
        }
        const state = await setGameProjectorFocusMode(
          gameId,
          body.projectorFocusMode,
          { includeAdminFields: true }
        );
        return NextResponse.json({ ok: true, state });
      }

      case "TOGGLE_PROJECTOR_QR_EXPANDED": {
        if (!gameId || typeof body.projectorQrExpanded !== "boolean") {
          return NextResponse.json(
            {
              error:
                "gameId y projectorQrExpanded (boolean) son obligatorios.",
            },
            { status: 400 }
          );
        }
        const state = await setGameProjectorQrExpanded(
          gameId,
          body.projectorQrExpanded,
          { includeAdminFields: true }
        );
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

      case "SET_ACTIVE_MODULE": {
        if (!gameId || !body.activeModule) {
          return NextResponse.json(
            { error: "gameId y activeModule son obligatorios." },
            { status: 400 }
          );
        }
        const state = await setActiveModule(gameId, body.activeModule);
        return NextResponse.json({ ok: true, state });
      }

      case "TRIVIA_ACTION": {
        if (!gameId || !body.subAction) {
          return NextResponse.json(
            { error: "gameId y subAction son obligatorios para TRIVIA_ACTION." },
            { status: 400 }
          );
        }
        const state = await runTriviaAdminAction({
          gameId,
          subAction: body.subAction as TriviaAdminSubAction,
          questionIndex: body.questionIndex,
          durationSec: body.durationSec,
          triviaDefaultSeconds: body.triviaDefaultSeconds,
          question:
            typeof body.question === "object" && body.question !== null
              ? body.question
              : undefined,
          questionId: body.questionId,
          fromIndex: body.fromIndex,
          toIndex: body.toIndex,
          orderedIds: body.orderedIds,
          questions: body.questions,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "UNLOCK_TRIVIA_QUESTION": {
        if (!gameId || !body.questionId) {
          return NextResponse.json(
            { error: "gameId y questionId son obligatorios para UNLOCK_TRIVIA_QUESTION." },
            { status: 400 }
          );
        }
        const state = await runTriviaAdminAction({
          gameId,
          subAction: "UNLOCK_TRIVIA_QUESTION",
          questionId: body.questionId,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "ASSIGN_TEAMS": {
        if (!gameId) {
          return NextResponse.json(
            { error: "gameId es obligatorio para ASSIGN_TEAMS." },
            { status: 400 }
          );
        }
        const state = await assignTeamsToPlayers(gameId);
        return NextResponse.json({ ok: true, state });
      }

      case "REASSIGN_PLAYER_TEAM": {
        if (!gameId || !body.playerId || !body.teamNumber) {
          return NextResponse.json(
            {
              error:
                "gameId, playerId y teamNumber (1-5) son obligatorios para REASSIGN_PLAYER_TEAM.",
            },
            { status: 400 }
          );
        }
        const state = await reassignPlayerTeam({
          gameId,
          playerId: body.playerId,
          teamNumber: body.teamNumber,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "GUESS_SONG_ACTION": {
        if (!gameId || !body.subAction) {
          return NextResponse.json(
            {
              error:
                "gameId y subAction son obligatorios para GUESS_SONG_ACTION.",
            },
            { status: 400 }
          );
        }
        const state = await runGuessSongAdminAction({
          gameId,
          subAction: body.subAction as GuessSongAdminSubAction,
          songIndex: body.songIndex,
          teamNumber: body.teamNumber,
          delta: body.delta,
          allowSameTeamRetry: body.allowSameTeamRetry,
        });
        return NextResponse.json({ ok: true, state });
      }

      case "RAFFLE_ACTION": {
        if (!gameId || !body.subAction) {
          return NextResponse.json(
            { error: "gameId y subAction son obligatorios para RAFFLE_ACTION." },
            { status: 400 }
          );
        }
        const state = await runRaffleAdminAction({
          gameId,
          subAction: body.subAction as RaffleAdminSubAction,
          giftNumber: body.giftNumber,
          prizeName: body.prizeName,
          excludePreviousWinners: body.excludePreviousWinners,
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
