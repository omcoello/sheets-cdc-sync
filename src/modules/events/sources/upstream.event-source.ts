import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/**
 * How the upstream service names the events it puts on the bus.
 *
 * One class per publisher, because each spells its types its own way and the
 * spelling is configuration — a system is deployed under a different name per
 * environment. Add one beside it for every other publisher this service reads.
 */
@Injectable()
export class UpstreamEventSource {
    public constructor(private readonly config: ConfigService) {}

    /** The type the upstream service publishes when an example is created. */
    public get exampleCreatedType(): string {
        return this.config.getOrThrow<string>("EXAMPLE_CREATED_TYPE");
    }
}
