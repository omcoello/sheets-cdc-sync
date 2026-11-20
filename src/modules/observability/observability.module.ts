import { Module } from "@nestjs/common";
import { WebserviceLogService } from "./webservice-log.service";

/** The audit trail of what this service asked remote web services for. */
@Module({
    providers: [WebserviceLogService],
    exports: [WebserviceLogService],
})
export class ObservabilityModule {}
