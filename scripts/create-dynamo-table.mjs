#!/usr/bin/env node
/**
 * Script idempotente para crear la tabla única `TritechLoteria` en AWS DynamoDB
 * con BillingMode: PAY_PER_REQUEST (On-Demand / Free Tier).
 *
 * Uso:
 *   node scripts/create-dynamo-table.mjs
 *   # o vía npm:
 *   npm run db:create-table
 */

import fs from "node:fs";
import path from "node:path";
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from "@aws-sdk/client-dynamodb";

// Carga ligera de .env.local si existe en la raíz del proyecto
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const region = process.env.AWS_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_TABLE_NAME || "TritechLoteria";

if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
  console.error(
    "❌ Faltan AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY en tu entorno o .env.local."
  );
  process.exit(1);
}

const client = new DynamoDBClient({
  region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

async function main() {
  console.log(`🔍 Verificando tabla "${tableName}" en región ${region}...`);

  try {
    const existing = await client.send(
      new DescribeTableCommand({ TableName: tableName })
    );
    console.log(
      `✅ La tabla "${tableName}" ya existe (Estado: ${existing.Table?.TableStatus}, Billing: ${existing.Table?.BillingModeSummary?.BillingMode || "PAY_PER_REQUEST"}).`
    );
    return;
  } catch (err) {
    if (err?.name !== "ResourceNotFoundException") {
      throw err;
    }
  }

  console.log(
    `🚀 Creando tabla única "${tableName}" (PK: String, SK: String, PAY_PER_REQUEST)...`
  );

  await client.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [
        { AttributeName: "PK", AttributeType: "S" },
        { AttributeName: "SK", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      BillingMode: "PAY_PER_REQUEST",
      Tags: [
        { Key: "Project", Value: "LoteriaCorporativa-Tritech-FUCHS" },
        { Key: "ManagedBy", Value: "create-dynamo-table-script" },
      ],
    })
  );

  console.log("⏳ Esperando a que DynamoDB active la tabla...");
  await waitUntilTableExists(
    { client, maxWaitTime: 120 },
    { TableName: tableName }
  );

  console.log(`🎉 Tabla "${tableName}" creada y lista en AWS DynamoDB (${region}).`);
}

main().catch((error) => {
  console.error("❌ Error al crear la tabla en DynamoDB:", error);
  process.exit(1);
});
