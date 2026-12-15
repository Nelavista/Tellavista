/**
 * Gigs hub and detail: the wiring, not the payloads (the API tests own those).
 * The hub renders what /gigs returned and says the provider pays; the detail
 * offers the official link only when it is http(s), and "I applied" posts.
 */
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GigDetail } from './GigDetail';
import { Gigs } from './Gigs';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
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

function render(element: ReactElement, path: string, pattern = '*'): { root: Root; container: HTMLElement } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={pattern} element={element} />
        </Routes>
      </MemoryRouter>,
    );
  });
  return { root, container };
}

function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    slug: 'logo-design-acme',
    title: 'Logo design',
    organization: 'Acme',
    organization_logo_url: null,
    summary: 'A logo for a bakery.',
    category: 'design',
    skills: ['Figma'],
    pay_min: 50000,
    pay_max: null,
    currency: 'NGN',
    pay_type: 'fixed',
    pay_text: null,
    work_type: 'project',
    location_type: 'remote',
    location: null,
    deadline: null,
    posted_at: '2026-12-01T10:00:00Z',
    status: 'open',
    featured: false,
    saved: false,
    applied: false,
    provider: { slug: 'naijalancers', name: 'Naijalancers', attribution_text: 'Naijalancers' },
    availability: 'open',
    availability_label: 'Open',
    pay_label: '₦50,000',
    ...overrides,
  };
}

describe('Gigs', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('lists gigs with their provider and says the provider pays', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        String(url).includes('/gigs/mine')
          ? jsonResponse(200, { saved: [], applied: [] })
          : jsonResponse(200, { gigs: [card()], categories: ['design'], category_labels: { design: 'Design' } }),
      ),
    );
    const { root, container } = render(<Gigs />, '/opportunities/gigs');
    await waitFor(() => expect(container.textContent).toContain('Logo design'));
    const text = container.textContent ?? '';
    expect(text).toContain('via Naijalancers');
    expect(text).toContain('₦50,000');
    expect(text).toContain('Nelavista does not handle the money');
    expect(container.querySelector('a[href="/opportunities/gigs/logo-design-acme"]')).not.toBeNull();
    act(() => root.unmount());
  });

  it('refuses a non-http application link and records "I applied"', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        ...card(),
        description: 'Line one',
        requirements: null,
        eligibility: null,
        application_url: 'javascript:alert(1)',
        source_url: 'https://naijalancers.com/jobs/1',
        last_verified_at: '2026-12-10T10:00:00Z',
      }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { applied: true }));
    const { root, container } = render(
      <GigDetail />,
      '/opportunities/gigs/logo-design-acme',
      '/opportunities/gigs/:slug',
    );
    await waitFor(() => expect(container.textContent).toContain('This is not a Nelavista job'));
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('a[href="https://naijalancers.com/jobs/1"]')).not.toBeNull();

    const button = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'I applied');
    expect(button).toBeDefined();
    await act(async () => {
      button?.click();
    });
    await waitFor(() => expect(container.textContent).toContain('You applied'));
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('/api/v1/gigs/logo-design-acme/applied');
    act(() => root.unmount());
  });
});
