#!/usr/bin/env node
const {
  PROFILE,
  REGION,
  STACK,
  getOutputValue,
  getStackOutputs,
} = require("./get-public-api-url.cjs");

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();

  let body = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // keep plain text body when JSON parsing fails
  }

  if (!response.ok) {
    throw new Error(
      `${options.method ?? "GET"} ${url} failed with ${response.status}: ${
        typeof body === "string" ? body : JSON.stringify(body)
      }`
    );
  }

  return { response, body };
}

async function main() {
  const outputs = getStackOutputs();
  const apiEndpoint = getOutputValue(outputs, "ApiEndpoint");

  const health = await fetchJson(`${apiEndpoint}/health`);
  const rounds = await fetchJson(`${apiEndpoint}/api/rounds`);
  const start = await fetchJson(`${apiEndpoint}/api/round/start`, {
    method: "POST",
  });
  const cors = await fetch(`${apiEndpoint}/health`, {
    headers: { Origin: "https://app.example.com" },
  });

  console.log(
    JSON.stringify(
      {
        profile: PROFILE,
        region: REGION,
        stackName: STACK,
        apiEndpoint,
        health: health.body,
        roundsCount: Array.isArray(rounds.body?.rounds)
          ? rounds.body.rounds.length
          : null,
        startRoundId: start.body?.roundId ?? null,
        corsAllowOrigin: cors.headers.get("access-control-allow-origin"),
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
