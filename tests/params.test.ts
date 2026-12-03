import { describe, expect, it, vi } from "vitest";
import { FormParams, serializeForm } from "../src/index.js";
import { usv } from "../src/convert.js";

const constructors = [URLSearchParams, FormParams] as const;

function same(actual: FormParams, expected: URLSearchParams): void {
  const entries = [...actual];
  expect(entries).toEqual([...expected]);
  expect(entries).toHaveLength(actual.size);
  expect([...actual.keys()]).toEqual(entries.map(([key]) => key));
  expect([...actual.values()]).toEqual(entries.map(([, value]) => value));
  expect(
    entries.every(([key, value]) => typeof key === "string" && typeof value === "string"),
  ).toBe(true);
  expect(actual.toString()).toBe(expected.toString());
  expect(actual.size).toBe(expected.size);
}

describe("FormParams", () => {
  it("keeps native and fallback USV conversion equivalent without URLSearchParams", async () => {
    const units = ["", "a", "é", "世界", "🔐", "\ud800", "\udbff", "\udc00", "\udfff"];
    const inputs = units.flatMap((left) =>
      units.flatMap((middle) => units.map((right) => left + middle + right)),
    );
    inputs.push("a\ud800b\udc00".repeat(128), "x".repeat(127) + "🔐\ud800");
    for (const length of [63, 64, 65]) {
      inputs.push("x".repeat(length), "x".repeat(length - 1) + "\ud800");
      inputs.push("x".repeat(length - 2) + "🔐");
    }
    const expected = inputs.map((text) => new URLSearchParams([["q", text]]).get("q"));
    expect(inputs.map((text) => usv(text))).toEqual(expected);
    const descriptor = Object.getOwnPropertyDescriptor(String.prototype, "toWellFormed")!;
    try {
      Object.defineProperty(String.prototype, "toWellFormed", { ...descriptor, value: undefined });
      vi.stubGlobal("URLSearchParams", undefined);
      vi.resetModules();
      const fallback = await import("../src/convert.js");
      const { FormParams: FallbackParams, serializeForm: fallbackSerialize } =
        await import("../src/index.js");
      expect(inputs.map((text) => fallback.usv(text))).toEqual(expected);
      for (const convert of [usv, fallback.usv]) {
        expect(() => convert(Symbol())).toThrow(TypeError);
        const hints: string[] = [];
        expect(
          convert({
            [Symbol.toPrimitive](hint: string) {
              hints.push(hint);
              return "a\ud800";
            },
          }),
        ).toBe("a\ufffd");
        expect(hints).toEqual(["string"]);
        expect(convert(-0)).toBe("0");
        expect(convert(1n)).toBe("1");
        expect(convert(null)).toBe("null");
        expect(convert(undefined)).toBe("undefined");
        const failure = new Error("coercion failed");
        expect(() =>
          convert({
            toString() {
              throw failure;
            },
          }),
        ).toThrow(failure);
      }
      const params = new FallbackParams({ q: "🔐\ud800" });
      expect(params.get("q")).toBe("🔐\ufffd");
      expect(params.toString()).toBe("q=%F0%9F%94%90%EF%BF%BD");
      expect(fallbackSerialize({ q: "🔐\ud800" })).toBe(params.toString());
    } finally {
      Object.defineProperty(String.prototype, "toWellFormed", descriptor);
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it("refreshes repeated serialization after every mutation, including empty results", () => {
    const actual = new FormParams("z=hello%20world&a=1&a=2");
    const expected = new URLSearchParams("z=hello%20world&a=1&a=2");
    const check = () => {
      expect(actual.toString()).toBe(expected.toString());
      expect(actual.toString()).toBe(expected.toString());
    };
    check();
    for (const mutate of [
      (params: FormParams | URLSearchParams) => params.append("emoji", "🔐\ud800"),
      (params: FormParams | URLSearchParams) => params.set("a", "new + value"),
      (params: FormParams | URLSearchParams) => params.set("new", ""),
      (params: FormParams | URLSearchParams) => params.delete("missing"),
      (params: FormParams | URLSearchParams) => params.delete("a", "wrong"),
      (params: FormParams | URLSearchParams) => params.delete("a", "new + value"),
      (params: FormParams | URLSearchParams) => params.sort(),
      (params: FormParams | URLSearchParams) => {
        const keys = [...params.keys()];
        for (const key of keys) params.delete(key);
      },
      (params: FormParams | URLSearchParams) => params.append("", ""),
    ]) {
      mutate(actual);
      mutate(expected);
      check();
    }
    expect(new FormParams().toString()).toBe("");
  });

  it("invalidates serialization after coercion that reenters toString", () => {
    for (const operation of ["append", "set", "delete"] as const) {
      const params = new FormParams("a=1");
      const name = {
        toString() {
          expect(params.toString()).toBe("a=1");
          return "a";
        },
      };
      if (operation === "delete") params.delete(name);
      else params[operation](name, "2");
      expect(params.toString()).toBe(
        operation === "delete" ? "" : operation === "append" ? "a=1&a=2" : "a=2",
      );
    }
    const params = new FormParams("a=1");
    expect(params.toString()).toBe("a=1");
    expect(() => params.set("a", Symbol())).toThrow(TypeError);
    expect(params.toString()).toBe("a=1");
    expect(() =>
      params.append("b", {
        toString() {
          params.append("side", "effect");
          expect(params.toString()).toBe("a=1&side=effect");
          throw new Error("coercion failed");
        },
      }),
    ).toThrow("coercion failed");
    expect(params.toString()).toBe("a=1&side=effect");
  });

  it("parses forgiving form input and preserves repeated keys", () => {
    for (const input of [
      "",
      "?a=1&a=2&empty&=x",
      "&&a=b=c&&",
      "q=a+b%2Bc",
      "%zz=%E0%A4%A&x=%FF",
      "🔐=\ud800",
      "a=%00%EF%BB%BF",
    ]) {
      same(new FormParams(input), new URLSearchParams(input));
    }
  });

  it("preserves query-auth semantics across decoding, set, and serialization", () => {
    for (const input of [
      "",
      "?",
      "&&",
      "flag&=value&empty=&tail&",
      "tag=a&tag=b&q=hello+world&unicode=%F0%9F%94%90",
      "api-key=old&tag=a&api%2Dkey=duplicate&tail=1",
      "q=%20+%2b%25%26%3d&bad=%FF&bom=%EF%BB%BF",
      "?api-key=%ED%A0%80&literal=🔐&q=\ud800",
    ]) {
      const actual = new FormParams(input);
      const expected = new URLSearchParams(input);
      const iterator = actual.entries();
      actual.set("api-key", "test + 🔐\ud800");
      expected.set("api-key", "test + 🔐\ud800");
      same(actual, expected);
      expect([...iterator]).toEqual([...expected]);
      actual.delete("api-key");
      expected.delete("api-key");
      same(actual, expected);
    }
  });

  it("matches native decoding for byte escapes and mixed malformed components", () => {
    const fragments = [
      "",
      "+",
      "%",
      "%2",
      "%zz",
      "%00",
      "%25",
      "%2B",
      "%26",
      "%3D",
      "%7F",
      "%80",
      "%BF",
      "%C0%AF",
      "%C2",
      "%C2%A2",
      "%E0%A4%A",
      "%ED%A0%80",
      "%EF%BB%BF",
      "%F0%9F%94%90",
      "%F4%90%80%80",
      "\ud800",
      "a=b",
      "&&",
      "?",
    ];
    for (let byte = 0; byte < 256; byte++) {
      const escaped = `%${byte.toString(16).padStart(2, "0")}`;
      const input = `${escaped}=${escaped}&q=left+${escaped}+right`;
      same(new FormParams(input), new URLSearchParams(input));
    }
    // Mixed literal Unicode is checked against UTF-8 form decoding directly:
    // Node's native parser differs for some malformed escaped byte prefixes.
    expect([...new FormParams("q=%80é&bom=%EF%BB%BF&pair=%C2é")]).toEqual([
      ["q", "\ufffdé"],
      ["bom", "\ufeff"],
      ["pair", "\ufffdé"],
    ]);
    for (const length of [4095, 4096, 4097, 100000]) {
      const input = `q=${"a".repeat(length)}%F0%9F%94%90+%FF&tail=1`;
      same(new FormParams(input), new URLSearchParams(input));
    }
    for (const left of fragments) {
      for (const right of fragments) {
        const input = `?${left}=${right}&q=${left}${right}&&tail`;
        same(new FormParams(input), new URLSearchParams(input));
      }
    }
  });

  it("checks the entries receiver immediately and keeps each yielded tuple independent", () => {
    expect(() => FormParams.prototype.entries.call({} as FormParams)).toThrow(TypeError);
    const params = new FormParams("a=1&b=2");
    const iterator = params.entries();
    params.append("c", "3");
    const first = iterator.next().value!;
    first[0] = "changed";
    expect(params.get("a")).toBe("1");
    expect([...iterator]).toEqual([
      ["b", "2"],
      ["c", "3"],
    ]);
    params.append("d", "4");
    expect(iterator.next()).toEqual({ value: undefined, done: true });
    const closed = params.entries();
    for (const _pair of closed) break;
    expect(closed.next()).toEqual({ value: ["b", "2"], done: false });
  });

  it("constructs from records, iterables and independent copies", () => {
    for (const input of [
      { nil: null, array: [1, 2], missing: undefined },
      { "\ud800": "first", "\ufffd": "last" },
      [
        ["a", "1"],
        ["a", "2"],
      ],
      new Map([["q", "hello 🔐"]]),
    ])
      same(new FormParams(input), new URLSearchParams(input as unknown as Record<string, string>));
    const original = new FormParams("a=1&a=2");
    const copy = new FormParams(original);
    original.set("a", "new");
    expect(copy.toString()).toBe("a=1&a=2");
    expect(serializeForm(copy)).toBe(copy.toString());
  });

  it("matches mutation, lookup and optional value filtering", () => {
    const actual = new FormParams("a=1&b=2&a=3&a=1");
    const expected = new URLSearchParams(actual.toString());
    for (const params of [actual, expected]) {
      expect(params.get("missing")).toBeNull();
      expect(params.getAll("a")).toEqual(["1", "3", "1"]);
      expect(params.has("a", "3")).toBe(true);
      expect(params.has("a", undefined)).toBe(true);
      params.delete("a", "1");
      params.append("a", "4");
      params.set("a", "5");
      params.set("new", "6");
      params.delete("b", undefined);
    }
    same(actual, expected);
  });

  it("looks up every position across unrolled blocks and tails", () => {
    for (let length = 0; length <= 17; length++) {
      const input: [string, string][] = Array.from({ length }, (_, i) => [`key${i}`, `${i}`]);
      const actual = new FormParams(input);
      const expected = new URLSearchParams(input);
      for (let i = 0; i <= length; i++) {
        const key = `key${i}`;
        expect(actual.get(key)).toBe(expected.get(key));
        expect(actual.has(key)).toBe(expected.has(key));
        expect(actual.has(key, `${i}`)).toBe(expected.has(key, `${i}`));
        expect(actual.has(key, "missing")).toBe(expected.has(key, "missing"));
        expect(actual.has(key, undefined)).toBe(expected.has(key, undefined));
      }
      actual.append("key0", "duplicate");
      expected.append("key0", "duplicate");
      expect(actual.get("key0")).toBe(expected.get("key0"));
      expect(actual.has("key0", "duplicate")).toBe(true);
    }
  });

  it("compacts duplicate-heavy mutations without changing survivor order or live storage", () => {
    const input: [string, string][] = Array.from({ length: 256 }, (_, i) => [
      i % 2 ? "keep" : "tag",
      `${i}`,
    ]);
    for (const operation of ["set", "delete", "filtered-delete"] as const) {
      const actual = new FormParams(input);
      const expected = new URLSearchParams(input);
      const iterator = actual.entries();
      iterator.next();
      for (const params of [actual, expected]) {
        if (operation === "set") params.set("tag", "new");
        else if (operation === "delete") params.delete("tag");
        else params.delete("tag", "128");
      }
      same(actual, expected);
      expect([...iterator]).toEqual([...expected].slice(1));
    }
  });

  it("preserves prefixes, live iterators and cached output during targeted mutations", () => {
    for (const key of ["a", "b", "c", "missing"]) {
      for (const operation of ["set", "delete", "filtered-delete", "no-op-delete"] as const) {
        const actual = new FormParams("a=1&b=2&c=3&b=4");
        const expected = new URLSearchParams(actual.toString());
        const iterator = actual.entries();
        iterator.next();
        for (const params of [actual, expected]) {
          if (operation === "set") params.set(key, "2");
          else if (operation === "delete") params.delete(key);
          else params.delete(key, operation === "filtered-delete" ? "4" : "absent");
        }
        same(actual, expected);
        expect([...iterator]).toEqual([...expected].slice(1));
        expect(actual.toString()).toBe(expected.toString());
      }
    }
    const params = new FormParams("a=1");
    expect(params.toString()).toBe("a=1");
    params.set("a", "1");
    expect(params.toString()).toBe("a=1");
    params.delete("a", {
      toString() {
        params.set("a", "2");
        expect(params.toString()).toBe("a=2");
        return "2";
      },
    });
    expect(params.toString()).toBe("");
  });

  it("matches mixed mutations, sorting and iteration on compact storage", () => {
    const actual = new FormParams();
    const expected = new URLSearchParams();
    let seed = 917;
    for (let i = 0; i < 600; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const key = ["a", "b", "", "🔐", "\ud800"][seed % 5]!;
      const value = `${seed % 17}`;
      for (const params of [actual, expected]) {
        switch ((seed >>> 8) % 6) {
          case 0:
            params.append(key, value);
            break;
          case 1:
            params.set(key, value);
            break;
          case 2:
            params.delete(key);
            break;
          case 3:
            params.delete(key, value);
            break;
          case 4:
            params.sort();
            break;
          default:
            params.append(key, "");
        }
      }
      same(actual, expected);
      expect([...actual.keys()]).toEqual([...expected.keys()]);
      expect([...actual.values()]).toEqual([...expected.values()]);
      expect(actual.get(key)).toBe(expected.get(key));
      expect(actual.has(key, value)).toBe(expected.has(key, value));
    }
  });

  it("sorts stably by UTF-16 units", () => {
    const input = "z=0&a=first&%EE%80%80=1&%F0%90%80%80=2&a=second";
    const actual = new FormParams(input);
    const expected = new URLSearchParams(input);
    actual.sort();
    expected.sort();
    same(actual, expected);
  });

  it("repairs surrogate boundaries without changing valid pairs or coercion", () => {
    const units = [
      "",
      "a",
      "\u0000",
      "\ud7ff",
      "\ud800",
      "\udbff",
      "\udc00",
      "\udfff",
      "\ue000",
      "🔐",
    ];
    for (const left of units) {
      for (const middle of units) {
        for (const right of units) {
          const text = left + middle + right;
          expect(usv(text)).toBe(new URLSearchParams([["q", text]]).get("q"));
        }
      }
    }
    expect(() => usv(Symbol())).toThrow(TypeError);
    const hints: string[] = [];
    expect(
      usv({
        [Symbol.toPrimitive](hint: string) {
          hints.push(hint);
          return "a\ud800";
        },
      }),
    ).toBe("a\ufffd");
    expect(hints).toEqual(["string"]);
  });

  it("repairs dense malformed strings across output block boundaries", () => {
    for (const length of [63, 64, 65, 127, 128, 129, 1023, 1024, 1025, 4097]) {
      for (const boundary of [127, 128, 129, 255, 256, 257, 1023, 1024, 1025]) {
        const text = "a\ud800b\udc00".repeat(length) + "x".repeat(boundary) + "🔐\ud800";
        expect(usv(text)).toBe(new URLSearchParams([["q", text]]).get("q"));
        const paired = "\ud800\ud800" + "a".repeat(boundary - 2) + "🔐" + "\udc00";
        expect(usv(paired)).toBe(new URLSearchParams([["q", paired]]).get("q"));
      }
    }
  });

  it("normalizes every UTF-16 unit in mutator arguments", () => {
    for (let start = 0; start < 65536; start += 256) {
      const value = String.fromCharCode(...Array.from({ length: 256 }, (_, i) => start + i));
      const actual = new FormParams();
      const expected = new URLSearchParams();
      actual.append(value, value);
      expected.append(value, value);
      same(actual, expected);
      expect(actual.has(value, value)).toBe(true);
      expect(actual.get(value)).toBe(expected.get(value));
      actual.delete(value, value);
      expected.delete(value, value);
      same(actual, expected);
    }
  });

  it("preserves string-hint conversion, order and errors before mutation", () => {
    for (const Constructor of constructors) {
      const params = new Constructor("a=1");
      const events: string[] = [];
      const key = {
        [Symbol.toPrimitive](hint: string) {
          events.push(`key:${hint}`);
          return "\ud800";
        },
      };
      const value = {
        [Symbol.toPrimitive](hint: string) {
          events.push(`value:${hint}`);
          return "🔐";
        },
      };
      params.append(key as unknown as string, value as unknown as string);
      expect(events).toEqual(["key:string", "value:string"]);
      expect(params.get("\ufffd")).toBe("🔐");
      const before = params.toString();
      expect(() => params.set("a", Symbol() as unknown as string)).toThrow(TypeError);
      expect(params.toString()).toBe(before);
      expect(() => params.has(Symbol() as unknown as string)).toThrow(TypeError);
      expect(() => params.delete("missing", Symbol() as unknown as string)).toThrow(TypeError);
    }
  });

  it("requires method arguments but accepts explicit undefined", () => {
    for (const Constructor of constructors) {
      const params = new Constructor();
      for (const name of ["append", "set", "get", "getAll", "has", "delete"] as const) {
        expect(() => Reflect.apply(params[name], params, [])).toThrow(TypeError);
      }
      expect(() => Reflect.apply(params.append, params, ["a"])).toThrow(TypeError);
      params.append(undefined as unknown as string, undefined as unknown as string);
      expect(params.toString()).toBe("undefined=undefined");
    }
  });

  it("keeps iterators live across deletion, append, set and sort", () => {
    function run(
      Constructor: typeof FormParams | typeof URLSearchParams,
      kind: "entries" | "keys" | "values",
    ) {
      const params = new Constructor("b=1&a=2&b=3");
      const iterator = params[kind]();
      const seen: unknown[] = [iterator.next()];
      params.delete("b", "1");
      params.append("c", "4");
      seen.push(iterator.next());
      params.set("b", "5");
      params.sort();
      seen.push(...iterator);
      return seen;
    }
    for (const kind of ["entries", "keys", "values"] as const) {
      expect(run(FormParams, kind)).toEqual(run(URLSearchParams, kind));
    }
    const params = new FormParams("a=1");
    const exhausted = params.keys();
    expect([...exhausted]).toEqual(["a"]);
    params.append("late", "6");
    expect(exhausted.next().done).toBe(true);
    const pair = params.entries().next().value!;
    pair[1] = "changed";
    expect(params.get("a")).toBe("1");
  });

  it("matches forEach mutation and callback receiver", () => {
    function run(Constructor: typeof FormParams | typeof URLSearchParams) {
      const params = new Constructor("a=1&b=2&c=3");
      const receiver = {};
      const seen: string[][] = [];
      params.forEach(function (this: unknown, value, key, parent) {
        expect(this).toBe(receiver);
        expect(parent).toBe(params);
        seen.push([key, value]);
        if (key === "a") {
          params.delete("a");
          params.append("d", "4");
        }
      }, receiver);
      expect(() => params.forEach(null as never)).toThrow(TypeError);
      return seen;
    }
    expect(run(FormParams)).toEqual(run(URLSearchParams));
  });

  it("decodes all escaped bytes and deterministic malformed UTF-8 sequences", () => {
    for (let byte = 0; byte < 256; byte++) {
      const hex = byte.toString(16).padStart(2, "0");
      for (const value of [`%${hex}`, `%E0%${hex}%80`, `%F0%90%${hex}%80`, `%${hex}%EF%BB%BF`]) {
        same(new FormParams(`x=${value}`), new URLSearchParams(`x=${value}`));
      }
    }
    let seed = 12345;
    for (let batch = 0; batch < 256; batch++) {
      let value = "";
      for (let i = 0; i < 24; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        value += `%${(seed >>> 24).toString(16).padStart(2, "0")}`;
      }
      same(new FormParams(`x=${value}`), new URLSearchParams(`x=${value}`));
    }
  });

  it("honors array iterators and pair mutations during iteration", () => {
    function run(Constructor: typeof FormParams | typeof URLSearchParams) {
      const events: string[] = [];
      const pair: unknown[] = [undefined, "initial"];
      Object.defineProperty(pair, 0, {
        get() {
          events.push("key");
          pair[1] = "value";
          return {
            toString() {
              events.push("coerce");
              return "name";
            },
          };
        },
      });
      const input = [["ignored", "entry"]];
      Object.defineProperty(input, Symbol.iterator, {
        get() {
          events.push("iterator");
          return function* () {
            events.push("start");
            yield pair;
            events.push("end");
          };
        },
      });
      const params = new Constructor(input);
      return { entries: [...params], events };
    }
    expect(run(FormParams).entries).toEqual(run(URLSearchParams).entries);
    expect(run(FormParams)).toEqual({
      entries: [["name", "value"]],
      events: ["iterator", "start", "key", "coerce", "end"],
    });
    const pair = ["unused", "unused"];
    Object.defineProperty(pair, Symbol.iterator, {
      value: function* () {
        yield "actual";
        yield "value";
      },
    });
    expect([...new FormParams([pair])]).toEqual([["actual", "value"]]);
  });

  it("consumes custom pair iterators before coercion without reading them twice", () => {
    for (const size of [0, 1, 2, 3, 8]) {
      const events: string[] = [];
      const entry = {
        *[Symbol.iterator]() {
          for (let i = 0; i < size; i++) {
            events.push(`read:${i}`);
            yield {
              toString() {
                events.push(`coerce:${i}`);
                return `${i}`;
              },
            };
          }
          events.push("end");
        },
      };
      if (size === 2) {
        expect(new FormParams([entry]).toString()).toBe("0=1");
        expect(events).toEqual(["read:0", "read:1", "end", "coerce:0", "coerce:1"]);
      } else {
        expect(() => new FormParams([entry])).toThrow(TypeError);
        expect(events).toEqual([...Array.from({ length: size }, (_, i) => `read:${i}`), "end"]);
      }
    }
    const pair = ["a", "b"];
    const params = new FormParams([pair]);
    pair[1] = "changed";
    expect(params.toString()).toBe("a=b");
  });

  it("closes the outer iterator on conversion errors and preserves coercion order", () => {
    function run(Constructor: typeof FormParams | typeof URLSearchParams) {
      const events: string[] = [];
      const input = {
        *[Symbol.iterator]() {
          try {
            yield [
              {
                toString() {
                  events.push("key");
                  return "a";
                },
              },
              {
                toString() {
                  events.push("value");
                  return "b";
                },
              },
            ];
            yield ["bad", Symbol()];
          } finally {
            events.push("closed");
          }
        },
      };
      expect(() => new Constructor(input as never)).toThrow(TypeError);
      return events;
    }
    expect(run(FormParams)).toEqual(["key", "value", "closed"]);
    expect(run(URLSearchParams).slice(0, 2)).toEqual(["key", "value"]);
  });

  it("does not depend on the global URLSearchParams constructor", () => {
    vi.stubGlobal("URLSearchParams", undefined);
    try {
      const params = new FormParams("x=%FF&x=hello+world&bom=%EF%BB%BF");
      expect(params.getAll("x")).toEqual(["\ufffd", "hello world"]);
      expect(params.get("bom")).toBe("\ufeff");
      params.append("🔐", "\ud800");
      expect(serializeForm(params)).toBe(params.toString());
      expect(serializeForm({ "\ud800": "first", "\ufffd": "last" })).toBe("%EF%BF%BD=last");
      expect(new FormParams({ a: [1, 2] }).toString()).toBe("a=1%2C2");
      expect(serializeForm({ payload: "Привет 🔐".repeat(256) })).toContain("payload=%D0");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("propagates constructor coercion and iterable errors", () => {
    for (const input of [
      { x: Symbol() },
      { [Symbol()]: "x" },
      [["one"]],
      { [Symbol.iterator]: 42 },
    ]) {
      for (const Constructor of constructors) {
        expect(() => new Constructor(input as never)).toThrow(TypeError);
      }
    }
  });
});
