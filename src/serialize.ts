import { objectPairs, recordPairs } from "./convert.js";
import type { Pair } from "./convert.js";
import { encodeForRuntime } from "./runners.js";

const SURROGATE_KEY = /[\uD800-\uDFFF]/;

/**
 * @ru Проверяет наличие непарного суррогата без преобразования строки.
 * @en Checks for an unpaired surrogate without converting the string.
 * @param value - The string to inspect.
 * @returns Whether the string contains a lone surrogate.
 */
function hasLoneSurrogate(value: string): boolean {
  if (!SURROGATE_KEY.test(value)) return false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
      else return true;
    } else if (code >= 0xdc00 && code <= 0xdfff) return true;
  }
  return false;
}
/**
 * @ru Сериализует нормализованные пары с сохранением порядка и дубликатов.
 * @en Serializes normalized pairs, preserving order and duplicates.
 * @param pairs - The normalized key/value pairs.
 * @returns The encoded form body.
 */
function serializePairs(pairs: Pair[]): string {
  let result = "";
  for (const [key, value] of pairs) {
    if (result) result += "&";
    result += encodeForRuntime(key) + "=" + encodeForRuntime(value);
  }
  return result;
}

/**
 * @ru Сериализует запись по заранее проверенным ключам, читая каждое значение один раз.
 * @en Serializes a record using prechecked keys, reading each value once.
 * @param body - The record to serialize.
 * @param keys - Own string keys without lone surrogates; symbols must be handled beforehand.
 * @returns The encoded form body containing enumerable properties only.
 */
function serializeRecord(body: object, keys: (string | symbol)[]): string {
  let result = "";
  for (const key of keys) {
    if (Object.prototype.propertyIsEnumerable.call(body, key)) {
      const value = `${(body as Record<string, unknown>)[key as string]}`;
      if (result) result += "&";
      result += encodeForRuntime(key as string) + "=" + encodeForRuntime(value);
    }
  }
  return result;
}

/**
 * @ru Сериализует запись или итерируемые пары как application/x-www-form-urlencoded.
 * Сохраняет семантику объектного входа URLSearchParams: coercion, массивы через запятую,
 * замену одиночных суррогатов и ошибки преобразования.
 * @en Serializes a record or iterable of pairs as application/x-www-form-urlencoded.
 * Preserves URLSearchParams object-input semantics: coercion, comma-joined arrays,
 * lone surrogate replacement, and conversion errors.
 * @param body - A record of values or an iterable of two-item entries.
 * @returns The encoded form body without a leading question mark.
 * @throws {TypeError} If input conversion fails or iterable entries are malformed.
 */
export function serializeForm(body: object): string {
  if (Symbol.iterator in body) return serializePairs(objectPairs(body));

  const keys = Reflect.ownKeys(body);
  for (const key of keys) {
    if (typeof key === "symbol" || hasLoneSurrogate(key)) {
      return serializePairs(recordPairs(body, keys));
    }
  }
  return serializeRecord(body, keys);
}
