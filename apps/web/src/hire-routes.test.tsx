/**
 * The employer pages (/hire, /hire/request, /hire/received) are public, show
 * only the live aggregates the API returns, and submit a request without an
 * account. Same harness and axe checks as public-routes.test.tsx.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { setAccessToken } from './lib/http';
import { expectNoA11yViolations } from './test-a11y';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const IMPACT = {
  generated_at: '2026-12-14T10:00:00Z',
  enabled: true,
  metrics: [
    { key: 'students', label: 'Student accounts', value: 1200, detail: 'Accounts created on the platform.' },
    {
      key: 'verified_skills',
      label: 'Verified skills',
      value: 37,
      detail: 'Skill verifications backed by an assessment or practical task.',
    },
    {
      key: 'work_approved',
      label: 'Work approved',
      value: 0,
      detail: 'Paid-work submissions that passed quality review.',
    },
  ],
  paid_by_currency: [],
};

interface Mounted {
  root: Root;
  container: HTMLElement;
}

const mounted: Mounted[] = [];
let impactBody: unknown = IMPACT;
let posted: Array<{ url: string; body: unknown }> = [];

function render(path: string): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );
  });
  const entry = { root, container };
  mounted.push(entry);
  return entry;
}

async function waitFor(assertion: () => void, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      assertion();
      return;
    } catch (err) {
      if (Date.now() > deadline) throw err;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
  }
}

function setValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function field<T extends HTMLElement>(container: HTMLElement, id: string): T {
  const element = container.querySelector<T>(`#${id}`);
  if (!element) throw new Error(`missing #${id}`);
  return element;
}

describe('hire pages', () => {
  beforeEach(() => {
    impactBody = IMPACT;
    posted = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        const target = String(url);
        if (target.endsWith('/auth/refresh')) {
          return Promise.resolve(jsonResponse(401, { error: { code: 'unauthenticated' } }));
        }
        if (target.endsWith('/platform/impact')) {
          return Promise.resolve(jsonResponse(200, impactBody));
        }
        if (target.endsWith('/talent-requests') && init?.method === 'POST') {
          posted.push({ url: target, body: JSON.parse(String(init.body)) });
          return Promise.resolve(jsonResponse(201, { id: 7, status: 'received' }));
        }
        return Promise.resolve(jsonResponse(404, { error: { code: 'not_found' } }));
      }),
    );
  });

  afterEach(() => {
    for (const { root, container } of mounted.splice(0)) {
      act(() => root.unmount());
      container.remove();
    }
    setAccessToken(null);
    vi.unstubAllGlobals();
  });

  it('renders the hire page with live capability figures and no profiles', async () => {
    const { container } = render('/hire');
    await waitFor(() => {
      expect(container.textContent).toContain('Hire skilled African talent for the work that matters.');
      expect(container.textContent).toContain('Verified skills');
      expect(container.textContent).toContain('37');
      expect(document.title).toBe('Hire talent | Nelavista');
    });
    // Zero stays visible; reach figures stay on /impact.
    expect(container.textContent).toContain('Work approved');
    expect(container.textContent).not.toContain('Student accounts');
    expect(container.querySelector('a[href="/hire/request"]')).not.toBeNull();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://nelavista.com/hire',
    );
    // Linked from the public nav and footer.
    expect(container.querySelectorAll('a[href="/hire"]').length).toBeGreaterThanOrEqual(2);
    await expectNoA11yViolations(container);
  });

  it('says so instead of estimating when figures are not published', async () => {
    impactBody = { ...IMPACT, enabled: false, metrics: [] };
    const { container } = render('/hire');
    await waitFor(() => {
      expect(container.textContent).toContain('Live figures are not published right now.');
    });
  });

  it('validates, then submits a request and confirms it', async () => {
    const { container } = render('/hire/request');
    await waitFor(() => {
      expect(container.textContent).toContain('Tell us who you need.');
      expect(document.title).toBe('Request talent | Nelavista');
    });
    await expectNoA11yViolations(container);

    const form = container.querySelector('form');
    if (!form) throw new Error('missing form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Enter an email address we can reply to.');
    expect(posted).toHaveLength(0);

    await act(async () => {
      setValue(field<HTMLInputElement>(container, 'hire-company'), 'Example Ltd');
      setValue(field<HTMLInputElement>(container, 'hire-contact-name'), 'Ada Okafor');
      setValue(field<HTMLInputElement>(container, 'hire-email'), 'ada@example.com');
      setValue(field<HTMLInputElement>(container, 'hire-role'), 'Two chat support agents');
      setValue(field<HTMLSelectElement>(container, 'hire-headcount'), '2-5');
      setValue(field<HTMLTextAreaElement>(container, 'hire-details'), 'Evening cover for our Lagos store.');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await waitFor(() => {
      expect(container.textContent).toContain('Thanks, Ada.');
      expect(document.title).toBe('Request received | Nelavista');
    });
    expect(posted).toHaveLength(1);
    expect(posted[0]?.body).toMatchObject({
      company: 'Example Ltd',
      contact_name: 'Ada Okafor',
      email: 'ada@example.com',
      role: 'Two chat support agents',
      headcount: '2-5',
      timeline: null,
      website: null,
    });
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow',
    );
    await expectNoA11yViolations(container);
  });
});
