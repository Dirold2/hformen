/**
 * @ru Кодирует строку как компонент формы: пробелы в +, остальные небезопасные символы в UTF-8 %HH.
 * Одиночные суррогаты заменяются на U+FFFD; преобразование входа в строку не выполняется.
 * @en Encodes a form component: spaces become + and other unsafe characters become UTF-8 %HH.
 * Lone surrogates are replaced with U+FFFD; the input is not coerced to a string.
 * @param value - The string component to encode.
 * @returns The encoded component, unchanged if no escaping is needed.
 */
export declare function encodeFormComponent(value: string): string;
//# sourceMappingURL=encode.d.ts.map