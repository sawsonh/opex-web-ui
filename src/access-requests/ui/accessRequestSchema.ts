import { z } from 'zod';
import { codePointLength, limitedText, overLimitMessage } from '../../shared/forms';
import {
  ACCESS_REQUEST_LIMITS,
  isAccessRequestEmail,
  type AccessRequestDraft,
} from '../domain/accessRequest';

export type AccessRequestValues = { -readonly [Field in keyof AccessRequestDraft]: string };

/** Field order here is the order of the error summary. */
export const BLANK_REQUEST: AccessRequestValues = {
  email: '',
  name: '',
  company: '',
  role: '',
  team: '',
  reason: '',
  website: '',
};

/** Shape and limits only; the API checks the rest and trims before it does. */
// @spec ACCESS-FORM-002
export const accessRequestSchema = z.object({
  email: z.string().superRefine((email, context) => {
    const over = codePointLength(email) - ACCESS_REQUEST_LIMITS.email;
    let message: string | undefined;
    if (email.trim() === '') message = 'Enter your email address';
    else if (over > 0) message = overLimitMessage(over);
    else if (!isAccessRequestEmail(email.trim())) {
      message = 'Enter an email address like name@example.com';
    }
    if (message !== undefined) context.addIssue({ code: 'custom', message });
  }),
  name: limitedText(ACCESS_REQUEST_LIMITS.name, { required: 'Enter your name' }),
  company: limitedText(ACCESS_REQUEST_LIMITS.company, { required: 'Enter your company' }),
  role: limitedText(ACCESS_REQUEST_LIMITS.role, { required: 'Enter your role at the company' }),
  team: limitedText(ACCESS_REQUEST_LIMITS.team),
  reason: limitedText(ACCESS_REQUEST_LIMITS.reason, { required: 'Tell us why you need access' }),
  website: z.string(),
});

const FIELD_POINTERS: Readonly<Record<string, keyof AccessRequestValues>> = {
  '/email': 'email',
  '/name': 'name',
  '/company': 'company',
  '/role': 'role',
  '/team': 'team',
  '/reason': 'reason',
};

/** The field an API validation error's pointer names, if it is one the form shows. */
// @spec ACCESS-FORM-007
export function fieldForPointer(pointer: string): keyof AccessRequestValues | undefined {
  return FIELD_POINTERS[pointer];
}
