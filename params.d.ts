/**
 * @ru Входные данные параметров формы: строка, запись или итерируемые пары.
 * @en Form parameter input: a string, record, or iterable of pairs.
 */
export type FormParamsInit = string | Record<string, unknown> | Iterable<Iterable<unknown>>;
/**
 * @ru Изменяемые параметры формы с сохранением порядка и повторяющихся ключей.
 * Не является нативным объектом URLSearchParams и не связан с URL.
 * @en Mutable form parameters preserving order and duplicate keys.
 * Not a native URLSearchParams object and not linked to a URL.
 */
export declare class FormParams implements Iterable<[string, string]> {
    #private;
    /**
     * @ru Создаёт независимый набор параметров, нормализуя строки в USVString.
     * @en Creates an independent parameter collection, normalizing strings to USVString.
     * @param init - An encoded form string, record, or iterable of two-item entries.
     * @throws {TypeError} If coercion fails or iterable entries are malformed.
     */
    constructor(init?: FormParamsInit);
    /**
     * @ru Возвращает количество пар, включая повторяющиеся ключи.
     * @en Returns the number of pairs, including duplicate keys.
     * @returns The current pair count.
     */
    get size(): number;
    /**
     * @ru Добавляет пару в конец, сохраняя существующие значения ключа.
     * @en Appends a pair without replacing existing values for the key.
     * @param name - The key to coerce to USVString.
     * @param value - The value to coerce to USVString.
     * @throws {TypeError} If arguments are missing or coercion fails.
     */
    append(name: unknown, value: unknown): void;
    /**
     * @ru Возвращает первое значение ключа или null, если ключ отсутствует.
     * @en Returns the first value for a key, or null if the key is absent.
     * @param name - The key to coerce to USVString and look up.
     * @returns The first matching value, or null.
     */
    get(name: unknown): string | null;
    /**
     * @ru Проверяет наличие ключа и, если задано, совпадение значения.
     * @en Checks for a key and, when supplied, a matching value.
     * @param name - The key to coerce to USVString and look up.
     * @param value - An optional value filter; undefined disables filtering.
     * @returns Whether a matching pair exists.
     */
    has(name: unknown, value?: unknown): boolean;
    /**
     * @ru Возвращает все значения ключа в порядке хранения.
     * @en Returns all values for a key in storage order.
     * @param name - The key to coerce to USVString and look up.
     * @returns A new array of matching values, empty if none exist.
     */
    getAll(name: unknown): string[];
    /**
     * @ru Удаляет все пары ключа либо только пары с указанным значением.
     * @en Removes all pairs for a key, or only those with the specified value.
     * @param name - The key to coerce to USVString and remove.
     * @param value - An optional value filter; undefined disables filtering.
     */
    delete(name: unknown, value?: unknown): void;
    /**
     * @ru Заменяет первое значение ключа и удаляет его дубликаты; новый ключ добавляет в конец.
     * @en Replaces the first value and removes duplicates; appends the key if absent.
     * @param name - The key to coerce to USVString and update.
     * @param value - The replacement value to coerce to USVString.
     */
    set(name: unknown, value: unknown): void;
    /**
     * @ru Стабильно сортирует пары по UTF-16 ключей, сохраняя живые итераторы.
     * @en Stably sorts pairs by UTF-16 key order while keeping iterators live.
     */
    sort(): void;
    /**
     * @ru Создаёт живой итератор пар в текущем порядке хранения.
     * @en Creates a live pair iterator in the current storage order.
     * @returns An iterator yielding new key/value tuples.
     */
    entries(): IterableIterator<[string, string]>;
    /**
     * @ru Создаёт живой итератор ключей, включая дубликаты.
     * @en Creates a live key iterator, including duplicates.
     * @returns An iterator over parameter keys.
     */
    keys(): IterableIterator<string>;
    /**
     * @ru Создаёт живой итератор значений.
     * @en Creates a live value iterator.
     * @returns An iterator over parameter values.
     */
    values(): IterableIterator<string>;
    /**
     * @ru Создаёт итератор пар для обхода через for-of.
     * @en Creates a pair iterator for for-of traversal.
     * @returns A live entries iterator.
     */
    [Symbol.iterator](): IterableIterator<[string, string]>;
    /**
     * @ru Обходит живой набор пар; изменения во время callback влияют на дальнейший обход.
     * @en Traverses live pairs; mutations inside the callback affect subsequent traversal.
     * @param callback - Called with value, key, and this collection.
     * @param thisArg - The callback receiver.
     * @throws {TypeError} If callback is not callable.
     */
    forEach(callback: (value: string, key: string, parent: FormParams) => void, thisArg?: unknown): void;
    /**
     * @ru Кодирует пары как application/x-www-form-urlencoded без ведущего знака вопроса.
     * @en Encodes pairs as application/x-www-form-urlencoded without a leading question mark.
     * @returns The encoded form string, or an empty string for an empty collection.
     */
    toString(): string;
}
//# sourceMappingURL=params.d.ts.map