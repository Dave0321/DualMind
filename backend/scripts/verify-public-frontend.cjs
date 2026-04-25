#!/usr/bin/env node
const {
  PROFILE,
  REGION,
  STACK,
  getOutputValue,
  getStackOutputs,
} = require("./get-public-api-url.cjs");

async function fetchText(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();

  if (!response.ok) {
    throw new Error(
      `${options.method ?? "GET"} ${url} failed with ${response.status}: ${text}`
    );
  }

  return { response, text };
}

async function fetchJson(url, options = {}) {
  const { response, text } = await fetchText(url, options);
  return {
    response,
    body: text ? JSON.parse(text) : null,
  };
}

async function main() {
  const outputs = getStackOutputs();
  const frontendUrl = getOutputValue(outputs, "FrontendUrl");
  const apiEndpoint = getOutputValue(outputs, "ApiEndpoint");

  const home = await fetchText(`${frontendUrl}/`);
  const scenarioLab = await fetchText(`${frontendUrl}/scenario-lab/`);
  const proxiedHealth = await fetchJson(`${frontendUrl}/health`);
  const proxiedRounds = await fetchJson(`${frontendUrl}/api/rounds`);

  console.log(
    JSON.stringify(
      {
        profile: PROFILE,
        region: REGION,
        stackName: STACK,
        frontendUrl,
        apiEndpoint,
        homeStatus: home.response.status,
        scenarioLabStatus: scenarioLab.response.status,
        proxiedHealth: proxiedHealth.body,
        proxiedRoundsCount: Array.isArray(proxiedRounds.body?.rounds)
          ? proxiedRounds.body.rounds.length
          : null,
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
