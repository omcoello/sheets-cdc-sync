import { Injectable, Logger } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import { runTransaction } from "@didactika/prisma-entity";
import ExampleEntity from "./entities/example.entity";
import { ExampleService } from "./example.service";
import { ProcessQueueService } from "../queue/process-queue.service";
import type { ExampleRegistration } from "../../types/example/example.types";

/**
 * Makes sure the examples every deployment needs exist — the seeder of this
 * capability.
 *
 * Run by `main.seed.ts` on every deployment, so it must be idempotent: an
 * example already there is left exactly as it is. A missing one is written
 * together with its first processing, in one transaction: a row without the
 * work it promises is a row nothing ever picks up.
 */
@Injectable()
export class ExampleRegistrationService {
    private readonly logger = new Logger(ExampleRegistrationService.name);

    /** The examples a fresh deployment starts with. Replace with the rows your service needs. */
    private static readonly DEFAULTS: readonly { uuid: string; name: string }[] = [
        { uuid: "00000000-0000-4000-8000-000000000001", name: "First example" },
    ];

    public constructor(
        private readonly examples: ExampleService,
        private readonly queue: ProcessQueueService,
    ) {}

    /**
     * Registers every default example that is missing.
     *
     * @returns What was done with each of them.
     */
    public async registerAll(): Promise<readonly ExampleRegistration[]> {
        const registrations: ExampleRegistration[] = [];

        for (const example of ExampleRegistrationService.DEFAULTS) {
            registrations.push({ uuid: example.uuid, outcome: await this.register(example) });
        }

        return registrations;
    }

    /**
     * Registers one example, unless it is already there.
     *
     * @param example - The example to make sure exists.
     * @returns What was done with it.
     */
    private async register(example: { uuid: string; name: string }): Promise<ExampleRegistration["outcome"]> {
        if (await this.examples.findByUuid(example.uuid)) return "alreadyThere";

        await runTransaction(async () => {
            await new ExampleEntity({
                uuid: example.uuid,
                name: example.name,
                sourceUpdatedAt: new Date(),
            }).create();

            await this.queue.enqueue(ProcessType.EXAMPLE_PROCESS, {
                exampleUuid: example.uuid,
                reason: "registered by the seed",
            });
        });

        this.logger.log(`Registered example ${example.uuid}`);

        return "created";
    }
}
