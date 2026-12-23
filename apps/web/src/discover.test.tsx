/**
 * Discover: the feed passes its URL filters to the API, the detail page only ever
 * links out over http(s), saving and reporting hit the contract paths, and the
 * Opportunities space lists Discover first.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { daysLeftLabel, formatClosingTime, formatDeadline, safeExternalUrl } from './lib/discover';
import { Discover } from './routes/Discover';
import { DiscoverDetail } from './routes/DiscoverDetail';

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

let root: Root | null = null;

function mount(node: JSX.Element): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

const card = {
  id: 1,
  slug: 'hult-prize',
  title: 'EF Hult Prize 2027',
  organization: 'Hult Prize Foundation',
  summary: 'Global student startup competition.',
  category: 'competition',
  location_scope: 'global',
  location: 'Global',
  delivery_format: 'hybrid',
  deadline: null,
  is_rolling: true,
  deadline_note: null,
  status: 'open',
  verification_status: 'verified',
  is_partner: false,
  featured: true,
  saved: false,
  applied: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  if (root) {
    act(() => root?.unmount());
    root = null;
  }
});

describe('Discover', () => {
  it('shows funding, the countdown and the closing time, and filters by funding', async () => {
    const funded = {
      ...card,
      deadline: '2027-01-15',
      deadline_time: '18:00',
      is_rolling: false,
      status: 'closing_soon',
      days_left: 3,
      funding: {
        type: 'equity_investment',
        type_label: 'Equity investment',
        funding_class: 'dilutive',
        class_label: 'Takes equity',
        amount_text: 'Up to US$1 million',
        amount_min: null,
        amount_max: 1000000,
        currency: 'USD',
        note: null,
        equity_required: true,
        repayment_required: false,
      },
    };
    const fetchMock = vi.fn(async () => jsonResponse(200, { opportunities: [funded], categories: ['competition'] }));
    vi.stubGlobal('fetch', fetchMock);

    const container = mount(
      <MemoryRouter initialEntries={['/opportunities/discover?funding=dilutive']}>
        <Routes>
          <Route path="/opportunities/discover" element={<Discover />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(container.textContent).toContain('Up to US$1 million equity investment'));
    expect(String(fetchMock.mock.calls[0]?.[0 as never])).toContain('funding=dilutive');
    expect(container.textContent).toContain('Takes equity');
    expect(container.textContent).toContain('3 days left');
    expect(container.textContent).toContain('6:00 pm WAT');
  });

  it('formats closing times and countdowns', () => {
    expect(formatClosingTime('00:30')).toBe('12:30 am');
    expect(formatClosingTime('23:59')).toBe('11:59 pm');
    expect(formatDeadline('2027-01-15', null)).not.toContain('WAT');
    expect(daysLeftLabel(0)).toBe('Closing today');
    expect(daysLeftLabel(1)).toBe('1 day left');
    expect(daysLeftLabel(null)).toBeNull();
  });

  it('sends the URL category filter to the API and lists the cards', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, { opportunities: [card], categories: ['competition', 'entrepreneurship'] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const container = mount(
      <MemoryRouter initialEntries={['/opportunities/discover?category=entrepreneurship']}>
        <Routes>
          <Route path="/opportunities/discover" element={<Discover />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(container.textContent).toContain('EF Hult Prize 2027'));
    const url = String(fetchMock.mock.calls[0]?.[0 as never]);
    expect(url).toContain('/discover?category=entrepreneurship');
    expect(container.textContent).toContain('Verified by Nelavista');
    expect(container.querySelector('a[href="/opportunities/discover/hult-prize"]')).not.toBeNull();
  });

  it('links out only over http(s), saves and reports through the contract paths', async () => {
    const calls: Array<[string, string]> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push([method, url]);
        if (url.endsWith('/save')) return jsonResponse(200, { saved: true });
        if (url.endsWith('/report')) return jsonResponse(201, { id: 9 });
        return jsonResponse(200, {
          ...card,
          description: 'About it.',
          eligibility: null,
          benefits: null,
          requirements: null,
          application_steps: 'Form a team\nRegister',
          eligible_summary: 'Teams of 2–4',
          application_url: 'https://www.hultprize.org/register',
          official_website: 'javascript:alert(1)',
          source_url: null,
          partner_note: null,
          tags: [],
          levels: [],
          disciplines: ['all'],
          verified_at: '2026-11-16T00:00:00Z',
          last_checked_at: '2026-11-16T00:00:00Z',
        });
      }),
    );

    const container = mount(
      <MemoryRouter initialEntries={['/opportunities/discover/hult-prize']}>
        <Routes>
          <Route path="/opportunities/discover/:slug" element={<DiscoverDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(container.textContent).toContain('Apply on the official site'));
    const apply = container.querySelector<HTMLAnchorElement>('a[target="_blank"]');
    expect(apply?.href).toBe('https://www.hultprize.org/register');
    expect(apply?.rel).toContain('noopener');
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();

    const save = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save');
    await act(async () => {
      save?.click();
    });
    await waitFor(() => expect(container.textContent).toContain('Remove from saved'));
    expect(calls).toContainEqual(['POST', expect.stringContaining('/discover/hult-prize/save')]);

    const form = container.querySelector('form');
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await waitFor(() => expect(container.textContent).toContain('Our team will re-check'));
    expect(calls).toContainEqual(['POST', expect.stringContaining('/discover/hult-prize/report')]);
  });

  it('refuses non-http links', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('ftp://x.example')).toBeNull();
    expect(safeExternalUrl('https://ok.example/a')).toBe('https://ok.example/a');
  });
});
