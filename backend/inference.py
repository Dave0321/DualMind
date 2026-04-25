import json
import os
import hashlib
from typing import Any

import lightgbm as lgb
import pandas as pd
import numpy as np

model = None

TRANSACTION_TYPE_MAP = {
    "WIRE": "transfer",
    "ACH": "transfer",
    "CHECK": "transfer",
    "TRADE_FINANCE": "transfer",
    "CRYPTO": "online",
    "CASH_DEPOSIT": "deposit",
    "CASH_WITHDRAWAL": "purchase",
}

MERCHANT_CATEGORY_MAP = {
    "CRYPTO": "online",
    "TRADE_FINANCE": "other",
    "WIRE": "other",
    "ACH": "other",
    "CHECK": "other",
    "CASH_DEPOSIT": "other",
    "CASH_WITHDRAWAL": "other",
}


def _stable_account_age_days(account_id: str) -> int:
    if not account_id:
        return 90

    digest = hashlib.sha256(account_id.encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % 365 + 1


def _metadata_value(metadata: dict[str, Any], *keys: str, default: Any = None) -> Any:
    for key in keys:
        if key in metadata and metadata[key] is not None:
            return metadata[key]
    return default


def _normalize_transaction(raw_tx: dict[str, Any]) -> dict[str, Any]:
    metadata = raw_tx.get("metadata") or {}
    tx_type = str(raw_tx.get("type") or "WIRE").upper()

    receiver_age = _metadata_value(
        metadata,
        "receiverAccountAgeDays",
        "receiver_account_age_days",
        "accountAgeDays",
        default=_stable_account_age_days(str(raw_tx.get("toAccount") or "")),
    )

    merchant_category = _metadata_value(
        metadata,
        "merchant_category",
        "merchantCategory",
        default=MERCHANT_CATEGORY_MAP.get(tx_type, "other"),
    )

    transaction_type = TRANSACTION_TYPE_MAP.get(tx_type, "transfer")

    return {
        "transaction_id": raw_tx.get("id") or raw_tx.get("transaction_id") or "",
        "timestamp": raw_tx.get("timestamp"),
        "sender_account_id": raw_tx.get("fromAccount") or raw_tx.get("sender_account_id") or "",
        "receiver_account_id": raw_tx.get("toAccount") or raw_tx.get("receiver_account_id") or "",
        "amount": pd.to_numeric(raw_tx.get("amount", 0), errors="coerce"),
        "currency": raw_tx.get("currency") or "USD",
        "transaction_type": transaction_type,
        "merchant_category": merchant_category,
        "receiver_account_age_days": pd.to_numeric(receiver_age, errors="coerce"),
    }


def _add_window_features(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df

    receiver_small_count: list[int] = []
    receiver_small_avg: list[float] = []

    for _, row in df.iterrows():
        receiver_mask = df["receiver_account_id"] == row["receiver_account_id"]
        window_start = row["timestamp"] - pd.Timedelta(hours=24)
        recent_mask = (df["timestamp"] >= window_start) & (df["timestamp"] <= row["timestamp"])
        small_mask = df["amount"] < 500
        scoped = df.loc[receiver_mask & recent_mask & small_mask, "amount"]

        receiver_small_count.append(int(scoped.count()))
        receiver_small_avg.append(float(scoped.mean()) if not scoped.empty else 0.0)

    df["receiver_deposit_count_24h_small"] = receiver_small_count
    df["receiver_deposit_amount_avg_24h"] = receiver_small_avg
    return df


def _build_feature_frame(transactions: list[dict[str, Any]], loaded_model: Any) -> tuple[pd.DataFrame, list[str]]:
    normalized_rows = [_normalize_transaction(tx) for tx in transactions]
    if not normalized_rows:
        return pd.DataFrame(), []

    df = pd.DataFrame(normalized_rows)
    df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce")
    df["timestamp"] = df["timestamp"].fillna(pd.Timestamp.utcnow())
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce").fillna(0)
    df["receiver_account_age_days"] = (
        pd.to_numeric(df["receiver_account_age_days"], errors="coerce")
        .fillna(90)
        .clip(lower=1)
    )

    df = df.sort_values("timestamp").reset_index(drop=True)
    df = _add_window_features(df)

    df["sender_txn_count"] = df.groupby("sender_account_id").cumcount() + 1
    df["receiver_txn_count"] = df.groupby("receiver_account_id").cumcount() + 1
    df["sender_amount_total"] = df.groupby("sender_account_id")["amount"].cumsum()
    df["receiver_amount_total"] = df.groupby("receiver_account_id")["amount"].cumsum()
    df["sender_avg_amount"] = df.groupby("sender_account_id")["amount"].transform("mean")
    df["receiver_avg_amount"] = df.groupby("receiver_account_id")["amount"].transform("mean")

    base = df[
        [
            "amount",
            "receiver_account_age_days",
            "receiver_deposit_count_24h_small",
            "receiver_deposit_amount_avg_24h",
            "sender_txn_count",
            "receiver_txn_count",
            "sender_amount_total",
            "receiver_amount_total",
            "sender_avg_amount",
            "receiver_avg_amount",
            "sender_account_id",
            "receiver_account_id",
            "currency",
            "transaction_type",
            "merchant_category",
        ]
    ].copy()

    encoded = pd.get_dummies(
        base,
        columns=[
            "sender_account_id",
            "receiver_account_id",
            "currency",
            "transaction_type",
            "merchant_category",
        ],
        drop_first=True,
    )

    # native Booster uses feature_name() method; sklearn wrapper uses feature_name_ attribute
    if hasattr(loaded_model, "feature_name"):
        feature_names = list(loaded_model.feature_name())
    else:
        feature_names = list(getattr(loaded_model, "feature_name_", []) or [])
    if not feature_names:
        return encoded.fillna(0), df["transaction_id"].tolist()

    encoded = encoded.reindex(columns=feature_names, fill_value=0).fillna(0)
    return encoded, df["transaction_id"].tolist()


def model_fn(model_dir):
    """Load model for SageMaker inference."""
    global model
    # Native LightGBM text format — numpy-version independent
    model_path = os.path.join(model_dir, "defender_ml_model.lgb")
    if os.path.exists(model_path):
        model = lgb.Booster(model_file=model_path)
    return model


def input_fn(request_body, request_content_type):
    """Parse input for SageMaker."""
    if request_content_type == "application/json":
        return json.loads(request_body)
    raise ValueError(f"Unsupported content type: {request_content_type}")


def predict_fn(data, loaded_model):
    """Predict fraud on transactions."""
    if loaded_model is None:
        raise RuntimeError("Model not loaded")

    transactions = data.get("transactions", [])
    if not transactions:
        return {"verdict": "BYPASSED", "confidence": 0.0, "flaggedTransactions": []}

    try:
        feature_frame, transaction_ids = _build_feature_frame(transactions, loaded_model)
        if feature_frame.empty:
            return {"verdict": "BYPASSED", "confidence": 0.0, "flaggedTransactions": []}

        # native Booster.predict returns probabilities directly for binary classification
        if hasattr(loaded_model, "predict_proba"):
            y_pred_proba = loaded_model.predict_proba(feature_frame)[:, 1]
        else:
            y_pred_proba = loaded_model.predict(feature_frame)
        threshold = 0.7
        y_pred = (y_pred_proba >= threshold).astype(int)
    except Exception as error:
        print(f"Prediction error: {error}")
        return {"verdict": "BYPASSED", "confidence": 0.5, "flaggedTransactions": []}

    flagged_indices = [int(index) for index in np.where(y_pred == 1)[0]]
    flagged_txns = [
        transaction_ids[index] or f"TXN_{index}"
        for index in flagged_indices
    ]

    verdict = "FLAGGED" if flagged_txns else "BYPASSED"
    avg_confidence = float(np.mean(y_pred_proba)) if len(y_pred_proba) > 0 else 0.0

    return {
        "verdict": verdict,
        "confidence": avg_confidence,
        "flaggedTransactions": flagged_txns,
    }


def output_fn(prediction, accept):
    """Format output for SageMaker."""
    if accept == "application/json":
        return json.dumps(prediction), accept
    raise ValueError(f"Unsupported accept type: {accept}")
