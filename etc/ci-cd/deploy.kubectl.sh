#!/bin/bash

set -euo pipefail

# ============================
# 1. Change to project directory
# ============================
if [ "$#" -gt 0 ]; then
  cd "$1" || { echo "❌ Cannot enter directory $1"; exit 1; }
fi

# ============================
# 2. Validate required environment variables
# ============================
required_vars=("REPOSITORY_PATH" "BUILD_ENV" "NAMESPACE" "KUBE_CONFIGURATION" "SERVER_NAME" "IMAGE_PULL_SECRET_NAME")
for var in "${required_vars[@]}"; do
  if [ -z "${!var:-}" ]; then
    echo "❌ Missing required variable: $var"
    exit 1
  fi
done

REPLICA_COUNT="${REPLICA_COUNT:-1}"

# ============================
# 3. Prepare image and kubectl configuration
# ============================
CONTAINER_IMAGE="${REPOSITORY_PATH}:${CI_COMMIT_SHORT_SHA}"

# Extract the last segment after "/" or use the full name if no "/"
SERVICE_NAME="${REPOSITORY_PATH##*/}"

echo "📦 Preparing deployment"
echo "  ▸ Environment: $BUILD_ENV"
echo "  ▸ Namespace: $NAMESPACE"
echo "  ▸ Image: $CONTAINER_IMAGE"
echo "  ▸ Server name: $SERVER_NAME"
echo "  ▸ Service name: $SERVICE_NAME"
echo "  ▸ Replicas: $REPLICA_COUNT"

mkdir -p /.kube
echo "$KUBE_CONFIGURATION" > /.kube/config

echo "🔍 Verifying cluster connection"
kubectl cluster-info || { echo "❌ Could not connect to the cluster"; exit 1; }

# ============================
# 4. Update placeholders in YAML files
# ============================
echo "✏️ Updating variables in Kubernetes YAML files..."

yaml_path="./etc/kubernetes"
if ls "${yaml_path}"/*.yaml >/dev/null 2>&1; then
  sed -i "s,{CONTAINER_IMAGE},${CONTAINER_IMAGE},g; \
          s,{REPLICA_COUNT},${REPLICA_COUNT},g; \
          s,{BUILD_ENV},${BUILD_ENV},g; \
          s,{NAMESPACE},${NAMESPACE},g; \
          s,{DB_NAME},${DB_NAME},g; \
          s,{SERVICE_NAME},${SERVICE_NAME},g" "${yaml_path}"/*.yaml
else
  echo "⚠️ No YAML files found in ${yaml_path}, skipping replacement"
  exit 1
fi

configmap_path="${yaml_path}/configmap"
configmap_base_path="${configmap_path}/base"
configmap_env_path="${configmap_path}/${SERVER_NAME}-${BUILD_ENV}"
if ls "${configmap_base_path}"/*.yaml >/dev/null 2>&1; then
  sed -i "s,{BUILD_ENV},${BUILD_ENV},g; \
          s,{NAMESPACE},${NAMESPACE},g; \
          s,{DB_NAME},${DB_NAME},g; \
          s,{SERVICE_NAME},${SERVICE_NAME},g" "${configmap_base_path}"/*.yaml
else
  echo "⚠️ No YAML files found in ${configmap_base_path}, skipping replacement"
  exit 1
fi

if ls "${configmap_env_path}"/*.yaml >/dev/null 2>&1; then
  sed -i "s,{BUILD_ENV},${BUILD_ENV},g; \
          s,{NAMESPACE},${NAMESPACE},g; \
          s,{DB_NAME},${DB_NAME},g; \
          s,{SERVICE_NAME},${SERVICE_NAME},g" "${configmap_env_path}"/*.yaml
fi

secrets_path="./etc/secrets/${SERVER_NAME}-${BUILD_ENV}"
if ls "${secrets_path}"/*.yaml >/dev/null 2>&1; then
  sed -i "s,{NAMESPACE},${NAMESPACE},g; \
          s,{SERVICE_NAME},${SERVICE_NAME},g" "${secrets_path}"/*.yaml
else
  echo "⚠️ No YAML files found in ${secrets_path}, skipping replacement"
  exit 1
fi

# ============================
# 4.1. Inject imagePullSecrets dynamically
# ============================
echo "🔐 Injecting imagePullSecrets into Kubernetes resources..."

# Inject imagePullSecrets in deployment files (6 spaces indentation in spec)
for file in "${yaml_path}"/deployment.*.yaml "${yaml_path}"/job.*.yaml; do
  if [ -f "$file" ] && grep -q "{IMAGE_PULL_SECRETS_PLACEHOLDER}" "$file"; then
    echo "  ▸ Injecting imagePullSecrets in $(basename "$file")"
    sed -i "s|      {IMAGE_PULL_SECRETS_PLACEHOLDER}|      imagePullSecrets:\n        - name: ${IMAGE_PULL_SECRET_NAME}|g" "$file"
  fi
done

# ============================
# 4.2. Inject rabbit credentials dynamically
# ============================
echo "🐇 Processing RabbitMQ credentials placeholders..."

if [ -n "${RABBITMQ_CREDENTIALS_NAME:-}" ]; then
  echo "  ▸ RABBITMQ_CREDENTIALS_NAME set, injecting secretRef..."

  for file in "${yaml_path}"/deployment.*.yaml; do
    if [ -f "$file" ] && grep -q "{RABBITMQ_CREDENTIALS_PLACEHOLDER}" "$file"; then
      echo "  ▸ Injecting Rabbit credentials in $(basename "$file")"
      sed -i "s|            {RABBITMQ_CREDENTIALS_PLACEHOLDER}|            - secretRef:\n                name: ${RABBITMQ_CREDENTIALS_NAME}|g" "$file"
    fi
  done

else
  echo "  ▸ RABBITMQ_CREDENTIALS_NAME not set, removing placeholders..."

  for file in "${yaml_path}"/*.yaml; do
    if [ -f "$file" ]; then
      sed -i "/{RABBITMQ_CREDENTIALS_PLACEHOLDER}/d" "$file"
    fi
  done
fi

# ============================
# 5. Apply Kubernetes configuration
# ============================
echo "🚀 Applying Kubernetes resources"

kubectl apply -f "${yaml_path}/namespace.yaml"

# The base set first, then the environment's own files over it. An environment
# file replaces its scope whole — kubectl apply overwrites `data`, it does not
# merge — so it must carry every key of that scope, not only the ones it changes.
echo "⚙️ Applying ConfigMaps..."
for file in "${configmap_base_path}"/*.yaml; do
  echo "  ▸ $(basename "$file")"
  kubectl apply -f "$file"
done

if ls "${configmap_env_path}"/*.yaml >/dev/null 2>&1; then
  for file in "${configmap_env_path}"/*.yaml; do
    echo "  ▸ ${SERVER_NAME}-${BUILD_ENV}/$(basename "$file")"
    kubectl apply -f "$file"
  done
fi

for file in "${secrets_path}"/secrets.*.yaml; do
  if [ -f "$file" ]; then
    kubectl apply -f "$file"
  fi
done

# ============================
# 5.1. Run the jobs, in order
# ============================
JOB_TIMEOUT_SECONDS="${JOB_TIMEOUT_SECONDS:-300}"

run_job() {
  local manifest="$1"
  local name="$2"
  local job="${SERVICE_NAME}-${name}"
  local waited=0

  echo "🚀 Applying ${name} job"

  kubectl delete job "$job" -n "$NAMESPACE" --ignore-not-found --wait=true
  kubectl apply -f "$manifest"

  while [ "$waited" -lt "$JOB_TIMEOUT_SECONDS" ]; do
    if [ "$(kubectl get job "$job" -n "$NAMESPACE" -o jsonpath='{.status.succeeded}')" = "1" ]; then
      echo "✅ ${name} completed"

      return 0
    fi

    if [ -n "$(kubectl get job "$job" -n "$NAMESPACE" \
               -o jsonpath='{.status.conditions[?(@.type=="Failed")].status}')" ]; then
      echo "❌ ${name} failed"
      kubectl logs "job/${job}" -n "$NAMESPACE" --tail=50 --all-containers || true
      exit 1
    fi

    sleep 5
    waited=$((waited + 5))
  done

  echo "❌ ${name} did not finish within ${JOB_TIMEOUT_SECONDS}s"
  kubectl logs "job/${job}" -n "$NAMESPACE" --tail=50 --all-containers || true
  exit 1
}

# ============================
# 5.2. Stop what reads the schema before migrating
# ============================
# A migration may rename what the running pods still name, and an old pod against the new schema fails every
# statement. So the consumer and the workers are stopped first: events wait in
# their durable queue, and claimed work returns to PENDING by lease expiry. The
# workloads applied below bring them back on the new image. The publisher only
# reads the outbox and keeps running. Set STOP_WORKLOADS_BEFORE_MIGRATION=false
# to skip it for a release whose migrations are purely additive.
STOP_TIMEOUT_SECONDS="${STOP_TIMEOUT_SECONDS:-120}"

if [ "${STOP_WORKLOADS_BEFORE_MIGRATION:-true}" = "true" ]; then
  for workload in consumer worker-example; do
    deployment="${SERVICE_NAME}-${workload}"

    if kubectl get deployment "$deployment" -n "$NAMESPACE" >/dev/null 2>&1; then
      echo "⏸️ Stopping ${deployment} for the migration"
      kubectl scale deployment "$deployment" -n "$NAMESPACE" --replicas=0
      kubectl wait --for=delete pod -l "app=${deployment}" -n "$NAMESPACE" \
        --timeout="${STOP_TIMEOUT_SECONDS}s" || true
    fi
  done
fi

run_job "${yaml_path}/job.db-migration.yaml" "db-migration"
run_job "${yaml_path}/job.seed.yaml" "seed"

echo "🚀 Applying workloads"
for file in "${yaml_path}"/deployment.*.yaml; do
  if [ -f "$file" ]; then
    kubectl apply -f "$file"
  fi
done

# ============================
# 6. Final status
# ============================
echo "✅ Deployment completed successfully"

# Cleanup kubeconfig
rm -f /.kube/config
