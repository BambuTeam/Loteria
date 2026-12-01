import fs from "node:fs";
import path from "node:path";
import {
  STATIC_BRAND_ASSETS,
  STATIC_ELEMENTOS_24,
} from "@/lib/deckManifest";
import type { AssetsCatalogPayload, BrandAssets, LoteriaCard } from "@/types/game";

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".svg",
  ".avif",
]);

/**
 * Friendly corporate Spanish display names & optional caller phrases
 * keyed by normalized slug. Any new file added to /public/elementos
 * automatically receives a clean Title Case name even if not listed here.
 */
const DISPLAY_NAME_OVERRIDES: Record<string, { nombre: string; frase: string }> = {
  america: {
    nombre: "América",
    frase: "¡Presencia y excelencia en todo el continente!",
  },
  barril: {
    nombre: "El Barril",
    frase: "¡Lubricación industrial de alto rendimiento!",
  },
  bota: {
    nombre: "Bota de Seguridad",
    frase: "¡Paso firme y seguro en cada operación!",
  },
  botellas: {
    nombre: "Botellas",
    frase: "¡Listas para salir con calidad certificada!",
  },
  botiquin: {
    nombre: "Botiquín",
    frase: "¡Primero la seguridad y el bienestar del equipo!",
  },
  cadena: {
    nombre: "La Cadena",
    frase: "¡Transmisión impecable sin fricción ni desgaste!",
  },
  "camion-de-reparto": {
    nombre: "Camión de Reparto",
    frase: "¡Entregando a tiempo en cada ruta del país!",
  },
  "casco-de-seguridad": {
    nombre: "Casco de Seguridad",
    frase: "¡Protección total en planta y campo!",
  },
  "cana-de-azucar": {
    nombre: "Caña de Azúcar",
    frase: "¡Impulsando los ingenios con máxima eficiencia!",
  },
  cemento: {
    nombre: "El Cemento",
    frase: "¡Fuerza y soporte para la industria pesada!",
  },
  chaleco: {
    nombre: "Chaleco Reflejante",
    frase: "¡Siempre visibles, siempre seguros en planta!",
  },
  cojinete: {
    nombre: "El Cojinete",
    frase: "¡Girando suave y preciso a toda velocidad!",
  },
  cubeta: {
    nombre: "La Cubeta",
    frase: "¡El aliado indispensable en cada taller!",
  },
  embotelladora: {
    nombre: "La Embotelladora",
    frase: "¡Líneas continuas con lubricación grado alimenticio!",
  },
  engranaje: {
    nombre: "El Engranaje",
    frase: "¡Trabajo en equipo donde cada pieza cuenta!",
  },
  fuchs: {
    nombre: "FUCHS",
    frase: "¡Tecnología alemana que mueve al mundo!",
  },
  guantes: {
    nombre: "Guantes de Seguridad",
    frase: "¡Manos protegidas en cada maniobra!",
  },
  industria: {
    nombre: "La Industria",
    frase: "¡El motor productivo que nunca se detiene!",
  },
  laptop: {
    nombre: "La Laptop",
    frase: "¡Innovación digital y soporte técnico conectado!",
  },
  microscopio: {
    nombre: "El Microscopio",
    frase: "¡Análisis de laboratorio con precisión milimétrica!",
  },
  montacarga: {
    nombre: "El Montacargas",
    frase: "¡Moviendo la operación con potencia y control!",
  },
  pasaporte: {
    nombre: "El Pasaporte",
    frase: "¡Conexión global y visión sin fronteras!",
  },
  termometro: {
    nombre: "El Termómetro",
    frase: "¡Control térmico extremo en cualquier ambiente!",
  },
  viaticos: {
    nombre: "Los Viáticos",
    frase: "¡Listos para la gira y la visita a clientes!",
  },
};

export function slugifyFilename(filename: string): string {
  const base = path.parse(filename).name;
  return base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function deriveDisplayName(filename: string, slug: string): string {
  const override = DISPLAY_NAME_OVERRIDES[slug];
  if (override) return override.nombre;

  const base = path.parse(filename).name.replace(/[_-]+/g, " ").trim();
  const lowercaseWords = new Set(["de", "del", "la", "las", "el", "los", "y", "en"]);

  return base
    .split(/\s+/)
    .map((word, idx) => {
      if (word === word.toUpperCase() && word.length >= 2) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && lowercaseWords.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function readImageFiles(dirPath: string): string[] {
  try {
    if (!fs.existsSync(dirPath)) return [];
    return fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
      )
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  } catch {
    return [];
  }
}

export function scanLocalAssets(): AssetsCatalogPayload {
  const publicDir = path.join(process.cwd(), "public");
  const elementosDir = path.join(publicDir, "elementos");
  const brandDir = path.join(publicDir, "BRAND");

  const elementoFiles = readImageFiles(elementosDir);
  const usedIds = new Set<string>();

  const scannedElementos: LoteriaCard[] = elementoFiles.map((filename, idx) => {
    let id = slugifyFilename(filename) || `elemento-${idx + 1}`;
    if (usedIds.has(id)) {
      id = `${id}-${idx + 1}`;
    }
    usedIds.add(id);

    const nombre = deriveDisplayName(filename, id);
    const frase_grito = DISPLAY_NAME_OVERRIDES[id]?.frase;
    const imageUrl = `/elementos/${encodeURIComponent(filename)}`;

    return {
      id,
      index: idx + 1,
      nombre,
      imagen: imageUrl,
      imageUrl,
      filename,
      frase_grito,
    };
  });

  // Infallible fallback for Vercel Serverless Lambdas where /public isn't on disk
  const elementos: LoteriaCard[] =
    scannedElementos.length >= 9
      ? scannedElementos
      : STATIC_ELEMENTOS_24.map((c) => ({ ...c }));

  const brandFiles = readImageFiles(brandDir);
  const mappedBrand =
    brandFiles.length > 0
      ? brandFiles.map((name) => ({
          name,
          src: `/BRAND/${encodeURIComponent(name)}`,
        }))
      : STATIC_BRAND_ASSETS.files;

  const findBrand = (pattern: RegExp, fallback: string) =>
    mappedBrand.find((f) => pattern.test(f.name))?.src ?? fallback;

  const brand: BrandAssets =
    brandFiles.length > 0
      ? {
          officialLogo: findBrand(/l_oficial/i, STATIC_BRAND_ASSETS.officialLogo),
          whiteLogo: findBrand(/tritech_logo/i, STATIC_BRAND_ASSETS.whiteLogo),
          isotipo: findBrand(/isotipotritech/i, STATIC_BRAND_ASSETS.isotipo),
          anniversarySeal: findBrand(
            /isotipo50/i,
            STATIC_BRAND_ASSETS.anniversarySeal
          ),
          christmasTitle: findBrand(
            /txtnavide/i,
            STATIC_BRAND_ASSETS.christmasTitle
          ),
          christmasOrnaments: findBrand(
            /esferas/i,
            STATIC_BRAND_ASSETS.christmasOrnaments
          ),
          christmasGarland: findBrand(
            /adorno1/i,
            STATIC_BRAND_ASSETS.christmasGarland
          ),
          christmasCorner: findBrand(
            /adorno2/i,
            STATIC_BRAND_ASSETS.christmasCorner
          ),
          christmasDrumTree: findBrand(
            /boteyarbol/i,
            STATIC_BRAND_ASSETS.christmasDrumTree
          ),
          christmasBell: findBrand(
            /campana/i,
            STATIC_BRAND_ASSETS.christmasBell
          ),
          christmasLantern: findBrand(
            /farolito/i,
            STATIC_BRAND_ASSETS.christmasLantern
          ),
          files: mappedBrand,
        }
      : STATIC_BRAND_ASSETS;

  return {
    elementos,
    brand,
    scannedAt: Date.now(),
  };
}
