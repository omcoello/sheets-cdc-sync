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
CREATE TABLE "coordinadores_record" (
    "id" SERIAL NOT NULL,
    "record_key" VARCHAR(255) NOT NULL,
    "row_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "coordinadores_record_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "asign_record_record_key_key" ON "asign_record"("record_key");

-- CreateIndex
CREATE INDEX "asign_record_is_active_idx" ON "asign_record"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fp092_record_record_key_key" ON "fp092_record"("record_key");

-- CreateIndex
CREATE INDEX "fp092_record_is_active_idx" ON "fp092_record"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "coordinadores_record_record_key_key" ON "coordinadores_record"("record_key");

-- CreateIndex
CREATE INDEX "coordinadores_record_is_active_idx" ON "coordinadores_record"("is_active");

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
