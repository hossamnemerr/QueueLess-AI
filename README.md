# QueueLess AI — Angular Frontend

Virtual laboratory queue UI built with **Angular 20** (standalone components, signals, lazy-loaded routes) and connected to a FastAPI machine-learning endpoint for waiting-time predictions.

## Quick start

```bash
npm install
npm start
```

Then open <http://localhost:4200>.

## ML API (FastAPI)

The Angular app calls `POST http://127.0.0.1:8000/predict`. The trained ElasticNet model and datasets live in the `AI/` folder.

### First-time setup

```powershell
cd AI
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

### Run the server

```powershell
cd AI
.\.venv\Scripts\python.exe -m uvicorn ai:app --reload --port 8000
```

Or simply:

```powershell
cd AI
.\run.ps1
```

Open <http://127.0.0.1:8000/docs> for the interactive API docs.

### Train the model

```powershell
cd AI
.\.venv\Scripts\python.exe ai.py
```

This compares ElasticNet, Decision Tree and Random Forest with `GridSearchCV` (5-fold), prints CV MAE, test MAE, RMSE and R² for each, and saves the final ElasticNet pipeline to `queueless_wait_time_model.pkl`. The script trains and exits; it does not start the server. The API loads the saved file on its first prediction, so restart the API after retraining if it is already running.

### Model

- **Final model:** `StandardScaler + ElasticNet(alpha=0.01, l1_ratio=0.8)`.
- **Features:** queue length, arrival hour, peak-hour flag, peak × queue interaction, and one-hot laboratory id.
- **Dataset:** queue lengths 1–7, so longer queues (e.g. Evergreen with 8 waiting → queue length 9) are extrapolations.
- `visit_type` is stored on the ticket but is **not** a model feature; the form no longer refetches the estimate when it changes, and queue order remains first-come, first-served.

| Algorithm | CV MAE | Test MAE | RMSE | R² |
| --- | --- | --- | --- | --- |
| **ElasticNet (final)** | 3.77 | 3.65 | 4.72 | 0.6797 |
| Decision Tree | 3.71 | 3.61 | 4.74 | 0.6762 |
| Random Forest | 3.72 | 3.61 | 4.73 | 0.6778 |

ElasticNet is kept as the final model because it is interpretable and stable; the tree models are included in the comparison for the report.

### Request body (sent by the frontend)

```json
{
  "lab_id": "LAB_03",
  "queue_length": 7,
  "arrival_hour": 13
}
```

- `lab_id`: `LAB_01` (Clearview), `LAB_02` (Harbor), `LAB_03` (Northstar), `LAB_04` (Evergreen).
- `queue_length`: waiting patients **including** the arriving patient (`waitingCount + 1`).
- `arrival_hour`: the browser's current hour (the model uses it for peak-hour effects).

The frontend sends exactly these three fields. `visit_type` is saved on the ticket but is not sent to the model.

The API exposes `GET /` (status) and `POST /predict`.

### Response

```json
{
  "lab_id": "LAB_03",
  "lab_name": "Northstar Diagnostics",
  "queue_length": 7,
  "patients_ahead": 6,
  "predicted_wait_minutes": 81.3,
  "estimated_turn_time": "09:06 PM",
  "explanation": "Estimated wait is ~81 mins at Northstar Diagnostics ..."
}
```

If the API is offline, the UI stays usable: lab cards and the details page fall back to a local estimate, an error banner explains that the ML server is offline, and joining a queue fails safely (no fake ticket is created).

## Pages

| Route | Page |
| --- | --- |
| `/` | Home (hero, pillars, how it works, all laboratories) |
| `/laboratories` | Search, area filter and sorting |
| `/laboratories/:id` | Laboratory details + join queue form (guarded by `canDeactivate`) |
| `/joined` | Queue ticket confirmation |
| `/tracker` | Live queue tracking (updates every 15 s) |

## Project structure

```text
AI/
├── ai.py                          # FastAPI server + 3-model comparison (ElasticNet final)
├── requirements.txt
├── run.ps1                        # one-command setup + start
├── QueueLess_AI_Train_Set.csv
├── QueueLess_AI_Test_Set.csv
├── QueueLess_AI_Preprocessed.csv
├── 4_5787210892236037278.csv      # raw dataset
└── queueless_wait_time_model.pkl  # saved trained pipeline

src/
├── styles.css                       # Figma design tokens (navy, positive, mint, page bg)
└── app/
    ├── app.config.ts                # Router, HttpClient + interceptor, API base URL
    ├── app.routes.ts                # Routes + lazy loading + unsaved-changes guard
    ├── app.component.ts             # Navbar / error banner / router outlet / footer
    ├── core/
    │   ├── models/queue.model.ts
    │   ├── tokens/api.token.ts
    │   ├── interceptors/error.interceptor.ts
    │   ├── guards/unsaved.guard.ts
    │   └── services/queue.service.ts
    ├── shared/
    │   ├── components/              # button, lab card, navbar + footer
    │   ├── directives/              # queue slot highlight
    │   └── pipes/                   # waitRange (e.g. "35–45 min")
    └── features/
        ├── home/
        ├── laboratories/
        ├── lab-details/
        ├── queue-joined/
        └── track-queue/
```

## Build

```bash
npm run build
```

Output goes to `dist/queueless-ui/browser`.

## Notes

- The active queue ticket is stored in `localStorage` (`queueless_active_ticket`) so it survives a page refresh.
- Lab cards and the "Shortest wait" sort use the model's estimate once the API responds; the local formula is only an offline fallback.
- The app pings `GET /` on load to show the live ML status.
- The tracker advances the queue locally every 15 seconds to simulate patients being served and recalculates the expected turn time.
- The queue line shows generic "Waiting" slots instead of invented ticket numbers.
- `visit_type` is saved on the ticket only; it does not affect the model or the FCFS order.
- This is a demonstration concept, not a medical service.
