const isBrowser = typeof process === "undefined";
const isBun = typeof globalThis.Bun !== "undefined";
const isDeno = typeof globalThis.Deno !== "undefined";
const { default: assert } = isBrowser
  ? {
      default: {
        ok(value, message) {
          if (!value) throw new Error(message);
        },
        deepEqual(actual, expected) {
          if (JSON.stringify(actual) !== JSON.stringify(expected))
            throw new Error("Benchmark output mismatch");
        },
      },
    }
  : await import("node:assert/strict");
const { spawnSync } = isBrowser ? {} : await import("node:child_process");
const { Session } = isBrowser || isBun || isDeno ? {} : await import("node:inspector");
const { fileURLToPath } = isBrowser ? {} : await import("node:url");
import { FormParams, serializeForm, encodeFormComponent, visitForm } from "../dist/index.js";
import { usv } from "../dist/convert.js";
const constructors = { native: URLSearchParams, hformen: FormParams };

// Synthetic data only; no captured request bodies or credentials.
const fixtures = {
  login: {
    username: "benchmark@example.test",
    password: "synthetic +&=/% password",
    remember: true,
  },
  oauth: {
    grant_type: "authorization_code",
    code: "synthetic-code_1234567890",
    redirect_uri: "https://client.example.test/callback?source=web&lang=en",
    client_id: "benchmark-client",
    code_verifier: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~",
  },
  filters: {
    q: "wireless headphones",
    category: "audio",
    tags: ["bluetooth", "noise cancelling"],
    min_price: 25,
    max_price: 250,
    in_stock: true,
    sort: "price:asc",
    page: 2,
    limit: 24,
  },
  checkout: {
    name: "Synthetic Customer",
    email: "customer@example.test",
    address: "123 Example Street",
    city: "München",
    country: "DE",
    postal_code: "80331",
    phone: "+49 000 000000",
    delivery: "standard",
    gift: false,
    note: "Bitte an der Tür abstellen 🔐",
    coupon: "SUMMER+10%",
    quantity: 2,
    sku: "BENCH-001",
    currency: "EUR",
    reference: "synthetic/order=123&source=web",
    terms: true,
  },
  webhook: {
    event: "item.updated",
    id: "synthetic-event-123",
    timestamp: 1700000000,
    payload: JSON.stringify({
      id: 42,
      title: "Synthetic item 🔐",
      labels: ["new", "sale"],
      description: "Example description with spaces & reserved = + % characters. ".repeat(16),
    }),
  },
};
const backends = {
  native: (body) => new URLSearchParams(body).toString(),
  hformen: serializeForm,
};
function positive(name, fallback) {
  if (isBrowser || process.env[name] === undefined) return fallback;
  const value = Number(process.env[name]);
  assert.ok(Number.isSafeInteger(value) && value > 0, `${name} must be a positive integer`);
  return value;
}
const warmupMs = positive("BENCH_WARMUP_MS", 300);
const samples = positive("BENCH_SAMPLES", 10000);
const iterations = positive("BENCH_ALLOCATION_ITERATIONS", 10000);
const rounds = positive("BENCH_ROUNDS", 3);
const duplicates = Array.from({ length: 128 }, (_, i) => [i % 2 ? "keep" : "tag", `${i}`]);
const normalizationInputs = {
  ascii: "form-field-".repeat(128),
  unicode: "Привет🔐".repeat(128),
  "lone-tail": "form-field-".repeat(128) + "\ud800",
  "lone-dense": "a\ud800b\udc00".repeat(128),
};
const componentInputs = {
  ...normalizationInputs,
  bmp: "Привет世界".repeat(128),
  emoji: "🔐😀".repeat(128),
  number: 1700000000,
  object: {
    toString() {
      return "synthetic\ud800";
    },
  },
};
const methods = [
  ...["set", "delete"].flatMap((method) =>
    ["first", "last", "missing", "duplicates"].map((position) => `${method}-only-${position}`),
  ),
  "collect-query",
  "collect-query-params",
  "query-auth",
  "get",
  "has",
  "getAll",
  "set",
  "delete",
  "construct-record",
  "construct-pairs",
  "append",
  "sort",
  "toString",
  ...Object.keys(normalizationInputs).map((name) => `normalize-${name}`),
];
export const cases = [
  ...["usv", "usv-check", "encode"].flatMap((stage) =>
    Object.keys(componentInputs).flatMap((input) =>
      Object.keys(backends).map((backend) => ({
        name: `${stage}-${input}/${backend}`,
        stage,
        input,
        backend,
      })),
    ),
  ),
  ...Object.keys(fixtures).flatMap((fixture) =>
    Object.keys(backends).map((backend) => ({ name: `${fixture}/${backend}`, fixture, backend })),
  ),
  ...methods.flatMap((method) =>
    Object.keys(constructors).map((backend) => ({
      name: `params-${method}/${backend}`,
      method,
      backend,
    })),
  ),
];

const nativeIsWellFormed = String.prototype.isWellFormed;
const nativeToWellFormed = String.prototype.toWellFormed;

function componentOperation(spec) {
  const input = componentInputs[spec.input];
  if (spec.stage === "usv-check") {
    return spec.backend === "hformen"
      ? () => {
          const text = `${input}`;
          return nativeIsWellFormed.call(text) ? text : nativeToWellFormed.call(text);
        }
      : () => `${input}`.toWellFormed();
  }
  if (spec.stage === "usv") {
    return spec.backend === "hformen" ? () => usv(input) : () => `${input}`.toWellFormed();
  }
  const text = `${input}`;
  return spec.backend === "hformen"
    ? () => encodeFormComponent(text)
    : () => new URLSearchParams([["", text]]).toString().slice(1);
}

function methodOperation(Constructor, method) {
  if (method === "collect-query" || method === "collect-query-params")
    return () => {
      const query = Object.create(null);
      const input = "tag=a&tag=b&q=hello+world";
      if (Constructor === FormParams && method === "collect-query")
        visitForm(input, (key, value) => {
          const previous = query[key];
          if (previous === undefined) query[key] = value;
          else if (Array.isArray(previous)) previous.push(value);
          else query[key] = [previous, value];
        });
      else
        new Constructor(input).forEach((value, key) => {
          const previous = query[key];
          if (previous === undefined) query[key] = value;
          else if (Array.isArray(previous)) previous.push(value);
          else query[key] = [previous, value];
        });
      return query;
    };
  if (method === "query-auth")
    return () => {
      const params = new Constructor("tag=a&tag=b&q=hello+world&unicode=%F0%9F%94%90");
      params.set("api-key", "test + 🔐");
      return params.toString();
    };
  if (method.startsWith("normalize-")) {
    const input = normalizationInputs[method.slice("normalize-".length)];
    const params = new Constructor([["q", input]]);
    return () => params.has("q", input);
  }
  if (method === "construct-pairs") return () => new Constructor(duplicates).size;
  if (method === "toString") {
    const params = new Constructor(duplicates);
    return () => params.toString();
  }
  if (method === "append")
    return () => {
      const params = new Constructor();
      for (const [key, value] of duplicates) params.append(key, value);
      return params.size;
    };
  if (method === "sort")
    return () => {
      const params = new Constructor(duplicates);
      params.sort();
      return Array.from(params);
    };
  if (method === "construct-record") return () => new Constructor(fixtures.checkout).size;
  const reusable = new Constructor(duplicates);
  return () => {
    // Mutation cases include construction so every operation sees the same duplicates.
    const params = ["get", "has", "getAll"].includes(method)
      ? reusable
      : new Constructor(duplicates);
    if (method === "get") return params.get("missing");
    if (method === "has") return params.has("tag", "126");
    if (method === "getAll") return params.getAll("tag");
    if (method === "set") params.set("tag", "new");
    else params.delete("tag");
    return params.size;
  };
}

function post(session, method, params = {}) {
  return new Promise((resolve, reject) => {
    session.post(method, params, (error, result) => (error ? reject(error) : resolve(result)));
  });
}
async function allocations(operation) {
  if (!Session) return { bytesPerOperation: null, allocationSites: [] };
  const session = new Session();
  session.connect();
  try {
    await post(session, "HeapProfiler.enable");
    await post(session, "HeapProfiler.startSampling", {
      samplingInterval: 1024,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    for (let i = 0; i < iterations; i++) operation();
    const { profile } = await post(session, "HeapProfiler.stopSampling");
    let bytes = 0;
    const sites = new Map();
    const pending = [profile.head];
    while (pending.length) {
      const node = pending.pop();
      bytes += node.selfSize;
      if (node.selfSize) {
        const frame = node.callFrame;
        const site = `${frame.functionName || "(anonymous)"} (${frame.url || "runtime"}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`;
        sites.set(site, (sites.get(site) ?? 0) + node.selfSize / iterations);
      }
      pending.push(...node.children);
    }
    return {
      bytesPerOperation: bytes / iterations,
      allocationSites: [...sites].map(([site, bytesPerOperation]) => ({ site, bytesPerOperation })),
    };
  } finally {
    session.disconnect();
  }
}

async function measureMutation(spec) {
  const [method, , position] = spec.method.split("-");
  const input =
    position === "duplicates"
      ? duplicates
      : Array.from({ length: 128 }, (_, i) => [`key${i}`, `${i}`]);
  const key =
    position === "duplicates"
      ? "tag"
      : position === "missing"
        ? "missing"
        : position === "first"
          ? "key0"
          : "key127";
  const Constructor = constructors[spec.backend];
  const prepare = () => new Constructor(input);
  const mutate = (params) => {
    if (method === "set") params.set(key, "new");
    else params.delete(key);
    return params.size;
  };
  const reference = new URLSearchParams(input);
  mutate(reference);
  const check = prepare();
  mutate(check);
  assert.deepEqual([...check], [...reference]);
  const deadline = performance.now() + warmupMs;
  do {
    mutate(prepare());
  } while (performance.now() < deadline);
  const timings = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const params = prepare();
    const start = performance.now();
    mutate(params);
    timings[i] = (performance.now() - start) * 1000;
  }
  timings.sort();
  const pool = Array.from({ length: samples }, prepare);
  let sink = 0;
  const start = performance.now();
  for (let i = 0; i < pool.length; i++) sink += mutate(pool[i]);
  const opsPerSecond = (samples * 1000) / (performance.now() - start);
  assert.ok(sink === samples * reference.size);
  const allocationPool = Array.from({ length: iterations }, prepare);
  let index = 0;
  const allocation = await allocations(() => mutate(allocationPool[index++]));
  return {
    ...spec,
    p50: timings[Math.ceil(samples * 0.5) - 1],
    p95: timings[Math.ceil(samples * 0.95) - 1],
    p99: timings[Math.ceil(samples * 0.99) - 1],
    opsPerSecond,
    ...allocation,
  };
}

export async function measure(spec) {
  if (spec.method?.includes("-only-")) return measureMutation(spec);
  const body = fixtures[spec.fixture];
  const encode = backends[spec.backend];
  const run = spec.stage
    ? componentOperation(spec)
    : spec.method
      ? methodOperation(constructors[spec.backend], spec.method)
      : () => encode(body);
  const expected = spec.stage
    ? componentOperation({ ...spec, backend: "native" })()
    : spec.method
      ? methodOperation(URLSearchParams, spec.method)()
      : backends.native(body);
  let sink;
  const operation = () => {
    sink = run();
  };
  operation();
  assert.deepEqual(sink, expected);
  const deadline = performance.now() + warmupMs;
  do {
    for (let i = 0; i < 128; i++) operation();
  } while (performance.now() < deadline);

  const timings = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    operation();
    timings[i] = (performance.now() - start) * 1000;
  }
  timings.sort();
  const percentile = (p) => timings[Math.ceil(samples * p) - 1];
  // Batched throughput is measured separately from per-operation timer samples.
  const throughputIterations = samples * 10;
  const throughputStart = performance.now();
  for (let i = 0; i < throughputIterations; i++) operation();
  const opsPerSecond = (throughputIterations * 1000) / (performance.now() - throughputStart);
  // Profiling is intentionally outside the latency measurement.
  const { bytesPerOperation, allocationSites } = await allocations(operation);
  assert.deepEqual(sink, expected);
  return {
    ...spec,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    bytesPerOperation,
    allocationSites,
    opsPerSecond,
  };
}

if (!isBrowser) {
  if (process.argv[2] === "--case") {
    const spec = cases.find((item) => item.name === process.argv[3]);
    assert.ok(spec, "Unknown benchmark case");
    console.log(JSON.stringify(await measure(spec)));
  } else {
    const filter = new RegExp(process.env.BENCH_FILTER ?? "");
    const selected = cases.filter((spec) => filter.test(spec.name));
    assert.ok(selected.length, "No matching benchmark cases");
    const rows = [];
    console.log(
      `${isBun ? "Bun " + Bun.version : typeof Deno !== "undefined" ? "Deno " + Deno.version.deno : "Node " + process.version}; ${isBun ? "JavaScriptCore" : "V8 " + process.versions.v8}; ${rounds} isolated rounds`,
    );
    console.log(
      `${samples} latency samples; ${iterations} allocation iterations; ${warmupMs} ms warmup`,
    );
    for (let round = 0; round < rounds; round++) {
      for (const spec of round % 2 ? [...selected].reverse() : selected) {
        const result = spawnSync(
          process.execPath,
          [
            ...(typeof Deno !== "undefined" ? ["run", "-A"] : []),
            fileURLToPath(import.meta.url),
            "--case",
            spec.name,
          ],
          {
            encoding: "utf8",
            env: process.env,
            timeout: 60000,
          },
        );
        assert.ok(
          !result.error && result.status === 0,
          `${spec.name}: ${result.error ?? result.stderr}`,
        );
        rows.push(JSON.parse(result.stdout.trim()));
      }
    }
    function median(values) {
      values.sort((a, b) => a - b);
      const middle = Math.floor(values.length / 2);
      return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    }
    console.table(
      selected.map((spec) => {
        const matches = rows.filter((row) => row.name === spec.name);
        const metric = (key) =>
          matches.some((row) => row[key] === null)
            ? "n/a"
            : median(matches.map((row) => row[key])).toFixed(2);
        return {
          scenario: spec.name,
          "p50 µs": metric("p50"),
          "p95 µs": metric("p95"),
          "p99 µs": metric("p99"),
          "ops/s": metric("opsPerSecond"),
          "sampled B/op": metric("bytesPerOperation"),
        };
      }),
    );
    if (process.env.BENCH_SITES === "1") {
      const sites = selected.flatMap((spec) => {
        const matches = rows.filter((row) => row.name === spec.name);
        const names = new Set(
          matches.flatMap((row) => row.allocationSites.map((entry) => entry.site)),
        );
        return [...names]
          .map((site) => ({
            scenario: spec.name,
            site,
            "sampled B/op": median(
              matches.map(
                (row) =>
                  row.allocationSites.find((entry) => entry.site === site)?.bytesPerOperation ?? 0,
              ),
            ),
          }))
          .sort((a, b) => b["sampled B/op"] - a["sampled B/op"])
          .slice(0, 5)
          .map((entry) => ({ ...entry, "sampled B/op": entry["sampled B/op"].toFixed(2) }));
      });
      console.table(sites);
    }
    console.log(
      "USV native baseline uses template coercion + toWellFormed; encode native baseline includes URLSearchParams construction and slicing. Stages are not additive.",
    );
    console.log(
      "Medians across rounds. Timer resolution limits single-operation latency; sampled B/op is available only on Node and is an estimate.",
    );
  }
}
