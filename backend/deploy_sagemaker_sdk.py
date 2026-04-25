#!/usr/bin/env python3
"""
Deploy AML Defender to SageMaker using SageMaker Python SDK.
Handles image URI resolution and ECR permissions automatically.
"""

import os
import sys
import tarfile
import tempfile
import shutil
from datetime import datetime
from pathlib import Path

import boto3
from dotenv import load_dotenv

load_dotenv()

REGION = os.getenv("AWS_REGION", "ap-southeast-1")
S3_BUCKET = os.getenv("S3_BUCKET_NAME")
ROLE_ARN = "arn:aws:iam::292398627550:role/SageMakerAMLDefenderRole"
ENDPOINT_NAME = os.getenv("SAGEMAKER_ENDPOINT_NAME", "aml-defender-endpoint")


def package_and_upload():
    """Package model + inference code and upload to S3."""
    s3 = boto3.client("s3", region_name=REGION)
    tmpdir = tempfile.mkdtemp()
    try:
        model_dir = Path(tmpdir) / "model"
        code_dir = model_dir / "code"
        code_dir.mkdir(parents=True)

        shutil.copy("defender_ml_model.joblib", model_dir / "defender_ml_model.joblib")
        shutil.copy("inference.py", code_dir / "inference.py")

        # Create requirements.txt for inference container
        with open(code_dir / "requirements.txt", "w") as f:
            f.write("lightgbm\npandas\nnumpy\njoblib\nscikit-learn\n")

        tar_path = "model.tar.gz"
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(model_dir, arcname=".")

        s3_key = f"models/aml-defender-{datetime.now().strftime('%Y%m%d-%H%M%S')}/model.tar.gz"
        s3.upload_file(tar_path, S3_BUCKET, s3_key)
        s3_uri = f"s3://{S3_BUCKET}/{s3_key}"
        print(f"[+] Model uploaded: {s3_uri}")
        return s3_uri
    finally:
        shutil.rmtree(tmpdir)


def deploy():
    """Deploy using SageMaker SDK SKLearnModel."""
    print(f"=== Deploying AML Defender to SageMaker ===")
    print(f"Region: {REGION}")
    print(f"Bucket: {S3_BUCKET}")
    print(f"Role: {ROLE_ARN}")
    print(f"Endpoint: {ENDPOINT_NAME}\n")

    # Package and upload
    print("[1/3] Packaging model...")
    model_data = package_and_upload()

    # Use SageMaker SDK
    print("\n[2/3] Importing SageMaker SDK...")
    from sagemaker.sklearn.model import SKLearnModel
    from sagemaker import Session

    sagemaker_session = Session(boto3.Session(region_name=REGION))

    print("\n[3/3] Deploying endpoint...")
    sklearn_model = SKLearnModel(
        model_data=model_data,
        role=ROLE_ARN,
        entry_point="inference.py",
        framework_version="1.2-1",
        py_version="py3",
        sagemaker_session=sagemaker_session,
    )

    predictor = sklearn_model.deploy(
        initial_instance_count=1,
        instance_type="ml.m5.large",
        endpoint_name=ENDPOINT_NAME,
    )

    print(f"\n[+] Endpoint deployed: {ENDPOINT_NAME}")
    print(f"[+] Status: aws sagemaker describe-endpoint --endpoint-name {ENDPOINT_NAME}")
    return predictor


if __name__ == "__main__":
    try:
        deploy()
    except Exception as e:
        print(f"[!] Deployment failed: {e}")
        sys.exit(1)
