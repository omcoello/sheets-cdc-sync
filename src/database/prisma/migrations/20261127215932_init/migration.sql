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
CREATE TABLE "asign" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "asign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fp092" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fp092_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "area" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(255) NOT NULL,

    CONSTRAINT "area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,

    CONSTRAINT "teacher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cai_caa" (
    "id" SERIAL NOT NULL,
    "area_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cai_caa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255),
    "area_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_coordinator_role" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,

    CONSTRAINT "course_coordinator_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_coordinator" (
    "id" SERIAL NOT NULL,
    "course_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "course_coordinator_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "asign_record_key_key" ON "asign"("record_key");

-- CreateIndex
CREATE UNIQUE INDEX "fp092_record_key_key" ON "fp092"("record_key");

-- CreateIndex
CREATE UNIQUE INDEX "role_name_key" ON "role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "area_code_key" ON "area"("code");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_name_key" ON "teacher"("name");

-- CreateIndex
CREATE UNIQUE INDEX "cai_caa_area_id_role_id_teacher_id_key" ON "cai_caa"("area_id","role_id","teacher_id");

-- CreateIndex
CREATE INDEX "cai_caa_teacher_id_area_id_idx" ON "cai_caa"("teacher_id","area_id");

-- CreateIndex
CREATE INDEX "cai_caa_role_id_idx" ON "cai_caa"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_code_key" ON "course"("code");

-- CreateIndex
CREATE INDEX "course_area_id_idx" ON "course"("area_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_coordinator_role_name_key" ON "course_coordinator_role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "course_coordinator_course_id_role_id_teacher_id_key" ON "course_coordinator"("course_id","role_id","teacher_id");

-- CreateIndex
CREATE INDEX "course_coordinator_teacher_id_course_id_idx" ON "course_coordinator"("teacher_id","course_id");

-- CreateIndex
CREATE INDEX "course_coordinator_role_id_idx" ON "course_coordinator"("role_id");

-- CreateIndex
CREATE INDEX "sync_log_sheet_name_idx" ON "sync_log"("sheet_name");

-- CreateIndex
CREATE INDEX "sync_log_created_at_idx" ON "sync_log"("created_at");

-- CreateIndex
CREATE INDEX "sync_log_sheet_name_action_idx" ON "sync_log"("sheet_name", "action");

-- Seed the four canonical CAI/CAA roles. Course coordinator roles come from the sheet.
INSERT INTO "role" ("name")
VALUES ('CAI'), ('Apoyo a CAI'), ('CAA'), ('Apoyo a CAA')
ON CONFLICT ("name") DO NOTHING;

-- AddForeignKey
ALTER TABLE "cai_caa" ADD CONSTRAINT "cai_caa_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cai_caa" ADD CONSTRAINT "cai_caa_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cai_caa" ADD CONSTRAINT "cai_caa_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course" ADD CONSTRAINT "course_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_coordinator" ADD CONSTRAINT "course_coordinator_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_coordinator" ADD CONSTRAINT "course_coordinator_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "course_coordinator_role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_coordinator" ADD CONSTRAINT "course_coordinator_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
