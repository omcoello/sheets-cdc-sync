import { Module } from "@nestjs/common";
import { ExampleNoticeService } from "./example-notice.service";

/**
 * What this service tells a person rather than a machine.
 *
 * Its own module because it fails on its own: a broken SMTP server must not
 * stop the work that triggered the mail. Imported only by worker-side modules;
 * mail is never sent from a handler or a controller.
 */
@Module({
    providers: [ExampleNoticeService],
    exports: [ExampleNoticeService],
})
export class MailModule {}
