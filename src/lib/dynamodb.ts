import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const DYNAMODB_TABLE_NAME =
  process.env.DYNAMODB_TABLE_NAME?.trim() || "TritechLoteria";

export const AWS_REGION = process.env.AWS_REGION?.trim() || "us-east-1";

export function isDynamoConfigured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim()
  );
}

const globalForDynamo = globalThis as unknown as {
  __tritechDynamoDocClient?: DynamoDBDocumentClient;
};

export function getDynamoDocClient(): DynamoDBDocumentClient | null {
  if (!isDynamoConfigured()) {
    return null;
  }

  if (!globalForDynamo.__tritechDynamoDocClient) {
    const rawClient = new DynamoDBClient({
      region: AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!.trim(),
      },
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
