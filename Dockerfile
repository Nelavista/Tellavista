# Production image for Nelavista V1 (Flask, repo root), used by Railway.
#
# Railway uses this file automatically when it sits at the repo root. Why a Dockerfile
# rather than Railway's default builder (Railpack): Railpack installs Python through
# mise, and mise refuses python 3.11.9 (runtime.txt) because that release has no GitHub
# artifact attestations. The official python:3.11.9 image gives the same interpreter
# Render runs, with no mise step, and the start command below is spelled out instead of
# guessed.
#
# Render does not read this file (it builds with its native Python runtime from
# requirements.txt + Procfile), so adding it changes nothing there.
FROM python:3.11.9-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# Same command as the Procfile Render uses (one eventlet worker; Flask-SocketIO needs
# eventlet). The only difference: the bind is explicit, on 0.0.0.0 and Railway's $PORT.
CMD ["sh", "-c", "exec gunicorn --worker-class eventlet -w 1 --bind 0.0.0.0:${PORT:-8000} wsgi:app"]
