import { Global, Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";
import DatabaseUrlUtils from "../shared/utils/database-url.utils";
import EnvironmentValidator, { type RuntimeName } from "./environment.validator";

/**
 * Reads and validates the environment, once, for every process of the service.
 *
 * Global because the alternative is importing it in every module that needs a
 * single value. The connection string is assembled before the validation so it
 * is checked like any other variable rather than trusted.
 *
 * `RUNTIME_NAME` is read here rather than passed in, because every process
 * shares this one `AppModule`. Each `main.*.ts` sets it, as a plain literal,
 * before calling `NestFactory`; unset, every section is validated, which is
 * what a test process needs, since one test run exercises every runtime's
 * code.
 */
@Global()
@Module({
    imports: [
        NestConfigModule.forRoot({
            isGlobal: true,
            cache: true,
            expandVariables: true,
            validate: (source: Record<string, unknown>) => EnvironmentValidator.validate(
                process.env.RUNTIME_NAME as RuntimeName | undefined,
                { ...source, DATABASE_URL: DatabaseUrlUtils.ensure() },
            ),
        }),
    ],
})
export class ConfigModule {}
