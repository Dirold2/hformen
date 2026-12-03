import { usv } from "./convert.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

/**
 * @ru Преобразует ASCII-код шестнадцатеричной цифры в число.
 * @en Converts an ASCII hexadecimal digit code to a number.
 * @param code - The character code to inspect.
 * @returns A value from 0 to 15, or -1 for a non-hexadecimal character.
 */
function hex(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 70) return code - 55;
  if (code >= 97 && code <= 102) return code - 87;
  return -1;
}

/**
 * @ru Проверяет полноту percent-последовательностей UTF-8 и допустимость кодовых точек.
 * Исключает избыточные кодировки, суррогаты и значения выше U+10FFFF.
 * @en Validates complete percent-encoded UTF-8 sequences and Unicode scalar values.
 * Rejects overlong encodings, surrogates, and values above U+10FFFF.
 */
const VALID_ESCAPES =
  /^(?:[^%]|%[0-7][\dA-Fa-f]|%[Cc][2-9A-Fa-f]%[89ABab][\dA-Fa-f]|%[Dd][\dA-Fa-f]%[89ABab][\dA-Fa-f]|%[Ee]0%[ABab][\dA-Fa-f]%[89ABab][\dA-Fa-f]|%[Ee][1-9ABabEFef](?:%[89ABab][\dA-Fa-f]){2}|%[Ee][Dd]%[89][\dA-Fa-f]%[89ABab][\dA-Fa-f]|%[Ff]0%[9ABab][\dA-Fa-f](?:%[89ABab][\dA-Fa-f]){2}|%[Ff][1-3](?:%[89ABab][\dA-Fa-f]){3}|%[Ff]4%8[\dA-Fa-f](?:%[89ABab][\dA-Fa-f]){2})*$/;

/**
 * @ru Декодирует компонент формы: + в пробел, %HH в байты UTF-8 с заменой ошибок.
 * @en Decodes a form component: + becomes a space and %HH becomes UTF-8 bytes with replacement decoding.
 * @param value - The USVString component to decode.
 * @returns The decoded component; malformed percent escapes remain literal.
 */
function decode(value: string): string {
  const text = value.includes("+") ? value.replaceAll("+", " ") : value;
  if (!text.includes("%")) return text;
  return text.length <= 4096 && VALID_ESCAPES.test(text)
    ? decodeURIComponent(text)
    : decodeForgiving(text);
}

/**
 * @ru Декодирует percent-байты с заменой некорректного UTF-8 и сохранением U+FEFF.
 * Некорректные escape остаются буквальными; + должен быть заменён вызывающим кодом.
 * @en Decodes percent-encoded bytes with UTF-8 replacement decoding, preserving U+FEFF.
 * Malformed escapes remain literal; the caller must replace + beforehand.
 * @param value - The USVString component after plus-to-space conversion.
 * @returns The decoded component without throwing for malformed UTF-8.
 */
function decodeForgiving(value: string): string {
  const input = encoder.encode(value);
  let length = 0;
  for (let i = 0; i < input.length; i++) {
    if (input[i] === 37 && i + 2 < input.length) {
      const high = hex(input[i + 1]!);
      const low = hex(input[i + 2]!);
      if (high !== -1 && low !== -1) {
        input[length++] = (high << 4) | low;
        i += 2;
        continue;
      }
    }
    input[length++] = input[i]!;
  }
  return decoder.decode(input.subarray(0, length));
}

/**
 * @ru Разбирает строку формы за один проход, сохраняя порядок и дубликаты.
 * Ведущий ? и пустые сегменты игнорируются; пару разделяет только первый =.
 * @en Parses a form string in one pass, preserving order and duplicates.
 * A leading ? and empty segments are ignored; only the first = separates a pair.
 * @param value - The USVString form input.
 * @param keys - Receives decoded keys, or a callback receiving each key and value.
 * @param values - Receives decoded values when keys is an array.
 */
export function parseForm(value: string, append: (key: string, value: string) => void): void;
export function parseForm(value: string, keys: string[], values: string[]): void;
export function parseForm(
  value: string,
  keys: string[] | ((key: string, value: string) => void),
  values?: string[],
): void {
  const length = value.length;
  let start = value.startsWith("?") ? 1 : 0;
  let equals = -1;
  let keyEscaped = false;
  let valueEscaped = false;
  for (let i = start; i <= length; i++) {
    const code = i === length ? 38 : value.charCodeAt(i);
    if (i === length || code === 38) {
      if (i > start) {
        const keyEnd = equals < 0 ? i : equals;
        const key = value.slice(start, keyEnd);
        const text = equals < 0 ? "" : value.slice(equals + 1, i);
        const decodedKey = keyEscaped ? decode(key) : key;
        const decodedValue = valueEscaped ? decode(text) : text;
        if (typeof keys === "function") keys(decodedKey, decodedValue);
        else {
          keys.push(decodedKey);
          values!.push(decodedValue);
        }
      }
      start = i + 1;
      equals = -1;
      keyEscaped = valueEscaped = false;
    } else if (code === 61 && equals < 0) {
      equals = i;
    } else if (code === 43 || code === 37) {
      if (equals < 0) keyEscaped = true;
      else valueEscaped = true;
    }
  }
}

/**
 * @ru Синхронно разбирает строку формы, передавая пары в callback без создания коллекции.
 * Сохраняет порядок и дубликаты; игнорирует один ведущий ? и пустые сегменты.
 * @en Synchronously parses a form string, passing pairs to a callback without creating a collection.
 * Preserves order and duplicates; ignores one leading ? and empty segments.
 * @param input - Input coerced once to USVString with a string hint; not a full URL.
 * @param append - Called with each decoded key and value, in that order. Return values are ignored.
 * @throws {TypeError} If append is not callable or input string coercion fails.
 * @throws Propagates callback errors immediately, without visiting subsequent pairs.
 */
export function visitForm(input: unknown, append: (key: string, value: string) => void): void {
  if (typeof append !== "function") throw new TypeError("Callback must be callable");
  parseForm(usv(input), append);
}
