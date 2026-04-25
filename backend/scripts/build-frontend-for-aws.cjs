#!/usr/bin/env node
const { spawnSync } = require("child_process");
const path = require("path");

const frontendDir = path.resolve(__dirname, "../../DualMind");

function run(command, args, options = {}) {
  const useShell = process.platform === "win32" && command === "npm";
  const executable = command === "node" ? process.execPath : command;
  const result = spawnSync(useShell ? command : executable, args, {
    cwd: frontendDir,
    stdio: "inherit",
    shell: useShell,
    env: options.env ?? process.env,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

try {
  const env = { ...process.env };

  // Leave NEXT_PUBLIC_API_BASE_URL unset by default so the production build
  // uses same-origin requests through the shared CloudFront domain.
  if (!env.NEXT_PUBLIC_API_BASE_URL) {
    delete env.NEXT_PUBLIC_API_BASE_URL;
  }

  console.log("[frontend:build] Building DualMind static export for AWS");
  run("npm", ["run", "build"], { env });
  console.log(
    `[frontend:build] Static export ready at ${path.join(frontendDir, "out")}`
  );
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
}
