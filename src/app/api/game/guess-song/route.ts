import { NextRequest, NextResponse } from "next/server";
import { submitWrittenSongGuess } from "@/lib/partyModulesRepository";

export const dynamic = "force-dynamic";

/**
 * POST /api/game/guess-song
 * Validates a written song guess submitted by the team currently holding the floor.
 * Normalizes accents, casing, and punctuation against `title` and `aliases`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
      answer?: string;
    };

    const gameId = body.gameId?.trim() ?? "";
    const playerId = body.playerId?.trim() ?? "";
    const answer = body.answer?.trim() ?? "";

    if (!gameId || !playerId || !answer) {
      return NextResponse.json(
        { error: "gameId, playerId y answer son obligatorios." },
        { status: 400 }
      );
    }

    const result = await submitWrittenSongGuess({ gameId, playerId, answer });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[POST /api/game/guess-song]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo validar tu respuesta.",
      },
      { status: 400 }
    );
  }
}
