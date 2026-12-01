# Lotería Digital Corporativa 3×3 — Grupo Tritech / FUCHS (AWS DynamoDB + Vercel)

Aplicación web corporativa en formato rápido **3×3 (9 elementos)** respaldada por **AWS DynamoDB (Single-Table Design · PAY_PER_REQUEST)** mediante Next.js App Router API Routes, lista para publicar hoy mismo en **Vercel**.

---

## Arquitectura AWS DynamoDB (Single-Table Design)

Una sola tabla **`TritechLoteria`** (`PK` String, `SK` String, `BillingMode: PAY_PER_REQUEST`):

| Entidad | `PK` | `SK` | Descripción |
| --- | --- | --- | --- |
| **Partida** | `GAME#${gameId}` | `METADATA` | `status` (`WAITING \| PLAYING \| FINISHED`), `winMode` (`THREE_IN_A_ROW \| FULL_CARD`), `calledCards`, `remainingDeck`, `winners`. |
| **Unicidad 3×3** | `GAME#${gameId}` | `SIG#${id1__...__id9}` | `PutCommand` con `ConditionExpression: "attribute_not_exists(PK)"`. Reintenta automáticamente ante `ConditionalCheckFailedException` para garantizar **cero cartones duplicados**. |
| **Jugador** | `GAME#${gameId}` | `PLAYER#${playerId}` | `playerName`, `department`, `cartonNumber`, `grid` (9 cartas con `imageUrl`), `markedIds`, `hasClaimedLoteria`, `claimValid`, `claimReason`. |

---

## Rutas y API Routes

- **`/?game=<gameId>`** (y `/jugar?mesa=<gameId>`): Vista exclusiva del jugador (con `useSearchParams` envuelto en `<Suspense>`), polling ligero cada **2.5s** a `GET /api/game/state?gameId=...` y **cero enlaces hacia el panel admin**.
- **`/control-admin`**: Consola privada protegida por `ADMIN_PIN` en servidor (`x-admin-pin`), creación/activación de partida con 1 clic, QR con `includeMargin={true}` + descarga PNG + copiar enlace, selector `3 en Línea` vs `Cartón Lleno`, tómbola anti-repetición y polling cada **2s** para alertas "¡CANTAR LOTERÍA!".
- **Backend API (`/src/app/api/...`):**
  - `GET /api/assets` — Escanea `/public/elementos` (24 PNGs 3D) y `/public/BRAND` (4 logos).
  - `GET /api/game/state?gameId=...` — Estado, regla activa, cartas cantadas, jugadores y reclamos.
  - `POST /api/game/admin` — `VERIFY_PIN`, `CREATE_OR_RESET_GAME`, `SET_WIN_MODE`, `DRAW_CARD`, `RESOLVE_CLAIM`.
  - `POST /api/game/join` — Genera cartón 3×3 único con `ConditionExpression`.
  - `POST /api/game/mark` — Persiste fichas marcadas.
  - `POST /api/game/claim` — Valida en servidor contra `calledCards` y `winMode` activo.

---

## Despliegue Rápido en AWS + Vercel

1. **Variables de entorno** (copia `.env.example` a `.env.local` y agrégalas en Vercel):
   - `AWS_REGION=us-east-1`
   - `AWS_ACCESS_KEY_ID=...`
   - `AWS_SECRET_ACCESS_KEY=...`
   - `DYNAMODB_TABLE_NAME=TritechLoteria`
   - `ADMIN_PIN=TRITECH2026`
   - `NEXT_PUBLIC_APP_URL=https://tu-dominio.vercel.app`
2. **Crear la tabla en AWS (idempotente, 1 sola vez):**
   ```bash
   npm run db:create-table
   ```
3. **Ejecutar o desplegar:**
   ```bash
   npm run build && npm run start
   ```
   1. Abre `/control-admin`, ingresa tu `ADMIN_PIN` y haz clic en **"Crear Partida"**.
   2. Proyecta o descarga el QR (`https://tu-dominio.vercel.app/?game=tritech-2026`).
