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
export declare function usv(value: unknown): string;
/**
 * @ru Преобразует собственные перечисляемые свойства в пары с учётом коллизий USVString-ключей.
 * @en Converts own enumerable properties to pairs, resolving USVString key collisions.
 * @param body - The record to convert.
 * @param keys - The own-key snapshot, taken from body by default.
 * @returns Normalized pairs; colliding keys keep the first position and the last value.
 * @throws {TypeError} If an enumerable symbol key or value cannot be converted.
 */
export declare function recordPairs(body: object, keys?: (string | symbol)[]): Pair[];
/**
 * @ru Собирает нормализованные пары из записи или итерируемого объекта.
 * @en Collects normalized pairs from a record or iterable object.
 * @param body - The input object to convert.
 * @returns A new array of USVString key/value pairs.
 * @throws {TypeError} If coercion fails or iterable entries are malformed.
 */
export declare function objectPairs(body: object): Pair[];
/**
 * @ru Передаёт нормализованные пары в callback с сохранением порядка чтения и преобразования.
 * @en Passes normalized pairs to a callback, preserving read and coercion order.
 * @param body - A record or iterable of two-item entries.
 * @param append - Receives each normalized key and value in order.
 * @throws {TypeError} If coercion fails or the iterable structure is invalid.
 */
export declare function visitPairs(body: object, append: (key: string, value: string) => void): void;
//# sourceMappingURL=convert.d.ts.map