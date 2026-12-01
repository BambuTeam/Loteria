import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const DYNAMODB_TABLE_NAME =
  process.env.DYNAMODB_TABLE_NAME?.trim() || "TritechLoteria";

export const AWS_REGION =
  process.env.APP_AWS_REGION?.trim() ||
  process.env.AWS_REGION?.trim() ||
  "us-east-1";

function getAwsCredentials(): {
  accessKeyId: string;
  secretAccessKey: string;
} | null {
  const accessKeyId = (
    process.env.APP_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID
  )?.trim();
  const secretAccessKey = (
    process.env.APP_AWS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY
  )?.trim();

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
    const rawClient = new DynamoDBClient({
      region:
        process.env.APP_AWS_REGION?.trim() ||
        process.env.AWS_REGION?.trim() ||
        "us-east-1",
      ...(credentials ? { credentials } : {}),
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
