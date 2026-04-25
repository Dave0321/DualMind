#!/usr/bin/env python3
"""
Deploy AML Defender model to SageMaker endpoint.

Usage:
  python deploy_sagemaker.py [--role-arn ROLE_ARN] [--instance-type TYPE] [--endpoint-name NAME]

Example:
  python deploy_sagemaker.py \\
    --role-arn arn:aws:iam::123456789012:role/SageMakerRole \\
    --instance-type ml.m5.large \\
    --endpoint-name aml-defender-endpoint
"""

import argparse
import json
import os
import sys
import tarfile
import tempfile
from datetime import datetime
from pathlib import Path

import boto3
from botocore.exceptions import ClientError
from dotenv import load_dotenv

load_dotenv()

s3 = boto3.client("s3", region_name=os.getenv("AWS_REGION", "us-east-1"))
sm = boto3.client("sagemaker", region_name=os.getenv("AWS_REGION", "us-east-1"))


def package_model(model_path: str, inference_script: str) -> str:
    """Package model and inference code into tar.gz."""
    import shutil
    tmpdir = tempfile.mkdtemp()
    try:
        model_dir = Path(tmpdir) / "model"
        code_dir = model_dir / "code"
        code_dir.mkdir(parents=True)

        if os.path.exists(model_path):
            # Copy model preserving the .lgb extension name
            dest_name = Path(model_path).name
            shutil.copy(model_path, model_dir / dest_name)
            print(f"[+] Packaged model: {model_path}")
        else:
            print(f"[!] Model not found: {model_path}")

        shutil.copy(inference_script, code_dir / "inference.py")
        print(f"[+] Packaged inference code: {inference_script}")

        # ONLY install lightgbm — container already has pandas/numpy/sklearn via conda.
        # Any pip upgrade of conda packages breaks the numpy ABI.
        # Pin exact version: lightgbm 4.3.0 won't upgrade conda-managed numpy/sklearn/pandas.
        with open(code_dir / "requirements.txt", "w") as f:
            f.write("lightgbm==4.3.0\n")
        print(f"[+] Added requirements.txt with lightgbm")

        tar_path = "model.tar.gz"
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(model_dir, arcname=".")
        print(f"[+] Created package: {tar_path}")

        return os.path.abspath(tar_path)
    finally:
        shutil.rmtree(tmpdir)


def upload_to_s3(local_path: str, s3_bucket: str, s3_key: str) -> str:
    """Upload packaged model to S3."""
    try:
        s3.upload_file(local_path, s3_bucket, s3_key)
        s3_uri = f"s3://{s3_bucket}/{s3_key}"
        print(f"[+] Uploaded to S3: {s3_uri}")
        return s3_uri
    except ClientError as e:
        print(f"[!] S3 upload failed: {e}")
        sys.exit(1)


def deploy_to_sagemaker(
    s3_model_uri: str,
    endpoint_name: str,
    role_arn: str,
    instance_type: str = "ml.m5.large",
) -> str:
    """Create SageMaker model and endpoint."""
    timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
    model_name = f"aml-defender-model-{timestamp}"
    config_name = f"aml-defender-config-{timestamp}"

    region = os.getenv("AWS_REGION", "ap-southeast-1")
    # Account IDs from SageMaker SDK auto-detect (sagemaker-scikit-learn:1.2-1-cpu-py3)
    account_id_map = {
        "us-east-1": "683313688378",
        "us-east-2": "257758044811",
        "us-west-1": "746614075791",
        "us-west-2": "246618743249",
        "eu-west-1": "470317259841",
        "eu-central-1": "492215442770",
        "ap-southeast-1": "121021644041",
        "ap-southeast-2": "783357654285",
        "ap-northeast-1": "354813040037",
    }
    account_id = account_id_map.get(region, "121021644041")
    container_uri = (
        f"{account_id}.dkr.ecr.{region}.amazonaws.com/"
        f"sagemaker-scikit-learn:1.2-1-cpu-py3"
    )

    try:
        # Create model
        print(f"\n>> Creating SageMaker model: {model_name}")
        sm.create_model(
            ModelName=model_name,
            PrimaryContainer={
                "Image": container_uri,
                "ModelDataUrl": s3_model_uri,
                "Environment": {
                    "SAGEMAKER_PROGRAM": "inference.py",
                    "SAGEMAKER_SUBMIT_DIRECTORY": "/opt/ml/model/code",
                    "SAGEMAKER_CONTAINER_LOG_LEVEL": "20",
                },
            },
            ExecutionRoleArn=role_arn,
        )
        print(f"[+] Model created: {model_name}")

        # Create endpoint config
        print(f"\n>> Creating endpoint config: {config_name}")
        sm.create_endpoint_config(
            EndpointConfigName=config_name,
            ProductionVariants=[
                {
                    "VariantName": "Primary",
                    "ModelName": model_name,
                    "InstanceType": instance_type,
                    "InitialInstanceCount": 1,
                }
            ],
        )
        print(f"[+] Endpoint config created: {config_name}")

        # Create or update endpoint
        print(f"\n>> Deploying endpoint: {endpoint_name}")
        try:
            sm.create_endpoint(
                EndpointName=endpoint_name,
                EndpointConfigName=config_name,
            )
            print(f"[+] Endpoint created: {endpoint_name}")
        except ClientError as e:
            if "already exist" in str(e).lower():
                print(f">> Updating existing endpoint: {endpoint_name}")
                sm.update_endpoint(
                    EndpointName=endpoint_name,
                    EndpointConfigName=config_name,
                )
                print(f"[+] Endpoint updated: {endpoint_name}")
            else:
                raise

        return endpoint_name

    except ClientError as e:
        print(f"[!] SageMaker deployment failed: {e}")
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(
        description="Deploy AML Defender to SageMaker",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__
    )
    parser.add_argument(
        "--role-arn",
        default=os.getenv("SAGEMAKER_ROLE_ARN"),
        help="SageMaker execution role ARN"
    )
    parser.add_argument(
        "--instance-type",
        default="ml.m5.large",
        help="SageMaker instance type (default: ml.m5.large)"
    )
    parser.add_argument(
        "--endpoint-name",
        default=os.getenv("SAGEMAKER_ENDPOINT_NAME", "aml-defender-endpoint"),
        help="Endpoint name (default: aml-defender-endpoint)"
    )

    args = parser.parse_args()

    if not args.role_arn:
        print("✗ --role-arn required or set SAGEMAKER_ROLE_ARN env var")
        sys.exit(1)

    s3_bucket = os.getenv("S3_BUCKET_NAME", "aml-defender-models")
    model_path = "defender_ml_model.lgb"
    inference_script = "inference.py"

    print(f"""
===============================================
  AML Defender SageMaker Deployment
===============================================

Configuration:
  Region:        {os.getenv("AWS_REGION", "us-east-1")}
  S3 Bucket:     {s3_bucket}
  Instance Type: {args.instance_type}
  Endpoint:      {args.endpoint_name}
  Role:          {args.role_arn}
""")

    # Package model
    print(">> Packaging model and inference code...")
    tar_path = package_model(model_path, inference_script)

    # Upload to S3
    s3_key = f"models/aml-defender-{datetime.now().strftime('%Y%m%d-%H%M%S')}/model.tar.gz"
    print(f"\n>> Uploading to S3...")
    s3_uri = upload_to_s3(tar_path, s3_bucket, s3_key)

    # Deploy to SageMaker
    print(f"\n>> Deploying to SageMaker...")
    endpoint = deploy_to_sagemaker(s3_uri, args.endpoint_name, args.role_arn, args.instance_type)

    print(f"""
===============================================
  DEPLOYMENT COMPLETE
===============================================

Endpoint: {endpoint}

Next steps:
  1. Wait for endpoint status to be 'InService' (may take 5-10 minutes)
  2. Check status: aws sagemaker describe-endpoint --endpoint-name {endpoint}
  3. API will use this endpoint via SAGEMAKER_ENDPOINT_NAME env var

Environment variable set in .env:
  SAGEMAKER_ENDPOINT_NAME={endpoint}
""")


if __name__ == "__main__":
    main()
