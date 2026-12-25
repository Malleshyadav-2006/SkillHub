FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY pyproject.toml ./
COPY services/ ./services/
COPY rules/ ./rules/
COPY golden/ ./golden/
COPY apps/api/ ./apps/api/

RUN pip install --no-cache-dir .

EXPOSE 8000
CMD ["uvicorn", "apps.api.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
