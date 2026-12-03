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
export declare function serializeForm(body: object): string;
//# sourceMappingURL=serialize.d.ts.map