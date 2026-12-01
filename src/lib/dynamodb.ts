import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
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

function getAwsCredentials(): {
  accessKeyId: string;
  secretAccessKey: string;
} | null {
  const accessKeyId = sanitizeEnv(
    process.env.APP_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID
  );
  const secretAccessKey = sanitizeEnv(
    process.env.APP_AWS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY
  );

  if (accessKeyId && secretAccessKey) {
    return { accessKeyId, secretAccessKey };
  }
  return null;
}

export function isDynamoConfigured(): boolean {
  return Boolean(getAwsCredentials());
}

const globalForDynamo = globalThis as unknown as {
  __tritechDynamoDocClient?: DynamoDBDocumentClient;
};

export function getDynamoDocClient(): DynamoDBDocumentClient | null {
  const credentials = getAwsCredentials();
  if (!credentials) {
    return null;
  }

  if (!globalForDynamo.__tritechDynamoDocClient) {
    const region =
      sanitizeEnv(process.env.APP_AWS_REGION || process.env.AWS_REGION) ||
      "us-east-1";
    const { accessKeyId, secretAccessKey } = credentials;

    const rawClient = new DynamoDBClient({
      region,
      ...(accessKeyId && secretAccessKey
        ? { credentials: { accessKeyId, secretAccessKey } }
        : {}),
    });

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
