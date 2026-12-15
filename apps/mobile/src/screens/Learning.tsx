import type {
  LessonCompletedOut,
  LessonOut,
  PathOut,
  PracticeBriefOut,
  PracticeResultOut,
  SkillDetailOut,
  SkillsOut,
} from '@nelavista/api-client';
import * as React from 'react';

import { TaskControl, type TaskValue } from '../components/TaskControl';
import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { answerFor, controlFor } from '../lib/taskForm';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Empty,
  ErrorText,
  H2,
  ListRow,
  Loading,
  Muted,
  Note,
  Progress,
  Screen,
  Section,
  useNav,
} from '../ui';

export function Skills({ navigate }: { navigate: (route: Route) => void }): JSX.Element {
  const skills = useApi<SkillsOut>('/skills');
  return (
    <Screen eyebrow="Grow" title="Skills" onRefresh={skills.reload}>
      <Section title="Your progress">
        <ListRow
          title="My learning"
          meta="Paths you have started, and the next step in each"
          onPress={() => navigate({ name: 'my-learning' })}
        />
        <ListRow
          title="Verification"
          meta="Assessments that prove a skill"
          onPress={() => navigate({ name: 'verification' })}
        />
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
      <Section title="Languages">
        <ListRow
          title="Language lab"
          meta="African-language practice and contributions"
          onPress={() => navigate({ name: 'lab' })}
        />
        <ListRow
          title="Languages"
          meta="The languages you speak, read and write"
          onPress={() => navigate({ name: 'languages' })}
        />
      </Section>
      <Section title="Browse skills">
        {skills.remote.status === 'loading' ? <Loading /> : null}
        {skills.remote.status === 'error' ? <ErrorText message={skills.remote.message} /> : null}
        {skills.remote.status === 'ready' && skills.remote.data.skills.length === 0 ? (
          <Empty title="No skill is published yet" body="When a skill gets its first learning path, it appears here." />
        ) : null}
        {skills.remote.status === 'ready'
          ? skills.remote.data.skills.map((skill) => (
              <ListRow
                key={skill.id}
                title={skill.name}
                subtitle={skill.description ?? null}
                meta={`${skill.published_paths} published path${skill.published_paths === 1 ? '' : 's'}`}
                onPress={() => navigate({ name: 'skill', slug: skill.slug })}
              />
            ))
          : null}
      </Section>
    </Screen>
  );
}

export function SkillDetail({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const skill = useApi<SkillDetailOut>(`/skills/${slug}`);
  return (
    <Screen title="Skill" onBack={nav.back} onRefresh={skill.reload}>
      {skill.remote.status === 'loading' ? <Loading /> : null}
      {skill.remote.status === 'error' ? <ErrorText message={skill.remote.message} /> : null}
      {skill.remote.status === 'ready' ? (
        <>
          <Card>
            <H2>{skill.remote.data.name}</H2>
            {skill.remote.data.description ? <Body>{skill.remote.data.description}</Body> : null}
          </Card>
          {skill.remote.data.paths.map((path) => (
            <ListRow
              key={path.id}
              title={path.title}
              subtitle={path.summary ?? null}
              meta={`${path.level}${path.estimated_hours ? ` · about ${path.estimated_hours} hour(s)` : ''}`}
              onPress={() => navigate({ name: 'path', slug: path.slug })}
            />
          ))}
          {skill.remote.data.paths.length === 0 ? (
            <Empty
              title="No published path yet"
              body="This skill has no learning path yet. Browse another skill, or check verification for an assessment."
              action={<Button label="Browse skills" onPress={() => navigate({ name: 'skills' })} tone="ghost" />}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

export function PathScreen({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const path = useApi<PathOut>(`/skills/paths/${slug}`);
  // The path's next step is highlighted and carries the screen's one primary action.
  const nextId = path.remote.status === 'ready' ? path.remote.data.next_step?.id : undefined;
  return (
    <Screen title="Learning path" onBack={nav.back} onRefresh={path.reload}>
      {path.remote.status === 'loading' ? <Loading /> : null}
      {path.remote.status === 'error' ? <ErrorText message={path.remote.message} /> : null}
      {path.remote.status === 'ready' ? (
        <>
          <Card>
            <H2>{path.remote.data.title}</H2>
            <Muted>
              {path.remote.data.completed_steps} of {path.remote.data.required_steps} required steps
            </Muted>
            <Progress label="Path progress" percent={path.remote.data.percent_complete} />
          </Card>
          {path.remote.data.steps.map((step) => (
            <Card key={step.id} tone={step.id === nextId ? 'tinted' : 'default'}>
              <H2>
                {step.ordinal}. {step.title ?? step.kind}
              </H2>
              <Badge
                label={step.completed ? 'Complete' : step.unlocked ? 'Open' : 'Locked'}
                tone={step.completed ? 'ok' : step.unlocked ? 'info' : 'muted'}
              />
              {step.unlocked && step.lesson_slug ? (
                <Button
                  tone={step.id === nextId ? 'primary' : 'ghost'}
                  label={step.completed ? 'Read again' : 'Open lesson'}
                  onPress={() => navigate({ name: 'lesson', slug: step.lesson_slug as string })}
                />
              ) : null}
              {step.unlocked && step.task_template_id ? (
                <Button
                  label="Practise"
                  onPress={() => navigate({ name: 'practice', id: step.task_template_id as number })}
                  tone="ghost"
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

export function LessonScreen({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const lesson = useApi<LessonOut>(`/skills/lessons/${slug}`);
  const startedFor = React.useRef<number | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const lessonId = lesson.remote.status === 'ready' ? lesson.remote.data.id : null;

  // Opening a lesson records it as started, once per lesson. A failure only
  // loses the "in progress" marker, so it is not shown to the student.
  React.useEffect(() => {
    if (lessonId === null || startedFor.current === lessonId) return;
    startedFor.current = lessonId;
    api.post<unknown>(`/skills/lessons/${lessonId}/start`).catch(() => undefined);
  }, [lessonId]);

  async function complete(): Promise<void> {
    if (lesson.remote.status !== 'ready') return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<LessonCompletedOut>(
        `/skills/lessons/${lesson.remote.data.id}/complete`,
      );
      setNote(result.note);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your progress.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Lesson" onBack={nav.back}>
      {lesson.remote.status === 'loading' ? <Loading /> : null}
      {lesson.remote.status === 'error' ? <ErrorText message={lesson.remote.message} /> : null}
      {lesson.remote.status === 'ready' ? (
        <>
          <Card>
            <H2>{lesson.remote.data.title}</H2>
            {lesson.remote.data.body_md
              .split(/\n{2,}/)
              .filter((block) => block.trim())
              .map((block, index) => (
                <Body key={index}>{block.replace(/[#*`>]/g, '').trim()}</Body>
              ))}
          </Card>
          <Note message={note} />
          <ErrorText message={error} />
          <Button label={busy ? 'Saving…' : 'Mark complete'} onPress={() => void complete()} disabled={busy} />
          <Muted>Completing a lesson is progress, not proof of the skill.</Muted>
        </>
      ) : null}
    </Screen>
  );
}

export function PracticeScreen({
  templateId,
  navigate,
}: {
  templateId: number;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const brief = useApi<PracticeBriefOut>(`/skills/tasks/${templateId}`);
  const [value, setValue] = React.useState<TaskValue>(null);
  const [result, setResult] = React.useState<PracticeResultOut | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const control =
    brief.remote.status === 'ready'
      ? controlFor(brief.remote.data.input_schema, brief.remote.data.answer_schema)
      : { kind: 'unsupported' as const, reason: 'Loading…' };
  const answer = answerFor(control, value);

  async function submit(): Promise<void> {
    if (!answer) return;
    setBusy(true);
    setError(null);
    try {
      setResult(
        await api.post<PracticeResultOut>(`/skills/tasks/${templateId}/practice`, { answer }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not check that answer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Practice" onBack={nav.back}>
      {brief.remote.status === 'loading' ? <Loading /> : null}
      {brief.remote.status === 'error' ? <ErrorText message={brief.remote.message} /> : null}
      {brief.remote.status === 'ready' ? (
        <>
          <Card>
            <H2>{brief.remote.data.name}</H2>
            <Muted>{brief.remote.data.instructions_md}</Muted>
            <TaskControl control={control} value={value} onChange={setValue} />
          </Card>
          {result ? (
            <Card>
              <H2>{result.is_correct ? 'Correct' : 'Not yet'}</H2>
              <Body>{result.feedback}</Body>
              <Muted>Practice is feedback, never verification.</Muted>
            </Card>
          ) : null}
          <ErrorText message={error} />
          <Button
            disabled={busy || !answer}
            label={busy ? 'Checking…' : 'Check my answer'}
            onPress={() => void submit()}
          />
        </>
      ) : null}
    </Screen>
  );
}

