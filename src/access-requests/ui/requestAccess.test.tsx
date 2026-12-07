import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  DEMO_D,
  REQUEST_ACCESS_PAGE,
  TEST_ORIGIN,
  editor,
  renderShell,
} from '../../test/renderShell';

const received: Request[] = [];
const server = setupServer(
  http.post(`${TEST_ORIGIN}/v1/access-requests`, () =>
    HttpResponse.json({ id: 'new' }, { status: 201 }),
  ),
);
server.events.on('request:start', ({ request }) => {
  received.push(request.clone());
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  received.length = 0;
});
afterAll(() => {
  server.close();
});

function formAt(path = '/request-access', user?: ReturnType<typeof editor>) {
  return renderShell({ path, pages: [REQUEST_ACCESS_PAGE], ...(user ? { user } : {}) });
}

type User = ReturnType<typeof formAt>['user'];

const VALUES = {
  Email: 'dana@acme.example',
  Name: 'Dana Smith',
  Company: 'Acme',
  'Role at the company': 'Engineering Manager',
  'Team you want access to': 'Payments',
  Reason: 'We would like to see our delivery metrics.',
} as const;

async function fill(user: User, values: Partial<Record<keyof typeof VALUES, string>> = VALUES) {
  for (const [label, value] of Object.entries(values)) {
    const field = await screen.findByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
  }
}

async function send(user: User) {
  await user.click(screen.getByRole('button', { name: 'Send request' }));
}

const CONFIRMATION =
  "Thanks — your request has been sent. If it's approved, you'll receive an email with a temporary password.";

// @spec ACCESS-FORM-001
describe('reaching the form', () => {
  it.each([
    ['none', '/request-access', undefined],
    ['signedIn', '/request-access', editor()],
  ] as const)('opens in the %s state', async (_state, path, user) => {
    formAt(path, user);
    expect(await screen.findByRole('heading', { level: 1, name: 'Request access' })).toBeVisible();
  });

  it('is linked from the landing page', async () => {
    const { user, location } = formAt('/');
    await user.click(await screen.findByRole('link', { name: 'Request access' }));
    await waitFor(() => {
      expect(location()).toBe('/request-access');
    });
    expect(await screen.findByLabelText('Email')).toBeVisible();
  });

  it('is linked from the demo indicator', async () => {
    formAt(`/demo/${DEMO_D}`);
    const demo = await screen.findByRole('region', { name: 'Demo' });
    expect(within(demo).getByRole('link', { name: 'Request access' })).toHaveAttribute(
      'href',
      '/request-access',
    );
  });
});

// @spec ACCESS-FORM-002
describe('the fields', () => {
  it('asks for every field, with the right autocomplete hints', async () => {
    formAt();
    expect(await screen.findByLabelText('Email')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Company')).toHaveAttribute('autocomplete', 'organization');
    expect(screen.getByLabelText('Role at the company')).toHaveAttribute(
      'autocomplete',
      'organization-title',
    );
    expect(screen.getByLabelText('Team you want access to')).toBeVisible();
    expect(screen.getByLabelText('Reason').tagName).toBe('TEXTAREA');
  });

  it('requires everything but the team, blank or not', async () => {
    const { user } = formAt();
    await fill(user, { Name: '   ' });
    await send(user);

    const summary = await screen.findByRole('region', { name: 'Check the following' });
    expect(
      within(summary)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Enter your email address',
      'Enter your name',
      'Enter your company',
      'Enter your role at the company',
      'Tell us why you need access',
    ]);
    expect(received).toEqual([]);
  });

  it('checks the email’s shape and length', async () => {
    const { user } = formAt();
    await fill(user, { ...VALUES, Email: 'dana@localhost' });
    await send(user);
    expect(
      await screen.findByRole('link', { name: 'Enter an email address like name@example.com' }),
    ).toBeVisible();

    await fill(user, { Email: `${'a'.repeat(250)}@acme.example` });
    await send(user);
    expect(await screen.findByRole('link', { name: '9 characters over the limit' })).toBeVisible();
    expect(received).toEqual([]);
  });

  it('limits the reason to 2,000 characters and the others to 100', async () => {
    const { user } = formAt();
    await fill(user, VALUES);
    await user.click(screen.getByLabelText('Reason'));
    await user.paste('x'.repeat(2000));
    await user.click(screen.getByLabelText('Team you want access to'));
    await user.paste('t'.repeat(100));

    await send(user);
    const summary = await screen.findByRole('region', { name: 'Check the following' });
    expect(
      within(summary)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['8 characters over the limit', '42 characters over the limit']);
  });
});

// @spec ACCESS-FORM-003
describe('the honeypot', () => {
  it('is hidden from people and assistive technology, and sent as entered', async () => {
    const { user } = formAt();
    const website = await screen.findByLabelText<HTMLInputElement>('Website', {
      selector: 'input',
    });
    expect(website).toHaveAttribute('name', 'website');
    expect(website).toHaveAttribute('tabindex', '-1');
    expect(website).toHaveAttribute('autocomplete', 'off');
    expect(website.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Website' })).toBeNull();

    await fill(user);
    await user.type(website, 'http://spam.example');
    await send(user);

    await screen.findByText(CONFIRMATION);
    expect(await received[0]?.json()).toMatchObject({ website: 'http://spam.example' });
  });
});

// @spec ACCESS-FORM-004
describe('a signed-in requester', () => {
  it('finds their email filled in and editable', async () => {
    const { user } = formAt('/request-access', editor());
    const email = await screen.findByLabelText('Email');
    expect(email).toHaveValue('ed@example.com');

    await user.clear(email);
    await user.type(email, 'ed@other.example');
    expect(email).toHaveValue('ed@other.example');
  });
});

// @spec ACCESS-FORM-005
describe('sending', () => {
  it.each([
    ['none', undefined],
    ['signedIn', editor()],
  ] as const)(
    'posts without Authorization and writes no draft in the %s state',
    async (_s, who) => {
      const { user, draftStorage } = formAt('/request-access', who);
      await fill(user);
      await new Promise((resolve) => setTimeout(resolve, 700));
      expect(draftStorage.length).toBe(0);

      await send(user);
      await screen.findByText(CONFIRMATION);

      expect(received).toHaveLength(1);
      expect(received[0]?.headers.get('authorization')).toBeNull();
      expect(await received[0]?.json()).toEqual({
        email: VALUES.Email,
        name: VALUES.Name,
        company: VALUES.Company,
        role: VALUES['Role at the company'],
        team: VALUES['Team you want access to'],
        reason: VALUES.Reason,
        website: '',
      });
      expect(draftStorage.length).toBe(0);
    },
  );

  it('keeps the input and says so when the daily limit is reached', async () => {
    server.use(
      http.post(`${TEST_ORIGIN}/v1/access-requests`, () =>
        HttpResponse.json(
          { type: 'urn:opex:problem:too-many-requests', status: 429 },
          { status: 429 },
        ),
      ),
    );
    const { user } = formAt();
    await fill(user);
    await send(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests — try again later',
    );
    expect(screen.getByLabelText('Name')).toHaveValue(VALUES.Name);
  });
});

// @spec ACCESS-FORM-006
describe('the confirmation', () => {
  it('replaces the form, repeats nothing, and links to OpEx when opened directly', async () => {
    const { user } = formAt();
    await fill(user);
    await send(user);

    expect(await screen.findByText(CONFIRMATION)).toBeVisible();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(document.body).not.toHaveTextContent(VALUES.Name);
    expect(document.body).not.toHaveTextContent(VALUES.Email);
    expect(screen.getByRole('link', { name: 'Go to OpEx' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('offers Back to the previous page when reached from inside the app', async () => {
    const { user, location } = formAt('/');
    await user.click(await screen.findByRole('link', { name: 'Request access' }));
    await fill(user);
    await send(user);
    await screen.findByText(CONFIRMATION);

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(location()).toBe('/');
    });
  });
});

// @spec ACCESS-FORM-007
describe('a request the API rejects', () => {
  it('places pointed errors on their fields and lists the rest', async () => {
    server.use(
      http.post(`${TEST_ORIGIN}/v1/access-requests`, () =>
        HttpResponse.json(
          {
            status: 400,
            errors: [
              {
                pointer: '/name',
                code: 'NOT_ALLOWED',
                detail: 'Name contains a control character.',
              },
              { pointer: '/team', code: 'TOO_LONG', detail: 'Team is too long.' },
              { pointer: '/unknown', code: 'UNKNOWN_PROPERTY', detail: 'Unknown property.' },
            ],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = formAt();
    await fill(user);
    await send(user);

    const summary = await screen.findByRole('region', { name: 'Check the following' });
    expect(
      within(summary).getByRole('link', { name: 'Name contains a control character.' }),
    ).toBeVisible();
    expect(within(summary).getByRole('link', { name: 'Team is too long.' })).toBeVisible();
    expect(within(summary).getByText('Unknown property.')).toBeVisible();
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'Name contains a control character.',
    );
    expect(screen.getByLabelText('Name')).toHaveValue(VALUES.Name);
  });
});
