import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { resolveBedrockModelId } from "./bedrock-model.js";

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

export async function invokeModel(
  modelId: string,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const resolvedModelId = resolveBedrockModelId(modelId, process.env.AWS_REGION);
  const body = {
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  };

  const command = new InvokeModelCommand({
    modelId: resolvedModelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(body),
  });

  const response = await client.send(command);
  const responseBody = JSON.parse(
    new TextDecoder().decode(response.body)
  ) as { content: Array<{ type: string; text: string }> };

  const textBlock = responseBody.content.find((c) => c.type === "text");
  if (!textBlock) {
    throw new Error("Bedrock response contained no text content block");
  }
  return textBlock.text;
}
