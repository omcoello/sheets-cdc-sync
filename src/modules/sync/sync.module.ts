import { Module } from "@nestjs/common";
import { SheetSyncService } from "./sheet-sync.service";

@Module({
    providers: [SheetSyncService],
    exports: [SheetSyncService],
})
export class SyncModule {}
