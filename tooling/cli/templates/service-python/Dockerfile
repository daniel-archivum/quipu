# Minimal image, non-root user. Pin the base image by digest before production.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOST=0.0.0.0 PORT={{port}}
WORKDIR /app
RUN useradd --system --uid 10001 app
COPY --chown=app:app pyproject.toml ./
RUN pip install --no-cache-dir .
COPY --chown=app:app app ./app
USER app
CMD ["python", "-m", "app.main"]
