const nativeToWellFormed = (String.prototype as { toWellFormed?: (this: string) => string })
  .toWellFormed;

/**
 * @ru Нормализованная пара ключа и значения формы.
 * @en A normalized form key/value pair.
 */
export type Pair = [string, string];

/**
 * @ru Преобразует значение в USVString со строковой подсказкой и заменой одиночных суррогатов.
 * @en Converts a value to USVString using string-hint coercion and lone surrogate replacement.
 * @param value - The value to normalize.
 * @returns A string containing no unpaired UTF-16 surrogates.
 * @throws {TypeError} If string coercion fails, including Symbol inputs.
 */
export function usv(value: unknown): string {
  const text = `${value}`;
  if (text.length >= 64 && typeof nativeToWellFormed === "function") {
    return nativeToWellFormed.call(text);
  }
  const length = text.length;
  for (let i = 0; i < length; i++) {
    const code = text.charCodeAt(i);
    if ((code & 0xf800) !== 0xd800) continue;
    if (code <= 0xdbff && i + 1 < length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      i++;
      continue;
    }
    return repairSurrogates(text, i);
  }
  return text;
}

/**
 * @ru Исправляет одиночные суррогаты начиная с первого некорректного кодового элемента.
 * @en Repairs lone surrogates starting at the first malformed code unit.
 * @param text - The original string.
 * @param first - The index of the first lone surrogate; the preceding prefix is valid.
 * @returns A well-formed string with lone surrogates replaced by U+FFFD.
 */
function repairSurrogates(text: string, first: number): string {
  let result = text.slice(0, first) + "\ufffd";
  let start = first + 1;
  const length = text.length;
  for (let i = start; i < length; i++) {
    const code = text.charCodeAt(i);
    if ((code & 0xf800) !== 0xd800) continue;
    if ((code & 0xfc00) === 0xd800 && i + 1 < length) {
      if ((text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
        i++;
        continue;
      }
    }
    if (i - first < 32 && length - first >= 64) return repairBuffer(text, first);
    result += text.slice(start, i) + "\ufffd";
    start = i + 1;
  }
  return result + text.slice(start);
}

/**
 * @ru Исправляет плотные одиночные суррогаты блоками, сохраняя пары на границах блоков.
 * @en Repairs dense lone surrogates in blocks, preserving pairs across block boundaries.
 * @param text - The original string.
 * @param first - The start of the suffix to repair; the preceding prefix is valid.
 * @returns The unchanged prefix followed by the repaired suffix.
 */
function repairBuffer(text: string, first: number): string {
  const blockSize = 128;
  const codes: number[] = [];
  codes.length = Math.min(blockSize, text.length - first);
  let result = text.slice(0, first);
  for (let offset = first; offset < text.length; offset += blockSize) {
    const count = Math.min(blockSize, text.length - offset);
    for (let j = 0; j < count; j++) {
      const i = offset + j;
      const code = text.charCodeAt(i);
      codes[j] =
        (code & 0xf800) !== 0xd800 ||
        (code <= 0xdbff
          ? i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00
          : i > 0 && (text.charCodeAt(i - 1) & 0xfc00) === 0xd800)
          ? code
          : 0xfffd;
    }
    codes.length = count;
    result += String.fromCharCode(...codes);
  }
  return result;
}

const SURROGATE_KEY = /[\uD800-\uDFFF]/;

/**
 * @ru Преобразует собственные перечисляемые свойства в пары с учётом коллизий USVString-ключей.
 * @en Converts own enumerable properties to pairs, resolving USVString key collisions.
 * @param body - The record to convert.
 * @param keys - The own-key snapshot, taken from body by default.
 * @returns Normalized pairs; colliding keys keep the first position and the last value.
 * @throws {TypeError} If an enumerable symbol key or value cannot be converted.
 */
export function recordPairs(body: object, keys = Reflect.ownKeys(body)): Pair[] {
  const pairs: Pair[] = [];
  const positions = keys.some((key) => typeof key === "string" && SURROGATE_KEY.test(key))
    ? new Map<string, number>()
    : undefined;
  for (const key of keys) {
    if (!Object.prototype.propertyIsEnumerable.call(body, key)) continue;
    const name = positions || typeof key === "symbol" ? usv(key) : key;
    const value = usv((body as Record<PropertyKey, unknown>)[key]);
    if (!positions) {
      pairs.push([name, value]);
      continue;
    }
    const index = positions.get(name);
    if (index === undefined) {
      positions.set(name, pairs.length);
      pairs.push([name, value]);
    } else pairs[index]![1] = value;
  }
  return pairs;
}

/**
 * @ru Собирает нормализованные пары из записи или итерируемого объекта.
 * @en Collects normalized pairs from a record or iterable object.
 * @param body - The input object to convert.
 * @returns A new array of USVString key/value pairs.
 * @throws {TypeError} If coercion fails or iterable entries are malformed.
 */
export function objectPairs(body: object): Pair[] {
  const pairs: Pair[] = [];
  visitPairs(body, (key, value) => pairs.push([key, value]));
  return pairs;
}

/**
 * @ru Передаёт нормализованные пары в callback с сохранением порядка чтения и преобразования.
 * @en Passes normalized pairs to a callback, preserving read and coercion order.
 * @param body - A record or iterable of two-item entries.
 * @param append - Receives each normalized key and value in order.
 * @throws {TypeError} If coercion fails or the iterable structure is invalid.
 */
export function visitPairs(body: object, append: (key: string, value: string) => void): void {
  const method = (body as { [Symbol.iterator]?: unknown })[Symbol.iterator];
  if (method == null) {
    const keys = Reflect.ownKeys(body);
    if (keys.some((key) => typeof key === "string" && SURROGATE_KEY.test(key))) {
      for (const [key, value] of recordPairs(body, keys)) append(key, value);
    } else {
      for (const key of keys) {
        if (!Object.prototype.propertyIsEnumerable.call(body, key)) continue;
        const name = typeof key === "symbol" ? usv(key) : key;
        append(name, usv((body as Record<PropertyKey, unknown>)[key]));
      }
    }
    return;
  }
  if (typeof method !== "function") throw new TypeError("Iterator must be callable");
  const source = { [Symbol.iterator]: () => Reflect.apply(method, body, []) as Iterator<unknown> };
  for (const entry of source) {
    if (entry === null || (typeof entry !== "object" && typeof entry !== "function")) {
      throw new TypeError("Each pair must be an iterable object");
    }
    let count = 0;
    let key: unknown;
    let value: unknown;
    for (const item of entry as Iterable<unknown>) {
      if (count === 0) key = item;
      else if (count === 1) value = item;
      count++;
    }
    if (count !== 2) throw new TypeError("Each pair must contain exactly two items");
    append(usv(key), usv(value));
  }
}
