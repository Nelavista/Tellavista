/**
 * Hire through Nelavista: the employer-facing pages.
 *
 * /hire           why hire here, how it works, live capability figures
 * /hire/request   the request form (no account needed)
 * /hire/received  confirmation after a request
 *
 * Employer-first copy carried over from V1's talent pages, held to V2's rules:
 * - No student profiles are published here, not even anonymous previews. A
 *   student's record reaches an employer only through a scoped, expiring share
 *   link the student creates.
 * - The only numbers are the public aggregates from `/platform/impact`, shown
 *   exactly as the API returns them. When publishing is off or the read fails,
 *   the band is replaced by a sentence, never by an estimate.
 *
 * Separate from the student `/talent` screen (a signed-in student's own
 * profile) and from the admin talent directory.
 */
import type { ImpactOut, TalentRequestIn, TalentRequestReceivedOut } from '@nelavista/api-client';
import { BadgeCheck, ClipboardList, FileCheck2, Lock, Send, UsersRound } from 'lucide-react';
import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Reveal } from '../components/Reveal';
import { ApiError, http } from '../lib/http';
import { useApiResource } from '../lib/resource';
import { Button, Field, Select, Textarea } from '../ui';

const STEPS = [
  {
    title: 'Tell us what you are hiring for.',
    body: 'Role, skills, headcount, timeline and budget. A few minutes, no account needed.',
  },
  {
    title: 'We search the network against your brief.',
    body: 'Our team checks the evidence behind every candidate: assessments, reviewed practical work and delivery history.',
  },
  {
    title: 'Review a short list.',
    body: 'Each candidate shares a scoped, time-limited link to their verified record. You see the evidence, not a sales pitch.',
  },
  {
    title: 'Engage the people who fit.',
    body: 'Interview, then hire, contract or run the work as a managed brief with review and payouts handled.',
  },
];

const SIGNALS = [
  {
    icon: BadgeCheck,
    title: 'Skills assessed, not claimed',
    body: 'Role-based assessments against a published pass mark. Results are recorded, never self-reported.',
  },
  {
    icon: FileCheck2,
    title: 'Practical work reviewed',
    body: 'Real tasks checked against a rubric before a skill counts as verified.',
  },
  {
    icon: ClipboardList,
    title: 'Delivery on the record',
    body: 'Paid work passes quality review, so a track record is something you can read, not take on trust.',
  },
  {
    icon: Lock,
    title: 'Shared on the candidate’s terms',
    body: 'We do not publish profiles. A candidate shares a scoped link that expires; nothing is scraped or listed.',
  },
];

// The aggregate figures that speak to capability. Account and university counts
// are reach, not capability, so they stay on /impact.
const CAPABILITY_KEYS = ['verified_skills', 'assessments_passed', 'practical_tasks_passed', 'work_approved'];

const HEADCOUNT_OPTIONS = [
  { value: '', label: 'Choose one (optional)' },
  { value: '1', label: '1 person' },
  { value: '2-5', label: '2-5 people' },
  { value: '6-15', label: '6-15 people' },
  { value: '16+', label: '16 or more' },
];

const TIMELINE_OPTIONS = [
  { value: '', label: 'Choose one (optional)' },
  { value: 'asap', label: 'As soon as possible' },
  { value: '2_weeks', label: 'Within 2 weeks' },
  { value: '1_month', label: 'Within a month' },
  { value: '1_3_months', label: 'In 1-3 months' },
  { value: 'exploring', label: 'Just exploring' },
];

const BUDGET_OPTIONS = [
  { value: '', label: 'Choose one (optional)' },
  { value: 'lt_300', label: 'Under $300' },
  { value: '300_600', label: '$300-$600' },
  { value: '600_1200', label: '$600-$1,200' },
  { value: '1200_2500', label: '$1,200-$2,500' },
  { value: 'gt_2500', label: 'Over $2,500' },
  { value: 'discuss', label: 'Prefer to discuss' },
];

function CapabilityFigures(): JSX.Element {
  const { resource } = useApiResource<ImpactOut>('/platform/impact');
  const metrics =
    resource.status === 'ready'
      ? CAPABILITY_KEYS.map((key) => resource.data.metrics.find((metric) => metric.key === key)).filter(
          (metric): metric is ImpactOut['metrics'][number] => metric !== undefined,
        )
      : [];

  if (resource.status === 'loading') {
    return (
      <p className="nv-meta" role="status">
        Reading the record…
      </p>
    );
  }

  if (metrics.length === 0) {
    return (
      <div className="nv-card nv-stack">
        <p className="nv-h3">Live figures are not published right now.</p>
        <p className="nv-muted">
          We will not put an estimate in their place. Ask us on a call and we will walk you through the
          evidence behind any candidate.
        </p>
      </div>
    );
  }

  return (
    <div className="nv-feature-grid">
      {metrics.map((metric) => (
        <article className="nv-feature" key={metric.key}>
          <p className="nv-meta">{metric.label}</p>
          <p className="nv-stat__value">{metric.value.toLocaleString()}</p>
          <p>{metric.detail}</p>
        </article>
      ))}
    </div>
  );
}

export function HireHome(): JSX.Element {
  return (
    <>
      <section className="nv-container nv-section">
        <Reveal>
          <div className="nv-grid--2">
            <div className="nv-stack">
              <p className="nv-eyebrow">Hire through Nelavista</p>
              <h1 className="nv-display" style={{ fontSize: 'clamp(2.6rem, 6vw, 4.8rem)' }}>
                Hire skilled African talent for the work that matters.
              </h1>
              <p className="nv-lede">
                Tell us who you need. We put forward people whose skills have been assessed and whose work has
                been reviewed, and show you the evidence behind each one.
              </p>
              <div className="nv-row">
                <Link className="nv-button" to="/hire/request">
                  Request talent
                </Link>
                <Link className="nv-button nv-button--secondary" to="/pricing">
                  How pricing works
                </Link>
              </div>
            </div>
            <div className="nv-card nv-stack">
              <UsersRound aria-hidden="true" size={22} strokeWidth={1.6} />
              <h2 className="nv-h3">Not every profile makes the short list.</h2>
              <p className="nv-muted">
                The network is built on learning, assessment and reviewed work. Most of it is university
                students in Nigeria, working remotely in hours that overlap with Europe and the Middle
                East.
              </p>
              <p className="nv-muted">
                We match by hand. There is no self-serve search, and no candidate is listed without their
                consent.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="nv-container nv-section nv-section--tight" aria-labelledby="hire-signals">
        <Reveal>
          <div className="nv-section-head">
            <div>
              <p className="nv-eyebrow">What you see beyond a CV</p>
              <h2 id="hire-signals">Evidence you can act on.</h2>
            </div>
            <p>Every signal below comes from something the platform recorded, not from a self-description.</p>
          </div>
        </Reveal>
        <div className="nv-feature-grid">
          {SIGNALS.map((signal) => {
            const Icon = signal.icon;
            return (
              <article className="nv-feature" key={signal.title}>
                <Icon aria-hidden="true" size={20} strokeWidth={1.7} />
                <h3>{signal.title}</h3>
                <p>{signal.body}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="nv-container nv-section nv-section--tight" aria-labelledby="hire-figures">
        <Reveal>
          <div className="nv-section-head">
            <div>
              <p className="nv-eyebrow">The record so far</p>
              <h2 id="hire-figures">What the network has proven.</h2>
            </div>
            <p>
              Live counts from the platform database, the same figures as the{' '}
              <Link to="/impact">impact page</Link>. Nothing is estimated, and zero stays visible.
            </p>
          </div>
        </Reveal>
        <CapabilityFigures />
      </section>

      <section className="nv-container nv-section nv-section--tight" aria-labelledby="hire-how">
        <Reveal>
          <div className="nv-section-head">
            <div>
              <p className="nv-eyebrow">How it works</p>
              <h2 id="hire-how">From brief to short list.</h2>
            </div>
            <p>Curated matching by people who know the network, not an open marketplace.</p>
          </div>
        </Reveal>
        <div className="nv-feature-grid">
          {STEPS.map((step, index) => (
            <article className="nv-feature" key={step.title}>
              <span className="nv-feature__number">{String(index + 1).padStart(2, '0')}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="nv-container nv-section--tight">
        <Reveal>
          <div className="nv-card nv-stack nv-stack--tight">
            <p className="nv-eyebrow">Ready when you are</p>
            <h2 className="nv-h2">Tell us about the role.</h2>
            <p className="nv-muted" style={{ maxWidth: '60ch' }}>
              The request goes straight to our team, and a person replies by email.
            </p>
            <Link className="nv-button" style={{ alignSelf: 'flex-start' }} to="/hire/request">
              Request talent
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}

interface FormState {
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  role: string;
  skills: string;
  headcount: string;
  timeline: string;
  budget: string;
  details: string;
  website: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

const EMPTY: FormState = {
  company: '',
  contact_name: '',
  email: '',
  phone: '',
  role: '',
  skills: '',
  headcount: '',
  timeline: '',
  budget: '',
  details: '',
  website: '',
};

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.company.trim().length < 2) errors.company = 'Add your company or organisation name.';
  if (form.contact_name.trim().length < 2) errors.contact_name = 'Tell us who we should speak to.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
    errors.email = 'Enter an email address we can reply to.';
  }
  if (form.role.trim().length < 2) errors.role = 'Name the role or the kind of talent you need.';
  if (form.details.trim().length < 10) {
    errors.details = 'A sentence or two is enough, for example "Two chat support agents for evening cover."';
  }
  return errors;
}

function orNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function HireRequest(): JSX.Element {
  const navigate = useNavigate();
  const [form, setForm] = React.useState<FormState>(EMPTY);
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  function set<K extends keyof FormState>(key: K) {
    return (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = event.target.value;
      setForm((current) => ({ ...current, [key]: value }));
    };
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;

    const body: TalentRequestIn = {
      company: form.company.trim(),
      contact_name: form.contact_name.trim(),
      email: form.email.trim(),
      phone: orNull(form.phone),
      role: form.role.trim(),
      skills: orNull(form.skills),
      headcount: (orNull(form.headcount) as TalentRequestIn['headcount']) ?? null,
      timeline: (orNull(form.timeline) as TalentRequestIn['timeline']) ?? null,
      budget: (orNull(form.budget) as TalentRequestIn['budget']) ?? null,
      details: form.details.trim(),
      website: orNull(form.website),
    };

    setBusy(true);
    try {
      await http.post<TalentRequestReceivedOut>('/talent-requests', body);
      const firstName = body.contact_name.split(/\s+/)[0] ?? '';
      navigate('/hire/received', { state: { firstName } });
    } catch (err) {
      setFailure(
        err instanceof ApiError
          ? err.message
          : 'Your request could not be sent. Check your connection and try again.',
      );
      setBusy(false);
    }
  }

  return (
    <section className="nv-container nv-section">
      <div className="nv-contact-grid">
        <div className="nv-stack">
          <p className="nv-eyebrow">Request talent</p>
          <h1 className="nv-display" style={{ fontSize: 'clamp(2.4rem, 5vw, 4rem)' }}>
            Tell us who you need.
          </h1>
          <p className="nv-lede">
            No account needed. The request goes straight to our team, and a person replies by email.
          </p>

          <form className="nv-stack" noValidate onSubmit={(event) => void onSubmit(event)}>
            <Field
              autoComplete="organization"
              error={errors.company}
              id="hire-company"
              label="Company or organisation"
              maxLength={150}
              onChange={set('company')}
              required
              value={form.company}
            />
            <Field
              autoComplete="name"
              error={errors.contact_name}
              id="hire-contact-name"
              label="Your name"
              maxLength={120}
              onChange={set('contact_name')}
              required
              value={form.contact_name}
            />
            <Field
              autoComplete="email"
              error={errors.email}
              id="hire-email"
              label="Work email"
              maxLength={255}
              onChange={set('email')}
              required
              type="email"
              value={form.email}
            />
            <Field
              autoComplete="tel"
              hint="Optional. Include the country code."
              id="hire-phone"
              label="Phone or WhatsApp"
              maxLength={40}
              onChange={set('phone')}
              type="tel"
              value={form.phone}
            />
            <Field
              error={errors.role}
              hint='For example "Front-end developer" or "Customer support team".'
              id="hire-role"
              label="Role or talent needed"
              maxLength={200}
              onChange={set('role')}
              required
              value={form.role}
            />
            <Field
              hint="Optional. Tools, languages or experience that matter."
              id="hire-skills"
              label="Key skills"
              maxLength={500}
              onChange={set('skills')}
              value={form.skills}
            />
            <Select
              id="hire-headcount"
              label="How many people"
              onChange={set('headcount')}
              options={HEADCOUNT_OPTIONS}
              value={form.headcount}
            />
            <Select
              id="hire-timeline"
              label="When do you want them to start"
              onChange={set('timeline')}
              options={TIMELINE_OPTIONS}
              value={form.timeline}
            />
            <Select
              hint="Per person, per month, in US dollars."
              id="hire-budget"
              label="Budget"
              onChange={set('budget')}
              options={BUDGET_OPTIONS}
              value={form.budget}
            />
            <Textarea
              error={errors.details}
              hint="The work, the hours, how you want to engage, anything else we should know."
              id="hire-details"
              label="About the work"
              maxLength={4000}
              onChange={set('details')}
              required
              rows={6}
              value={form.details}
            />

            {/* Honeypot: hidden from people and assistive tech; bots fill it in. */}
            <div aria-hidden="true" className="nv-sr-only">
              <label htmlFor="hire-website">Leave this field empty</label>
              <input
                autoComplete="off"
                id="hire-website"
                name="website"
                onChange={set('website')}
                tabIndex={-1}
                type="text"
                value={form.website}
              />
            </div>

            {failure ? (
              <p className="nv-field__error" role="alert">
                {failure}
              </p>
            ) : null}

            <Button disabled={busy} style={{ alignSelf: 'flex-start' }} type="submit">
              <Send aria-hidden="true" size={16} />
              {busy ? 'Sending' : 'Send request'}
            </Button>
          </form>
        </div>

        <aside className="nv-contact-card nv-stack" aria-label="What happens next">
          <Lock aria-hidden="true" size={22} strokeWidth={1.6} />
          <h2>What happens next</h2>
          <ul className="nv-list">
            <li>Our team reads every request and replies from a real inbox.</li>
            <li>We may ask a few questions to sharpen the brief before searching.</li>
            <li>Candidates share their verified record through a link that expires.</li>
          </ul>
          <div className="nv-divider" />
          <p className="nv-muted" style={{ fontSize: 'var(--nv-text-sm)' }}>
            We use your details only to answer this request. See the{' '}
            <Link to="/legal/privacy">privacy notice</Link>.
          </p>
        </aside>
      </div>
    </section>
  );
}

export function HireReceived(): JSX.Element {
  const location = useLocation();
  const state = location.state as { firstName?: string } | null;
  const firstName = state?.firstName?.trim();

  return (
    <section className="nv-container nv-section">
      <div className="nv-stack" style={{ maxWidth: '46rem' }}>
        <p className="nv-eyebrow">Request received</p>
        <h1 className="nv-display" style={{ fontSize: 'clamp(2.4rem, 5vw, 4rem)' }}>
          {firstName ? `Thanks, ${firstName}.` : 'Thanks. We have your request.'}
        </h1>
        <p className="nv-lede">
          Your request is with our team. A person will reply by email, with questions about the brief or a
          first short list.
        </p>
        <p className="nv-muted">
          Need to add something? Reply to our email when it arrives, or write to{' '}
          <a href="mailto:hello@nelavista.com">hello@nelavista.com</a>.
        </p>
        <div className="nv-row">
          <Link className="nv-button" to="/hire">
            Back to hiring
          </Link>
          <Link className="nv-button nv-button--secondary" to="/how-it-works">
            See how Nelavista works
          </Link>
        </div>
      </div>
    </section>
  );
}
