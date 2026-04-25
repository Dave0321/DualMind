
import pandas as pd
import numpy as np
import lightgbm as lgb
from sklearn.model_selection import train_test_split
from sklearn.metrics import precision_recall_fscore_support, roc_auc_score, confusion_matrix
import joblib
import json
import os
from datetime import datetime, timedelta
import boto3
from botocore.exceptions import ClientError
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# --- Configuration (Simplified for Demo) ---
class Config:
    AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
    S3_BUCKET_NAME = os.getenv("S3_BUCKET_NAME", "aml-defender-hackathon")
    DYNAMODB_POLICIES_TABLE = os.getenv("DYNAMODB_POLICIES_TABLE", "AMLDefenderPolicies")
    DYNAMODB_FEATURES_TABLE = os.getenv("DYNAMODB_FEATURES_TABLE", "AMLFeaturesStore")
    
    # LLM Configuration for Policy Generation (Bedrock)
    BEDROCK_REGION = os.getenv("AWS_REGION", "us-east-1")
    BEDROCK_MODEL_ID = os.getenv("BEDROCK_MODEL_ID", "anthropic.claude-3-sonnet-20240229-v1:0")
    
    ML_MODEL_PATH = "defender_ml_model.lgb"
    ML_TRAINING_DATA_PATH = "training_data.csv"
    
    # Threshold for ML model to classify as fraud
    ML_FRAUD_THRESHOLD = 0.7
    
    # Number of False Negatives to trigger retraining
    FN_RETRAIN_THRESHOLD = 5

# --- AWS Integration (Simplified for Demo) ---
class AWSManager:
    def __init__(self, region_name=Config.AWS_REGION):
        self.s3 = boto3.client("s3", region_name=region_name)
        self.dynamodb = boto3.resource("dynamodb", region_name=region_name)
        self.sagemaker = boto3.client("sagemaker", region_name=region_name)
        self.sagemaker_runtime = boto3.client("sagemaker-runtime", region_name=region_name)

    def upload_file_to_s3(self, local_path, s3_key, bucket_name=Config.S3_BUCKET_NAME):
        try:
            self.s3.upload_file(local_path, bucket_name, s3_key)
            print(f"Uploaded {local_path} to s3://{bucket_name}/{s3_key}")
            return True
        except ClientError as e:
            print(f"S3 upload failed: {e}")
            return False

    def download_file_from_s3(self, s3_key, local_path, bucket_name=Config.S3_BUCKET_NAME):
        try:
            self.s3.download_file(bucket_name, s3_key, local_path)
            print(f"Downloaded s3://{bucket_name}/{s3_key} to {local_path}")
            return True
        except ClientError as e:
            print(f"S3 download failed: {e}")
            return False

    def get_dynamodb_table(self, table_name):
        return self.dynamodb.Table(table_name)

    def put_dynamodb_item(self, table_name, item):
        try:
            table = self.get_dynamodb_table(table_name)
            table.put_item(Item=item)
            return True
        except ClientError as e:
            print(f"DynamoDB put_item failed: {e}")
            return False

    def get_dynamodb_item(self, table_name, key):
        try:
            table = self.get_dynamodb_table(table_name)
            response = table.get_item(Key=key)
            return response.get("Item")
        except ClientError as e:
            print(f"DynamoDB get_item failed: {e}")
            return None

    def scan_dynamodb_table(self, table_name, filter_expression=None, expression_attribute_values=None):
        try:
            table = self.get_dynamodb_table(table_name)
            response = table.scan(
                FilterExpression=filter_expression,
                ExpressionAttributeValues=expression_attribute_values
            ) if filter_expression else table.scan()
            return response.get("Items", [])
        except ClientError as e:
            print(f"DynamoDB scan failed: {e}")
            return []

    def deploy_to_sagemaker(self, model_path, endpoint_name, role_arn, instance_type="ml.m5.large"):
        try:
            # Create model artifact in S3
            s3_model_uri = f"s3://{Config.S3_BUCKET_NAME}/{model_path}"
            print(f"Using model from S3: {s3_model_uri}")

            # Create SageMaker model
            model_name = f"aml-defender-model-{datetime.now().strftime('%Y%m%d%H%M%S')}"
            self.sagemaker.create_model(
                ModelName=model_name,
                PrimaryContainer={
                    "Image": "382416733822.dkr.ecr.us-east-1.amazonaws.com/lightgbm:latest",
                    "ModelDataUrl": s3_model_uri,
                    "Environment": {"SAGEMAKER_PROGRAM": "inference.py", "SAGEMAKER_SUBMIT_DIRECTORY": s3_model_uri}
                },
                ExecutionRoleArn=role_arn
            )
            print(f"Created SageMaker model: {model_name}")

            # Create endpoint configuration
            config_name = f"aml-defender-config-{datetime.now().strftime('%Y%m%d%H%M%S')}"
            self.sagemaker.create_endpoint_config(
                EndpointConfigName=config_name,
                ProductionVariants=[{
                    "VariantName": "Primary",
                    "ModelName": model_name,
                    "InstanceType": instance_type,
                    "InitialInstanceCount": 1
                }]
            )
            print(f"Created endpoint config: {config_name}")

            # Create or update endpoint
            try:
                self.sagemaker.create_endpoint(
                    EndpointName=endpoint_name,
                    EndpointConfigName=config_name
                )
                print(f"Created SageMaker endpoint: {endpoint_name}")
            except ClientError as e:
                if "Already exists" in str(e):
                    self.sagemaker.update_endpoint(
                        EndpointName=endpoint_name,
                        EndpointConfigName=config_name
                    )
                    print(f"Updated SageMaker endpoint: {endpoint_name}")
                else:
                    raise

            return endpoint_name
        except ClientError as e:
            print(f"SageMaker deployment failed: {e}")
            return None

    def invoke_sagemaker_endpoint(self, endpoint_name, data):
        try:
            response = self.sagemaker_runtime.invoke_endpoint(
                EndpointName=endpoint_name,
                ContentType="application/json",
                Body=json.dumps(data)
            )
            result = json.loads(response["Body"].read())
            return result
        except ClientError as e:
            print(f"SageMaker invocation failed: {e}")
            return None

# --- Data Processing ---
class DataProcessor:
    def __init__(self):
        pass

    def ingest_data(self, file_path, source_type="csv"):
        if source_type == "csv":
            df = pd.read_csv(file_path)
        elif source_type == "json":
            df = pd.read_json(file_path)
        else:
            raise ValueError("Unsupported source_type. Use 'csv' or 'json'.")
        
        # Ensure timestamp is datetime object
        if 'timestamp' in df.columns:
            df['timestamp'] = pd.to_datetime(df['timestamp'])
        
        return df

    def calculate_features(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.sort_values('timestamp').reset_index(drop=True)

        # Transaction count per sender/receiver (cumulative)
        df['sender_txn_count'] = df.groupby('sender_account_id').cumcount() + 1
        df['receiver_txn_count'] = df.groupby('receiver_account_id').cumcount() + 1

        # Amount aggregates
        df['sender_amount_total'] = df.groupby('sender_account_id')['amount'].cumsum()
        df['receiver_amount_total'] = df.groupby('receiver_account_id')['amount'].cumsum()

        # Average amount per account
        df['sender_avg_amount'] = df.groupby('sender_account_id')['amount'].transform('mean')
        df['receiver_avg_amount'] = df.groupby('receiver_account_id')['amount'].transform('mean')

        # Fill NaN
        df = df.fillna(0)

        return df

    def prepare_training_data(self, df: pd.DataFrame, target_column='is_aml', features_to_exclude=None):
        if features_to_exclude is None:
            features_to_exclude = ['transaction_id', 'timestamp', target_column]

        features = [col for col in df.columns if col not in features_to_exclude]
        X = df[features]
        y = df[target_column]

        # Handle categorical features (simple one-hot encoding for demo)
        X = pd.get_dummies(X, drop_first=True)

        # Return dummy-encoded column names for consistent prediction
        return X, y, X.columns.tolist()

# --- Defender AI Core ---
class MLModelTrainer:
    def __init__(self, model_type='LightGBM', config=None):
        self.model_type = model_type
        self.config = config if config else {}
        self.model = None

    def train_model(self, X_train, y_train):
        if self.model_type == 'LightGBM':
            # Handle class imbalance using scale_pos_weight
            pos_weight = (len(y_train) - y_train.sum()) / y_train.sum()
            self.model = lgb.LGBMClassifier(
                objective='binary',
                metric='auc',
                is_unbalance=True, # Simpler way to handle imbalance for demo
                # scale_pos_weight=pos_weight, # Alternative if is_unbalance is not enough
                n_estimators=100,
                learning_rate=0.05,
                num_leaves=31,
                n_jobs=-1,
                **self.config
            )
            self.model.fit(X_train, y_train)
        else:
            raise ValueError(f"Unsupported model type: {self.model_type}")
        return self.model

    def evaluate_model(self, model, X_test, y_test):
        y_pred_proba = model.predict_proba(X_test)[:, 1]
        y_pred = (y_pred_proba >= Config.ML_FRAUD_THRESHOLD).astype(int)

        precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average='binary')
        roc_auc = roc_auc_score(y_test, y_pred_proba)
        cm = confusion_matrix(y_test, y_pred)

        return {
            'precision': precision,
            'recall': recall,
            'f1_score': f1,
            'roc_auc': roc_auc,
            'confusion_matrix': cm.tolist() # Convert numpy array to list for JSON serialization
        }

    def save_model(self, model, path=Config.ML_MODEL_PATH):
        # Native LightGBM text format — numpy-version independent, safe across environments
        booster = model.booster_ if hasattr(model, "booster_") else model
        booster.save_model(path)
        print(f"ML model saved to {path}")

    def load_model(self, path=Config.ML_MODEL_PATH):
        self.model = lgb.Booster(model_file=path)
        print(f"ML model loaded from {path}")
        return self.model

class MLModelPredictor:
    def __init__(self, model_path=Config.ML_MODEL_PATH, aws_manager=None):
        self.model = None
        self.aws_manager = aws_manager
        if os.path.exists(model_path):
            self.model = lgb.Booster(model_file=model_path)
        elif aws_manager:
            if aws_manager.download_file_from_s3(model_path, model_path):
                self.model = lgb.Booster(model_file=model_path)

        if self.model is None:
            print("Warning: ML model not found locally or in S3. Please train first.")

    def predict_proba(self, features_df: pd.DataFrame) -> np.ndarray:
        if self.model is None:
            raise RuntimeError("ML model not loaded. Cannot predict.")
        return self.model.predict(features_df)

    def predict(self, features_df: pd.DataFrame, threshold=Config.ML_FRAUD_THRESHOLD) -> np.ndarray:
        probabilities = self.predict_proba(features_df)
        return (probabilities >= threshold).astype(int)

class PolicyManager:
    def __init__(self, aws_manager: AWSManager):
        self.aws_manager = aws_manager
        self.policies_table = Config.DYNAMODB_POLICIES_TABLE
        self.bedrock_region = Config.BEDROCK_REGION
        self.bedrock_model_id = Config.BEDROCK_MODEL_ID

        # Initialize Bedrock client
        try:
            self.bedrock_client = boto3.client("bedrock-runtime", region_name=self.bedrock_region)
            print(f"Initialized Bedrock client with model: {self.bedrock_model_id}")
        except Exception as e:
            print(f"Error initializing Bedrock client: {e}. Policy generation will be simulated.")
            self.bedrock_client = None

    def _send_prompt_to_llm(self, prompt: str) -> str:
        if not self.bedrock_client:
            return json.dumps({"rule_name": "SIMULATED_POLICY", "description": "Bedrock not configured. Simulated policy.", "conditions": [], "action": "flag_for_review", "impact_score": "Medium", "cost_score": "Low"})

        try:
            system_prompt = "You are an AML Policy Expert. Generate JSON policies. Respond ONLY with valid JSON."

            response = self.bedrock_client.invoke_model(
                modelId=self.bedrock_model_id,
                contentType="application/json",
                accept="application/json",
                body=json.dumps({
                    "anthropic_version": "bedrock-2023-06-01",
                    "max_tokens": 1024,
                    "system": system_prompt,
                    "messages": [
                        {"role": "user", "content": prompt}
                    ]
                })
            )

            response_body = json.loads(response["body"].read())
            if "content" in response_body:
                return response_body["content"][0]["text"]
            return response_body.get("text", "")
        except Exception as e:
            print(f"Bedrock API call failed: {e}. Simulating policy generation.")
            return json.dumps({"rule_name": "SIMULATED_POLICY_ERROR", "description": f"Bedrock error: {e}. Simulated.", "conditions": [], "action": "flag_for_review", "impact_score": "Medium", "cost_score": "Low"})

    def generate_new_policy(self, missed_fraud_characteristics: dict, current_policies: list[dict]) -> dict:
        prompt = f"""You are a highly experienced AML Policy Expert and a seasoned financial crime investigator. Your goal is to create precise, actionable, and effective rule-based policies to detect money laundering activities, minimizing false positives while maximizing true positives.

Our AML Defender AI recently failed to detect the following money laundering activity:
{json.dumps(missed_fraud_characteristics, indent=2)}

The current active rule-based policies are:
{json.dumps(current_policies, indent=2)}

Your task is to propose a new, explicit rule (or modify an existing one) in JSON format that would have detected this specific money laundering activity. The rule should be precise, actionable, and avoid excessive false positives. Prioritize rules that have a high impact on detection with a reasonable implementation cost.

Output your response as a JSON object adhering to the following schema:
{{
  "rule_name": "string",
  "description": "string",
  "conditions": [
    {{
      "feature": "string",
      "operator": "string",
      "value": "any"
    }}
  ],
  "action": "string",
  "impact_score": "string",
  "cost_score": "string"
}}

Example of a condition:
{{"feature": "transaction_amount", "operator": ">", "value": 10000}}
{{"feature": "transaction_type", "operator": "==", "value": "transfer"}}
{{"feature": "receiver_country", "operator": "in", "value": ["offshore_tax_haven_list"]}}

Ensure the 'operator' is one of: '==', '!=', '>', '<', '>=', '<=', 'in', 'not in'.
"""
        llm_response = self._send_prompt_to_llm(prompt)
        try:
            policy = json.loads(llm_response)
            policy["policy_id"] = f"POL_{datetime.now().strftime('%Y%m%d%H%M%S')}_{np.random.randint(1000, 9999)}"
            policy["is_active"] = False # Awaiting human review
            policy["created_at"] = datetime.now().isoformat()
            policy["updated_at"] = datetime.now().isoformat()
            return policy
        except json.JSONDecodeError:
            print(f"Failed to parse LLM response as JSON: {llm_response}")
            return {"policy_id": f"POL_ERROR_{datetime.now().strftime('%Y%m%d%H%M%S')}", "rule_name": "LLM_PARSE_ERROR", "description": "LLM response was not valid JSON.", "conditions": [], "action": "flag_for_review", "impact_score": "Low", "cost_score": "Low", "is_active": False, "created_at": datetime.now().isoformat(), "updated_at": datetime.now().isoformat()}

    def get_active_policies(self) -> list[dict]:
        # In a real system, this would query DynamoDB for active policies
        # For demo, we'll simulate by loading from a local file or DynamoDB
        items = self.aws_manager.scan_dynamodb_table(
            self.policies_table,
            filter_expression="is_active = :active",
            expression_attribute_values={":active": True}
        )
        return items

    def add_policy(self, policy_json: dict) -> bool:
        return self.aws_manager.put_dynamodb_item(self.policies_table, policy_json)

    def update_policy_status(self, policy_id: str, is_active: bool) -> bool:
        # Simplified update for demo, in real DynamoDB this would be an UpdateItem operation
        item = self.aws_manager.get_dynamodb_item(self.policies_table, {"policy_id": policy_id})
        if item:
            item["is_active"] = is_active
            item["updated_at"] = datetime.now().isoformat()
            return self.aws_manager.put_dynamodb_item(self.policies_table, item)
        return False

class RuleEngine:
    def __init__(self, policy_manager: PolicyManager):
        self.policy_manager = policy_manager

    def evaluate_transaction(self, transaction_data: dict) -> dict:
        active_policies = self.policy_manager.get_active_policies()
        rule_flags = {}

        for policy in active_policies:
            policy_id = policy.get("policy_id", "unknown_policy")
            rule_name = policy.get("rule_name", "unknown_rule")
            conditions = policy.get("conditions", [])
            
            is_triggered = True
            for condition in conditions:
                feature = condition.get("feature")
                operator = condition.get("operator")
                value = condition.get("value")
                
                if feature not in transaction_data:
                    is_triggered = False
                    break
                
                txn_value = transaction_data[feature]
                
                if operator == "==":
                    if not (txn_value == value):
                        is_triggered = False
                        break
                elif operator == "!=":
                    if not (txn_value != value):
                        is_triggered = False
                        break
                elif operator == ">":
                    if not (txn_value > value):
                        is_triggered = False
                        break
                elif operator == "<":
                    if not (txn_value < value):
                        is_triggered = False
                        break
                elif operator == ">=":
                    if not (txn_value >= value):
                        is_triggered = False
                        break
                elif operator == "<=":
                    if not (txn_value <= value):
                        is_triggered = False
                        break
                elif operator == "in":
                    if not (txn_value in value):
                        is_triggered = False
                        break
                elif operator == "not in":
                    if not (txn_value not in value):
                        is_triggered = False
                        break
                else:
                    print(f"Unknown operator: {operator} in policy {policy_id}")
                    is_triggered = False
                    break
            
            if is_triggered:
                rule_flags[rule_name] = True
            else:
                rule_flags[rule_name] = False
                
        return rule_flags

# --- Main Defender Class (Orchestrates ML and Rules) ---
class AMLDefender:
    def __init__(self, aws_manager: AWSManager, data_processor: DataProcessor):
        self.aws_manager = aws_manager
        self.data_processor = data_processor
        self.ml_trainer = MLModelTrainer()
        self.ml_predictor = MLModelPredictor(aws_manager=aws_manager) # Will load if exists
        self.policy_manager = PolicyManager(aws_manager=aws_manager)
        self.rule_engine = RuleEngine(self.policy_manager)
        self.feature_columns = None # To be set after initial training

    def initial_setup(self, training_data_path="initial_training_data.csv"):
        print("\n--- Initial Defender Setup ---")
        # 1. Load and process initial training data
        df_train = self.data_processor.ingest_data(training_data_path)
        df_train = self.data_processor.calculate_features(df_train)
        X_train, y_train, self.feature_columns = self.data_processor.prepare_training_data(df_train)
        
        # 2. Train ML model
        print("Training initial ML model...")
        self.ml_trainer.train_model(X_train, y_train)
        self.ml_trainer.save_model(self.ml_trainer.model)
        self.ml_predictor.model = self.ml_trainer.model # Update predictor with new model
        
        # 3. Upload model to S3
        self.aws_manager.upload_file_to_s3(Config.ML_MODEL_PATH, Config.ML_MODEL_PATH)
        
        # 4. Add initial policies (if any, from a local JSON file for demo)
        initial_policies_file = "initial_policies.json"
        if os.path.exists(initial_policies_file):
            with open(initial_policies_file, 'r') as f:
                initial_policies = json.load(f)
            for policy in initial_policies:
                policy["policy_id"] = f"POL_{datetime.now().strftime('%Y%m%d%H%M%S')}_{np.random.randint(1000, 9999)}"
                policy["is_active"] = True # Assume initial policies are active
                policy["created_at"] = datetime.now().isoformat()
                policy["updated_at"] = datetime.now().isoformat()
                self.policy_manager.add_policy(policy)
            print(f"Loaded {len(initial_policies)} initial policies.")
        else:
            print("No initial_policies.json found. Starting with no rules.")

    def detect_fraud(self, transaction_df: pd.DataFrame) -> pd.DataFrame:
        if self.feature_columns is None:
            raise RuntimeError("Defender not initialized. Run initial_setup() first.")

        print("\n--- Detecting Fraud ---")
        # 1. Calculate features for incoming transactions
        processed_df = self.data_processor.calculate_features(transaction_df.copy())

        # Get numeric columns for prediction (to match training)
        numeric_cols = processed_df.select_dtypes(include=[np.number]).columns.tolist()
        X_raw = processed_df[numeric_cols].fillna(0)

        # Apply dummy encoding and align with training columns
        X_predict = pd.get_dummies(X_raw, drop_first=True)

        # Reindex to match training features - add missing columns as 0
        missing_cols = [col for col in self.feature_columns if col not in X_predict.columns]
        for col in missing_cols:
            X_predict[col] = 0

        # Drop extra columns and reorder to match training
        X_predict = X_predict[self.feature_columns].copy()

        # 2. Get ML predictions
        ml_scores = self.ml_predictor.predict_proba(X_predict)
        processed_df['ml_score'] = ml_scores
        processed_df['ml_flag'] = (ml_scores >= Config.ML_FRAUD_THRESHOLD).astype(int)

        # 3. Get Rule Engine flags
        rule_flags_list = []
        for _, row in processed_df.iterrows():
            rule_flags_list.append(self.rule_engine.evaluate_transaction(row.to_dict()))
        
        rule_flags_df = pd.DataFrame(rule_flags_list)
        processed_df = pd.concat([processed_df, rule_flags_df], axis=1)
        
        # 4. Aggregate decisions (ML OR any rule)
        processed_df['final_flag'] = ((processed_df['ml_flag'] == 1) | (rule_flags_df.any(axis=1))).astype(int)
        
        return processed_df

    def analyze_and_adapt(self, detected_results_df: pd.DataFrame):
        print("\n--- Analyzing and Adapting ---")
        false_negatives = detected_results_df[
            (detected_results_df['is_aml'] == 1) & (detected_results_df['final_flag'] == 0)
        ]

        if not false_negatives.empty:
            print(f"Detected {len(false_negatives)} False Negatives. Triggering adaptation...")
            missed_fraud_summary = false_negatives.sample(min(5, len(false_negatives))).to_dict(orient='records')

            current_active_policies = self.policy_manager.get_active_policies()

            print("Bedrock generating new policy...")
            new_policy = self.policy_manager.generate_new_policy(missed_fraud_summary, current_active_policies)

            if new_policy:
                print(f"Proposed new policy: {new_policy.get('rule_name')}. Awaiting human review.")
                self.policy_manager.add_policy(new_policy)

            if len(false_negatives) >= Config.FN_RETRAIN_THRESHOLD:
                print(f"False Negative threshold ({Config.FN_RETRAIN_THRESHOLD}) met. Retraining ML model...")
                print("ML model retraining simulated. New model would be deployed.")
        else:
            print("No False Negatives detected. Defender performing well!")

    def deploy_model_to_sagemaker(self, endpoint_name="aml-defender-endpoint", role_arn=None):
        print(f"\n--- Deploying Model to SageMaker ---")
        if role_arn is None:
            role_arn = os.getenv("SAGEMAKER_ROLE_ARN", "arn:aws:iam::123456789012:role/SageMakerRole")

        endpoint = self.aws_manager.deploy_to_sagemaker(
            model_path=Config.ML_MODEL_PATH,
            endpoint_name=endpoint_name,
            role_arn=role_arn
        )

        if endpoint:
            print(f"Successfully deployed to SageMaker endpoint: {endpoint}")
            return endpoint
        else:
            print("SageMaker deployment failed.")
            return None


# --- Helper for initial policies (for demo) ---
def create_initial_policies_file():
    policies = [
        {
            "rule_name": "HighValueTransferToNewAccount",
            "description": "Flags transfers over $10,000 to accounts less than 30 days old.",
            "conditions": [
                {"feature": "amount", "operator": ">", "value": 10000},
                {"feature": "receiver_account_age_days", "operator": "<", "value": 30} # Assuming this feature exists
            ],
            "action": "flag_for_review",
            "impact_score": "High",
            "cost_score": "Medium"
        },
        {
            "rule_name": "MultipleSmallDeposits",
            "description": "Flags accounts receiving more than 10 deposits under $500 in 24 hours.",
            "conditions": [
                {"feature": "receiver_deposit_count_24h_small", "operator": ">", "value": 10}, # Assuming this feature exists
                {"feature": "receiver_deposit_amount_avg_24h", "operator": "<", "value": 500} # Assuming this feature exists
            ],
            "action": "flag_for_review",
            "impact_score": "Medium",
            "cost_score": "Low"
        }
    ]
    with open("initial_policies.json", "w") as f:
        json.dump(policies, f, indent=2)
    print("Created initial_policies.json for demo.")

# --- Helper for dummy training data (for demo) ---
def create_dummy_training_data():
    data = {
        'transaction_id': [f'TXN_{i:05d}' for i in range(1000)],
        'timestamp': pd.to_datetime(['2023-01-01 10:00:00'] * 1000) + pd.to_timedelta(np.arange(1000), unit='min'),
        'sender_account_id': [f'ACC_S_{np.random.randint(1, 100):03d}' for _ in range(1000)],
        'receiver_account_id': [f'ACC_R_{np.random.randint(1, 100):03d}' for _ in range(1000)],
        'amount': np.random.rand(1000) * 1000 + 100,
        'currency': np.random.choice(['USD', 'EUR'], 1000),
        'transaction_type': np.random.choice(['transfer', 'purchase', 'deposit'], 1000),
        'merchant_category': np.random.choice(['retail', 'online', 'utility', 'other'], 1000),
        'is_aml': np.random.choice([0, 1], 1000, p=[0.98, 0.02]) # 2% fraud
    }
    df = pd.DataFrame(data)
    
    # Inject some simple fraud for training
    fraud_indices = df[df['is_aml'] == 1].index
    if not fraud_indices.empty:
        # Example: high amount transfers to new accounts (simplified)
        df.loc[fraud_indices, 'amount'] = np.random.rand(len(fraud_indices)) * 5000 + 10000 # High amount
        # Simulate new receiver accounts for fraud
        df.loc[fraud_indices, 'receiver_account_id'] = [f'ACC_R_NEW_{i:03d}' for i in range(len(fraud_indices))]
        # Add dummy feature for receiver_account_age_days for initial policies
        df['receiver_account_age_days'] = np.random.randint(1, 365, 1000)
        df.loc[fraud_indices, 'receiver_account_age_days'] = np.random.randint(1, 20, len(fraud_indices)) # New accounts

    # Add dummy features for MultipleSmallDeposits policy
    df['receiver_deposit_count_24h_small'] = np.random.randint(1, 5, 1000)
    df['receiver_deposit_amount_avg_24h'] = np.random.rand(1000) * 1000
    df.loc[fraud_indices, 'receiver_deposit_count_24h_small'] = np.random.randint(10, 20, len(fraud_indices))
    df.loc[fraud_indices, 'receiver_deposit_amount_avg_24h'] = np.random.rand(len(fraud_indices)) * 300 + 100

    df.to_csv(Config.ML_TRAINING_DATA_PATH, index=False)
    print(f"Created dummy training data at {Config.ML_TRAINING_DATA_PATH}")

# --- Main execution for demo (run_demo.py will import this) ---
if __name__ == "__main__":
    print("Running defender_core.py as main for testing purposes.")
    create_dummy_training_data()
    create_initial_policies_file()
    
    aws_mgr = AWSManager()
    data_proc = DataProcessor()
    defender = AMLDefender(aws_mgr, data_proc)
    
    defender.initial_setup(training_data_path=Config.ML_TRAINING_DATA_PATH)
    
    # Simulate some new transactions (some with fraud)
    print("\n--- Simulating new transactions for detection ---")
    new_data = {
        'transaction_id': [f'TXN_NEW_{i:05d}' for i in range(10)],
        'timestamp': pd.to_datetime(['2023-01-02 10:00:00'] * 10) + pd.to_timedelta(np.arange(10), unit='min'),
        'sender_account_id': [f'ACC_S_{np.random.randint(1, 100):03d}' for _ in range(10)],
        'receiver_account_id': [f'ACC_R_{np.random.randint(1, 100):03d}' for _ in range(10)],
        'amount': np.random.rand(10) * 1000 + 100,
        'currency': np.random.choice(['USD', 'EUR'], 10),
        'transaction_type': np.random.choice(['transfer', 'purchase', 'deposit'], 10),
        'merchant_category': np.random.choice(['retail', 'online', 'utility', 'other'], 10),
        'is_aml': [0, 0, 0, 1, 0, 0, 1, 0, 0, 0] # Inject 2 fraud cases
    }
    new_df = pd.DataFrame(new_data)
    
    # Add dummy features for new transactions
    new_df['receiver_account_age_days'] = np.random.randint(1, 365, 10)
    new_df['receiver_deposit_count_24h_small'] = np.random.randint(1, 5, 10)
    new_df['receiver_deposit_amount_avg_24h'] = np.random.rand(10) * 1000

    # Make one of the injected fraud cases trigger the initial policy
    new_df.loc[new_df['is_aml'] == 1, 'amount'] = 12000 # High value
    new_df.loc[new_df['is_aml'] == 1, 'receiver_account_age_days'] = 15 # New account

    detected_transactions = defender.detect_fraud(new_df)
    print("\nDetected Transactions:")
    print(detected_transactions[['transaction_id', 'amount', 'is_aml', 'ml_score', 'ml_flag', 'final_flag']])
    
    defender.analyze_and_adapt(detected_transactions)
    
    print("\nDemo complete. Check DynamoDB for policies and S3 for model artifact.")
