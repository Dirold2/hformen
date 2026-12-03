import { describe, expect, it } from "vitest";
import { FormParams, visitForm } from "../src/index.js";

function entries(input: unknown): [string, string][] {
  const result: [string, string][] = [];
  visitForm(input, (key, value) => result.push([key, value]));
  return result;
}

describe("visitForm", () => {
  it.each([
    "",
    "?",
    "&&&",
    "?a=1&a=2&b=3",
    "??a=1",
    "=first&=second&empty=&missing&&tail=",
    "a%20b=one&a+b=two&%61%20b=three",
    "a=b=c&__proto__=safe&constructor=x",
    "q=%&q=%2&q=%GG&q=%FF&q=%E2%82&q=%ED%A0%80",
    "q=%EF%BB%BF&q=%F0%9F%98%80&q=%00",
    "q=привет&q=😀&q=\ud800",
    "q=" + "a".repeat(4096) + "%E2%82%AC",
  ])("matches FormParams and native parsing for %s", (input) => {
    const expected = [...new URLSearchParams(input)];
    expect(entries(input)).toEqual(expected);
    expect(entries(input)).toEqual([...new FormParams(input)]);
  });

  it("matches all escaped bytes and deterministic mixed UTF-16 inputs", () => {
    for (let byte = 0; byte < 256; byte++) {
      const input = `k%${byte.toString(16).padStart(2, "0")}=v%${byte.toString(16).padStart(2, "0")}`;
      expect(entries(input)).toEqual([...new URLSearchParams(input)]);
    }
    const alphabet = ["a", "=", "&", "?", "+", "%", "0", "F", "é", "😀", "\ud800", "\udc00", "\0"];
    let seed = 12345;
    for (let i = 0; i < 2000; i++) {
      let input = "";
      for (let j = 0; j < i % 64; j++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        input += alphabet[seed % alphabet.length];
      }
      // Node's native parser corrupts literal non-ASCII when invalid UTF-8 escapes
      // trigger its fallback. Percent-encoding literal Unicode avoids that path's
      // Latin-1 conversion while preserving the form's UTF-8 byte sequence.
      const normalized = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
        new TextEncoder().encode(input),
      );
      const encoded = normalized.replace(/[\u0080-\u{10ffff}]/gu, encodeURIComponent);
      expect(entries(input)).toEqual([...new URLSearchParams(encoded)]);
      expect(entries(input)).toEqual([...new FormParams(input)]);
    }
  });

  it("preserves literal Unicode alongside malformed UTF-8 escapes", () => {
    expect(entries("q=é%FF")).toEqual([["q", "é\ufffd"]]);
    expect(entries("q=é%FF\udc00\0")).toEqual([["q", "é\ufffd\ufffd\0"]]);
  });

  it("coerces the input once with a string hint and replaces lone surrogates", () => {
    const hints: string[] = [];
    const input = {
      [Symbol.toPrimitive](hint: string) {
        hints.push(hint);
        return "k=\ud800";
      },
    };
    expect(entries(input)).toEqual([["k", "\ufffd"]]);
    expect(hints).toEqual(["string"]);
    expect(entries(null)).toEqual([["null", ""]]);
    expect(entries(undefined)).toEqual([["undefined", ""]]);
    expect(entries(42)).toEqual([["42", ""]]);
    expect(() => entries(Symbol())).toThrow(TypeError);
  });

  it("validates the callback even for empty input and before coercion", () => {
    let reads = 0;
    const input = {
      toString() {
        reads++;
        return "";
      },
    };
    for (const callback of [undefined, null, 42, {}]) {
      // @ts-expect-error Exercise invalid JavaScript callers.
      expect(() => visitForm("", callback)).toThrow(TypeError);
      // @ts-expect-error Exercise invalid JavaScript callers.
      expect(() => visitForm(input, callback)).toThrow(TypeError);
    }
    expect(reads).toBe(0);
  });

  it("propagates coercion and callback errors without visiting subsequent pairs", () => {
    const failure = new Error("stop");
    const input = {
      toString() {
        throw failure;
      },
    };
    expect(() => entries(input)).toThrow(failure);
    const seen: string[] = [];
    expect(() =>
      visitForm("a=1&b=2", (key) => {
        seen.push(key);
        throw failure;
      }),
    ).toThrow(failure);
    expect(seen).toEqual(["a"]);
  });

  it("is synchronous, supports reentrant parsing and ignores callback return values", () => {
    const seen: [string, string][] = [];
    const result = visitForm("a=%FF&b=%E2%82%AC", (key, value) => {
      seen.push([key, value]);
      expect(entries("inner=%ED%A0%80")).toEqual([["inner", "\ufffd\ufffd\ufffd"]]);
      return false;
    });
    expect(result).toBeUndefined();
    expect(seen).toEqual([
      ["a", "\ufffd"],
      ["b", "€"],
    ]);
  });
});
