import { Injectable, Logger } from "@nestjs/common";
import type { EventMessage } from "@resilientmq/core";
import { PublishedEventReader } from "../published-event.reader";
import { ExampleService } from "../../example/example.service";

/**
 * Answers `example_created`: the template for an event handler.
 *
 * Thin on purpose: read the payload (a malformed one throws
 * `MalformedEventError` and goes to the dead-letter queue), call one service
 * method, which records what must not be lost and queues the follow-up work.
 * Nothing remote is called from here — that happens in a processor, run by a
 * worker, where a failure is retried without holding a message.
 */
@Injectable()
export class ExampleCreatedEventHandler {
    private readonly logger = new Logger(ExampleCreatedEventHandler.name);

    public constructor(
        private readonly reader: PublishedEventReader,
        private readonly examples: ExampleService,
    ) {}

    /**
     * Applies one message.
     *
     * @param message - The message as it arrived.
     * @returns Resolves once the example is recorded and its processing queued.
     * @throws MalformedEventError when the message does not carry an example.
     */
    public async handle(message: EventMessage): Promise<void> {
        const event = this.reader.readExampleCreated(message);
        const outcome = await this.examples.record(event);

        this.logger.debug(`Example ${event.exampleUuid} from event ${event.envelope.uuid}: ${outcome}`);
    }
}
