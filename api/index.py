import os
import warnings
from datetime import datetime, timedelta
from typing import Optional

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# The pipeline was fitted on a pandas DataFrame; predicting from a NumPy array is
# equivalent and keeps this serverless function small (no pandas dependency).
warnings.filterwarnings("ignore", message="X does not have valid feature names")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "queueless_wait_time_model.pkl")

LAB_DISPLAY_NAMES = {
    "LAB_01": "Clearview Clinical Lab",
    "LAB_02": "Harbor Medical Lab",
    "LAB_03": "Northstar Diagnostics",
    "LAB_04": "Evergreen Pathology",
}
PEAK_HOURS = [11, 12, 13, 14, 17, 18, 19, 20]
LAB_FEATURE_COLUMNS = ["lab_LAB_01", "lab_LAB_02", "lab_LAB_03", "lab_LAB_04"]

model = joblib.load(MODEL_PATH)

app = FastAPI(title="QueueLess AI API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class QueuePredictionRequest(BaseModel):
    lab_id: str
    queue_length: int
    arrival_hour: Optional[int] = None


def _build_feature_row(lab_id: str, queue_length: int, arrival_hour: int) -> list[float]:
    is_peak_hour = int(arrival_hour in PEAK_HOURS)
    return [
        float(queue_length),
        float(arrival_hour),
        float(is_peak_hour),
        float(queue_length * is_peak_hour),
        float(lab_id == "LAB_01"),
        float(lab_id == "LAB_02"),
        float(lab_id == "LAB_03"),
        float(lab_id == "LAB_04"),
    ]


def _predict(lab_id: str, queue_length: int, arrival_hour: Optional[int]) -> dict:
    normalized_lab_id = lab_id.strip().upper()
    if normalized_lab_id not in LAB_DISPLAY_NAMES:
        raise ValueError(f"lab_id must be one of {list(LAB_DISPLAY_NAMES.keys())}")
    if queue_length < 1:
        raise ValueError("queue_length must be at least 1 (includes the arriving patient).")

    reference_time = datetime.now()
    hour_of_day = reference_time.hour if arrival_hour is None else int(arrival_hour)
    if hour_of_day < 0 or hour_of_day > 23:
        raise ValueError("arrival_hour must be between 0 and 23.")

    feature_row = _build_feature_row(normalized_lab_id, int(queue_length), hour_of_day)
    raw_prediction = float(model.predict(np.array([feature_row], dtype=float))[0])
    predicted_wait_minutes = round(max(0.0, raw_prediction), 1)

    patients_ahead = max(0, int(queue_length) - 1)
    estimated_turn_time = (reference_time + timedelta(minutes=predicted_wait_minutes)).strftime(
        "%I:%M %p"
    )
    period_label = "peak hours" if hour_of_day in PEAK_HOURS else "regular hours"

    return {
        "lab_id": normalized_lab_id,
        "lab_name": LAB_DISPLAY_NAMES[normalized_lab_id],
        "queue_length": int(queue_length),
        "patients_ahead": patients_ahead,
        "predicted_wait_minutes": predicted_wait_minutes,
        "estimated_turn_time": estimated_turn_time,
        "explanation": (
            f"Estimated wait is ~{round(predicted_wait_minutes)} mins at "
            f"{LAB_DISPLAY_NAMES[normalized_lab_id]} "
            f"with queue position #{queue_length} ({patients_ahead} patient(s) ahead) during "
            f"{period_label}."
        ),
    }


@app.get("/")
@app.get("/api")
@app.get("/api/")
def health_check():
    return {"status": "QueueLess AI API is running", "labs": LAB_DISPLAY_NAMES}


@app.post("/predict")
@app.post("/api/predict")
def predict_endpoint(request: QueuePredictionRequest):
    try:
        return _predict(
            lab_id=request.lab_id,
            queue_length=request.queue_length,
            arrival_hour=request.arrival_hour,
        )
    except ValueError as validation_error:
        raise HTTPException(status_code=400, detail=str(validation_error)) from validation_error
