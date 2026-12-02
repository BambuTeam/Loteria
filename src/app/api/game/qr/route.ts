import { NextRequest, NextResponse } from "next/server";
import { setGameQrVisible } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

/**
 * Lightweight endpoint allowing `/proyector` (and admin) to persist `qrVisible`
 * directly in DynamoDB (`GAME#${gameId} | SK: METADATA`) so toggling the QR
 * stays strictly locked across polls and page reloads.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      qrVisible?: boolean;
    };

    if (!body.gameId || typeof body.qrVisible !== "boolean") {
      return NextResponse.json(
        { error: "gameId y qrVisible (boolean) son obligatorios." },
        { status: 400 }
      );
    }

    const state = await setGameQrVisible(body.gameId, body.qrVisible);
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    console.error("[POST /api/game/qr]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo actualizar la visibilidad del QR.",
      },
      { status: 500 }
    );
  }
}
