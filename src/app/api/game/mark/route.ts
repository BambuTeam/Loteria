import { NextRequest, NextResponse } from "next/server";
import {
  CardNotCalledError,
  updatePlayerMarks,
} from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
      cardId?: string;
      markedIds?: string[];
    };

    if (!body.gameId || !body.playerId || !Array.isArray(body.markedIds)) {
      return NextResponse.json(
        { error: "gameId, playerId y markedIds son obligatorios." },
        { status: 400 }
      );
    }

    const result = await updatePlayerMarks({
      gameId: body.gameId,
      playerId: body.playerId,
      cardId: body.cardId,
      markedIds: body.markedIds,
    });

    return NextResponse.json(
      {
        ok: true,
        markedIds: result.markedIds,
        calledCards: result.calledCards,
        currentCardId: result.currentCardId,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch (error) {
    if (error instanceof CardNotCalledError) {
      return NextResponse.json(
        { error: "La carta aún no ha sido cantada" },
        { status: 400 }
      );
    }
    console.error("[POST /api/game/mark]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error guardando tus fichas marcadas.",
      },
      { status: 500 }
    );
  }
}
