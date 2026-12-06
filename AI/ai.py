from contextlib import asynccontextmanager
from datetime import datetime, timedelta
import os
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import ElasticNet
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeRegressor


# ==============================================================================
# 1. PATHS & DOMAIN CONSTANTS
# ==============================================================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TRAIN_DATA_PATH = os.path.join(BASE_DIR, "QueueLess_AI_Train_Set.csv")
TEST_DATA_PATH = os.path.join(BASE_DIR, "QueueLess_AI_Test_Set.csv")
MODEL_PATH = os.path.join(BASE_DIR, "queueless_wait_time_model.pkl")

LAB_FEATURE_COLUMNS = ["lab_LAB_01", "lab_LAB_02", "lab_LAB_03", "lab_LAB_04"]
PEAK_HOURS = [11, 12, 13, 14, 17, 18, 19, 20]

LAB_NAMES = {
    "LAB_01": "Clearview Clinical Lab",
    "LAB_02": "Harbor Medical Lab",
    "LAB_03": "Northstar Diagnostics",
    "LAB_04": "Evergreen Pathology",
}

_cached_model = None


# ==============================================================================
# 2. DATA LOADING & LEAK-FREE FEATURE ENGINEERING
# ==============================================================================
def load_and_clean_datasets():
    if not (os.path.exists(TRAIN_DATA_PATH) and os.path.exists(TEST_DATA_PATH)):
        raise FileNotFoundError(
            "Dataset files not found. Ensure QueueLess_AI_Train_Set.csv and "
            "QueueLess_AI_Test_Set.csv are in the AI/ directory."
        )

    train_df = pd.read_csv(TRAIN_DATA_PATH).dropna()
    train_df = train_df[train_df["wait_time"] >= 0]

    test_df = pd.read_csv(TEST_DATA_PATH).dropna()
    test_df = test_df[test_df["wait_time"] >= 0]

    return train_df, test_df


def build_features(input_df: pd.DataFrame) -> pd.DataFrame:
    df = input_df.copy()

    for col in LAB_FEATURE_COLUMNS:
        if col not in df.columns:
            df[col] = 0

    df["is_peak_hour"] = df["arrival_hour"].isin(PEAK_HOURS).astype(int)
    df["peak_queue_load"] = df["queue_length"] * df["is_peak_hour"]

    ordered_columns = [
        "queue_length",
        "arrival_hour",
        "is_peak_hour",
        "peak_queue_load",
    ] + LAB_FEATURE_COLUMNS

    return df[ordered_columns]


# ==============================================================================
# 3. MODEL TRAINING, TIMESERIES CV TUNING & BENCHMARKING
# ==============================================================================
def train_and_compare_models():
    train_df, test_df = load_and_clean_datasets()

    X_train = build_features(train_df.drop(columns=["wait_time"]))
    y_train = train_df["wait_time"]

    X_test = build_features(test_df.drop(columns=["wait_time"]))
    y_test = test_df["wait_time"]

    tscv = TimeSeriesSplit(n_splits=5)

    models_config = {
        "Elastic Net": (
            ElasticNet(max_iter=10000, random_state=42),
            {
                "regressor__alpha": [0.01, 0.1, 1.0],
                "regressor__l1_ratio": [0.2, 0.5, 0.8],
            },
        ),
        "Decision Tree": (
            DecisionTreeRegressor(random_state=42),
            {
                "regressor__max_depth": [3, 5, 8],
                "regressor__min_samples_leaf": [5, 10],
            },
        ),
        "Random Forest": (
            RandomForestRegressor(random_state=42, n_jobs=-1),
            {
                "regressor__n_estimators": [100],
                "regressor__max_depth": [5, 8],
                "regressor__min_samples_leaf": [2, 5],
            },
        ),
    }

    trained_models = {}
    print("=" * 72)
    print("QueueLess AI - Model Benchmark (5-Fold TimeSeriesSplit CV)")
    print("=" * 72)

    for model_name, (estimator, param_grid) in models_config.items():
        pipeline = Pipeline([
            ("scaler", StandardScaler()),
            ("regressor", estimator),
        ])

        grid_search = GridSearchCV(
            estimator=pipeline,
            param_grid=param_grid,
            cv=tscv,
            scoring="neg_mean_absolute_error",
        )
        grid_search.fit(X_train, y_train)

        best_estimator = grid_search.best_estimator_
        trained_models[model_name] = best_estimator

        test_preds = np.clip(best_estimator.predict(X_test), 0, None)
        cv_mae = -grid_search.best_score_
        test_mae = mean_absolute_error(y_test, test_preds)
        test_rmse = np.sqrt(mean_squared_error(y_test, test_preds))

        print(
            f"{model_name:15s} | TimeSeries CV MAE: {cv_mae:.2f}m | "
            f"Test MAE: {test_mae:.2f}m | Test RMSE: {test_rmse:.2f}m"
        )

    final_elastic_net_model = trained_models["Elastic Net"]
    joblib.dump(final_elastic_net_model, MODEL_PATH)
    print("-" * 72)
    print(f"Saved production ElasticNet model to: {MODEL_PATH}")

    global _cached_model
    _cached_model = final_elastic_net_model
    return final_elastic_net_model


def get_model():
    global _cached_model
    if _cached_model is not None:
        return _cached_model

    if os.path.exists(MODEL_PATH):
        _cached_model = joblib.load(MODEL_PATH)
        return _cached_model

    return train_and_compare_models()


# ==============================================================================
# 4. INFERENCE & EXPLANATION CONTRACT
# ==============================================================================
def predict_wait_time(lab_id: str, queue_length: int, arrival_hour: int) -> dict:
    normalized_lab = lab_id.strip().upper()
    if normalized_lab not in LAB_NAMES:
        raise ValueError(f"Unsupported laboratory ID: {lab_id}")

    if int(queue_length) < 1:
        raise ValueError("queue_length must be at least 1 (includes the arriving patient).")

    if not (0 <= int(arrival_hour) <= 23):
        raise ValueError("arrival_hour must be an integer between 0 and 23.")

    model = get_model()

    raw_input = pd.DataFrame([{
        "queue_length": int(queue_length),
        "arrival_hour": int(arrival_hour),
        "lab_LAB_01": int(normalized_lab == "LAB_01"),
        "lab_LAB_02": int(normalized_lab == "LAB_02"),
        "lab_LAB_03": int(normalized_lab == "LAB_03"),
        "lab_LAB_04": int(normalized_lab == "LAB_04"),
    }])

    features = build_features(raw_input)
    raw_prediction = float(model.predict(features)[0])
    predicted_minutes = round(max(0.0, raw_prediction), 1)

    patients_ahead = max(0, int(queue_length) - 1)
    is_peak = int(arrival_hour) in PEAK_HOURS
    period_label = "peak hours" if is_peak else "regular hours"
    lab_name = LAB_NAMES[normalized_lab]

    estimated_turn = (datetime.now() + timedelta(minutes=predicted_minutes)).strftime("%I:%M %p")
    explanation = (
        f"Estimated wait is ~{round(predicted_minutes)} mins at {lab_name} "
        f"with queue position #{patients_ahead + 1} ({patients_ahead} patient(s) ahead) "
        f"during {period_label}."
    )

    return {
        "lab_id": normalized_lab,
        "lab_name": lab_name,
        "queue_length": int(queue_length),
        "patients_ahead": patients_ahead,
        "arrival_hour": int(arrival_hour),
        "is_peak_hour": is_peak,
        "predicted_wait_minutes": predicted_minutes,
        "estimated_turn_time": estimated_turn,
        "explanation": explanation,
    }


# ==============================================================================
# 5. FASTAPI MICROSERVICE ENDPOINTS
# ==============================================================================
class QueuePredictionRequest(BaseModel):
    lab_id: str
    queue_length: int
    arrival_hour: int


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_model()
    yield


app = FastAPI(
    title="QueueLess AI - Wait Time Prediction Service",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"service": "QueueLess AI Prediction API", "status": "running", "model": "ElasticNet"}


@app.get("/health")
def health_check():
    model_loaded = get_model() is not None
    return {"status": "ok" if model_loaded else "degraded", "model": "ElasticNet"}


@app.post("/predict")
def predict_endpoint(payload: QueuePredictionRequest):
    try:
        return predict_wait_time(
            lab_id=payload.lab_id,
            queue_length=payload.queue_length,
            arrival_hour=payload.arrival_hour,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


if __name__ == "__main__":
    train_and_compare_models()