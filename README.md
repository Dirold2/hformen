# hformen

[English](https://github.com/Dirold2/hformen) · [Русский](https://github.com/Dirold2/hformen/blob/main/lang/ru/README.md)

Serialize form bodies and work with mutable query parameters — without runtime dependencies or calling native `URLSearchParams` internally.

- **`serializeForm()`** — encode a record or iterable of pairs in one call.
- **`visitForm()`** — decode a form string directly into a callback, without a parameter collection.
- **`FormParams`** — parse, search, mutate, iterate and serialize parameters.
- **`encodeFormComponent()`** — encode an individual string component.

ESM with TypeScript declarations. Shared implementation for Node.js, Bun, Deno and browsers.

## Quick start

```ts
import { FormParams, serializeForm } from "hformen";

serializeForm({ q: "hello world", tags: ["a", "b"], unicode: "🔐" });
// q=hello+world&tags=a%2Cb&unicode=%F0%9F%94%90

const params = new FormParams("tag=a&tag=b");
params.append("q", "hello world");
params.set("page", "2");
params.getAll("tag"); // ["a", "b"]
params.toString(); // tag=a&tag=b&q=hello+world&page=2
```

### Send a form body

```ts
import { serializeForm } from "hformen";

await fetch("/login", {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
  },
  body: serializeForm({ username: "alice", password: "example" }),
});
```

Pass the serialized string to `fetch` and set the content type explicitly. `FormParams` is not a branded native `URLSearchParams`: automatic form-body detection must not be assumed.

## API

### `serializeForm(body: object): string`

Encodes a record or iterable of two-item entries as `application/x-www-form-urlencoded`, without a leading `?`.

```ts
serializeForm({ tags: ["a", "b"], empty: null, missing: undefined });
// tags=a%2Cb&empty=null&missing=undefined

serializeForm([
  ["tag", "a"],
  ["tag", "b"],
]);
// tag=a&tag=b
```

The target is `new URLSearchParams(body).toString()` **object-input semantics**, not `querystring.stringify`:

- Spaces become `+`; escaped UTF-8 bytes use uppercase `%HH`.
- Record values undergo string coercion. Arrays become comma-separated strings, not repeated parameters.
- Only own enumerable properties are included, in enumeration order.
- Iterable entries preserve order and duplicate keys.
- Lone UTF-16 surrogates become U+FFFD. Record keys that collide after this conversion retain the first position and last value.
- Symbol conversion errors, malformed entries, getter errors and coercion errors propagate.

Pass objects, not encoded query strings. Use `FormParams` to parse strings. Exact equivalence of arbitrary Proxy traps with the native constructor is not guaranteed.

### `visitForm(input: unknown, append: (key: string, value: string) => void): void`

Synchronously visits decoded pairs in input order without creating a `FormParams`, parallel storage arrays, or pair tuples:

```ts
import { visitForm } from "hformen";

visitForm("?tag=a&tag=b&q=hello+world", (key, value) => {
  console.log(key, value);
});
// tag a
// tag b
// q hello world
```

Input is coerced once to USVString with a string hint. One leading `?` and empty `&` segments are ignored. The first `=` separates each key and value; duplicate keys are preserved. Decoding uses the same implementation as `FormParams`, including `+` conversion and forgiving percent/UTF-8 decoding. Pass a form/query string, not a full URL.

The callback receives **key, then value** (unlike `FormParams.forEach`). Its return value is ignored; callback errors propagate immediately and stop traversal. Async callbacks are not awaited. The callback is validated before input coercion, including for empty input. Symbol inputs throw.

### `FormParams`

```ts
new FormParams(init?: FormParamsInit)

type FormParamsInit =
  | string
  | Record<string, unknown>
  | Iterable<Iterable<unknown>>;
```

Accepts an encoded query string, record or iterable of pairs, including another `FormParams` or native `URLSearchParams`. A leading `?` in string input is ignored.

| Member                             | Behavior                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `size`                             | Number of pairs, including duplicate keys.                                |
| `append(name, value)`              | Add a pair at the end.                                                    |
| `get(name)`                        | First matching value, or `null`.                                          |
| `getAll(name)`                     | New array of all matching values.                                         |
| `has(name, value?)`                | Check for a key, optionally filtering by value.                           |
| `set(name, value)`                 | Replace the first matching value and remove duplicates; append if absent. |
| `delete(name, value?)`             | Remove matching pairs, optionally filtering by value.                     |
| `sort()`                           | Stable sort by UTF-16 key order.                                          |
| `entries()`, `[Symbol.iterator]()` | Live iterators of key/value tuples.                                       |
| `keys()`, `values()`               | Live iterators of keys or values.                                         |
| `forEach(callback, thisArg?)`      | Call `callback(value, key, params)` over the live collection.             |
| `toString()`                       | Encode the collection without a leading `?`.                              |

Names and values are converted to USVString. Explicit `undefined` disables the optional value filter in `has` and `delete`. Methods requiring arguments throw when those arguments are missing.

Repeated `toString()` calls reuse a cached result until a mutation invalidates it. Storage uses parallel key/value arrays.

### `encodeFormComponent(value: string): string`

```ts
import { encodeFormComponent } from "hformen";

encodeFormComponent("hello + 🔐");
// hello+%2B+%F0%9F%94%90
```

Encodes a single string, replacing lone surrogates as needed. Does not perform input coercion. Characters `A–Z`, `a–z`, `0–9`, `*`, `-`, `.`, `_` are left unchanged.

## Compatibility and implementation

`FormParams` is an independent collection, not a native object or a live view of `URL.searchParams`.

- Iterators observe mutations until exhausted, then remain exhausted. The tested Node native iterator can resume after an append.
- Iterable conversion closes the outer iterator when key/value coercion throws. The tested Deno native implementation differs in this edge case.
- String coercion uses a string hint exactly once per converted value. Symbols throw rather than becoming descriptive strings.
- USVString conversion uses native `String.prototype.toWellFormed()` for strings of at least **64 UTF-16 code units**, when available. Shorter strings and older runtimes use internal surrogate repair.
- Form decoding uses Web Standard `TextEncoder` / `TextDecoder`, preserves U+FEFF and replaces malformed UTF-8.
- Component-encoder dispatch is selected once at module load from runtime globals. All runners currently share the same TypeScript encoder. No user-agent, runtime-version or JIT-history selection is used.

Production code does not require a global `URLSearchParams` and contains no Node-specific APIs. Tests pass on Node, Bun and Deno. The benchmark scenarios below also pass in Chromium; this is not a full browser conformance suite. Firefox and Safari have not been validated.

## Performance

Results are workload- and runtime-dependent. There is no blanket claim that every `FormParams` operation is faster than native.

### REST serialization

The current implementation was compared with `new URLSearchParams(body).toString()` on five synthetic form bodies. No HTTP requests are made.

| Scenario | Node native p50, µs | Node hformen p50, µs | Node throughput speedup | Chromium throughput speedup |
| -------- | ------------------: | -------------------: | ----------------------: | --------------------------: |
| Login    |                1.34 |                 0.94 |                   1.43× |                       3.40× |
| OAuth    |                2.19 |                 1.67 |                   1.33× |                       3.30× |
| Filters  |                2.58 |                 2.07 |                   1.27× |                       3.39× |
| Checkout |                5.06 |                 3.91 |                   1.32× |                       2.54× |
| Webhook  |               11.74 |                 6.95 |                   1.70× |                       1.35× |

Environment: Linux, Node **26.13.1** / V8 **14.6.202.34-node.40**, Chromium **158.0.8127.36**. Medians of three rounds; 300 ms warmup, 10,000 latency samples and 100,000 batched throughput operations. Each Node case uses a fresh process; each Chromium case uses a fresh page. Browser timer resolution prevented useful per-operation latency measurements.

### Known tradeoffs

- **Pair construction on Node:** native p50 **4.92 µs**, hformen **6.60 µs**; sampled allocations about **7,666 vs 10,288 B/op**. On Chromium, the same scenario favored hformen by **3.66× throughput**.
- **Sparse malformed Unicode:** native repair of a long string with a lone surrogate at the end can allocate more than manual suffix repair, even when faster. Dense malformed strings benefit from the native path.
- Repeated `toString()` is a cached-result scenario, not a measurement of uncached encoding.

These measurements compare current hformen with native, not old versus new hformen. Repeat on your own inputs and deployment runtime.

## Run benchmarks

All scenarios live in [`benchmark/bench.mjs`](benchmark/bench.mjs).

```sh
bun run bench

# Focused run after building:
BENCH_FILTER="^(login|oauth|filters|checkout|webhook|params-construct-pairs)/" node benchmark/bench.mjs

# Query dictionary: visitForm vs FormParams.forEach and native:
BENCH_FILTER="params-collect-query" node benchmark/bench.mjs

# Top five sampled allocation sites per scenario (Node only):
BENCH_FILTER="usv-|encode-|webhook/" BENCH_SITES=1 node benchmark/bench.mjs

bun benchmark/bench.mjs
deno run -A benchmark/bench.mjs
```

The benchmark covers REST bodies, record/pair construction, append, search, mutations, sorting, repeated serialization, USV conversion and component encoding. `set` / `delete` cases include construction; `set-only-*` / `delete-only-*` exclude it. Mutation-only throughput uses a prebuilt pool, so its cache and GC conditions differ from per-operation latency.

Reports p50/p95/p99 latency in microseconds, separately batched `ops/s` and **sampled B/op** on Node (`n/a` elsewhere). CLI backend order alternates across rounds, and outputs are checked against native. For browsers, the module exports `cases` and `measure(spec)` for a harness to import in fresh pages.

Measurement limits:

- Latency includes timer overhead and is measured separately from allocation profiling.
- B/op is an estimated average, **not p50 allocation**, retained memory or an exact count. V8 heap sampling uses a 1024-byte interval, includes collected objects and excludes native allocations outside the V8 heap.
- `BENCH_SITES=1` reports sampled allocation attribution, not CPU bottlenecks.
- The direct USV native baseline is template coercion plus `toWellFormed()`. On long strings, hformen uses the same operation; the comparison measures dispatch/coercion overhead.
- The native component-encoding baseline includes `URLSearchParams` construction and output slicing, not a standalone encoder call.
- Stage timings and allocations are not additive. Run runtimes sequentially without competing workloads.

| Variable                      | Default |
| ----------------------------- | ------: |
| `BENCH_ROUNDS`                |       3 |
| `BENCH_WARMUP_MS`             |     300 |
| `BENCH_SAMPLES`               |   10000 |
| `BENCH_ALLOCATION_ITERATIONS` |   10000 |

These variables accept positive integers. `BENCH_FILTER` is a regex matched against the scenario name, for example `webhook/` or `/hformen$`.

## Development

```sh
bun install
bun run typecheck
bun run lint
bun run format:check
bun run test
bun --bun run test
deno run -A --node-modules-dir=manual npm:vitest run
bun run build
```

Build emits ESM and TypeScript declarations into `dist/`.

## License

[MIT](LICENSE)
