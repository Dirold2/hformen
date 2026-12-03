/**
 * @ru Контракт кодировщика строкового компонента формы.
 * @en The string form-component encoder contract.
 */
type Encoder = (value: string) => string;
/**
 * @ru Поддерживаемые категории сред выполнения.
 * @en Supported runtime categories.
 */
type Runtime = "node" | "bun" | "deno" | "browser" | "other";
/**
 * @ru Глобальные возможности, используемые для определения среды выполнения.
 * @en Global capabilities used to identify the runtime.
 */
type RuntimeGlobals = {
    Bun?: {
        version?: unknown;
    };
    Deno?: {
        version?: {
            deno?: unknown;
        };
    };
    process?: {
        versions?: {
            node?: unknown;
            bun?: unknown;
            electron?: unknown;
        };
    };
    document?: {
        createElement?: unknown;
    };
    WorkerGlobalScope?: unknown;
};
/**
 * @ru Определяет среду по доступным глобальным возможностям, без user-agent и истории вызовов.
 * @en Detects the runtime from global capabilities, without user-agent or call history.
 * @param globals - The runtime globals to inspect.
 * @returns The detected runtime, or other for an unrecognized environment.
 */
export declare function detectRuntime(globals: RuntimeGlobals): Runtime;
/**
 * @ru Кодирует компонент для Node.js через общий TypeScript-кодировщик.
 * @en Encodes a component for Node.js using the shared TypeScript encoder.
 * @param value - The string component to encode.
 * @returns The form-encoded component.
 */
export declare function nodeRunner(value: string): string;
/**
 * @ru Кодирует компонент для Bun через общий TypeScript-кодировщик.
 * @en Encodes a component for Bun using the shared TypeScript encoder.
 * @param value - The string component to encode.
 * @returns The form-encoded component.
 */
export declare function bunRunner(value: string): string;
/**
 * @ru Кодирует компонент для Deno через общий TypeScript-кодировщик.
 * @en Encodes a component for Deno using the shared TypeScript encoder.
 * @param value - The string component to encode.
 * @returns The form-encoded component.
 */
export declare function denoRunner(value: string): string;
/**
 * @ru Кодирует компонент для браузеров и workers через общий TypeScript-кодировщик.
 * @en Encodes a component for browsers and workers using the shared TypeScript encoder.
 * @param value - The string component to encode.
 * @returns The form-encoded component.
 */
export declare function browserRunner(value: string): string;
/**
 * @ru Детерминированно выбирает кодировщик по категории среды выполнения.
 * @en Selects an encoder deterministically by runtime category.
 * @param runtime - The runtime category to select a runner for.
 * @returns The matching runner, or the shared encoder for other environments.
 */
export declare function selectRunner(runtime: Runtime): Encoder;
/**
 * @ru Кодировщик, выбранный один раз при загрузке модуля без зависимости от истории вызовов.
 * @en The encoder selected once at module initialization, independent of call history.
 */
export declare const encodeForRuntime: Encoder;
export {};
//# sourceMappingURL=runners.d.ts.map