#!/usr/bin/env node
const { execFileSync } = require("child_process");

const PROFILE = process.env.AWS_PROFILE || "finhack_IsbUsersPS-292398627550";
const REGION = process.env.AWS_REGION || "ap-southeast-1";
const STACK = process.env.CDK_STACK_NAME || "AmlRedTeamStack";

function runAwsJson(args) {
  const stdout = execFileSync("aws", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(stdout);
}

function getStackOutputs() {
  const response = runAwsJson([
    "cloudformation",
    "describe-stacks",
    "--stack-name",
    STACK,
    "--region",
    REGION,
    "--profile",
    PROFILE,
    "--output",
    "json",
  ]);

  const stack = response.Stacks?.[0];
  if (!stack) {
    throw new Error(`CloudFormation stack ${STACK} was not found in ${REGION}.`);
  }

  return stack.Outputs ?? [];
}

function getOutputValue(outputs, key) {
  const match = outputs.find((output) => output.OutputKey === key);
  if (!match?.OutputValue) {
    throw new Error(`Output ${key} was not found on stack ${STACK}.`);
  }

  return match.OutputValue;
}

if (require.main === module) {
  try {
    const outputs = getStackOutputs();

    if (process.argv.includes("--json")) {
      console.log(
        JSON.stringify(
          {
            profile: PROFILE,
            region: REGION,
            stackName: STACK,
            outputs,
          },
          null,
          2
        )
      );
    } else {
      console.log(getOutputValue(outputs, "ApiEndpoint"));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }
}

module.exports = {
  PROFILE,
  REGION,
  STACK,
  getOutputValue,
  getStackOutputs,
};
