/**
 * @ru Разбирает строку формы за один проход, сохраняя порядок и дубликаты.
 * Ведущий ? и пустые сегменты игнорируются; пару разделяет только первый =.
 * @en Parses a form string in one pass, preserving order and duplicates.
 * A leading ? and empty segments are ignored; only the first = separates a pair.
 * @param value - The USVString form input.
 * @param keys - Receives decoded keys, or a callback receiving each key and value.
 * @param values - Receives decoded values when keys is an array.
 */
export declare function parseForm(value: string, append: (key: string, value: string) => void): void;
export declare function parseForm(value: string, keys: string[], values: string[]): void;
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
export declare function visitForm(input: unknown, append: (key: string, value: string) => void): void;
//# sourceMappingURL=parse.d.ts.map