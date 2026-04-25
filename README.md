# Finhack Red Team Simulation Platform

Welcome to the Finhack Red Team Simulation Platform monorepo. This platform provides an adversarial simulation workflow with live backend execution and an adaptive retesting mechanism to evaluate AML (Anti-Money Laundering) detection strategies.

## Deployed Links

- **Live Application:** [https://d3nddnpiwc1aq6.cloudfront.net](https://d3nddnpiwc1aq6.cloudfront.net)
- **Production API Endpoint:** `https://d9fkb80xvd.execute-api.ap-southeast-1.amazonaws.com`

## Repository Structure

The project has been restructured into a monorepo consisting of two primary modules:

### 1. `DualMind/` (Frontend)
A Next.js web application functioning as the main user interface. It connects directly to the backend API.
- **Tech Stack:** Next.js (Static Export), React, TypeScript, CSS Modules
- **Key Features:**
  - **Scenario Lab:** Adversarial AI workflow with automated strategy generation and adaptive retesting.
  - **Live Battle Arena:** Visualizes transactions being run against the detection model.
  - **Human Review:** An interface for administrators to evaluate bypasses and manual overrides.
- **Run Locally:**
  ```bash
  cd DualMind
  npm install
  npm run dev
  ```
  *Runs on `http://127.0.0.1:3001`*

### 2. `backend/` (Backend & Infrastructure)
A Node.js/Express server and the AWS CDK infrastructure stack for the entire application.
- **Tech Stack:** Node.js, Express, AWS CDK, AWS Step Functions, Lambda, Bedrock, SageMaker
- **Key Features:**
  - **LLM Integrations:** Uses Claude 3 Sonnet via Amazon Bedrock for Attacker, Validator, Adjuster, and Regenerator agents.
  - **Machine Learning:** Incorporates SageMaker for the core defender evaluation model.
  - **Infrastructure as Code:** Contains the AWS CDK stack (`cdk/` folder) which deploys the static frontend via S3/CloudFront and the API via API Gateway/Lambda.
- **Run Locally:**
  ```bash
  cd backend
  npm install
  npm run dev
  ```
  *Runs on `http://127.0.0.1:3000`*

## Local Development Workflow

1. Start the local backend server (requires valid AWS credentials for Bedrock access):
   ```bash
   cd backend
   npm run dev
   ```
2. Open a new terminal and copy the `.env.example` to `.env.local` in `DualMind/`:
   ```bash
   cd DualMind
   cp .env.example .env.local
   ```
3. Start the local frontend:
   ```bash
   npm run dev
   ```

## Automated Red Team Pipeline

The system is fully automated. When you trigger a **Start Live Round** from the Scenario Lab:
1. **Attacker AI** (Claude) generates a money-laundering evasion strategy.
2. **Validator AI** reviews the strategy for validity.
3. Transactions are mocked based on the generated scenario.
4. **Defender AI** (SageMaker Model) analyzes and scores the transactions.
5. If the attacker is caught (`FLAGGED`), the system automatically adapts the attacker's strategy and retests.
6. If the attacker bypasses the defender (`BYPASSED`), it triggers a `RETRAINED` workflow to improve the model.

## AWS Deployment

The frontend and backend are deployed together via the AWS CDK. 
From the `backend/` directory:

```bash
# This script builds the DualMind Next.js app and synthesizes/deploys the CDK stack
npm run deploy:aws
```

This single command builds the static Next.js UI, bundles the backend Lambdas, and provisions the CloudFront distribution, S3 buckets, Step Functions, and API Gateways.
