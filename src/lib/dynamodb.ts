import { DynamoDBClient, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

function sanitizeEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

export const AWS_REGION =
  sanitizeEnv(process.env.APP_AWS_REGION || process.env.AWS_REGION) ||
  "us-east-1";

export const TABLE_NAME =
  sanitizeEnv(process.env.DYNAMODB_TABLE_NAME) || "TritechLoteria";

export const DYNAMODB_TABLE_NAME = TABLE_NAME;

export interface ResolvedAwsCreds {
  accessKeyId: string;
  secretAccessKey: string;
  source: "APP_AWS_*" | "AWS_*";
}

export function getAwsCredentials(): ResolvedAwsCreds | null {
  const appKey = sanitizeEnv(process.env.APP_AWS_ACCESS_KEY_ID);
  const appSecret = sanitizeEnv(process.env.APP_AWS_SECRET_ACCESS_KEY);
  if (appKey && appSecret) {
    return {
      accessKeyId: appKey,
      secretAccessKey: appSecret,
      source: "APP_AWS_*",
    };
  }

  // On Vercel Lambda, AWS_ACCESS_KEY_ID + AWS_SESSION_TOKEN are injected by Vercel's
  // own internal AWS account (starting with ASIA). Never confuse those with user IAM keys.
  const stdKey = sanitizeEnv(process.env.AWS_ACCESS_KEY_ID);
  const stdSecret = sanitizeEnv(process.env.AWS_SECRET_ACCESS_KEY);
  const hasLambdaSessionToken = Boolean(process.env.AWS_SESSION_TOKEN);
  if (stdKey && stdSecret && !(hasLambdaSessionToken && stdKey.startsWith("ASIA"))) {
    return {
      accessKeyId: stdKey,
      secretAccessKey: stdSecret,
      source: "AWS_*",
    };
  }

  return null;
}

export function isDynamoConfigured(): boolean {
  return Boolean(getAwsCredentials());
}

const globalForDynamo = globalThis as unknown as {
  __tritechRawDynamoClient?: DynamoDBClient;
  __tritechDynamoDocClient?: DynamoDBDocumentClient;
};

export function getRawDynamoClient(): DynamoDBClient | null {
  const creds = getAwsCredentials();
  if (!creds) return null;

  if (!globalForDynamo.__tritechRawDynamoClient) {
    const region =
      sanitizeEnv(process.env.APP_AWS_REGION || process.env.AWS_REGION) ||
      "us-east-1";

    globalForDynamo.__tritechRawDynamoClient = new DynamoDBClient({
      region,
      maxAttempts: 4,
      credentials: {
        accessKeyId: creds.accessKeyId,
        secretAccessKey: creds.secretAccessKey,
      },
    });
  }

  return globalForDynamo.__tritechRawDynamoClient;
}

export function getDynamoDocClient(): DynamoDBDocumentClient | null {
  const rawClient = getRawDynamoClient();
  if (!rawClient) {
    return null;
  }

  if (!globalForDynamo.__tritechDynamoDocClient) {
    globalForDynamo.__tritechDynamoDocClient = DynamoDBDocumentClient.from(
      rawClient,
      {
        marshallOptions: {
          removeUndefinedValues: true,
          convertEmptyValues: false,
        },
      }
    );
  }

  return globalForDynamo.__tritechDynamoDocClient;
}

/**
 * Produces a safe diagnostic string (never exposing secrets) when DynamoDB throws
 * ResourceNotFoundException so the operator immediately sees the credential source,
 * masked key prefix, and visible tables or IAM account ID.
 */
export async function buildDynamoNotFoundDiagnostic(): Promise<string> {
  const creds = getAwsCredentials();
  const keyHint = creds
    ? `${creds.source} (${creds.accessKeyId.slice(0, 6)}…)`
    : "sin credenciales";

  const raw = getRawDynamoClient();
  if (!raw) {
    return `Tabla "${TABLE_NAME}" no encontrada en "${AWS_REGION}" (${keyHint}).`;
  }

  try {
    const list = await raw.send(new ListTablesCommand({ Limit: 20 }));
    const tables = list.TableNames ?? [];
    const tablesText =
      tables.length > 0 ? tables.join(", ") : "ninguna tabla en esta cuenta/región";
    return `Tabla "${TABLE_NAME}" no encontrada en "${AWS_REGION}" [${keyHint}]. Tablas visibles: ${tablesText}.`;
  } catch (listErr) {
    const msg =
      listErr instanceof Error ? listErr.message : String(listErr ?? "");
    // Extract AWS account/user ARN if AccessDenied mentions it
    const arnMatch = msg.match(/arn:aws:iam::\d+:[^\s]+/);
    const who = arnMatch ? ` · IAM: ${arnMatch[0]}` : "";
    return `Tabla "${TABLE_NAME}" no encontrada en "${AWS_REGION}" [${keyHint}${who}]. Verifica cuenta AWS (654654342039), nombre exacto de tabla y región.`;
  }
}
