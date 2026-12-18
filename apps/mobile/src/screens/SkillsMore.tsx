/**
 * Skills, the deeper screens (B6/B7): my learning, the review of a submitted
 * assessment, and practical tasks. Web is the reference for content and copy
 * (routes/MyLearning.tsx, AttemptReview.tsx, PracticalTask.tsx and the practical
 * panel of Verification.tsx).
 */
import type {
  AttemptReviewOut,
  MyLearningOut,
  PathOut,
  PracticalSubmissionOut,
  PracticalTaskListOut,
  PracticalTaskOut,
} from '@nelavista/api-client';
import * as Crypto from 'expo-crypto';
import * as React from 'react';
import { Pressable } from 'react-native';

import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Divider,
  Empty,
  ErrorText,
  Field,
  H2,
  ListRow,
  Loading,
  Muted,
  Note,
  Progress,
  Row,
  Screen,
  Section,
  useNav,
} from '../ui';

function messageOf(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

/** Markdown as plain readable paragraphs, the same reduction LessonScreen uses. */
function markdownBlocks(markdown: string): string[] {
  return markdown
    .split(/\n{2,}/)
    .map((block) => block.replace(/[#*`>]/g, '').trim())
    .filter((block) => block.length > 0);
}

/** Web lib/format.ts `formatAnswer`, so an answer reads the same on both. */
function formatAnswer(value: unknown): string {
  if (value === null || value === undefined) return 'No answer';
  if (typeof value === 'string') return value.length > 0 ? value : 'No answer';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const parts = value.map((item) => formatAnswer(item)).filter((item) => item !== 'No answer');
    return parts.length > 0 ? parts.join(', ') : 'No answer';
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 1 && keys[0] !== undefined) {
    const only = record[keys[0]];
    if (typeof only === 'string' || typeof only === 'number') return String(only);
  }
  return JSON.stringify(value);
}

function whenLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------------------
// My learning
// ---------------------------------------------------------------------------

function nextRoute(path: PathOut): Route | null {
  const step = path.next_step;
  if (!step) return null;
  if (step.lesson_slug) return { name: 'lesson', slug: step.lesson_slug };
  if (step.task_template_id) return { name: 'practice', id: step.task_template_id };
  return { name: 'path', slug: path.slug };
}

export function MyLearningScreen(): JSX.Element {
  const nav = useNav();
  const learning = useApi<MyLearningOut>('/skills/my-learning');
  const paths = learning.remote.status === 'ready' ? learning.remote.data.paths : [];
  // The first path with a next step carries the screen's one primary action.
  const leadId = paths.find((path) => path.next_step)?.id;

  return (
    <Screen title="My learning" onBack={nav.back} onRefresh={learning.reload}>
      {learning.remote.status === 'loading' ? <Loading /> : null}
      {learning.remote.status === 'error' ? (
        <Empty
          title="Your learning did not load"
          body={learning.remote.message}
          action={<Button label="Try again" onPress={learning.reload} tone="ghost" />}
        />
      ) : null}
      {learning.remote.status === 'ready' && paths.length === 0 ? (
        <Empty
          title="Nothing started yet"
          body="Pick a skill and open its first lesson. Progress appears here as soon as you start."
          action={<Button label="Browse skills" onPress={() => nav.navigate({ name: 'skills' })} />}
        />
      ) : null}
      {paths.length > 0 ? (
        <>
          <Muted>Only paths you have opened appear here. Progress is saved per step, not per visit.</Muted>
          {paths.map((path) => {
            const route = nextRoute(path);
            return (
              <Pressable
                accessibilityHint="Opens the learning path"
                accessibilityRole="button"
                key={path.id}
                onPress={() => nav.navigate({ name: 'path', slug: path.slug })}
              >
                <Card>
                  <H2>{path.title}</H2>
                  <Muted>
                    {path.completed_steps} of {path.required_steps} steps done
                  </Muted>
                  <Progress label={`${path.title} progress`} percent={path.percent_complete} />
                  {path.next_step && route ? (
                    <>
                      <Divider />
                      <Muted>Next: {path.next_step.title ?? path.next_step.kind}</Muted>
                      <Button
                        label="Continue"
                        onPress={() => nav.navigate(route)}
                        tone={path.id === leadId ? 'primary' : 'ghost'}
                      />
                    </>
                  ) : (
                    <Muted>Every step is done. Verification comes from an assessment, not from these steps.</Muted>
                  )}
                </Card>
              </Pressable>
            );
          })}
          <Button label="Browse skills" onPress={() => nav.navigate({ name: 'skills' })} tone="ghost" />
        </>
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Attempt review
// ---------------------------------------------------------------------------

export function AttemptReviewScreen({ id }: { id: number }): JSX.Element {
  const nav = useNav();
  const review = useApi<AttemptReviewOut>(`/verification/attempts/${id}`);

  return (
    <Screen title="Your answers" onBack={nav.back} onRefresh={review.reload}>
      {review.remote.status === 'loading' ? <Loading /> : null}
      {review.remote.status === 'error' ? (
        <Empty
          title="This attempt did not load"
          body={review.remote.message}
          action={<Button label="Try again" onPress={review.reload} tone="ghost" />}
        />
      ) : null}
      {review.remote.status === 'ready'
        ? (() => {
            const data = review.remote.data;
            const submitted = whenLabel(data.submitted_at);
            return (
              <>
                <Card>
                  <Row>
                    <H2>Score {data.score ?? 0}%</H2>
                    <Badge label={data.passed ? 'Passed' : 'Not passed'} tone={data.passed ? 'ok' : 'warn'} />
                  </Row>
                  {submitted ? <Muted>Submitted {submitted}</Muted> : null}
                </Card>

                <Section title={`Tasks (${data.tasks.length})`}>
                  {data.tasks.length === 0 ? (
                    <Empty
                      title="Nothing to review"
                      body="This attempt has no recorded tasks. If that looks wrong, contact support."
                    />
                  ) : (
                    data.tasks.map((task) => (
                      <Card key={task.task_id}>
                        <Row>
                          <H2>Task {task.ordinal}</H2>
                          <Badge label={task.correct ? 'Correct' : 'Incorrect'} tone={task.correct ? 'ok' : 'bad'} />
                        </Row>
                        {Object.entries(task.payload ?? {})
                          .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
                          .map(([key, value]) => (
                            <Body key={key}>
                              {key.replace(/_/g, ' ')}: {String(value)}
                            </Body>
                          ))}
                        <Divider />
                        <Muted>Your answer: {formatAnswer(task.answer)}</Muted>
                        {!task.correct ? <Muted>Expected: {formatAnswer(task.expected_answer)}</Muted> : null}
                        {task.feedback ? <Body>{task.feedback}</Body> : null}
                      </Card>
                    ))
                  )}
                </Section>

                <Button label="Sit an assessment" onPress={() => nav.navigate({ name: 'verification' })} />
                <Button label="See your transcript" onPress={() => nav.navigate({ name: 'transcript' })} tone="ghost" />
              </>
            );
          })()
        : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Practical tasks
// ---------------------------------------------------------------------------

export function PracticalListScreen(): JSX.Element {
  const nav = useNav();
  const list = useApi<PracticalTaskListOut>('/verification/practical');

  return (
    <Screen title="Practical tasks" onBack={nav.back} onRefresh={list.reload}>
      <Muted>
        Real work judged against a published rubric. A person reviews it, so it takes longer than an assessment
        and is not graded instantly.
      </Muted>
      {list.remote.status === 'loading' ? <Loading /> : null}
      {list.remote.status === 'error' ? <ErrorText message={list.remote.message} /> : null}
      {list.remote.status === 'ready' && list.remote.data.tasks.length === 0 ? (
        <Empty
          title="Nothing to sit yet"
          body="No practical task is published for the skills you are learning. An assessment is the other way to prove a skill."
          action={<Button label="Open verification" onPress={() => nav.navigate({ name: 'verification' })} />}
        />
      ) : null}
      {list.remote.status === 'ready'
        ? list.remote.data.tasks.map((task) => (
            <ListRow
              key={task.id}
              title={task.title}
              meta="Reviewed against a rubric. Read the brief first."
              badge={<Badge label="Human review" tone="info" />}
              onPress={() => nav.navigate({ name: 'practical-task', slug: task.slug })}
            />
          ))
        : null}
    </Screen>
  );
}

function rubricRows(rubric: unknown): Array<{ label: string; detail: string }> {
  if (Array.isArray(rubric)) {
    return rubric.map((item, index) => {
      if (typeof item === 'string') return { label: `Criterion ${index + 1}`, detail: item };
      if (item && typeof item === 'object') {
        const record = item as Record<string, unknown>;
        return {
          label: String(record.name ?? record.label ?? `Criterion ${index + 1}`),
          detail: String(record.description ?? record.detail ?? record.weight ?? ''),
        };
      }
      return { label: `Criterion ${index + 1}`, detail: String(item) };
    });
  }
  if (rubric && typeof rubric === 'object') {
    return Object.entries(rubric as Record<string, unknown>).map(([label, detail]) => ({
      label,
      detail: typeof detail === 'string' ? detail : JSON.stringify(detail),
    }));
  }
  return [];
}

export function PracticalTaskScreen({ slug }: { slug: string }): JSX.Element {
  const nav = useNav();
  // There is no single-task read: like the web, the brief comes from the list.
  const list = useApi<PracticalTaskListOut>('/verification/practical');
  const task: PracticalTaskOut | undefined =
    list.remote.status === 'ready' ? list.remote.data.tasks.find((row) => row.slug === slug) : undefined;

  return (
    <Screen title="Practical task" onBack={nav.back} onRefresh={list.reload}>
      {list.remote.status === 'loading' ? <Loading /> : null}
      {list.remote.status === 'error' ? (
        <Empty
          title="This task did not load"
          body={list.remote.message}
          action={<Button label="Try again" onPress={list.reload} tone="ghost" />}
        />
      ) : null}
      {list.remote.status === 'ready' && !task ? (
        <Empty
          title="Task not available"
          body="This task is not published, or it was withdrawn. Nothing you already submitted is lost."
          action={<Button label="See practical tasks" onPress={() => nav.navigate({ name: 'practical' })} />}
        />
      ) : null}
      {task ? <PracticalTaskBody slug={slug} task={task} /> : null}
    </Screen>
  );
}

function PracticalTaskBody({ slug, task }: { slug: string; task: PracticalTaskOut }): JSX.Element {
  const nav = useNav();
  const [summary, setSummary] = React.useState('');
  const [deliverable, setDeliverable] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState<PracticalSubmissionOut | null>(null);
  // Generated once per visit: pressing send again after a dropped response
  // re-sends the same key, so the API stores one submission, not two.
  const clientKey = React.useRef(`practical-${slug}-${Crypto.randomUUID()}`);

  const blocks = markdownBlocks(task.brief_md);
  const criteria = rubricRows(task.rubric);
  const ready = summary.trim().length >= 20;

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      setSent(
        await api.post<PracticalSubmissionOut>(`/verification/practical/${slug}`, {
          payload: { summary: summary.trim(), deliverable_url: deliverable.trim() || null },
          client_key: clientKey.current,
        }),
      );
    } catch (err) {
      setError(messageOf(err, 'Could not send your work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <H2>{task.title}</H2>
        <Row>
          <Badge label="Human review" tone="info" />
        </Row>
        <Muted>Reviewed by a person against the rubric below.</Muted>
      </Card>

      <Section title="The brief">
        <Card>
          {blocks.length === 0 ? (
            <Badge label="The brief has not been written yet. Do not start this task." tone="warn" />
          ) : (
            blocks.map((block, index) => <Body key={index}>{block}</Body>)
          )}
        </Card>
      </Section>

      <Section title="How it will be judged">
        {criteria.length === 0 ? (
          <Empty title="No rubric" body="No rubric is published, so this task cannot be reviewed yet." />
        ) : (
          <Card tone="tinted">
            {criteria.map((row, index) => (
              <React.Fragment key={`${row.label}-${index}`}>
                {index > 0 ? <Divider /> : null}
                <H2>{row.label}</H2>
                {row.detail ? <Muted>{row.detail}</Muted> : null}
              </React.Fragment>
            ))}
          </Card>
        )}
      </Section>

      {sent ? (
        <Card>
          <H2>Sent for review</H2>
          <Body>{sent.message}</Body>
          <Muted>
            Status: {sent.status.replace(/_/g, ' ')}. The result and the reviewer&apos;s notes arrive on your
            transcript and in notifications.
          </Muted>
          <Button label="Back to verification" onPress={() => nav.navigate({ name: 'verification' })} tone="ghost" />
        </Card>
      ) : (
        <Section title="Send your work">
          <Muted>Explain what you did and how it meets the brief. A link is optional but makes review faster.</Muted>
          <Field
            hint={`${summary.trim().length} characters (at least 20)`}
            label="What you did"
            multiline
            onChangeText={setSummary}
            value={summary}
          />
          <Field
            autoCapitalize="none"
            autoCorrect={false}
            hint="Optional. A URL a reviewer can open."
            keyboardType="url"
            label="Link to the deliverable"
            maxLength={1024}
            onChangeText={setDeliverable}
            placeholder="https://"
            value={deliverable}
          />
          <ErrorText message={error} />
          <Note message={busy ? 'Sending… a retry uses the same key, so it cannot create two submissions.' : null} />
          <Button
            disabled={busy || !ready}
            label={busy ? 'Sending…' : 'Send for review'}
            onPress={() => void submit()}
          />
        </Section>
      )}
    </>
  );
}
