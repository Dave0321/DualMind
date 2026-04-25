import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const client = new LambdaClient({ region: process.env.AWS_REGION });

export async function invokeLambda(
  functionName: string,
  payload: object
): Promise<unknown> {
  const response = await client.send(
    new InvokeCommand({
      FunctionName: functionName,
      Payload: JSON.stringify(payload),
    })
  );

  if (response.FunctionError) {
    const errorBody = response.Payload
      ? JSON.parse(new TextDecoder().decode(response.Payload))
      : { errorMessage: response.FunctionError };
    throw new Error(
      `Lambda invocation failed: ${errorBody.errorMessage ?? JSON.stringify(errorBody)}`
    );
  }

  if (!response.Payload) return {};
  return JSON.parse(new TextDecoder().decode(response.Payload));
}
