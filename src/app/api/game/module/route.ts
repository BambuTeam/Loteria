import { NextRequest, NextResponse } from "next/server";
import {
  submitBuzzerPress,
  submitPollVote,
  submitTriviaAnswer,
} from "@/lib/partyModulesRepository";

export const dynamic = "force-dynamic";

/**
 * Player interactive endpoint for live party modules:
 * - TRIVIA_ANSWER
 * - BUZZER_PRESS
 * - POLL_VOTE
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: string;
      gameId?: string;
      playerId?: string;
      optionIndex?: number;
      optionKey?: string;
    };

    const { action, gameId, playerId } = body;
    if (!action || !gameId || !playerId) {
      return NextResponse.json(
        { error: "action, gameId y playerId son obligatorios." },
        { status: 400 }
      );
    }

    switch (action) {
      case "TRIVIA_ANSWER": {
        if (typeof body.optionIndex !== "number") {
          return NextResponse.json(
            { error: "optionIndex es obligatorio." },
            { status: 400 }
          );
        }
        const result = await submitTriviaAnswer({
          gameId,
          playerId,
          optionIndex: body.optionIndex,
        });
        return NextResponse.json({ ok: true, ...result });
      }

      case "BUZZER_PRESS": {
        const result = await submitBuzzerPress({ gameId, playerId });
        return NextResponse.json({ ok: true, ...result });
      }

      case "POLL_VOTE": {
        if (typeof body.optionKey !== "string") {
          return NextResponse.json(
            { error: "optionKey es obligatorio." },
            { status: 400 }
          );
        }
        const result = await submitPollVote({
          gameId,
          playerId,
          optionKey: body.optionKey,
        });
        return NextResponse.json({ ok: true, ...result });
      }

      default:
        return NextResponse.json(
          { error: `Acción no soportada: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("[POST /api/game/module]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo procesar tu jugada.",
      },
      { status: 400 }
    );
  }
}
