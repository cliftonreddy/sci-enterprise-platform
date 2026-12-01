FROM python:3.12-slim AS base

WORKDIR /app

# Install Node, Clang (for compile validation), curl, Rust, Docker CLI
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends \
        nodejs clang gcc g++ make curl \
        ca-certificates gnupg lsb-release \
    && install -m 0755 -d /etc/apt/keyrings \
    && curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list \
    && apt-get update && apt-get install -y --no-install-recommends docker-ce-cli \
    && rm -rf /var/lib/apt/lists/*

# Install Rust (for Rust compile validation)
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable
ENV PATH="/root/.cargo/bin:$PATH"
# Prevent transformers/huggingface_hub from making network calls at runtime
ENV TRANSFORMERS_OFFLINE=1 HF_DATASETS_OFFLINE=1

COPY requirements.txt .
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x docker-entrypoint.sh

# Scan stage — bandit (code security) + pip-audit (dependency CVEs); HIGH findings fail the build
FROM base AS scan
ARG SCAN=true
RUN if [ "$SCAN" = "true" ]; then \
        pip install --no-cache-dir bandit pip-audit \
        && python -m bandit -r analyzer/ scripts/ -lll \
        && python -m pip_audit -r requirements.txt; \
    fi && touch /scan-passed

# Runtime stage — clean image, no scan tools
FROM base AS runtime
COPY --from=scan /scan-passed /

EXPOSE 8000
ENTRYPOINT ["/app/docker-entrypoint.sh"]
