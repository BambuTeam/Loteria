import { NextRequest, NextResponse } from "next/server";
import { submitSongBuzz } from "@/lib/partyModulesRepository";

export const dynamic = "force-dynamic";

/**
 * POST /api/game/buzz-song
 * Registers a player's "Pedir la Palabra" request into `guessSong.buzzQueue`
 * (deduplicated per playerId and per teamNumber on the active song).
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
    };

    const gameId = body.gameId?.trim() ?? "";
    const playerId = body.playerId?.trim() ?? "";

    if (!gameId || !playerId) {
      return NextResponse.json(
        { error: "gameId y playerId son obligatorios." },
        { status: 400 }
      );
    }

    const result = await submitSongBuzz({ gameId, playerId });
    return NextResponse.json(
      { ok: true, ...result },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[POST /api/game/buzz-song]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo pedir la palabra.",
      },
      { status: 400 }
    );
  }
}
