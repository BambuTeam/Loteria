import { NextRequest, NextResponse } from "next/server";
import { submitAndValidateClaim } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerId?: string;
      markedIds?: string[];
    };

    if (!body.gameId || !body.playerId) {
      return NextResponse.json(
        { error: "gameId y playerId son obligatorios." },
        { status: 400 }
      );
    }

    const result = await submitAndValidateClaim({
      gameId: body.gameId,
      playerId: body.playerId,
      markedIds: Array.isArray(body.markedIds) ? body.markedIds : undefined,
    });

    return NextResponse.json(
      { ok: true, ...result },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[POST /api/game/claim]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error al enviar y validar tu Lotería.",
      },
      { status: 500 }
    );
  }
}
