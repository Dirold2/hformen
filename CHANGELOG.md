# Changelog

## [0.1.3] - 2026-12-03

### Added

- `visitForm(input, append)` synchronously visits decoded key/value pairs without constructing `FormParams`, its storage arrays, or pair tuples. It shares the existing parser and forgiving decoder, preserving order, duplicates, USVString coercion, and leading `?` handling.
- Regression tests for callback validation, coercion, malformed escapes and UTF-8, reentrant parsing, and immediate callback error propagation.
- Query-dictionary collection benchmarks comparing direct visiting with `FormParams.forEach()` and native `URLSearchParams`.

## [0.1.2] - 2026-12-03

### Performance

- Parse string inputs directly into the parallel key/value arrays, without allocating a constructor callback or invoking it for every pair. Record and iterable conversion keep the existing callback path.
- Skip redundant escape detection for components already marked by the parser, and replace plus signs with `replaceAll` before percent decoding.
- Avoid reading a UTF-16 code unit beyond the input boundary at the final pair.

### Tests

- Cover query-auth parsing, `set`, duplicate removal, serialization, live iteration, malformed escapes, Unicode, and lone surrogates against the native baseline.
- Add `params-query-auth` to the existing benchmark for the complete parse → set → serialize operation.
- All 43 tests pass in Node, Bun, and Deno. Browser performance has not been measured for these changes.

## [0.1.1] - 2026-12-03

### Performance

- Parse form strings in a single pass, detecting pair boundaries, the first `=`, and `+`/`%` in keys and values without allocating an intermediate `split("&")` array.
- Return components without escapes directly. Replacing `+` with a space no longer requires a UTF-8 buffer.
- Decode valid percent-encoded UTF-8 with `decodeURIComponent` after validation, without using exceptions to select the decoding path.
- Keep the forgiving `TextEncoder`/`TextDecoder` path for malformed percent escapes, invalid UTF-8, and components longer than 4096 UTF-16 code units. The length limit bounds regular-expression stack usage.
- Use a dedicated pair iterator class with shared prototype methods instead of creating closures for each traversal. Preserve live iteration, independent entry arrays, resuming after `break`, and permanent exhaustion after `done`.

### Compatibility and tests

- No public API changes. Production code does not use native `URLSearchParams`.
- Preserve pair order and duplicates, leading `?` handling, empty segments, `+` conversion, percent decoding, and replacement decoding of invalid UTF-8.
- Add coverage for all individual escaped bytes, combinations of malformed components, mixed literal Unicode and escaped bytes, long inputs, and pair iterator behavior.
- All 42 tests passed in Node, Bun, and Deno. Type checking, linting, build, and `git diff --check` passed.
- The current changes have not yet been validated in browsers.

## [0.1.0] - 2026-12-03

Initial published release.

- `serializeForm()` for serializing records and iterable pairs as `application/x-www-form-urlencoded`.
- `encodeFormComponent()` for encoding an individual string form component.
- `FormParams` for parsing form strings, preserving duplicate keys, lookups, mutations, sorting, iteration, and serialization.
- Parallel key/value arrays and cached repeated `toString()` output, invalidated by mutations.
- USVString conversion with a single string-hint coercion and lone surrogate replacement. When available, native `toWellFormed()` handles strings of at least 64 UTF-16 code units; other inputs use the internal implementation.
- A shared TypeScript encoder with deterministic runtime runner selection at module initialization.
- ESM and TypeScript declarations with no runtime dependencies; English and Russian documentation.

`FormParams` is not a native `URLSearchParams`, is not linked to `URL.searchParams`, and must not rely on automatic body detection in `fetch`. Send its serialized string and set `Content-Type` explicitly.
