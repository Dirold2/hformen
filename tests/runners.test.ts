import { describe, expect, it } from "vitest";
import {
  bunRunner,
  browserRunner,
  denoRunner,
  detectRuntime,
  nodeRunner,
  selectRunner,
} from "../src/runners.js";
import { encodeFormComponent } from "../src/encode.js";

const runners = [nodeRunner, bunRunner, denoRunner, browserRunner];
describe("internal runtime runners", () => {
  it("selects deterministically and prioritizes compatible runtimes", () => {
    expect(detectRuntime({ Bun: { version: "1" }, process: { versions: { node: "1" } } })).toBe(
      "bun",
    );
    expect(
      detectRuntime({ Deno: { version: { deno: "2" } }, process: { versions: { node: "1" } } }),
    ).toBe("deno");
    expect(detectRuntime({ process: { versions: { node: "1" } } })).toBe("node");
    expect(selectRunner("other")).toBe(encodeFormComponent);
  });

  it("detects browser windows and workers without user-agent sniffing", () => {
    const document = { createElement() {} };
    const WorkerGlobalScope = function WorkerGlobalScope() {};
    expect(detectRuntime({ document })).toBe("browser");
    expect(detectRuntime({ WorkerGlobalScope })).toBe("browser");
    expect(detectRuntime({})).toBe("other");
    expect(detectRuntime({ document: {} })).toBe("other");
    expect(detectRuntime({ WorkerGlobalScope: {} })).toBe("other");
    expect(detectRuntime({ document, process: { versions: { node: "1" } } })).toBe("node");
    expect(detectRuntime({ WorkerGlobalScope, Bun: { version: "1" } })).toBe("bun");
    expect(detectRuntime({ WorkerGlobalScope, Deno: { version: { deno: "2" } } })).toBe("deno");
    expect(selectRunner("browser")).toBe(browserRunner);
  });

  it("matches form encoding across thresholds and malformed Unicode", () => {
    for (const size of [0, 1, 255, 256, 257, 1023, 1024, 1025, 4096]) {
      for (const unit of ["a", " +&=~", "Привет🔐", "\ud800x\udfff", "\ud800\udc00"]) {
        const value = unit.repeat(Math.ceil(size / unit.length)).slice(0, size);
        const expected = new URLSearchParams([["", value]]).toString().slice(1);
        for (const runner of runners) expect(runner(value)).toBe(expected);
      }
    }
  });
});
