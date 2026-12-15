/**
 * The talent request queue: lists what the API returns, opens one request,
 * offers only the moves the API allows, and saves status and notes in one PATCH.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { selectedId, TalentRequests } from './routes/TalentRequests';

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

const REQUEST = {
  id: 3,
  company: 'Example Ltd',
  contact_name: 'Ada Okafor',
  email: 'ada@example.com',
  phone: null,
  role: 'Two chat support agents',
  skills: null,
  headcount: '2-5',
  timeline: null,
  budget: 'discuss',
  details: 'Evening cover.',
  status: 'new',
  notes: null,
  created_at: '2026-12-14T09:00:00Z',
  updated_at: '2026-12-14T09:00:00Z',
};

const HISTORY = [
  {
    id: 1,
    action: 'talent_request.received',
    target_type: 'talent_request',
    target_id: '3',
    created_at: '2026-12-14T09:00:00Z',
  },
];

type Call = { method: string; path: string; body: unknown };

describe('Admin talent requests', () => {
  let calls: Call[];
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        const path = String(url).replace(/^\/api\/v\d+/, '');
        const method = init?.method ?? 'GET';
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method, path, body });
        if (path.startsWith('/ops/talent-requests/3') && method === 'PATCH') {
          return Promise.resolve(
            jsonResponse(200, {
              request: { ...REQUEST, status: 'contacted', notes: 'Called.' },
              allowed_statuses: ['qualified', 'closed'],
              history: [
                ...HISTORY,
                {
                  id: 2,
                  action: 'talent_request.status_changed',
                  actor_user_id: 9,
                  context: { from: 'new', to: 'contacted' },
                  created_at: '2026-12-14T10:00:00Z',
                },
              ],
            }),
          );
        }
        if (path === '/ops/talent-requests/3') {
          return Promise.resolve(
            jsonResponse(200, {
              request: REQUEST,
              allowed_statuses: ['contacted', 'qualified', 'closed'],
              history: HISTORY,
            }),
          );
        }
        if (path.startsWith('/ops/talent-requests')) {
          return Promise.resolve(
            jsonResponse(200, {
              requests: [REQUEST],
              counts: { new: 1, contacted: 0, qualified: 0, closed: 0 },
            }),
          );
        }
        return Promise.resolve(jsonResponse(404, {}));
      }),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    root = null;
    container.remove();
    vi.unstubAllGlobals();
  });

  it('parses the selected request from the hash route', () => {
    expect(selectedId('/talent-requests')).toBeNull();
    expect(selectedId('/talent-requests/12')).toBe(12);
  });

  it('lists requests with their status counts', async () => {
    act(() => root?.render(<TalentRequests route="/talent-requests" />));
    await waitFor(() => {
      expect(container.textContent).toContain('Example Ltd');
      expect(container.textContent).toContain('New (1)');
    });
    expect(container.querySelector('a[href="#/talent-requests/3"]')).not.toBeNull();
  });

  it('moves a request and saves notes in one patch', async () => {
    act(() => root?.render(<TalentRequests route="/talent-requests/3" />));
    await waitFor(() => {
      expect(container.textContent).toContain('Request #3 · Example Ltd');
      expect(container.textContent).toContain('Request received');
    });

    const select = container.querySelector<HTMLSelectElement>('#talent-request-status');
    const notes = container.querySelector<HTMLTextAreaElement>('#talent-request-notes');
    if (!select || !notes) throw new Error('missing controls');
    // Only the moves the API allows are offered (plus "keep").
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      '',
      'contacted',
      'qualified',
      'closed',
    ]);

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, 'contacted');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(notes, 'Called.');
      notes.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const form = select.closest('form');
    if (!form) throw new Error('missing form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await waitFor(() => {
      expect(container.textContent).toContain('Saved.');
      expect(container.textContent).toContain('new → contacted');
    });
    const patch = calls.find((call) => call.method === 'PATCH');
    expect(patch).toEqual({
      method: 'PATCH',
      path: '/ops/talent-requests/3',
      body: { status: 'contacted', notes: 'Called.' },
    });
  });
});
