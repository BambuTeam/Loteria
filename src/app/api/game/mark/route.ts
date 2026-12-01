import { NextRequest, NextResponse } from "next/server";
import { updatePlayerMarks } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
      markedIds?: string[];
    };

    if (!body.gameId || !body.playerId || !Array.isArray(body.markedIds)) {
      return NextResponse.json(
        { error: "gameId, playerId y markedIds son obligatorios." },
        { status: 400 }
      );
    }

    await updatePlayerMarks({
      gameId: body.gameId,
      playerId: body.playerId,
      markedIds: body.markedIds,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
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
