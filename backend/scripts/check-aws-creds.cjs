#!/usr/bin/env node
/**
 * Pre-startup hook: ensure AWS SSO credentials valid.
 * Runs `aws sso login` automatically if expired.
 */
const { execSync, spawnSync } = require("child_process");

const PROFILE = process.env.AWS_PROFILE || "finhack_IsbUsersPS-292398627550";
const SSO_SESSION = "Finte";

function checkCreds() {
  try {
    execSync(`aws sts get-caller-identity --profile ${PROFILE}`, {
      stdio: "pipe",
    });
    return true;
  } catch {
    return false;
  }
}

function ssoLogin() {
  console.log(`[creds] SSO session expired. Running: aws sso login --sso-session ${SSO_SESSION}`);
  const result = spawnSync("aws", ["sso", "login", "--sso-session", SSO_SESSION], {
    stdio: "inherit",
    shell: true,
  });
  if (result.status !== 0) {
    console.error("[creds] SSO login failed.");
    process.exit(1);
  }
}

console.log(`[creds] Checking AWS profile: ${PROFILE}`);
if (!checkCreds()) {
  ssoLogin();
  if (!checkCreds()) {
    console.error("[creds] Credentials still invalid after SSO login.");
    process.exit(1);
  }
}
console.log("[creds] AWS credentials valid.");
