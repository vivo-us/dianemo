# dianemo

![dianemo — distributed API rate limiter](assets/dianemo-banner.webp)

dianemo (**διανέμω**, Greek for _to distribute, to apportion_) is a TypeScript library that hosts
outbound HTTP clients sharing one API rate limit across every process that spends it. Most rate
limiters assume one process: run four replicas and each believes it owns the vendor's full budget,
so you exhaust the limit at four times the rate you configured. dianemo coordinates through a shared
backend, so N replicas draw from one budget. It is for Node services that call rate-limited vendor
APIs from more than one process: shipping carriers, marketplaces, payment providers, AI APIs.

## Packages

| Package                                            | Published | What it is                                                                                                   |
| -------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| [`@dianemo/core`](packages/core)                   | npm       | The handler, the plugin system, and the in-memory backend. Depends only on `axios` and `@opentelemetry/api`. |
| [`@dianemo/backend-redis`](packages/backend-redis) | npm       | Redis backend. Also covers Valkey, which is wire-compatible.                                                 |

The packages are versioned independently, so a fix to the Redis backend doesn't bump core.
Integrations for FedEx, UPS, Shopify, Stripe, Amazon SP-API and others are published one package
per vendor from [dianemo-plugins](https://github.com/vivo-us/dianemo-plugins), each carrying that
vendor's rate-limit calibration and auth flow. Nothing waits on them: the quick start below needs
only `@dianemo/core`.

## Getting started

```bash
# One process, and it will stay one process.
npm install @dianemo/core

# More than one process — a replica set, a worker pool, a pod that autoscales.
npm install @dianemo/core @dianemo/backend-redis ioredis
```

ESM only, Node 22+.

### Quick start

```ts
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { Redis } from "ioredis";
import RequestHandler, {
  buildClientName,
  type TokenCredentials,
} from "@dianemo/core";
import { redisBackend } from "@dianemo/backend-redis";

// A stand-in for the vendor's API, so this example runs as it stands.
const acme = createServer((_req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify([{ id: "order-1" }]));
}).listen(0);
await once(acme, "listening");
const acmeUrl = `http://localhost:${(acme.address() as AddressInfo).port}`;

// Template names are typed: declare each one with the credentials it takes.
declare module "@dianemo/core" {
  interface ClientTemplates {
    acme: TokenCredentials;
  }
}

const redis = new Redis(process.env.REDIS_URL!);
const handler = new RequestHandler({
  key: process.env.REQUEST_HANDLER_KEY!, // 32+ characters; encrypts stored credentials
  backend: redisBackend(redis),
  logger: console, // optional; silent by default
});

// The shape of the integration — its rate limit, auth and base URL. No secrets.
await handler.registerClientTemplate("acme", (creds) => [
  {
    name: buildClientName("acme", creds),
    rateLimit: [
      { type: "requestLimit", interval: 1000, tokensToAdd: 10, maxTokens: 10 },
    ],
    authentication: { type: "token", token: creds.token }, // Authorization: Bearer …
    requestOptions: { defaults: { baseURL: creds.baseUrl } },
  },
]);

// Credentials arrive separately — from a vault, a database, or env.
await handler.addTemplateClient("acme", {
  instanceId: "production",
  baseUrl: acmeUrl,
  token: process.env.ACME_API_TOKEN!,
});

const orders = await handler.handleRequest<{ id: string }[]>({
  clientName: "acme:_:production",
  requestName: "acme.orders.list",
  method: "GET",
  url: "/orders",
});
console.log(orders.data);

// Drains the queue and closes the backend's own connection, not yours.
await handler.stop();
await redis.quit();
acme.close();
```

That client sends at most ten requests a second however many replicas run it. A local server stands
in for the vendor so the example runs as it stands. [Getting started](docs/getting-started.md)
explains what each piece is for.

### Choosing a backend

The one decision worth getting right before anything else, because it is not a performance knob:

```ts
import { Redis } from "ioredis";
import RequestHandler, { memoryBackend } from "@dianemo/core";
import { redisBackend } from "@dianemo/backend-redis";

const key = process.env.REQUEST_HANDLER_KEY!;
const redis = new Redis(process.env.REDIS_URL!);

const local = new RequestHandler({ key, backend: memoryBackend() }); // single process ONLY
const shared = new RequestHandler({ key, backend: redisBackend(redis) }); // any number of processes

await local.stop();
await shared.stop();
await redis.quit();
```

**`memoryBackend()` keeps the budget in local variables, so every process running it gets its own
private copy of every rate limit.** Two processes configured for 100 requests a second will send
200; four will send 400. Nothing in dianemo can detect this and the vendor will not warn you — the
first signal is usually a 429 storm or a suspended key. The moment a second process exists, switch
to a distributed backend.

If you are unsure, use Redis. Being wrong in that direction costs one connection; being wrong in the
other direction costs your API access. See [choosing a backend](docs/backends/README.md) for the
full comparison.

### Shutdown

`handler.start()` is called on the first request or template call, and is idempotent. It registers
SIGTERM, SIGINT and SIGHUP handlers so the queue drains on shutdown: `stop()` waits up to a
10-second budget for queued work to drain, fails anything still waiting with a
`ClientUnavailableError` rather than leaving it to time out after the process meant to exit, then
waits up to the same budget again for requests already upstream, and up to 5 seconds more for
streamed responses it has to close. Deregistering and closing the backend get a second each, so a
backend that has stopped answering cannot hold `stop()` open. The worst case is about 27 seconds,
inside Kubernetes' default 30-second termination grace period; `setDrainTimeout` changes the budget.
A stopped handler stays stopped: later requests are refused with `handler_stopped` until `start()`
is called again.

Once a signal's `stop()` finishes, the handler re-raises that signal, so the process ends by it just
as it would have without dianemo. If your process listens for the signal too, with `process.on` or
`process.once`, at any point, exiting is yours instead: call `stop()` from your listener and exit
when it resolves. A second signal while `stop()` is running is not caught, so without a listener of
your own it ends the process at once.

### Developing

An npm-workspaces monorepo managed with Nx. You need Node 26 (`.nvmrc`) and, for the Redis-backed
half of the tests, a Redis:

```bash
fnm use && npm ci
docker run -d --rm -p 6379:6379 redis:7-alpine
npm run build
REDIS_URL=redis://localhost:6379 npx vitest run --typecheck
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the checks to run before a pull request, version plans and
publishing.

## Documentation

The manual lives in [`docs/`](docs/README.md).

- [Getting started](docs/getting-started.md) — a working setup, explained in the order the pieces
  matter
- [Concepts](docs/concepts.md) — sub-clients, grants, overrides, leader election, freeze/thaw
- [Choosing a rate limit](docs/rate-limits/README.md) — the four strategies, side by side
- [Several limits at once](docs/rate-limits/multiple-limits.md) — per-second _and_ per-day, or a
  rate _and_ a concurrency ceiling
- [Choosing a backend](docs/backends/README.md) — where shared state lives
- [Writing a plugin](docs/writing-plugins.md) — packaging an integration
- [Benchmarks](docs/benchmarks.md) — what each scenario measures, and the numbers
- [Design notes](docs/design-notes.md) — for contributors: the two-backend contract and the
  invariants behind it
- [Roadmap](docs/roadmap.md) — what is planned, and why

## Current state

dianemo has run in production since 2023, first as the outbound request layer inside a private ERP
monorepo, where it carries over a million requests a day across 30+ integrations. This repository
is the extracted form of that work; its history starts at 1.0.0.

Done and in use:

- **Shared token buckets**, one budget per credential, drawn down by every replica through the
  backend.
- **Several limits per client** ("20 a second and 50,000 a day"), claimed in one atomic backend
  operation, and **rate-limit plans** a template offers per subscription tier.
- **All four rate-limit types**: `noLimit`, `requestLimit`, `concurrencyLimit`, `sharedLimit`.
- **A priority queue with cost-weighted spending**: ordered by priority, then retry count, then
  arrival.
- **Usage-based limits**: a cost per limit, [settled](docs/rate-limits/settlement.md) against what
  the response reports, and [streamed responses](docs/rate-limits/streaming.md) held and settled
  until they end.
- **Freeze and thaw with single-flight probing**: one request across the fleet probes recovery.
- **Per-credential isolation**, sub-clients and grants, and **leader election** per client queue.
- **Auth flows**: OAuth2 client credentials with refresh, static tokens and basic auth.
- **OpenTelemetry spans** with `dianemo.cost`, `dianemo.priority` and `rate_limited` events.
- **Backends**: memory (single process) and Redis or Valkey. DragonflyDB refuses some of the
  backend's scripts by default.

Not yet (see the [roadmap](docs/roadmap.md)):

- Syncing a budget from the vendor's rate-limit headers.
- Fleet-wide aggregate metrics (quota headroom, queue depth, freeze frequency).
- Wrapping a vendor's official SDK rather than writing a plugin.
- Multi-region coordination.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
