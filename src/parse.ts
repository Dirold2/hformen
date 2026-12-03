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
 * @ru Декодирует компонент формы: + в пробел, %HH в байты UTF-8 с заменой ошибок.
 * @en Decodes a form component: + becomes a space and %HH becomes UTF-8 bytes with replacement decoding.
 * @param value - The USVString component to decode.
 * @returns The decoded component; malformed percent escapes remain literal.
 */
function decode(value: string): string {
  if (!/[+%]/.test(value)) return value;
  const input = encoder.encode(value.replace(/\+/g, " "));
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
 * @ru Разбирает строку формы, сохраняя порядок и дубликаты; ведущий ? игнорируется.
 * @en Parses a form string, preserving order and duplicates; a leading ? is ignored.
 * @param value - The USVString form input.
 * @param append - Receives each decoded key/value pair in input order.
 */
export function parseForm(value: string, append: (key: string, value: string) => void): void {
  const source = value.startsWith("?") ? value.slice(1) : value;
  for (const part of source.split("&")) {
    if (!part) continue;
    const equals = part.indexOf("=");
    if (equals === -1) append(decode(part), "");
    else append(decode(part.slice(0, equals)), decode(part.slice(equals + 1)));
  }
}
