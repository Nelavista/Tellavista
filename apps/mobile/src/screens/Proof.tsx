import type {
  AttemptOut,
  AttemptResultOut,
  AssessmentListOut,
  TranscriptOut,
  VerificationOut,
} from '@nelavista/api-client';
import * as React from 'react';

import { TaskControl, type TaskValue } from '../components/TaskControl';
import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { answerFor, controlFor } from '../lib/taskForm';
import { useApi } from '../lib/useApi';
import { Body, Badge, Button, Card, Empty, ErrorText, H2, ListRow, Loading, Muted, Screen, Section, useNav } from '../ui';

export function Verification({
  navigate,
}: {
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const badges = useApi<VerificationOut>('/verification');
  const catalog = useApi<AssessmentListOut>('/verification/assessments');
  const assessments = catalog.remote.status === 'ready' ? catalog.remote.data.assessments : [];

  return (
    <Screen
      title="Verification"
      onBack={nav.back}
      onRefresh={() => {
        badges.reload();
        catalog.reload();
      }}
    >
      <Muted>Proof comes from a passed assessment or a reviewed practical task. Lessons are not proof.</Muted>

      {badges.remote.status === 'ready'
        ? badges.remote.data.skills
            .filter((skill) => skill.status === 'suspended' || skill.status === 'at_risk')
            .map((skill) => {
              const assessment = assessments.find((row) => row.skill_id === skill.skill_id);
              return (
                <Card key={`reverify-${skill.skill_id}`}>
                  <H2>{skill.status === 'suspended' ? 'Re-verification needed' : 'Badge at risk'}</H2>
                  <Body>
                    {skill.skill}: {skill.status_reason ?? 'Recent work quality lowered this badge.'}
                  </Body>
                  {assessment ? (
                    <Button
                      tone="ghost"
                      label={`Re-verify ${skill.skill}`}
                      onPress={() => navigate({ name: 'assessment', slug: assessment.slug })}
                    />
                  ) : (
                    <Muted>No assessment is published for this skill yet, so there is nothing to sit.</Muted>
                  )}
                </Card>
              );
            })
        : null}

      {badges.remote.status === 'loading' ? <Loading /> : null}
      {badges.remote.status === 'error' ? <ErrorText message={badges.remote.message} /> : null}
      {badges.remote.status === 'ready'
        ? badges.remote.data.skills.map((skill) => (
            <Card key={skill.skill_id}>
              <H2>{skill.skill}</H2>
              <Badge
                label={skill.verified ? 'Verified' : skill.status.replace(/_/g, ' ')}
                tone={skill.verified ? 'ok' : skill.status === 'suspended' || skill.status === 'at_risk' ? 'bad' : 'muted'}
              />
              <Muted>
                {skill.verified
                  ? 'You passed an assessment for this skill.'
                  : 'An open sitting is not proof until it is submitted and passed.'}
              </Muted>
            </Card>
          ))
        : null}

      <H2>Assessments</H2>
      {catalog.remote.status === 'loading' ? <Loading /> : null}
      {catalog.remote.status === 'error' ? <ErrorText message={catalog.remote.message} /> : null}
      {catalog.remote.status === 'ready'
        ? catalog.remote.data.assessments.map((assessment) => (
            <ListRow
              key={assessment.id}
              title={assessment.title}
              meta={`${assessment.task_count} task${assessment.task_count === 1 ? '' : 's'}, pass at ${
                assessment.pass_threshold
              }%, ${assessment.max_attempts} attempt(s)`}
              onPress={() => navigate({ name: 'assessment', slug: assessment.slug })}
            />
          ))
        : null}
      {catalog.remote.status === 'ready' && catalog.remote.data.assessments.length === 0 ? (
        <Empty
          title="No assessment is published yet"
          body="A practical task is the other way to prove a skill."
          action={<Button label="See practical tasks" onPress={() => navigate({ name: 'practical' })} tone="ghost" />}
        />
      ) : null}

      <Section title="Other proof">
        <ListRow
          title="Practical tasks"
          meta="Real work, reviewed by a person against a rubric"
          onPress={() => navigate({ name: 'practical' })}
        />
        <ListRow
          title="Transcript"
          meta="What you learned, proved and delivered"
          onPress={() => navigate({ name: 'transcript' })}
        />
      </Section>
    </Screen>
  );
}

export function AssessmentScreen({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const [attempt, setAttempt] = React.useState<AttemptOut | null>(null);
  const [values, setValues] = React.useState<Record<number, TaskValue>>({});
  const [result, setResult] = React.useState<AttemptResultOut | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        setAttempt(await api.post<AttemptOut>(`/verification/assessments/${slug}/start`));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not open this assessment.');
      }
    })();
  }, [slug]);

  const answers: Record<string, Record<string, unknown>> = {};
  if (attempt) {
    for (const task of attempt.tasks) {
      const control = controlFor(task.input_schema, task.answer_schema);
      const answer = answerFor(control, values[task.task_id] ?? null);
      if (answer) answers[String(task.task_id)] = answer;
    }
  }

  async function submit(): Promise<void> {
    if (!attempt) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post<AttemptResultOut>(`/verification/attempts/${attempt.attempt_id}/submit`, { answers }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit this sitting.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Assessment" onBack={nav.back}>
      {error ? <ErrorText message={error} /> : null}
      {!attempt && !error ? <Loading /> : null}
      {result ? (
        <Card>
          <H2>{result.expired ? 'Expired' : result.passed ? 'Passed' : 'Not passed yet'}</H2>
          <Body>
            Score {result.score}
            {result.pass_threshold !== null ? `, pass mark ${result.pass_threshold}%` : ''}
          </Body>
          <Muted>
            {result.passed
              ? 'A proved line is on your transcript.'
              : 'A failed sitting does not remove an existing badge.'}
          </Muted>
          {result.tasks.map((task) => (
            <Muted key={task.task_id}>
              Task {task.ordinal}: {task.correct ? 'correct' : 'incorrect'} ({task.points}/{task.max_points})
              {task.feedback ? `. ${task.feedback}` : ''}
            </Muted>
          ))}
          <Button
            label="Review answers"
            onPress={() => navigate({ name: 'attempt-review', id: result.attempt_id })}
            accessibilityHint="Shows each task, your answer, the expected answer and the feedback"
          />
          <Button label="Back to verification" onPress={() => navigate({ name: 'verification' })} tone="ghost" />
        </Card>
      ) : attempt ? (
        <>
          <Muted>
            {attempt.tasks.length} task(s). Leaving the app does not lose the sitting; it resumes these
            tasks until it expires.
          </Muted>
          {attempt.tasks.map((task) => {
            const control = controlFor(task.input_schema, task.answer_schema);
            return (
              <Card key={task.task_id}>
                <H2>
                  Task {task.ordinal}, {task.points} point(s)
                </H2>
                {Object.entries(task.payload)
                  .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
                  .map(([key, value]) => (
                    <Muted key={key}>
                      {key.replace(/_/g, ' ')}: {String(value)}
                    </Muted>
                  ))}
                <TaskControl
                  control={control}
                  value={values[task.task_id] ?? null}
                  onChange={(next) => setValues((current) => ({ ...current, [task.task_id]: next }))}
                />
              </Card>
            );
          })}
          <Button
            disabled={busy || Object.keys(answers).length === 0}
            label={busy ? 'Submitting…' : 'Submit this sitting'}
            onPress={() => void submit()}
          />
          <Muted>
            {Object.keys(answers).length} of {attempt.tasks.length} answered. Unanswered tasks score zero.
          </Muted>
        </>
      ) : null}
    </Screen>
  );
}

export function Transcript({ navigate }: { navigate: (route: Route) => void }): JSX.Element {
  const nav = useNav();
  const transcript = useApi<TranscriptOut>('/verification/transcript');
  return (
    <Screen title="Transcript" onBack={nav.back}>
      {transcript.remote.status === 'loading' ? <Loading /> : null}
      {transcript.remote.status === 'error' ? <ErrorText message={transcript.remote.message} /> : null}
      {transcript.remote.status === 'ready' ? (
        <>
          <Muted>
            {transcript.remote.data.counts.learned} learned, {transcript.remote.data.counts.proved} proved,{' '}
            {transcript.remote.data.counts.delivered} delivered
          </Muted>
          {transcript.remote.data.entries.map((entry) => (
            <Card key={entry.id}>
              <H2>{entry.title}</H2>
              <Muted>
                {entry.kind}, {entry.skill ?? 'general'}, on {entry.occurred_at.slice(0, 10)}
              </Muted>
              <Muted>
                Evidence: {entry.evidence.type} #{entry.evidence.id}
              </Muted>
            </Card>
          ))}
          {transcript.remote.data.entries.length === 0 ? <Muted>Nothing recorded yet.</Muted> : null}
        </>
      ) : null}
    </Screen>
  );
}
