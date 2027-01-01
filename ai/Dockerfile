FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project --compile-bytecode --no-cache
COPY linkora_ai linkora_ai

RUN useradd --no-create-home app
USER app
ENV PORT=8080
CMD ["sh", "-c", "exec .venv/bin/uvicorn linkora_ai.main:app --factory --host 0.0.0.0 --port $PORT"]
