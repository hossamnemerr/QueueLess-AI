---
title: QueueLess AI API
emoji: 🧪
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# QueueLess AI API

FastAPI backend for the QueueLess AI Angular frontend.

- `GET /` — status and laboratory names
- `POST /predict` — waiting-time prediction

The trained model (`queueless_wait_time_model.pkl`) is included, so the Space does not need the training CSVs at runtime.
