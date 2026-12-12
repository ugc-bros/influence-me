import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

export function isBedrockConfigured(): boolean {
  return Boolean(
    process.env.BEDROCK_REGION &&
      (process.env.BEDROCK_MODEL_ID || process.env.AI_MODEL_ID),
  );
}

export function getBedrockModelId(): string | undefined {
  return process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID;
}

/**
 * Server-side Amazon Bedrock client following AWS Amplify Gen 3 integration conventions.
 * Reads BEDROCK_REGION and BEDROCK_MODEL_ID (when pinned via --arn) or AI_MODEL_ID.
 */
export function getBedrockModel() {
  const region = process.env.BEDROCK_REGION;
  const modelId = getBedrockModelId();
  if (!region || !modelId) return null;

  const bedrock = createAmazonBedrock({
    region,
    credentialProvider: fromNodeProviderChain(),
  });
  return bedrock(modelId);
}
