# Hardened SkillHub static scanner image
# Runs non-root, read-only filesystem, zero network, dropped capabilities.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    GITLEAKS_VERSION=8.24.0

RUN apt-get update && apt-get install -y --no-install-recommends curl tar ca-certificates \
    && curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" \
       | tar -xz -C /usr/local/bin gitleaks \
    && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir semgrep pyyaml

RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin scanner

WORKDIR /app
COPY rules/ /app/rules/
COPY services/__init__.py /app/services/__init__.py
COPY services/common/redaction.py /app/services/common/redaction.py
COPY services/scanner/ /app/services/scanner/
RUN touch /app/services/common/__init__.py

USER 10001:10001
ENTRYPOINT ["python", "-m", "services.scanner"]
