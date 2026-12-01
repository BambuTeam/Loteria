import { NextResponse } from "next/server";
import { scanLocalAssets } from "@/lib/assetsScanner";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = scanLocalAssets();
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
