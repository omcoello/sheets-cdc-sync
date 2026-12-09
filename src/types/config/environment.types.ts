/**
 * Every variable this service reads, once the environment has been checked.
 *
 * Each part is declared beside the schema that owns it, and this is where they
 * are put together, so a variable has one home and one place to be added to.
 *
 * @packageDocumentation
 */

/** What the process is, where it listens, and which work it does. */
export interface ServiceEnvironment {
    SERVICE_NAME: string;
    SERVICE_ENVIRONMENT: "development" | "integration" | "production";
    WORKER_TYPE?: WorkerKind;
    SERVICE_LOG_LEVEL?:
        | "ERROR" | "WARN" | "WARNING" | "INFO"
        | "DEBUG" | "VERBOSE" | "TRACE"
        | "NONE" | "SILENT" | "OFF";
}

/**
 * The workers a process may be started as.
 *
 * Retention is not one of them: it is a loop that runs inside the example
 * deployment rather than a deployment of its own.
 */
export type WorkerKind = "example";

/** Where the data lives. */
export interface DatabaseEnvironment {
    DATABASE_URL: string;
    DB_HOST: string;
    DB_PORT: number;
    DB_NAME: string;
    DB_USERNAME: string;
    DB_PASSWORD: string;
    DB_CONNECTION_LIMIT: number;
    DB_POOL_TIMEOUT: number;
    DB_TRANSACTION_MAX_WAIT_MS: number;
    DB_TRANSACTION_TIMEOUT_MS: number;
    DB_PGBOUNCER: boolean;
}

/** One exchange the consume queue is bound to. */
export interface ConsumeExchange {
    name: string;
    type: "direct" | "topic" | "fanout" | "headers";
    routingKey: string;
}

/** The broker. */
export interface RabbitMqEnvironment {
    RABBITMQ_PROTOCOL: "amqp" | "amqps";
    RABBITMQ_HOST: string;
    RABBITMQ_PORT: number;
    RABBITMQ_USERNAME: string;
    RABBITMQ_PASSWORD: string;
    RABBITMQ_VHOST: string;

    RABBITMQ_CONSUME_QUEUE_NAME: string;
    RABBITMQ_CONSUME_EXCHANGES: ConsumeExchange[];

    RABBITMQ_RETRY_QUEUE_NAME: string;
    RABBITMQ_RETRY_EXCHANGE: string;
    RABBITMQ_RETRY_EXCHANGE_TYPE: ConsumeExchange["type"];
    RABBITMQ_RETRY_ROUTING_KEY: string;
    RABBITMQ_RETRY_MAX_ATTEMPTS: number;
    RABBITMQ_RETRY_TTL_MS: number;

    RABBITMQ_DEAD_LETTER_QUEUE_NAME: string;
    RABBITMQ_DEAD_LETTER_EXCHANGE: string;
    RABBITMQ_DEAD_LETTER_EXCHANGE_TYPE: ConsumeExchange["type"];
    RABBITMQ_DEAD_LETTER_ROUTING_KEY: string;

    RABBITMQ_PUBLISH_APP_ID: string;
    RABBITMQ_PUBLISH_EXCHANGE: string;
    RABBITMQ_PUBLISH_EXCHANGE_TYPE: ConsumeExchange["type"];
    RABBITMQ_PUBLISH_INTERVAL_MS: number;
    RABBITMQ_PUBLISH_BATCH_SIZE: number;

    RABBITMQ_PREFETCH: number;
    RABBITMQ_RECONNECT_DELAY_MS: number;
    RABBITMQ_RECONNECT_MAX_DELAY_MS: number;
    RABBITMQ_PROCESSING_TIMEOUT_MS: number;
    RABBITMQ_SHUTDOWN_TIMEOUT_MS: number;
    RABBITMQ_IGNORE_UNKNOWN_MESSAGES: boolean;

    EXAMPLE_CREATED_TYPE: string;

    STORE_CONNECTION_RETRIES: number;
    STORE_CONNECTION_RETRY_DELAY_MS: number;

    RESILIENTMQ_NAMESPACE: string;
    RESILIENTMQ_METRICS_ENABLED: boolean;
    RESILIENTMQ_METRICS_BUFFER_CAPACITY: number;
    RESILIENTMQ_METRICS_BATCH_SIZE: number;
}

/** The key stored secrets are encrypted with. */
export interface SecurityEnvironment {
    SECURITY_CRYPTO_KEY: string;
}

/** How long the tables that grow on their own are kept. */
export interface RetentionEnvironment {
    RETENTION_SWEEP_INTERVAL_MS: number;
    RETENTION_BATCH_SIZE: number;
    RETENTION_METRIC_DAYS: number;
    RETENTION_EVENT_DAYS: number;
    RETENTION_PROCESS_QUEUE_DAYS: number;
}

/** How the example worker claims and paces its work. */
export interface ExampleEnvironment {
    EXAMPLE_CLAIM_SIZE: number;
    EXAMPLE_IDLE_DELAY_MS: number;
    EXAMPLE_MAX_ATTEMPTS: number;
}

/** What the resync job is asked to queue again. */
export interface ResyncEnvironment {
    RESYNC_EXAMPLE_UUIDS: readonly string[] | "all";
    RESYNC_REASON: string;
    RESYNC_REQUESTED_BY: string;
}

/** How mail is sent, and to whom the example notice goes. */
export interface MailEnvironment {
    MAIL_ENABLED: boolean;
    MAIL_HOST: string;
    MAIL_PORT: number;
    MAIL_SECURE: boolean;
    MAIL_USERNAME: string;
    MAIL_PASSWORD: string;
    MAIL_FROM: string;
    MAIL_EXAMPLE_RECIPIENTS: string[];
}

/** Google Sheets CDC sync settings. */
export interface SyncEnvironment {
    SHEET_ID: string;
    GOOGLE_SERVICE_ACCOUNT_FILE: string;
    DAYS_TO_KEEP_LOGS: number;
    SHEET_ASIGN_GID: string;
    SHEET_ASIGN_HEADER_ROW: number;
    SHEET_FP092_GID: string;
    SHEET_FP092_HEADER_ROW: number;
    SHEET_COORDINADORES_GID: string;
    SHEET_COORDINADORES_HEADER_ROW: number;
    SHEET_CAI_CAA_GID: string;
    SHEET_CAI_CAA_HEADER_ROW: number;
}

/** The whole environment, once every section has been validated. */
export type Environment =
    & ServiceEnvironment
    & DatabaseEnvironment
    & RabbitMqEnvironment
    & SecurityEnvironment
    & RetentionEnvironment
    & ExampleEnvironment
    & MailEnvironment
    & ResyncEnvironment
    & SyncEnvironment;
