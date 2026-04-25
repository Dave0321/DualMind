# AML Defender Deployment Guide

## Overview

The AML Defender system has been updated to:
- Use **AWS Bedrock** for LLM-based policy generation (instead of OpenAI)
- Use **LightGBM** as the primary ML model for fraud detection
- Deploy to **SageMaker** endpoint for production inference
- Integrate with existing TypeScript backend API

## Components

### 1. `defender_core.py` - Core ML and Policy Logic
- **MLModelTrainer**: Trains LightGBM model on historical transaction data
- **MLModelPredictor**: Makes fraud predictions using trained model
- **PolicyManager**: Generates AML policies using AWS Bedrock (Claude 3 Sonnet)
- **RuleEngine**: Evaluates transactions against rule-based policies
- **AMLDefender**: Orchestrates ML + rules for fraud detection

### 2. `inference.py` - SageMaker Inference Handler
- Implements SageMaker's standard handler interface
- Loads trained LightGBM model
- Processes transaction batch requests
- Returns fraud detection verdict with flagged transaction IDs

### 3. `deploy_sagemaker.py` - Deployment Script
- Packages model + inference code into SageMaker format
- Uploads to S3
- Creates SageMaker endpoint

## Prerequisites

```bash
# Python packages
pip install boto3 pandas numpy lightgbm scikit-learn joblib python-dotenv

# AWS CLI configured with credentials
aws configure
```

## Environment Setup

Update `.env` with your AWS settings:

```bash
AWS_REGION=ap-southeast-1
S3_BUCKET_NAME=aml-redteam-local-dev-XXXXX
SAGEMAKER_ENDPOINT_NAME=aml-defender-endpoint
SAGEMAKER_ROLE_ARN=arn:aws:iam::123456789012:role/SageMakerRole

# Bedrock model for policy generation
BEDROCK_MODEL_ID=anthropic.claude-3-sonnet-20240229-v1:0
```

## Training the Model

```bash
# 1. Create dummy training data (or provide your own)
python defender_core.py

# 2. This generates:
# - defender_ml_model.joblib (trained LightGBM model)
# - initial_policies.json (sample rule-based policies)
```

## Deploying to SageMaker

### Option 1: Full Deployment (Recommended)

```bash
python deploy_sagemaker.py \
  --role-arn arn:aws:iam::YOUR_ACCOUNT:role/SageMakerRole \
  --instance-type ml.m5.large \
  --endpoint-name aml-defender-endpoint
```

### Option 2: Using Environment Variables

```bash
export SAGEMAKER_ROLE_ARN=arn:aws:iam::YOUR_ACCOUNT:role/SageMakerRole
python deploy_sagemaker.py
```

### Deployment Output
```
→ Packaging model and inference code...
✓ Created package: /tmp/model.tar.gz

→ Uploading to S3...
✓ Uploaded to S3: s3://bucket-name/models/aml-defender-YYYYMMDD-HHMMSS/model.tar.gz

→ Deploying to SageMaker...
✓ Model created: aml-defender-model-YYYYMMDDHHMMSS
✓ Endpoint config created: aml-defender-config-YYYYMMDDHHMMSS
✓ Endpoint created: aml-defender-endpoint
```

## Checking Endpoint Status

```bash
# Check endpoint is 'InService' (may take 5-10 minutes)
aws sagemaker describe-endpoint \
  --endpoint-name aml-defender-endpoint \
  --region ap-southeast-1

# Get endpoint details
aws sagemaker describe-endpoint \
  --endpoint-name aml-defender-endpoint \
  --query 'EndpointStatus' --output text
```

Expected output: `InService`

## API Integration

The TypeScript backend (`src/services/sagemaker.ts`) automatically:
- Calls the SageMaker endpoint via `evaluateTransactions()`
- Returns verdict: `"FLAGGED"` or `"BYPASSED"`
- Returns confidence score (0-1)
- Returns list of flagged transaction IDs

### API Flow

```
POST /api/round/:roundId/evaluate
  ↓
getObject(s3Key) → transactions
  ↓
evaluateTransactions() → SageMaker endpoint
  ↓
inference.py → predict_fn() → LightGBM predictions
  ↓
Response: { verdict, confidence, flaggedTransactions }
```

## LLM Policy Generation (Bedrock)

When false negatives are detected:
1. `AMLDefender.analyze_and_adapt()` is called
2. `PolicyManager.generate_new_policy()` uses Bedrock
3. Claude 3 Sonnet analyzes missed fraud patterns
4. Generates new rule-based policies in JSON format
5. Policies stored in DynamoDB for human review

### Example Generated Policy

```json
{
  "policy_id": "POL_20260425101530_1234",
  "rule_name": "HighValueToNewAccount",
  "description": "Flags transfers over $10,000 to accounts less than 30 days old",
  "conditions": [
    {"feature": "amount", "operator": ">", "value": 10000},
    {"feature": "receiver_account_age_days", "operator": "<", "value": 30}
  ],
  "action": "flag_for_review",
  "impact_score": "High",
  "cost_score": "Medium",
  "is_active": false,
  "created_at": "2026-04-25T10:15:30.000Z"
}
```

## Model Retraining

To retrain with new data:

```python
from defender_core import AMLDefender, AWSManager, DataProcessor

aws_mgr = AWSManager()
data_proc = DataProcessor()
defender = AMLDefender(aws_mgr, data_proc)

# Train with new data
defender.initial_setup(training_data_path="new_training_data.csv")

# Deploy updated model
defender.deploy_model_to_sagemaker(
    endpoint_name="aml-defender-endpoint",
    role_arn="arn:aws:iam::YOUR_ACCOUNT:role/SageMakerRole"
)
```

## Troubleshooting

### Issue: "ResourceNotFoundException" on /evaluate

**Cause**: SageMaker endpoint doesn't exist or is not `InService`

**Solution**:
```bash
# Check endpoint status
aws sagemaker describe-endpoint \
  --endpoint-name aml-defender-endpoint

# If NotFound, deploy:
python deploy_sagemaker.py

# Wait for status to become 'InService'
```

### Issue: "BYPASSED" verdict always returned

**Cause**: Endpoint mocked when unavailable (see sagemaker.ts line 45-50)

**Solution**: Verify endpoint is deployed and accepting invocations

### Issue: Bedrock policy generation fails

**Cause**: Bedrock model not available in region or insufficient permissions

**Solution**:
- Check region supports Claude 3 Sonnet: `ap-southeast-1`, `us-west-2`, `us-east-1`
- Verify IAM permissions include `bedrock:InvokeModel`
- Check BEDROCK_MODEL_ID in `.env` matches available models

### Issue: "Model not found" during deployment

**Cause**: `defender_ml_model.joblib` not created

**Solution**:
```bash
# Train model first
python defender_core.py

# Verify file exists
ls -lh defender_ml_model.joblib
```

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                   API Layer (TypeScript)                    │
│          POST /api/round/:roundId/evaluate                  │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ├─► getObject(s3Key) → transactions
                         │
                         ├─► sagemaker.ts: evaluateTransactions()
                         │
┌────────────────────────┴────────────────────────────────────┐
│              AWS SageMaker Endpoint                          │
│         aml-defender-endpoint (ml.m5.large)                 │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           inference.py                               │  │
│  │  ┌──────────────────────────────────────────────┐   │  │
│  │  │  predict_fn()                                │   │  │
│  │  │  ↓ Load model                                │   │  │
│  │  │  ↓ Parse transactions                        │   │  │
│  │  │  ↓ Extract features                          │   │  │
│  │  │  ↓ LightGBM predict_proba()                  │   │  │
│  │  │  ↓ Apply threshold (0.7)                     │   │  │
│  │  │  ↓ Return verdict + flagged IDs              │   │  │
│  │  └──────────────────────────────────────────────┘   │  │
│  │           Model: defender_ml_model.joblib           │  │
│  │           (LightGBM Binary Classifier)              │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                         │
                         └─► Response: { verdict, confidence, flaggedTransactions }
```

## Files Changed

- `defender_core (1).py` - Updated with Bedrock + SageMaker support
- `.env` - Added `BEDROCK_MODEL_ID`
- `inference.py` - NEW: SageMaker inference handler
- `deploy_sagemaker.py` - NEW: Deployment script
- `DEFENDER_DEPLOYMENT.md` - NEW: This guide

## Next Steps

1. ✅ Updated defender_core.py to use Bedrock
2. ✅ Created inference.py for SageMaker
3. ✅ Created deploy_sagemaker.py for deployment
4. ⏭ Train model: `python defender_core.py`
5. ⏭ Deploy: `python deploy_sagemaker.py --role-arn YOUR_ROLE`
6. ⏭ Verify endpoint status
7. ⏭ Test API endpoint: `POST /api/round/{id}/evaluate`
