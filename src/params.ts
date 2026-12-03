import { encodeForRuntime } from "./runners.js";
import { visitPairs, usv } from "./convert.js";
import { parseForm } from "./parse.js";

/**
 * @ru Входные данные параметров формы: строка, запись или итерируемые пары.
 * @en Form parameter input: a string, record, or iterable of pairs.
 */
export type FormParamsInit = string | Record<string, unknown> | Iterable<Iterable<unknown>>;
/**
 * @ru Проверяет минимальное число переданных аргументов метода.
 * @en Checks the minimum number of supplied method arguments.
 * @param actual - The number of supplied arguments.
 * @param minimum - The minimum required argument count.
 * @throws {TypeError} If fewer arguments were supplied than required.
 */
function required(actual: number, minimum: number): void {
  if (actual < minimum) throw new TypeError(`Expected at least ${minimum} arguments`);
}

/**
 * @ru Живой итератор пар над общими массивами ключей и значений.
 * После завершения не возобновляется; прерывание for-of не закрывает итератор.
 * @en A live pair iterator over shared key and value arrays.
 * Exhaustion is permanent; breaking out of for-of does not close the iterator.
 */
class PairIterator implements IterableIterator<[string, string]> {
  #keys: string[];
  #values: string[];
  #index = 0;
  #done = false;

  /**
   * @ru Создаёт итератор без копирования хранилища коллекции.
   * @en Creates an iterator without copying the collection's storage.
   * @param keys - The live key array.
   * @param values - The live value array, aligned with keys.
   */
  constructor(keys: string[], values: string[]) {
    this.#keys = keys;
    this.#values = values;
  }

  /**
   * @ru Возвращает новую пару в текущей позиции либо окончательно завершает обход.
   * @en Returns a new pair at the current position, or permanently exhausts the iterator.
   * @returns A fresh key/value tuple, or a completed iterator result.
   */
  next(): IteratorResult<[string, string]> {
    const index = this.#index;
    if (this.#done || index >= this.#keys.length) {
      this.#done = true;
      return { value: undefined, done: true };
    }
    this.#index = index + 1;
    return { value: [this.#keys[index]!, this.#values[index]!], done: false };
  }

  /**
   * @ru Возвращает этот же итератор без сброса позиции.
   * @en Returns this iterator without resetting its position.
   * @returns This iterator instance.
   */
  [Symbol.iterator](): IterableIterator<[string, string]> {
    return this;
  }
}

/**
 * @ru Изменяемые параметры формы с сохранением порядка и повторяющихся ключей.
 * Не является нативным объектом URLSearchParams и не связан с URL.
 * @en Mutable form parameters preserving order and duplicate keys.
 * Not a native URLSearchParams object and not linked to a URL.
 */
export class FormParams implements Iterable<[string, string]> {
  #keys: string[] = [];
  #values: string[] = [];
  #serialized: string | undefined;
  /**
   * @ru Создаёт независимый набор параметров, нормализуя строки в USVString.
   * @en Creates an independent parameter collection, normalizing strings to USVString.
   * @param init - An encoded form string, record, or iterable of two-item entries.
   * @throws {TypeError} If coercion fails or iterable entries are malformed.
   */
  constructor(init?: FormParamsInit) {
    if (init === undefined) return;
    const append = (key: string, value: string) => {
      this.#keys.push(key);
      this.#values.push(value);
    };
    if (init !== null && (typeof init === "object" || typeof init === "function"))
      visitPairs(init, append);
    else parseForm(usv(init), append);
  }
  /**
   * @ru Возвращает количество пар, включая повторяющиеся ключи.
   * @en Returns the number of pairs, including duplicate keys.
   * @returns The current pair count.
   */
  get size(): number {
    return this.#keys.length;
  }
  /**
   * @ru Добавляет пару в конец, сохраняя существующие значения ключа.
   * @en Appends a pair without replacing existing values for the key.
   * @param name - The key to coerce to USVString.
   * @param value - The value to coerce to USVString.
   * @throws {TypeError} If arguments are missing or coercion fails.
   */
  append(name: unknown, value: unknown): void {
    required(arguments.length, 2);
    const key = usv(name);
    const text = usv(value);
    this.#serialized = undefined;
    this.#keys.push(key);
    this.#values.push(text);
  }
  /**
   * @ru Возвращает первое значение ключа или null, если ключ отсутствует.
   * @en Returns the first value for a key, or null if the key is absent.
   * @param name - The key to coerce to USVString and look up.
   * @returns The first matching value, or null.
   */
  get(name: unknown): string | null {
    required(arguments.length, 1);
    const key = usv(name);
    const keys = this.#keys;
    for (let i = 0; i < keys.length; i++) if (keys[i] === key) return this.#values[i]!;
    return null;
  }
  /**
   * @ru Проверяет наличие ключа и, если задано, совпадение значения.
   * @en Checks for a key and, when supplied, a matching value.
   * @param name - The key to coerce to USVString and look up.
   * @param value - An optional value filter; undefined disables filtering.
   * @returns Whether a matching pair exists.
   */
  has(name: unknown, value?: unknown): boolean {
    required(arguments.length, 1);
    const key = usv(name);
    const text = value === undefined ? undefined : usv(value);
    const keys = this.#keys;
    for (let i = 0; i < keys.length; i++)
      if (keys[i] === key && (text === undefined || this.#values[i] === text)) return true;
    return false;
  }
  /**
   * @ru Возвращает все значения ключа в порядке хранения.
   * @en Returns all values for a key in storage order.
   * @param name - The key to coerce to USVString and look up.
   * @returns A new array of matching values, empty if none exist.
   */
  getAll(name: unknown): string[] {
    required(arguments.length, 1);
    const key = usv(name);
    const result: string[] = [];
    const keys = this.#keys;
    for (let i = 0; i < keys.length; i++) if (keys[i] === key) result.push(this.#values[i]!);
    return result;
  }
  /**
   * @ru Удаляет все пары ключа либо только пары с указанным значением.
   * @en Removes all pairs for a key, or only those with the specified value.
   * @param name - The key to coerce to USVString and remove.
   * @param value - An optional value filter; undefined disables filtering.
   */
  delete(name: unknown, value?: unknown): void {
    required(arguments.length, 1);
    const key = usv(name);
    const text = value === undefined ? undefined : usv(value);
    const keys = this.#keys;
    const values = this.#values;
    let first = 0;
    while (
      first < keys.length &&
      (keys[first] !== key || (text !== undefined && values[first] !== text))
    )
      first++;
    if (first === keys.length) return;
    this.#serialized = undefined;
    let write = first;
    for (let read = first + 1; read < keys.length; read++) {
      if (keys[read] !== key || (text !== undefined && values[read] !== text)) {
        keys[write] = keys[read]!;
        values[write++] = values[read]!;
      }
    }
    keys.length = values.length = write;
  }
  /**
   * @ru Заменяет первое значение ключа и удаляет его дубликаты; новый ключ добавляет в конец.
   * @en Replaces the first value and removes duplicates; appends the key if absent.
   * @param name - The key to coerce to USVString and update.
   * @param value - The replacement value to coerce to USVString.
   */
  set(name: unknown, value: unknown): void {
    required(arguments.length, 2);
    const key = usv(name);
    const text = usv(value);
    const keys = this.#keys;
    const values = this.#values;
    let first = 0;
    while (first < keys.length && keys[first] !== key) first++;
    if (first === keys.length) {
      this.#serialized = undefined;
      keys.push(key);
      values.push(text);
      return;
    }
    if (values[first] !== text) {
      this.#serialized = undefined;
      values[first] = text;
    }
    let duplicate = first + 1;
    while (duplicate < keys.length && keys[duplicate] !== key) duplicate++;
    if (duplicate === keys.length) return;
    this.#serialized = undefined;
    let write = duplicate;
    for (let read = duplicate + 1; read < keys.length; read++) {
      if (keys[read] !== key) {
        keys[write] = keys[read]!;
        values[write++] = values[read]!;
      }
    }
    keys.length = values.length = write;
  }
  /**
   * @ru Стабильно сортирует пары по UTF-16 ключей, сохраняя живые итераторы.
   * @en Stably sorts pairs by UTF-16 key order while keeping iterators live.
   */
  sort(): void {
    this.#serialized = undefined;
    const keys = this.#keys;
    const values = this.#values;
    const order = Array.from({ length: keys.length }, (_, i) => i);
    order.sort((a, b) => (keys[a]! < keys[b]! ? -1 : keys[a]! > keys[b]! ? 1 : 0));
    const sortedKeys = order.map((i) => keys[i]!);
    const sortedValues = order.map((i) => values[i]!);
    for (let i = 0; i < order.length; i++) {
      keys[i] = sortedKeys[i]!;
      values[i] = sortedValues[i]!;
    }
  }
  /**
   * @ru Создаёт живой итератор с проекцией пары; завершённый итератор не возобновляется.
   * @en Creates a live projected pair iterator; an exhausted iterator stays exhausted.
   * @param project - Maps the current key and value to an iterator result value.
   * @returns A live iterator over the projected values.
   */
  #iterator<T>(project: (key: string, value: string) => T): IterableIterator<T> {
    const keys = this.#keys;
    const values = this.#values;
    let index = 0;
    let done = false;
    return {
      next(): IteratorResult<T> {
        if (done || index >= keys.length) {
          done = true;
          return { value: undefined, done: true };
        }
        const value = project(keys[index]!, values[index]!);
        index++;
        return { value, done: false };
      },
      [Symbol.iterator]() {
        return this;
      },
    };
  }
  /**
   * @ru Создаёт живой итератор пар в текущем порядке хранения.
   * @en Creates a live pair iterator in the current storage order.
   * @returns An iterator yielding new key/value tuples.
   */
  entries(): IterableIterator<[string, string]> {
    return new PairIterator(this.#keys, this.#values);
  }
  /**
   * @ru Создаёт живой итератор ключей, включая дубликаты.
   * @en Creates a live key iterator, including duplicates.
   * @returns An iterator over parameter keys.
   */
  keys(): IterableIterator<string> {
    return this.#iterator((key) => key);
  }
  /**
   * @ru Создаёт живой итератор значений.
   * @en Creates a live value iterator.
   * @returns An iterator over parameter values.
   */
  values(): IterableIterator<string> {
    return this.#iterator((_, value) => value);
  }
  /**
   * @ru Создаёт итератор пар для обхода через for-of.
   * @en Creates a pair iterator for for-of traversal.
   * @returns A live entries iterator.
   */
  [Symbol.iterator](): IterableIterator<[string, string]> {
    return this.entries();
  }
  /**
   * @ru Обходит живой набор пар; изменения во время callback влияют на дальнейший обход.
   * @en Traverses live pairs; mutations inside the callback affect subsequent traversal.
   * @param callback - Called with value, key, and this collection.
   * @param thisArg - The callback receiver.
   * @throws {TypeError} If callback is not callable.
   */
  forEach(
    callback: (value: string, key: string, parent: FormParams) => void,
    thisArg?: unknown,
  ): void {
    if (typeof callback !== "function") throw new TypeError("Callback must be callable");
    const keys = this.#keys;
    const values = this.#values;
    for (let i = 0; i < keys.length; i++)
      Reflect.apply(callback, thisArg, [values[i]!, keys[i]!, this]);
  }
  /**
   * @ru Кодирует пары как application/x-www-form-urlencoded без ведущего знака вопроса.
   * @en Encodes pairs as application/x-www-form-urlencoded without a leading question mark.
   * @returns The encoded form string, or an empty string for an empty collection.
   */
  toString(): string {
    if (this.#serialized !== undefined) return this.#serialized;
    let result = "";
    const keys = this.#keys;
    const values = this.#values;
    for (let i = 0; i < keys.length; i++) {
      if (i > 0) result += "&";
      result += encodeForRuntime(keys[i]!) + "=" + encodeForRuntime(values[i]!);
    }
    return (this.#serialized = result);
  }
}
