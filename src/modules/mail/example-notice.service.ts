import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import handlebars from "handlebars";
import nodemailer, { type Transporter } from "nodemailer";
import { EXAMPLE_NOTICE_TEMPLATE } from "../../mails/templates/example-notice.template";
import type { ExampleNotice } from "../../types/mail/mail.types";

/**
 * Tells somebody that an example was processed.
 *
 * The template for a mail sender. The transport is built once, lazily: a
 * deployment that sends no mail — which is every development one — needs no
 * SMTP server to start, and a misconfigured one fails when it tries to send
 * rather than when the process boots.
 */
@Injectable()
export class ExampleNoticeService {
    private readonly logger = new Logger(ExampleNoticeService.name);

    private readonly render = handlebars.compile(EXAMPLE_NOTICE_TEMPLATE);

    private transporter: Transporter | null = null;

    public constructor(private readonly config: ConfigService) {}

    /**
     * Sends the notice.
     *
     * @param notice - What was processed.
     * @returns True when it was sent, false when this deployment sends none.
     * @throws Error from the transport when the SMTP server refuses it.
     */
    public async send(notice: ExampleNotice): Promise<boolean> {
        if (!this.config.getOrThrow<boolean>("MAIL_ENABLED")) {
            this.logger.debug(`Mail is off; not telling anybody about ${notice.exampleUuid}`);

            return false;
        }

        const recipients = this.config.getOrThrow<string[]>("MAIL_EXAMPLE_RECIPIENTS");

        if (recipients.length === 0) {
            this.logger.warn(
                `Mail is on but nobody is named in MAIL_EXAMPLE_RECIPIENTS: `
                + `the notice about ${notice.exampleUuid} is going nowhere`,
            );

            return false;
        }

        await this.transport().sendMail({
            from: this.config.getOrThrow<string>("MAIL_FROM"),
            to: recipients.join(","),
            subject: `Example processed: ${notice.exampleName}`,
            html: this.render({
                exampleUuid: notice.exampleUuid,
                exampleName: notice.exampleName,
                processedAt: notice.processedAt.toISOString(),
            }),
        });

        this.logger.log(`Told ${recipients.length} recipient(s) about ${notice.exampleUuid}`);

        return true;
    }

    /**
     * The transport, built the first time something is actually sent.
     *
     * @returns The transport.
     */
    private transport(): Transporter {
        this.transporter ??= nodemailer.createTransport({
            host: this.config.getOrThrow<string>("MAIL_HOST"),
            port: this.config.getOrThrow<number>("MAIL_PORT"),
            secure: this.config.getOrThrow<boolean>("MAIL_SECURE"),
            auth: {
                user: this.config.getOrThrow<string>("MAIL_USERNAME"),
                pass: this.config.getOrThrow<string>("MAIL_PASSWORD"),
            },
        });

        return this.transporter;
    }
}
