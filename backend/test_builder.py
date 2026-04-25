import os, boto3, joblib
from dotenv import load_dotenv
load_dotenv()

from sagemaker.serve import InferenceSpec, ModelBuilder
from sagemaker.serve.mode.function_pointers import Mode

session = boto3.Session(region_name=os.getenv("AWS_REGION"))

class AMLInferenceSpec(InferenceSpec):
    def load(self, model_dir: str):
        import joblib
        return joblib.load(f"{model_dir}/defender_ml_model.joblib")

    def invoke(self, input_object, model):
        import pandas as pd, numpy as np, json
        data = json.loads(input_object) if isinstance(input_object, str) else input_object
        transactions = data.get("transactions", [])
        if not transactions:
            return {"verdict": "BYPASSED", "confidence": 0.5, "flaggedTransactions": []}
        df = pd.DataFrame(transactions)
        numeric = df.select_dtypes(include=[np.number]).fillna(0)
        if numeric.empty:
            return {"verdict": "BYPASSED", "confidence": 0.5, "flaggedTransactions": []}
        proba = model.predict_proba(numeric)[:, 1]
        flagged = [transactions[i].get("transaction_id", f"TXN_{i}") for i, p in enumerate(proba) if p >= 0.7]
        return {"verdict": "FLAGGED" if flagged else "BYPASSED", "confidence": float(proba.mean()), "flaggedTransactions": flagged}

from sagemaker.core.helper.session_helper import Session as SmSession
sm_session = SmSession(boto_session=session)

# Use inference_spec only (no model param)
builder = ModelBuilder(
    mode=Mode.SAGEMAKER_ENDPOINT,
    inference_spec=AMLInferenceSpec(),
    role_arn="arn:aws:iam::292398627550:role/SageMakerAMLDefenderRole",
    sagemaker_session=sm_session,
    instance_type="ml.m5.large",
    model_path=os.getcwd(),
)

print("Builder created, building model...")
try:
    sm_model = builder.build()
    print(f"Model built: {sm_model}")
    print("Deploying...")
    predictor = builder.deploy(
        endpoint_name="aml-defender-endpoint",
        initial_instance_count=1,
        instance_type="ml.m5.large",
    )
    print(f"Deployed: {predictor}")
except Exception as e:
    print(f"Error: {type(e).__name__}: {e}")
