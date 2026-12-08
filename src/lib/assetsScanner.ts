import {
  STATIC_BRAND_ASSETS,
  STATIC_ELEMENTOS_24,
} from "@/lib/deckManifest";
import type { AssetsCatalogPayload } from "@/types/game";

/**
 * Returns the canonical corporate deck (24 /elementos cards) and /BRAND assets
 * from the static manifest so Vercel Serverless Functions never trace or bundle
 * /public/** images (which are served directly by Vercel's Edge CDN).
 */
export function scanLocalAssets(): AssetsCatalogPayload {
  return {
    elementos: STATIC_ELEMENTOS_24.map((card) => ({ ...card })),
    brand: {
      ...STATIC_BRAND_ASSETS,
      files: STATIC_BRAND_ASSETS.files.map((f) => ({ ...f })),
    },
    scannedAt: Date.now(),
  };
}
