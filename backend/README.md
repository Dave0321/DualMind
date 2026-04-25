# AML Red Team Backend

REST API for an Anti-Money Laundering red team simulation system. Bedrock generates and validates laundering strategies, Step Functions orchestrates retry logic, Lambda generates synthetic transactions, SageMaker evaluates them, and SageMaker Pipeline retrains the defender when attacks succeed. When SageMaker is unavailable in local development, the backend can fall back to the local `defender_ml_model.joblib`.

## Architecture

```text
POST /api/round/start
  -> Bedrock (attacker) -> strategy JSON
  -> Bedrock (validator) -> realism score >= 0.6
  -> Step Functions execution started
  -> Round state saved to S3 /strategies/{roundId}.json

Step Functions state machine:
  GenerateTransactions (Lambda)
    -> EvaluateDefender (Lambda -> SageMaker)
    -> CheckVerdict (Choice)
        BYPASSED      -> RetrainDefender (Lambda -> SageMaker Pipeline) -> Succeed
        FLAGGED <3    -> MinorAdjust (Lambda -> Bedrock adjuster) -> GenerateTransactions
        FLAGGED >=3   -> BigShift (Lambda -> Bedrock regenerator) -> Succeed

Frontend hosting:
  CloudFront
    -> S3 static site origin for DualMind
    -> API Gateway origin for /api/* and /health
```

## Prerequisites

- Node.js 20+
- AWS CLI configured with sufficient permissions
- AWS CDK CLI available through this repo's devDependencies
- Bedrock model or inference profile access enabled in your region
- Optional SageMaker endpoint and pipeline pre-deployed

## Setup

```bash
npm install
cp .env.example .env
```

Required `.env` values:

| Variable | Description |
|---|---|
| `AWS_REGION` | AWS region, for example `ap-southeast-1` |
| `S3_BUCKET_NAME` | S3 bucket name from CDK output |
| `STEP_FUNCTIONS_ARN` | Step Functions ARN from CDK output |
| `SAGEMAKER_ENDPOINT_NAME` | SageMaker endpoint name, usually `aml-defender-endpoint` |
| `SAGEMAKER_PIPELINE_NAME` | SageMaker pipeline name, usually `aml-defender-retraining` |
| `TRANSACTION_LAMBDA_NAME` | Lambda function name from CDK output |
| `BEDROCK_ATTACKER_MODEL` | Inference profile ID or ARN |
| `BEDROCK_VALIDATOR_MODEL` | Inference profile ID or ARN |

Optional local credential values:

| Variable | Description |
|---|---|
| `AWS_PROFILE` | Preferred local setup using a named AWS profile |
| `AWS_ACCESS_KEY_ID` | Direct access key ID |
| `AWS_SECRET_ACCESS_KEY` | Direct secret access key |
| `AWS_SESSION_TOKEN` | Session token for temporary credentials |

Notes:
- If you keep using a raw Anthropic Sonnet foundation model ID such as `anthropic.claude-3-sonnet-20240229-v1:0`, the app normalizes it to the matching geo inference profile at runtime.
- Temporary AWS session tokens still expire. For repeat local work, prefer `AWS_PROFILE`.

## Deploy to AWS

```bash
# Build the static frontend export
npm run frontend:build

# Bootstrap CDK the first time for an account/region
npm run cdk:bootstrap

# Preview the infrastructure diff
npm run cdk:diff

# Deploy backend API + frontend hosting
npm run deploy:aws
```

Useful follow-up commands:

```bash
# Print CloudFormation outputs
npm run cdk:outputs

# Verify the public API directly
npm run verify:public

# Verify the public frontend and same-origin API proxy
npm run verify:frontend
```

Deployment notes:
- Run CDK commands from the `backend/` directory.
- The stack now deploys the backend API and the DualMind frontend together.
- CloudFront serves the frontend from S3 and proxies `/api/*` and `/health` to API Gateway.
- If you see `SSM parameter /cdk-bootstrap/hnb659fds/version not found`, bootstrap that account and region first.

CDK outputs after deploy:
- `ApiEndpoint` - HTTPS URL for the API Gateway backend
- `BucketName` - S3 bucket for strategies and transactions
- `StateMachineArn` - Step Functions state machine ARN
- `TransactionGeneratorArn` - Lambda ARN for transaction generation
- `FrontendBucketName` - S3 bucket for the DualMind static export
- `FrontendDistributionId` - CloudFront distribution ID for the frontend
- `FrontendUrl` - Public CloudFront URL for the frontend

Current deployed public API endpoint:
- `https://d9fkb80xvd.execute-api.ap-southeast-1.amazonaws.com`

## Local Development

```bash
npm run dev
```

Local API:
- Backend API: `http://127.0.0.1:3000`

Local development still requires valid AWS credentials and the backing S3 bucket and Step Functions resources to exist.

## Frontend

The main frontend lives in `../DualMind`.

Local split:
- Backend API: `http://127.0.0.1:3000`
- DualMind frontend: `http://127.0.0.1:3001`

`DualMind` builds as a static export and is deployed on AWS S3 + CloudFront by the same CDK stack. Production requests can use same-origin paths because CloudFront proxies `/api/*` and `/health` to API Gateway.

## API Reference

### Health

```text
GET /health
-> { status: "ok", timestamp: "ISO-8601" }
```

### Start a round

```text
POST /api/round/start
-> { roundId, strategy, validationScore, executionArn }
```

### Poll round status

```text
GET /api/round/:roundId/status
-> { roundId, status: "RUNNING|SUCCEEDED|FAILED", currentAttempt, lastAttackResult }
```

### Generate synthetic transactions

```text
POST /api/round/:roundId/transactions
-> { roundId, transactionCount, s3Key }
```

### Evaluate transactions

```text
POST /api/round/:roundId/evaluate
-> { roundId, verdict: "FLAGGED|BYPASSED", confidence, flaggedTransactions: [] }
```

### Adapt strategy

```text
POST /api/round/:roundId/adapt
-> { roundId, action: "RETRAINED|MINOR_ADJUST|BIG_SHIFT", nextStrategy? }
```

### List all rounds

```text
GET /api/rounds
-> { rounds: [{ roundId, createdAt, status, verdict, strategy, attempts }] }
```

### Get transaction logs

```text
GET /api/rounds/:roundId/logs
-> { roundId, transactions: [] }
```

## Error Responses

All errors return:

```json
{ "error": "human-readable message", "code": "MACHINE_CODE" }
```

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_SCORE_TOO_LOW` | 422 | Validator scored strategy below 0.6 |
| `ROUND_NOT_FOUND` | 404 | `roundId` not found in S3 |
| `NO_TRANSACTIONS` | 400 | `/evaluate` called before `/transactions` |
| `NOT_EVALUATED` | 400 | `/adapt` called before `/evaluate` |
| `CONFIG_ERROR` | 500 | Missing environment variable |
| `INTERNAL_ERROR` | 500 | Unhandled AWS SDK or runtime error |

## File Structure

```text
backend/
|-- src/
|   |-- api/routes/
|   |   |-- health.ts
|   |   |-- round.ts
|   |   `-- rounds.ts
|   |-- services/
|   |   |-- bedrock.ts
|   |   |-- s3.ts
|   |   |-- stepfunctions.ts
|   |   |-- sagemaker.ts
|   |   `-- lambda.ts
|   |-- prompts/
|   |-- app.ts
|   |-- handler.ts
|   |-- index.ts
|   `-- types.ts
|-- lambdas/
|   |-- transactionGenerator.ts
|   |-- evaluator.ts
|   |-- adjuster.ts
|   |-- regenerator.ts
|   `-- retrainer.ts
|-- cdk/
|   |-- lib/aml-stack.ts
|   |-- bin/app.ts
|   `-- tsconfig.json
|-- scripts/
|   |-- build-frontend-for-aws.cjs
|   |-- get-public-api-url.cjs
|   |-- verify-public-api.cjs
|   `-- verify-public-frontend.cjs
|-- .env.example
|-- cdk.json
|-- package.json
`-- README.md
```
