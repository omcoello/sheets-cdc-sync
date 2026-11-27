# sheets-cdc-sync — documentation

| Document | What it covers |
|---|---|
| [asyncapi.yaml](asyncapi.yaml) | Every event consumed and published: channels, exchanges, payloads. AsyncAPI 2.6 — open it in [AsyncAPI Studio](https://studio.asyncapi.com) or render it with `npx @asyncapi/cli generate fromTemplate docs/asyncapi.yaml @asyncapi/html-template -o docs/build`. |
| [processes.md](processes.md) | The runtimes, what each worker runs, who queues each process type, and the lifecycle of a `process_queue` row. |
| [../README.md](../README.md) | What the service is, how to run it, configuration and layout. |
| [../.env.example](../.env.example) | Every environment variable, grouped by the runtime that reads it. |
