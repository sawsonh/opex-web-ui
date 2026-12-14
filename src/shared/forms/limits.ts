import { z } from 'zod';

/** Length in Unicode code points, as business-rule limits count it. */
// @spec FORM-LIMIT-001
export function codePointLength(text: string): number {
  return Array.from(text).length;
}

export function overLimitMessage(over: number): string {
  return `${String(over)} ${over === 1 ? 'character' : 'characters'} over the limit`;
}

/** A text field's schema with a business-rule length limit, optionally required. */
// @spec FORM-LIMIT-004
export function limitedText(limit: number, options: { readonly required?: string } = {}) {
  return z.string().superRefine((text, context) => {
    if (options.required !== undefined && text.trim() === '') {
      context.addIssue({ code: 'custom', message: options.required });
      return;
    }
    const over = codePointLength(text) - limit;
    if (over > 0) context.addIssue({ code: 'custom', message: overLimitMessage(over) });
  });
}

function plural(count: number, unit: string): string {
  return `${String(count)} ${unit}${count === 1 ? '' : 's'}`;
}

/** A wait as "{n} seconds" below a minute, otherwise whole minutes rounded up. */
// @spec FORM-SAVE-007
export function formatWait(seconds: number): string {
  return seconds < 60 ? plural(seconds, 'second') : plural(Math.ceil(seconds / 60), 'minute');
}
