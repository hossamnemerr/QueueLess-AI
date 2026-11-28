import os
from datetime import datetime
from typing import Optional
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.linear_model import ElasticNet, Lasso, LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

TRAIN_FILE = os.path.join(BASE_DIR, "QueueLess_AI_Train_Set.csv")
TEST_FILE = os.path.join(BASE_DIR, "QueueLess_AI_Test_Set.csv")
PREPROCESSED_FILE = os.path.join(BASE_DIR, "QueueLess_AI_Preprocessed.csv")
RAW_FILE = os.path.join(BASE_DIR, "4_5787210892236037278.csv")
MODEL_FILE = os.path.join(BASE_DIR, "queueless_wait_time_model.pkl")

LAB_COLUMNS = ["lab_LAB_01", "lab_LAB_02", "lab_LAB_03", "lab_LAB_04"]
LAB_NAMES = {
    "LAB_01": "Clearview Clinical Lab",
    "LAB_02": "Harbor Medical Lab",
    "LAB_03": "Northstar Diagnostics",
    "LAB_04": "Evergreen Pathology",
}
_model = None


# 1. Load & Verify Datasets
def load_datasets():
    if os.path.exists(TRAIN_FILE) and os.path.exists(TEST_FILE):
        train_df = pd.read_csv(TRAIN_FILE)
        test_df = pd.read_csv(TEST_FILE)
    elif os.path.exists(PREPROCESSED_FILE):
        df = pd.read_csv(PREPROCESSED_FILE)
        df = pd.get_dummies(df, columns=["lab_id"], prefix="lab", dtype=int)
        train_df, test_df = train_test_split(df, test_size=0.2, random_state=42)
    elif os.path.exists(RAW_FILE):
        df = pd.read_csv(RAW_FILE)
        df["arrival_hour"] = pd.to_datetime(df["arrival_time"]).dt.hour
        df = df[["lab_id", "queue_length", "arrival_hour", "wait_time"]]
        df = pd.get_dummies(df, columns=["lab_id"], prefix="lab", dtype=int)
        train_df, test_df = train_test_split(df, test_size=0.2, random_state=42)
    else:
        raise FileNotFoundError("Dataset CSV files not found in the AI folder.")

    train_df = train_df.dropna()
    train_df = train_df[train_df["wait_time"] >= 0]
    test_df = test_df.dropna()
    test_df = test_df[test_df["wait_time"] >= 0]
    return train_df, test_df


# 2. Feature Engineering (Leakage-Free Domain Features)
def add_features(df):
    data = df.copy()
    for col in LAB_COLUMNS:
        if col not in data.columns:
            data[col] = 0

    data["is_peak_hour"] = data["arrival_hour"].isin([11, 12, 13, 14, 17, 18, 19, 20]).astype(int)
    data["peak_queue_load"] = data["queue_length"] * data["is_peak_hour"]

    feature_order = ["queue_length", "arrival_hour", "is_peak_hour", "peak_queue_load"] + LAB_COLUMNS
    return data[feature_order]


# 3. Train & Compare Models (StandardScaler inside Pipeline -> Zero Data Leakage)
def train_model():
    train_df, test_df = load_datasets()

    X_train = add_features(train_df.drop(columns=["wait_time"]))
    y_train = train_df["wait_time"]
    X_test = add_features(test_df.drop(columns=["wait_time"]))
    y_test = test_df["wait_time"]

    models = {
        "Linear (Baseline)": (LinearRegression(), {}),
        "Ridge (L2)": (Ridge(), {"model__alpha": [0.01, 0.1, 1.0, 10.0, 50.0]}),
        "Lasso (L1)": (Lasso(max_iter=10000), {"model__alpha": [0.001, 0.01, 0.1, 1.0]}),
        "ElasticNet (L1+L2)": (ElasticNet(max_iter=10000), {
            "model__alpha": [0.001, 0.01, 0.1, 1.0],
            "model__l1_ratio": [0.2, 0.5, 0.9]
        })
    }

    best_elastic = None
    print(f"\nLoaded Train Set: {len(train_df)} rows | Test Set: {len(test_df)} rows")
    print("--- Model Comparison ---")
    for name, (algo, params) in models.items():
        pipe = Pipeline([("scaler", StandardScaler()), ("model", algo)])
        grid = GridSearchCV(pipe, params, cv=5, scoring="neg_mean_absolute_error")
        grid.fit(X_train, y_train)

        preds = np.clip(grid.predict(X_test), 0, None)
        mae = mean_absolute_error(y_test, preds)
        rmse = np.sqrt(mean_squared_error(y_test, preds))
        r2 = r2_score(y_test, preds)
        print(f"{name:20s} | CV MAE: {-grid.best_score_:.2f}m | Test MAE: {mae:.2f}m | RMSE: {rmse:.2f}m | R2: {r2:.4f}")

        if name == "ElasticNet (L1+L2)":
            best_elastic = grid.best_estimator_

    joblib.dump(best_elastic, MODEL_FILE)
    print(f"\nSaved best model -> {MODEL_FILE}")


# 4. Real-Time Prediction + Input Validation + UI Explanation
def predict_wait_time(lab_id: str, queue_length: int, arrival_hour: Optional[int] = None, now: Optional[datetime] = None):
    lab_code = lab_id.strip().upper()
    if lab_code not in LAB_NAMES:
        raise ValueError(f"lab_id must be one of {list(LAB_NAMES.keys())}")
    if queue_length < 1:
        raise ValueError("queue_length must be at least 1 (includes the arriving patient).")

    now = now or datetime.now()
    hour = now.hour if arrival_hour is None else int(arrival_hour)
    if hour < 0 or hour > 23:
        raise ValueError("arrival_hour must be between 0 and 23.")

    global _model
    if _model is None:
        if not os.path.exists(MODEL_FILE):
            train_model()
        _model = joblib.load(MODEL_FILE)

    row = pd.DataFrame([{
        "queue_length": int(queue_length),
        "arrival_hour": hour,
        "lab_LAB_01": int(lab_code == "LAB_01"),
        "lab_LAB_02": int(lab_code == "LAB_02"),
        "lab_LAB_03": int(lab_code == "LAB_03"),
        "lab_LAB_04": int(lab_code == "LAB_04"),
    }])

    wait_min = round(max(0.0, float(_model.predict(add_features(row))[0])), 1)
    patients_ahead = max(0, int(queue_length) - 1)
    turn_time = (now + pd.Timedelta(minutes=wait_min)).strftime("%I:%M %p")
    is_peak = hour in [11, 12, 13, 14, 17, 18, 19, 20]
    peak_text = "peak hours" if is_peak else "regular hours"

    return {
        "lab_id": lab_code,
        "lab_name": LAB_NAMES[lab_code],
        "queue_length": int(queue_length),
        "patients_ahead": patients_ahead,
        "predicted_wait_minutes": wait_min,
        "estimated_turn_time": turn_time,
        "explanation": (
            f"Estimated wait is ~{round(wait_min)} mins at {LAB_NAMES[lab_code]} "
            f"with queue position #{queue_length} ({patients_ahead} patient(s) ahead) during {peak_text}."
        )
    }


# 5. FastAPI Server for Frontend Integration
app = FastAPI(title="QueueLess AI API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class QueueRequest(BaseModel):
    lab_id: str = "LAB_03"
    queue_length: int
    arrival_hour: Optional[int] = None


@app.get("/")
def home():
    return {"status": "QueueLess AI API is running", "labs": LAB_NAMES}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": _model is not None,
        "model_file": os.path.basename(MODEL_FILE),
    }


@app.post("/predict")
def predict_endpoint(req: QueueRequest):
    try:
        return predict_wait_time(req.lab_id, req.queue_length, req.arrival_hour)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


if __name__ == "__main__":
    train_model()

    print("\nSample Prediction:")
    print(predict_wait_time("LAB_03", queue_length=4, arrival_hour=13))

    try:
        predict_wait_time("LAB_01", queue_length=0, arrival_hour=10)
    except ValueError as e:
        print("Validation Check Passed:", e)
