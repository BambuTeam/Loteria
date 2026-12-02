import { NextRequest, NextResponse } from "next/server";
import {
  ReactionRateLimitError,
  submitPlayerReaction,
} from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
      playerName?: string;
      emoji?: string;
    };

    if (!body.gameId || !body.playerId || !body.emoji) {
      return NextResponse.json(
        { error: "gameId, playerId y emoji son obligatorios." },
        { status: 400 }
      );
    }

    const reaction = await submitPlayerReaction({
      gameId: body.gameId,
      playerId: body.playerId,
      playerName: body.playerName ?? "Participante",
      emoji: body.emoji,
    });

    return NextResponse.json({ ok: true, reaction });
  } catch (error) {
    if (error instanceof ReactionRateLimitError) {
      return NextResponse.json(
        { error: error.message },
        { status: 429 }
      );
    }
    console.error("[POST /api/game/reaction]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo enviar tu reacción.",
      },
      { status: 400 }
    );
  }
}
