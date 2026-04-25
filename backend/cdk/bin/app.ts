import * as cdk from "aws-cdk-lib";
import { AmlRedTeamStack } from "../lib/aml-stack";

const app = new cdk.App();

new AmlRedTeamStack(app, "AmlRedTeamStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
  description: "AML Red Team Simulation Backend — Bedrock + Step Functions + SageMaker",
});

app.synth();
