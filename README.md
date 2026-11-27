# QueueLess AI — Angular Frontend

Virtual laboratory queue UI built with **Angular 20** (standalone components, signals, lazy-loaded routes) and connected to a FastAPI machine-learning endpoint for waiting-time predictions.

## Quick start

```bash
npm install
npm start
```

Then open <http://localhost:4200>.

## ML API (FastAPI)

The app calls `POST http://127.0.0.1:8000/predict`. Start the AI server in a separate terminal:

```powershell
cd AI
uvicorn ai:app --reload
```

Request body:

```json
{
  "patients_ahead": 6,
  "active_doctors": 1,
  "avg_service_time_min": 6.5,
  "visit_type": "New Consultation"
}
```

Expected response:

```json
{
  "patients_ahead": 6,
  "predicted_wait_minutes": 41.5,
  "estimated_turn_time": "11:45 AM",
  "explanation": "Short explanation of the estimate."
}
```

If the API is offline, the UI stays usable: lab cards and the details page fall back to a local estimate, an error banner explains that the ML server is offline, and joining a queue is disabled until the API responds.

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
src/
├── styles.css                       # Figma design tokens (navy, teal, mint, page bg)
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
- The tracker advances the queue locally every 15 seconds to simulate patients being served.
- This is a demonstration concept, not a medical service.
