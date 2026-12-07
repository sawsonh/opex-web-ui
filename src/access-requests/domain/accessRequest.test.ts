import { describe, expect, it } from 'vitest';
import { isAccessRequestEmail } from './accessRequest';

// @spec ACCESS-FORM-002
describe('isAccessRequestEmail', () => {
  it.each(['dana@acme.example', 'd.smith+opex@mail.acme-corp.co.uk', "o'brien@a-b.io", 'x@a.b'])(
    'accepts %s',
    (email) => {
      expect(isAccessRequestEmail(email)).toBe(true);
    },
  );

  it.each([
    ['no @', 'dana.acme.example'],
    ['two @', 'dana@acme@example.com'],
    ['an undotted domain', 'dana@localhost'],
    ['a space', 'dana smith@acme.example'],
    ['non-ASCII in the local part', 'dàna@acme.example'],
    ['a lookalike domain', 'dana@аcme.example'],
    ['an underscore in the domain', 'dana@ac_me.example'],
    ['an empty domain label', 'dana@acme..example'],
    ['nothing before @', '@acme.example'],
    ['empty', ''],
  ])('rejects %s', (_label, email) => {
    expect(isAccessRequestEmail(email)).toBe(false);
  });
});
