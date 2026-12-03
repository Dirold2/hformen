const SAFE_ASCII = new Uint8Array(128);
for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789*-._") {
  SAFE_ASCII[char.charCodeAt(0)] = 1;
}

const HEX_BYTES = Array.from(
  { length: 256 },
  (_, byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`,
);

/**
 * @ru Кодирует строку как компонент формы: пробелы в +, остальные небезопасные символы в UTF-8 %HH.
 * Одиночные суррогаты заменяются на U+FFFD; преобразование входа в строку не выполняется.
 * @en Encodes a form component: spaces become + and other unsafe characters become UTF-8 %HH.
 * Lone surrogates are replaced with U+FFFD; the input is not coerced to a string.
 * @param value - The string component to encode.
 * @returns The encoded component, unchanged if no escaping is needed.
 */
export function encodeFormComponent(value: string): string {
  let result = "";
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    let code = value.charCodeAt(i);
    if (code < 128 && SAFE_ASCII[code]) continue;

    if (start < i) result += value.slice(start, i);
    if (code === 32) result += "+";
    else if (code < 128) result += HEX_BYTES[code];
    else if (code < 2048) {
      result += HEX_BYTES[0xc0 | (code >> 6)]! + HEX_BYTES[0x80 | (code & 63)]!;
    } else {
      if (code >= 0xd800 && code <= 0xdfff) {
        const next = value.charCodeAt(i + 1);
        if (code <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + next - 0xdc00;
          i++;
        } else code = 0xfffd;
      }
      if (code > 0xffff) {
        result +=
          HEX_BYTES[0xf0 | (code >> 18)]! +
          HEX_BYTES[0x80 | ((code >> 12) & 63)]! +
          HEX_BYTES[0x80 | ((code >> 6) & 63)]! +
          HEX_BYTES[0x80 | (code & 63)]!;
      } else {
        result +=
          HEX_BYTES[0xe0 | (code >> 12)]! +
          HEX_BYTES[0x80 | ((code >> 6) & 63)]! +
          HEX_BYTES[0x80 | (code & 63)]!;
      }
    }
    start = i + 1;
  }
  return start === 0 ? value : result + value.slice(start);
}
