# QueueLess AI

Virtual laboratory queue UI built with **Angular 20** (standalone components, signals, lazy-loaded routes) and connected to a FastAPI machine-learning endpoint for waiting-time predictions.

## Quick start

```bash
npm install
npm start
```

Then open <http://localhost:4200>.

## ML API (FastAPI)

The Angular app calls `POST http://127.0.0.1:8000/predict` during local development. The trained ElasticNet model and datasets live in the `AI/` folder. For the Firebase deployment, point the app at a public HTTPS API URL instead of `127.0.0.1` (see the deployment sections below).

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

### Deploy the API on Vercel (no credit card, no Docker)

The repository includes a serverless FastAPI function in `api/index.py` and a `vercel.json` that routes all requests to it. It loads the committed model directly and does not need Docker.

1. Create a free Vercel account at <https://vercel.com/signup> and connect GitHub.
2. Choose **Add New → Project**, then import `hossamnemerr/QueueLess-AI`.
3. Set **Framework Preset** to **Other** and keep the root directory as the repository root.
4. Deploy. Vercel reads `vercel.json` and `requirements.txt`; the function is available at `https://<project>.vercel.app/api`.
5. Test:
   - `GET https://<project>.vercel.app/api/`
   - `POST https://<project>.vercel.app/api/predict` with `{ "lab_id": "LAB_03", "queue_length": 7, "arrival_hour": 13 }`
6. Put the API base URL in `src/environments/environment.prod.ts`:
   ```ts
   apiBaseUrl: 'https://<project>.vercel.app/api',
   ```
7. Rebuild and redeploy Firebase:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```

Vercel's free Hobby plan does not require a credit card. The function is intentionally lightweight (no pandas); `requirements.txt` pins scikit-learn, NumPy, SciPy and joblib to the versions used to train the model. If the function exceeds Vercel's size limit, use the Hugging Face Spaces option below.

### Deploy the API on Hugging Face Spaces (no credit card)

Hugging Face Spaces can host the FastAPI service for free with Docker and does not require a credit card.

1. Create a free account at <https://huggingface.co/join>.
2. Create a new **Docker** Space at <https://huggingface.co/new-space> (for example `queueless-ai-api`), with the free CPU basic hardware.
3. Upload the contents of the `huggingface/` folder to the Space:
   - `Dockerfile`
   - `README.md`
   - `ai.py`
   - `requirements.txt`
   - `queueless_wait_time_model.pkl`
4. Wait for the Space build to finish, then copy its public URL from the Space page. It looks like `https://<username>-queueless-ai-api.hf.space`.
5. Put that URL in `src/environments/environment.prod.ts`:
   ```ts
   apiBaseUrl: 'https://<username>-queueless-ai-api.hf.space',
   ```
6. Rebuild and redeploy Firebase:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```
7. Open the Space URL once before a demo: free Spaces sleep after inactivity and the first request can take 30–60 seconds.

The Space is inference-only: it ships with the trained `.pkl` and does not need the CSV files. If you retrain the model locally, copy the new `.pkl` into `huggingface/` and re-upload it.

### Deploy the API on Render (for Firebase Hosting)

Render may ask for a credit card. If it does, use the Hugging Face Spaces option above instead.

Firebase Hosting serves the Angular files only; it cannot run Python. Deploy the FastAPI service separately:

1. Push this repository to GitHub.
2. In Render, choose **New + → Blueprint** and select the repository. Render reads `render.yaml` and creates a free web service.
3. Wait for the deploy to finish, then copy the service URL (for example `https://queueless-ai-api-hossam.onrender.com`).
4. Put that URL in `src/environments/environment.prod.ts`:
   ```ts
   apiBaseUrl: 'https://queueless-ai-api-hossam.onrender.com',
   ```
5. Rebuild and redeploy Firebase:
   ```bash
   npm run build
   firebase deploy --only hosting
   ```
6. Open the Render URL once before a demo: the free service sleeps after inactivity and the first request can take 30–60 seconds.

The API is already HTTPS-ready and allows the Firebase origin (`allow_origins=["*"]`). The frontend must call the public API URL, not `127.0.0.1`. Local development still uses `src/environments/environment.ts` (`http://127.0.0.1:8000`), because the production build replaces it with `environment.prod.ts`. `AI/requirements.txt` is pinned to the versions used to train the committed model.

### Train the model

```powershell
cd AI
.\.venv\Scripts\python.exe ai.py
```

This compares ElasticNet, Decision Tree and Random Forest with `GridSearchCV` (5-fold) on the fixed train/test split files, prints CV MAE, test MAE, RMSE and R² for each, and saves the final ElasticNet pipeline to `queueless_wait_time_model.pkl`. The script trains and exits; it does not start the server.

The API loads the saved model once at startup (and trains it first if the `.pkl` does not exist). The model file is committed so the Render deployment starts without retraining. Restart the API after retraining if it is already running, and commit the updated `.pkl` before redeploying.

### Model

- **Final model:** `StandardScaler + ElasticNet(alpha=0.01, l1_ratio=0.8)`.
- **Features:** queue length, arrival hour, peak-hour flag, peak × queue interaction, and one-hot laboratory id.
- **Dataset:** 4,200 visits (3,360 train / 840 test). About 87 % of them have `queue_length = 1` and the longest queue is 7 (and only 4 in LAB_04), so the longer demo queues in the UI (e.g. Evergreen with 8 waiting → queue length 9) are extrapolations of the linear trend.
- **What the model really uses:** in this dataset the waiting time is driven almost entirely by `queue_length` (roughly +12 min per extra person). Re-fitting ElasticNet with `queue_length` alone gives the same test MAE (3.65), so the laboratory, hour and peak-hour features have only a very small effect.
- `visit_type` is **not** a model feature (it is only saved on the ticket); queue order is first-come, first-served.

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
- `arrival_hour`: the browser's current hour (used for the peak-hour features).

The frontend sends exactly these three fields. Validation errors return HTTP 400 (our own checks) or 422 (wrong types).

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

The local fallback is `waiting × average service time + 2.5 min`, using each laboratory's mean `service_duration` from the dataset. It is only a rough approximation (it runs a bit lower than the model for long queues).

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
├── QueueLess_AI_Train_Set.csv     # used for training
├── QueueLess_AI_Test_Set.csv      # used for evaluation
├── QueueLess_AI_Preprocessed.csv  # cleaned full dataset (history; not read by the code)
├── 4_5787210892236037278.csv      # raw dataset (history; not read by the code)
└── queueless_wait_time_model.pkl  # generated on first run / training (git-ignored)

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

- The active queue ticket is stored in `localStorage` (`queueless_active_ticket`) by `QueueStateService`, so it survives a page refresh (including its tracker progress).
- Joining takes the next ticket number and adds one to the lab's waiting count; leaving frees the spot (ticket numbers are never reused). A patient can hold only one active ticket at a time.
- Lab cards and the "Shortest wait" sort use the model's estimate once the API responds; the local formula is only an offline fallback.
- The app pings `GET /` on load to show the live ML status.
- On Firebase Hosting, `127.0.0.1` points to the visitor's machine; the production build uses `environment.prod.ts` to call the Render API.
- The tracker advances the queue locally every 15 seconds to simulate patients being served and recalculates the expected turn time; at 0 patients ahead it shows "It's your turn".
- The queue line shows generic "Waiting" slots instead of invented ticket numbers.
- This is a demonstration concept, not a medical service.
# QueueLess-AI
