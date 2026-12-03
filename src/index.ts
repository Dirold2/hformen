/**
 * @ru Публичная точка входа hformen: сериализация, изменяемые параметры и кодирование компонентов.
 * @en The hformen public entry point: serialization, mutable parameters, and component encoding.
 * @module
 */
export { serializeForm } from "./serialize.js";
export { FormParams } from "./params.js";
export type { FormParamsInit } from "./params.js";
export { encodeFormComponent } from "./encode.js";
