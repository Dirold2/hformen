import { describe, expect, it } from "vitest";
import { serializeForm } from "../src/index.js";

function native(body: object): string {
  return new URLSearchParams(body as Record<string, string>).toString();
}

function matches(body: object): void {
  expect(serializeForm(body)).toBe(native(body));
}

describe("serializeForm", () => {
  it("encodes form components rather than URI components", () => {
    expect(serializeForm({ q: "hello world", punctuation: "~!*'()", tags: ["a", "b"] })).toBe(
      "q=hello+world&punctuation=%7E%21*%27%28%29&tags=a%2Cb",
    );
  });

  it("matches long mixed values without truncation or boundary corruption", () => {
    for (const repeat of [1, 16, 256]) {
      matches({
        payload: JSON.stringify({
          text: "ASCII safe-._* 0123 & = + % ~ ' \" Привет 世界 🔐 \ud800".repeat(repeat),
          end: "\udfff",
        }),
      });
      matches({ payload: ("safeASCII" + "\ud800" + "\udc00" + "\udfff").repeat(repeat) });
    }
  });

  it("matches records, primitives as values, and property ordering", () => {
    for (const body of [
      {},
      { "": "", "a&=+%": "\u0000\r\n", unicode: "Привет 🔐" },
      { nil: null, missing: undefined, bool: true, number: 42, array: [1, 2] },
      { bigint: 123n, nan: NaN, infinity: Infinity, negativeZero: -0 },
      { 10: "ten", 2: "two", first: "first" },
      Object.assign(Object.create(null), { own: "yes", __proto__: "value" }),
    ])
      matches(body);
    const inherited = Object.create({ ignored: "value" });
    Object.assign(inherited, { own: "yes" });
    Object.defineProperty(inherited, "hidden", { value: "no" });
    matches(inherited);
  });

  it("delegates iterable inputs and preserves repeated keys", () => {
    matches([
      ["a", "1"],
      ["a", "2"],
    ]);
    matches(new Map([["q", "hello world"]]));
    matches(new URLSearchParams("a=1&a=2"));
  });

  it("preserves malformed-key normalization and collisions", () => {
    for (const key of ["🔐", "a🔐b", "😀🔐", "\ud800x", "x\udfff", "\ud800\ud800\udc00"]) {
      matches({ [key]: "Привет 🔐", "\ufffd": "replacement" });
    }
    matches({ "\ud800": "first", "\udfff": "second", "\ufffd": "last", "🔐": "emoji" });
  });

  it("matches every UTF-16 code unit as a value", () => {
    for (let start = 0; start < 65536; start += 256) {
      matches(
        Object.fromEntries(
          Array.from({ length: 256 }, (_, i) => [`field${i}`, String.fromCharCode(start + i)]),
        ),
      );
    }
  });

  it("matches deterministic generated Unicode keys and values", () => {
    let seed = 0x12345678;
    const unit = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed & 0xffff;
    };
    for (let batch = 0; batch < 32; batch++) {
      const body: Record<string, unknown> = Object.create(null);
      for (let i = 0; i < 32; i++) {
        body[`${i}${String.fromCharCode(...Array.from({ length: 8 }, unit))}`] =
          String.fromCharCode(...Array.from({ length: 16 }, unit));
      }
      matches(body);
    }
  });

  it("uses string-hint coercion and reads getters once in native order", () => {
    const events: string[] = [];
    const body = {
      get first() {
        events.push("get first");
        return {
          [Symbol.toPrimitive](hint: string) {
            events.push(hint);
            return "a + 🔐";
          },
        };
      },
      get second() {
        events.push("get second");
        return "2";
      },
    };
    const expected = native(body);
    const expectedEvents = events.splice(0);
    expect(serializeForm(body)).toBe(expected);
    expect(events).toEqual(expectedEvents);
  });

  it("observes property deletion and enumerability changes from getters", () => {
    const make = () => {
      const body: Record<string, unknown> = {
        get first() {
          delete body.second;
          Object.defineProperty(body, "third", { enumerable: false });
          body.late = "not in initial keys";
          return "1";
        },
        second: "2",
        third: "3",
      };
      return body;
    };
    expect(serializeForm(make())).toBe(native(make()));
  });

  it("propagates conversion errors and native iterable errors", () => {
    for (const body of [
      { value: Symbol("invalid") },
      { [Symbol("key")]: "value" },
      { [Symbol.iterator]: undefined, id: "1" },
      [["too-short"]],
      { [Symbol.iterator]: 42 },
    ]) {
      expect(() => native(body)).toThrow(TypeError);
      expect(() => serializeForm(body)).toThrow(TypeError);
    }
    const error = new Error("getter failure");
    const body = {
      get value() {
        throw error;
      },
    };
    expect(() => serializeForm(body)).toThrow(error);
  });

  it("preserves coercion order and side effects across record and native paths", () => {
    const make = (fallback: boolean) => {
      const events: string[] = [];
      const body: Record<string, unknown> = {
        get first() {
          events.push("get first");
          return {
            [Symbol.toPrimitive](hint: string) {
              events.push(hint);
              body.second = "new + 🔐";
              return "1";
            },
          };
        },
        second: "old",
      };
      if (fallback) {
        body["\ud800"] = "first";
        body["\ufffd"] = "last";
      }
      return { body, events };
    };
    for (const fallback of [false, true]) {
      const actual = make(fallback);
      const expected = make(fallback);
      expect(serializeForm(actual.body)).toBe(native(expected.body));
      expect(actual.events).toEqual(expected.events);
      expect(actual.events).toEqual(["get first", "string"]);
    }
  });

  it("stops after coercion errors on either path", () => {
    for (const fallback of [false, true]) {
      const error = new Error("coercion failed");
      let accessed = false;
      const body: Record<string, unknown> = {
        first: {
          [Symbol.toPrimitive]() {
            throw error;
          },
        },
        get second() {
          accessed = true;
          return "unexpected";
        },
      };
      if (fallback) body["\ud800"] = "fallback";
      expect(() => serializeForm(body)).toThrow(error);
      expect(accessed).toBe(false);
    }
  });

  it("does not read enumerable Symbol-key getters before native rejection", () => {
    let accessed = false;
    const body = {
      get [Symbol("key")]() {
        accessed = true;
        return "value";
      },
    };
    expect(() => serializeForm(body)).toThrow(TypeError);
    expect(accessed).toBe(false);
  });
});
