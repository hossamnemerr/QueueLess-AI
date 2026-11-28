FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ai.py .
COPY queueless_wait_time_model.pkl .

EXPOSE 7860

CMD ["uvicorn", "ai:app", "--host", "0.0.0.0", "--port", "7860"]
