export interface ApiErrorPayload {
  status: number;
  body: {
    error: string;
    code: string;
  };
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Unknown error";
}

export function toApiError(error: unknown): ApiErrorPayload {
  const message = getErrorMessage(error);
  const awsError = error as {
    name?: string;
    Code?: string;
    code?: string;
  };
  const errorCode = awsError.code ?? awsError.Code ?? awsError.name ?? "";
  const normalizedCode = errorCode.toLowerCase();
  const normalizedMessage = message.toLowerCase();

  const isExpiredAwsCredential =
    normalizedCode.includes("expiredtoken") ||
    normalizedCode.includes("requestexpired") ||
    normalizedMessage.includes("security token included in the request is expired") ||
    normalizedMessage.includes("the provided token has expired");

  if (isExpiredAwsCredential) {
    return {
      status: 503,
      body: {
        error:
          "AWS credentials have expired. Refresh the default AWS profile or replace the temporary session token in ~/.aws/credentials, then restart the backend.",
        code: "AWS_CREDENTIALS_EXPIRED",
      },
    };
  }

  return {
    status: 500,
    body: {
      error: message,
      code: "INTERNAL_ERROR",
    },
  };
}
