/**
 * Admin Discover: listings load from /ops/discover, and an action posts to the
 * contract path and shows the API's own refusal when the publish checks fail.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Discover } from './routes/Discover';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function waitFor(assertion: () => void, timeoutMs = 1500): Promise<void> {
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

const ROW = {
  id: 4,
  slug: 'org-draft',
  title: 'Draft Fellowship',
  organization: 'Org',
  category: 'fellowship',
  categories: [],
  disciplines: ['all'],
  levels: [],
  tags: [],
  location_scope: 'nigeria',
  is_rolling: true,
  manually_closed: false,
  is_partner: false,
  verification_status: 'unverified',
  is_published: false,
  featured: false,
  is_archived: false,
  status: 'open',
  needs_recheck: true,
  publish_problems: ['Mark it verified after checking the official source.'],
  save_count: 0,
  applied_count: 0,
  open_report_count: 0,
};

let root: Root | null = null;

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  if (root) {
    act(() => root?.unmount());
    root = null;
  }
});

describe('Admin Discover', () => {
  it('lists listings and shows the reason a publish was refused', async () => {
    const calls: Array<[string, string]> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push([init?.method ?? 'GET', url]);
        if (url.includes('/ops/discover/4/action')) {
          return jsonResponse(409, {
            error: { code: 'discover_cannot_publish', message: 'Not published: verify it first.' },
          });
        }
        if (url.includes('/ops/discover/reports')) return jsonResponse(200, { reports: [] });
        if (url.includes('/ops/discover/taxonomy')) {
          return jsonResponse(200, {
            categories: ['fellowship'],
            disciplines: ['all'],
            levels: [],
            location_scopes: ['nigeria'],
            delivery_formats: ['online'],
            report_reasons: ['expired'],
            actions: ['publish'],
          });
        }
        return jsonResponse(200, { opportunities: [ROW], open_report_count: 0 });
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<Discover />));

    await waitFor(() => expect(container.textContent).toContain('Draft Fellowship'));
    const publish = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'publish',
    );
    await act(async () => {
      publish?.click();
    });
    await waitFor(() => expect(container.textContent).toContain('Not published: verify it first.'));
    expect(calls).toContainEqual(['POST', expect.stringContaining('/ops/discover/4/action')]);
  });

  it('offers the funding fields and warns of a possible duplicate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/ops/discover/reports')) return jsonResponse(200, { reports: [] });
        if (url.includes('/ops/discover/taxonomy')) {
          return jsonResponse(200, {
            categories: ['fellowship'],
            disciplines: ['all'],
            levels: [],
            location_scopes: ['nigeria'],
            delivery_formats: ['online'],
            report_reasons: ['expired'],
            actions: ['publish'],
            funding_types: [{ key: 'safe', label: 'SAFE', funding_class: 'dilutive' }],
            funding_classes: { dilutive: 'Takes equity' },
            currencies: ['NGN', 'USD'],
          });
        }
        return jsonResponse(200, {
          opportunities: [
            {
              ...ROW,
              funding_type: 'safe',
              funding_currency: 'USD',
              keep_when_closed: false,
              possible_duplicate: {
                id: 2,
                slug: 'org-old',
                title: 'Draft Fellowship 2026',
                organization: 'Org',
                is_archived: true,
              },
            },
          ],
          open_report_count: 0,
        });
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<Discover />));

    await waitFor(() => expect(container.textContent).toContain('Draft Fellowship'));
    const edit = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Edit');
    await act(async () => {
      edit?.click();
    });
    await waitFor(() => expect(container.textContent).toContain('Possible duplicate of #2'));
    const select = container.querySelector<HTMLSelectElement>('#discover-funding_type');
    expect(select?.value).toBe('safe');
    expect(container.textContent).toContain('SAFE (Takes equity)');
    expect(container.textContent).toContain('Keep as a closed record');
  });
});
