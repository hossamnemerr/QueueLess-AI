import os
from datetime import datetime, timedelta
from typing import Optional
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import ElasticNet
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeRegressor

# ==============================================================================
# 1. FILE PATHS & CONSTANTS
# ==============================================================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

TRAIN_DATA_PATH = os.path.join(BASE_DIR, "QueueLess_AI_Train_Set.csv")
TEST_DATA_PATH = os.path.join(BASE_DIR, "QueueLess_AI_Test_Set.csv")
PREPROCESSED_DATA_PATH = os.path.join(BASE_DIR, "QueueLess_AI_Preprocessed.csv")
RAW_DATA_PATH = os.path.join(BASE_DIR, "4_5787210892236037278.csv")
SAVED_MODEL_PATH = os.path.join(BASE_DIR, "queueless_wait_time_model.pkl")

LAB_FEATURE_COLUMNS = ["lab_LAB_01", "lab_LAB_02", "lab_LAB_03", "lab_LAB_04"]
LAB_DISPLAY_NAMES = {
    "LAB_01": "Clearview Clinical Lab",
    "LAB_02": "Harbor Medical Lab",
    "LAB_03": "Northstar Diagnostics",
    "LAB_04": "Evergreen Pathology",
}
PEAK_HOURS = [11, 12, 13, 14, 17, 18, 19, 20]

cached_model = None


# ==============================================================================
# 2. LOAD & CLEAN DATASETS
# ==============================================================================
def load_and_clean_datasets():
    if os.path.exists(TRAIN_DATA_PATH) and os.path.exists(TEST_DATA_PATH):
        train_dataset = pd.read_csv(TRAIN_DATA_PATH)
        test_dataset = pd.read_csv(TEST_DATA_PATH)
    elif os.path.exists(PREPROCESSED_DATA_PATH):
        full_dataset = pd.read_csv(PREPROCESSED_DATA_PATH)
        encoded_dataset = pd.get_dummies(full_dataset, columns=["lab_id"], prefix="lab", dtype=int)
        train_dataset, test_dataset = train_test_split(encoded_dataset, test_size=0.2, random_state=42)
    elif os.path.exists(RAW_DATA_PATH):
        raw_dataset = pd.read_csv(RAW_DATA_PATH)
        raw_dataset["arrival_time"] = pd.to_datetime(raw_dataset["arrival_time"], errors="coerce")
        raw_dataset = raw_dataset.dropna(subset=["arrival_time", "wait_time"]).sort_values("arrival_time")
        raw_dataset["arrival_hour"] = raw_dataset["arrival_time"].dt.hour
        selected_dataset = raw_dataset[["lab_id", "queue_length", "arrival_hour", "wait_time"]]
        encoded_dataset = pd.get_dummies(selected_dataset, columns=["lab_id"], prefix="lab", dtype=int)
        split_index = int(len(encoded_dataset) * 0.8)
        train_dataset = encoded_dataset.iloc[:split_index].copy()
        test_dataset = encoded_dataset.iloc[split_index:].copy()
    else:
        raise FileNotFoundError("Dataset CSV files were not found in the AI folder.")

    train_dataset = train_dataset.dropna()
    train_dataset = train_dataset[train_dataset["wait_time"] >= 0]

    test_dataset = test_dataset.dropna()
    test_dataset = test_dataset[test_dataset["wait_time"] >= 0]

    return train_dataset, test_dataset


# ==============================================================================
# 3. FEATURE ENGINEERING (NO DATA LEAKAGE)
# ==============================================================================
def build_features(input_dataframe: pd.DataFrame) -> pd.DataFrame:
    features_df = input_dataframe.copy()

    for lab_column in LAB_FEATURE_COLUMNS:
        if lab_column not in features_df.columns:
            features_df[lab_column] = 0

    features_df["is_peak_hour"] = features_df["arrival_hour"].isin(PEAK_HOURS).astype(int)
    features_df["peak_queue_load"] = features_df["queue_length"] * features_df["is_peak_hour"]

    ordered_columns = ["queue_length", "arrival_hour", "is_peak_hour", "peak_queue_load"] + LAB_FEATURE_COLUMNS
    return features_df[ordered_columns]


# ==============================================================================
# 4. TRAIN & COMPARE THE 3 ALGORITHMS (ELASTIC NET = BASELINE & FINAL MODEL)
# ==============================================================================
def train_and_compare_models():
    train_dataset, test_dataset = load_and_clean_datasets()

    train_features = build_features(train_dataset.drop(columns=["wait_time"]))
    train_target = train_dataset["wait_time"]

    test_features = build_features(test_dataset.drop(columns=["wait_time"]))
    test_target = test_dataset["wait_time"]

    algorithms_to_compare = {
        "Elastic Net (Baseline & Final)": (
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

    final_elastic_net_model = None

    print(f"\nLoaded Train Set: {len(train_dataset)} rows | Test Set: {len(test_dataset)} rows")
    print("--- 3-Algorithm Comparison ---")

    for algorithm_name, (estimator, hyperparameter_grid) in algorithms_to_compare.items():
        training_pipeline = Pipeline([
            ("scaler", StandardScaler()),
            ("regressor", estimator),
        ])

        grid_search = GridSearchCV(
            estimator=training_pipeline,
            param_grid=hyperparameter_grid,
            cv=5,
            scoring="neg_mean_absolute_error",
        )
        grid_search.fit(train_features, train_target)

        test_predictions = np.clip(grid_search.predict(test_features), 0, None)
        cv_mae = -grid_search.best_score_
        test_mae = mean_absolute_error(test_target, test_predictions)
        test_rmse = np.sqrt(mean_squared_error(test_target, test_predictions))
        test_r2 = r2_score(test_target, test_predictions)

        print(
            f"{algorithm_name:32s} | CV MAE: {cv_mae:.2f}m | "
            f"Test MAE: {test_mae:.2f}m | RMSE: {test_rmse:.2f}m | R2: {test_r2:.4f}"
        )

        if algorithm_name == "Elastic Net (Baseline & Final)":
            final_elastic_net_model = grid_search.best_estimator_

    joblib.dump(final_elastic_net_model, SAVED_MODEL_PATH)
    print(f"\nSaved final model -> {SAVED_MODEL_PATH}")


# ==============================================================================
# 5. REAL-TIME PREDICTION + INPUT VALIDATION + UI EXPLANATION
# ==============================================================================
def predict_wait_time(
    lab_id: str,
    queue_length: int,
    arrival_hour: Optional[int] = None,
    current_time: Optional[datetime] = None,
) -> dict:
    normalized_lab_id = lab_id.strip().upper()
    if normalized_lab_id not in LAB_DISPLAY_NAMES:
        raise ValueError(f"lab_id must be one of {list(LAB_DISPLAY_NAMES.keys())}")
    if queue_length < 1:
        raise ValueError("queue_length must be at least 1 (includes the arriving patient).")

    reference_time = current_time or datetime.now()
    hour_of_day = reference_time.hour if arrival_hour is None else int(arrival_hour)
    if hour_of_day < 0 or hour_of_day > 23:
        raise ValueError("arrival_hour must be between 0 and 23.")

    global cached_model
    if cached_model is None:
        if not os.path.exists(SAVED_MODEL_PATH):
            train_and_compare_models()
        cached_model = joblib.load(SAVED_MODEL_PATH)

    patient_record = pd.DataFrame([{
        "queue_length": int(queue_length),
        "arrival_hour": hour_of_day,
        "lab_LAB_01": int(normalized_lab_id == "LAB_01"),
        "lab_LAB_02": int(normalized_lab_id == "LAB_02"),
        "lab_LAB_03": int(normalized_lab_id == "LAB_03"),
        "lab_LAB_04": int(normalized_lab_id == "LAB_04"),
    }])

    engineered_record = build_features(patient_record)
    raw_prediction = float(cached_model.predict(engineered_record)[0])
    predicted_wait_minutes = round(max(0.0, raw_prediction), 1)

    patients_ahead = max(0, int(queue_length) - 1)
    estimated_turn_time = (reference_time + timedelta(minutes=predicted_wait_minutes)).strftime("%I:%M %p")
    period_label = "peak hours" if hour_of_day in PEAK_HOURS else "regular hours"

    return {
        "lab_id": normalized_lab_id,
        "lab_name": LAB_DISPLAY_NAMES[normalized_lab_id],
        "queue_length": int(queue_length),
        "patients_ahead": patients_ahead,
        "predicted_wait_minutes": predicted_wait_minutes,
        "estimated_turn_time": estimated_turn_time,
        "explanation": (
            f"Estimated wait is ~{round(predicted_wait_minutes)} mins at {LAB_DISPLAY_NAMES[normalized_lab_id]} "
            f"with queue position #{queue_length} ({patients_ahead} patient(s) ahead) during {period_label}."
        ),
    }


# ==============================================================================
# 6. FASTAPI SERVER FOR FRONTEND CONNECTION
# ==============================================================================
app = FastAPI(title="QueueLess AI API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class QueuePredictionRequest(BaseModel):
    lab_id: str = "LAB_03"
    queue_length: int
    arrival_hour: Optional[int] = None


@app.get("/")
def health_check():
    return {"status": "QueueLess AI API is running", "labs": LAB_DISPLAY_NAMES}


@app.post("/predict")
def predict_endpoint(request: QueuePredictionRequest):
    try:
        return predict_wait_time(
            lab_id=request.lab_id,
            queue_length=request.queue_length,
            arrival_hour=request.arrival_hour,
        )
    except ValueError as validation_error:
        raise HTTPException(status_code=400, detail=str(validation_error))


if __name__ == "__main__":
    train_and_compare_models()

    print("\nSample Prediction:")
    print(predict_wait_time(lab_id="LAB_03", queue_length=4, arrival_hour=13))

    try:
        predict_wait_time(lab_id="LAB_01", queue_length=0, arrival_hour=10)
    except ValueError as validation_error:
        print("Validation Check Passed:", validation_error)
