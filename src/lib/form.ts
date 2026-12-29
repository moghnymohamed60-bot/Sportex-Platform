import { toNestErrors } from '@hookform/resolvers';
import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { z } from 'zod';

/**
 * Form fields hold text. This turns them into what the API takes, checks it with the schema of
 * the API and puts each message at its field. A field without its own message gets `check`.
 */
export function schemaResolver<Values extends FieldValues, Input>(
  schema: z.ZodType<Input, unknown>,
  check: string | ((field: string) => string),
  toInput: (values: Values) => unknown = (values) => values,
  fieldOf: (path: string) => string = (path) => path,
): Resolver<Values, unknown, Input> {
  return (values, _context, options) => {
    const result = schema.safeParse(toInput(values), {
      error: (issue) =>
        typeof check === 'string' ? check : check(fieldOf((issue.path ?? []).join('.'))),
    });
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, { type: string; message: string }> = {};
    for (const { path, code, message } of result.error.issues) {
      errors[fieldOf(path.join('.'))] ??= { type: code, message };
    }
    return { values: {}, errors: toNestErrors(errors as FieldErrors<Values>, options) };
  };
}

/** The number in a field. An empty field is not zero. */
export const number = (value: string) => (value.trim() === '' ? undefined : Number(value));
/** Pounds as typed, in the piastres that are stored. */
export const piastres = (value: string) => {
  const amount = number(value);
  return amount === undefined ? undefined : Math.round(amount * 100);
};
export const optional = (value: string) => value.trim() || undefined;
/** One entry for each line that has text. */
export const lines = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
