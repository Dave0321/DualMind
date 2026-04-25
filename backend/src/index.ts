import app from "./app.js";
import { ensureBucketExists } from "./services/s3.js";

const port = Number(process.env.PORT ?? 3000);

function formatStartupError(err: unknown): string {
  if (err instanceof Error) {
    const awsError = err as Error & {
      code?: string;
      $metadata?: { httpStatusCode?: number; requestId?: string };
    };

    const details = [
      awsError.code ? `code=${awsError.code}` : undefined,
      awsError.$metadata?.httpStatusCode
        ? `status=${awsError.$metadata.httpStatusCode}`
        : undefined,
      awsError.$metadata?.requestId
        ? `requestId=${awsError.$metadata.requestId}`
        : undefined,
    ].filter(Boolean);

    return details.length > 0
      ? `${err.name}: ${err.message} (${details.join(", ")})`
      : `${err.name}: ${err.message}`;
  }

  return String(err);
}

async function start() {
  try {
    await ensureBucketExists();
  } catch (err) {
    console.warn("S3 bucket init warning:", formatStartupError(err));
  }

  const server = app.listen(port);

  server.once("listening", () => {
    console.log(`AML Red Team API running on port ${port}`);
  });

  server.once("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${port} is already in use. Another backend process is already running. Stop the existing process or change PORT in .env before starting a second copy.`
      );
      process.exitCode = 1;
      return;
    }

    console.error("Server startup failed:", formatStartupError(err));
    process.exitCode = 1;
  });
}

start();
