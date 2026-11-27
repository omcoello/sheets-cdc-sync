-- CreateEnum
CREATE TYPE "ProcessStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELED', 'SKIPPED', 'MISSING_INFORMATION');

-- CreateEnum
CREATE TYPE "ProcessType" AS ENUM ('EXAMPLE_PROCESS', 'RETENTION_CLEANUP');

-- CreateEnum
CREATE TYPE "JobWebServiceStatus" AS ENUM ('started', 'completed', 'failed');

-- CreateTable
CREATE TABLE "example" (
    "id" SERIAL NOT NULL,
    "uuid" VARCHAR(36) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "source_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "processed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "example_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "process_queue" (
    "id" SERIAL NOT NULL,
    "type" "ProcessType" NOT NULL,
    "status" "ProcessStatus" NOT NULL,
    "details" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "dedupe_key" VARCHAR(255),
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_by" VARCHAR(100),
    "locked_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "process_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq_inbox_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "type" TEXT,
    "payloadJson" JSONB NOT NULL,
    "routingKey" TEXT,
    "propertiesJson" JSONB,
    "status" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "instanceId" TEXT,
    "fencingToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "errorName" TEXT,
    "errorMessage" TEXT,
    "errorStack" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resilientmq_inbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq_outbox_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "type" TEXT,
    "payloadJson" JSONB NOT NULL,
    "routingKey" TEXT,
    "propertiesJson" JSONB,
    "status" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "serviceId" TEXT,
    "instanceId" TEXT,
    "fencingToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "errorName" TEXT,
    "errorMessage" TEXT,
    "errorStack" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resilientmq_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resilientmq_metric_events" (
    "id" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "messageId" TEXT,
    "serviceId" TEXT,
    "instanceId" TEXT,
    "attempt" INTEGER,
    "durationMs" INTEGER,
    "errorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resilientmq_metric_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webservice_log" (
    "id" SERIAL NOT NULL,
    "webservice_name" TEXT NOT NULL,
    "status" "JobWebServiceStatus" NOT NULL DEFAULT 'started',
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webservice_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asign_record" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "asign_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fp092_record" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fp092_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coordinators_record" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "coordinators_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cai_caa_record" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cai_caa_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_log" (
    "id" SERIAL NOT NULL,
    "sheet_name" VARCHAR(100) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "changes" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "example_uuid_key" ON "example"("uuid");

-- CreateIndex
CREATE INDEX "process_queue_type_status_available_at_priority_idx" ON "process_queue"("type", "status", "available_at", "priority");

-- CreateIndex
CREATE INDEX "process_queue_status_locked_at_idx" ON "process_queue"("status", "locked_at");

-- CreateIndex
CREATE UNIQUE INDEX "process_queue_dedupe_key_key" ON "process_queue"("dedupe_key");

-- CreateIndex
CREATE INDEX "resilientmq_inbox_events_namespace_status_leaseExpiresAt_idx" ON "resilientmq_inbox_events"("namespace", "status", "leaseExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "resilientmq_inbox_events_namespace_serviceId_messageId_key" ON "resilientmq_inbox_events"("namespace", "serviceId", "messageId");

-- CreateIndex
CREATE INDEX "resilientmq_outbox_events_namespace_status_nextAttemptAt_le_idx" ON "resilientmq_outbox_events"("namespace", "status", "nextAttemptAt", "leaseExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "resilientmq_outbox_events_namespace_messageId_key" ON "resilientmq_outbox_events"("namespace", "messageId");

-- CreateIndex
CREATE INDEX "resilientmq_metric_events_namespace_timestamp_idx" ON "resilientmq_metric_events"("namespace", "timestamp");

-- CreateIndex
CREATE INDEX "resilientmq_metric_events_namespace_name_timestamp_idx" ON "resilientmq_metric_events"("namespace", "name", "timestamp");

-- CreateIndex
CREATE INDEX "webservice_log_status_idx" ON "webservice_log"("status");

-- CreateIndex
CREATE INDEX "webservice_log_webservice_name_status_idx" ON "webservice_log"("webservice_name", "status");

-- CreateIndex
CREATE INDEX "webservice_log_created_at_idx" ON "webservice_log"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "asign_record_record_key_key" ON "asign_record"("record_key");

-- CreateIndex
CREATE INDEX "asign_record_is_active_idx" ON "asign_record"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fp092_record_record_key_key" ON "fp092_record"("record_key");

-- CreateIndex
CREATE INDEX "fp092_record_is_active_idx" ON "fp092_record"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "coordinators_record_record_key_key" ON "coordinators_record"("record_key");

-- CreateIndex
CREATE INDEX "coordinators_record_is_active_idx" ON "coordinators_record"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "cai_caa_record_record_key_key" ON "cai_caa_record"("record_key");

-- CreateIndex
CREATE INDEX "cai_caa_record_is_active_idx" ON "cai_caa_record"("is_active");

-- CreateIndex
CREATE INDEX "sync_log_sheet_name_idx" ON "sync_log"("sheet_name");

-- CreateIndex
CREATE INDEX "sync_log_created_at_idx" ON "sync_log"("created_at");

-- CreateIndex
CREATE INDEX "sync_log_sheet_name_action_idx" ON "sync_log"("sheet_name", "action");
