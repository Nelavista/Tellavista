/**
 * Academia, the deeper screens (B14): one course, one topic, the CBT attempt
 * history and adaptive practice. Web is the reference for content and copy
 * (routes/Course.tsx, Topic.tsx, CbtHistory.tsx and the adaptive part of Cbt.tsx).
 *
 * Practice is never verification: nothing on these screens changes a badge.
 */
import type {
  CbtAnswerOut,
  CbtHistoryItemOut,
  CbtHistoryOut,
  CbtPracticeNextOut,
  CourseDetailOut,
  CourseTopicOut,
  OnboardingStateOut,
  TopicDetailOut,
} from '@nelavista/api-client';
import * as Crypto from 'expo-crypto';
import * as React from 'react';
import { Pressable, View } from 'react-native';

import { ApiError, api } from '../lib/api';
import { useApi } from '../lib/useApi';
import {
  Badge,
  Body,
  Button,
  Card,
  Chips,
  Divider,
  Empty,
  ErrorText,
  H2,
  ListRow,
  Loading,
  Muted,
  Row,
  Screen,
  Section,
  Stat,
  styles,
  useNav,
} from '../ui';

function messageOf(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function whenLabel(value: string | null | undefined): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function TopicStateBadge({
  topic,
}: {
  topic: Pick<CourseTopicOut, 'attempts' | 'strength' | 'weakness'>;
}): JSX.Element {
  if (topic.attempts === 0) return <Badge label="Not attempted" tone="muted" />;
  if (topic.strength) return <Badge label="Strong" tone="ok" />;
  if (topic.weakness) return <Badge label="Needs practice" tone="warn" />;
  return <Badge label="In progress" tone="info" />;
}

function StatRow({ items }: { items: Array<{ label: string; value: string }> }): JSX.Element {
  return (
    <View style={styles.row}>
      {items.map((item) => (
        <Stat key={item.label} label={item.label} value={item.value} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------

/**
 * The route carries the course code (as on the web, `/academia/courses/:code`).
 * Like the web, the code is resolved against the student's own enrolments, and
 * only an enrolled course is read from `/academia/courses/{course_id}`.
 */
export function CourseScreen({ code }: { code: string }): JSX.Element {
  const nav = useNav();
  const state = useApi<OnboardingStateOut>('/onboarding/state');
  const enrolment =
    state.remote.status === 'ready'
      ? state.remote.data.enrolments.find((row) => row.code.toLowerCase() === code.toLowerCase())
      : undefined;
  const detail = useApi<CourseDetailOut>(enrolment ? `/academia/courses/${enrolment.course_id}` : null);

  function reload(): void {
    state.reload();
    if (enrolment) detail.reload();
  }

  return (
    <Screen title={code.toUpperCase()} onBack={nav.back} onRefresh={reload}>
      {state.remote.status === 'loading' ? <Loading /> : null}
      {state.remote.status === 'error' ? <ErrorText message={state.remote.message} /> : null}
      {state.remote.status === 'ready' && !enrolment ? (
        <Empty
          title={`No enrolment for ${code}`}
          body="The course is not in your current enrolment, or the code is wrong. Academia lists the courses on your record."
          action={<Button label="Back to Academia" onPress={() => nav.navigate({ name: 'academia' })} />}
        />
      ) : null}
      {enrolment && detail.remote.status === 'loading' ? <Loading /> : null}
      {enrolment && detail.remote.status === 'error' ? <ErrorText message={detail.remote.message} /> : null}
      {enrolment && detail.remote.status === 'ready' ? <CourseBody course={detail.remote.data} /> : null}
    </Screen>
  );
}

function CourseBody({ course }: { course: CourseDetailOut }): JSX.Element {
  const nav = useNav();
  const practised = course.practice.attempts > 0;
  return (
    <>
      <StatRow
        items={[
          { label: 'Topics', value: String(course.topics.length) },
          { label: 'Answers', value: String(course.practice.attempts) },
          { label: 'Accuracy', value: practised ? `${course.practice.accuracy}%` : '—' },
        ]}
      />

      <Card>
        <H2>{course.title}</H2>
        <Muted>Course code: {course.code}</Muted>
        <Muted>Level: {course.level}</Muted>
        <Muted>University: {course.university}</Muted>
        <Row>
          <Badge label={course.status} tone={course.status === 'active' ? 'ok' : 'muted'} />
          <Badge label={course.session_name ?? `Session ${course.session_id}`} tone="muted" />
          {course.semester_name ? <Badge label={course.semester_name} tone="muted" /> : null}
        </Row>
      </Card>

      <Button
        label="Practise this course"
        onPress={() => nav.navigate({ name: 'cbt-adaptive', courseId: course.id })}
        accessibilityHint="Draws questions from the topics where your accuracy is lowest"
      />
      <Row>
        <Button label="Ask Nelavista" onPress={() => nav.navigate({ name: 'ask' })} tone="ghost" />
        <Button label="CBT history" onPress={() => nav.navigate({ name: 'cbt-history' })} tone="ghost" />
      </Row>

      <Section title={`Topics (${course.topics.length})`}>
        {course.topics.length === 0 ? (
          <Empty
            title="No topics attached yet"
            body="A topic groups the material and practice questions for this course. When one is added, it appears here."
          />
        ) : (
          course.topics.map((topic) => (
            <ListRow
              key={topic.id}
              title={topic.title}
              subtitle={topic.summary ?? null}
              meta={`${topic.question_count} questions, ${
                topic.accuracy === null || topic.accuracy === undefined ? 'not attempted' : `${topic.accuracy}% correct`
              }`}
              badge={<TopicStateBadge topic={topic} />}
              onPress={() => nav.navigate({ name: 'topic', id: topic.id })}
            />
          ))
        )}
      </Section>

      <Section title={`Materials (${course.materials.length})`}>
        {course.materials.length === 0 ? (
          <Empty
            title="No material for this course yet"
            body="When a note, textbook or past question is attached to the course, it appears here."
          />
        ) : (
          course.materials.map((material) => (
            <ListRow
              key={material.id}
              title={material.title}
              meta={material.source || 'Source not recorded'}
              onPress={() => nav.navigate({ name: 'material', id: material.id })}
            />
          ))
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Topic
// ---------------------------------------------------------------------------

export function TopicScreen({ id }: { id: number }): JSX.Element {
  const nav = useNav();
  const topic = useApi<TopicDetailOut>(`/academia/topics/${id}`);

  return (
    <Screen title="Topic" onBack={nav.back} onRefresh={topic.reload}>
      {topic.remote.status === 'loading' ? <Loading /> : null}
      {topic.remote.status === 'error' ? (
        <Empty
          title="This topic is not available"
          body={topic.remote.message}
          action={<Button label="Try again" onPress={topic.reload} tone="ghost" />}
        />
      ) : null}
      {topic.remote.status === 'ready' ? <TopicBody topic={topic.remote.data} /> : null}
    </Screen>
  );
}

function TopicBody({ topic }: { topic: TopicDetailOut }): JSX.Element {
  const nav = useNav();
  const accuracy = topic.accuracy === null || topic.accuracy === undefined ? '—' : `${topic.accuracy}%`;
  return (
    <>
      <StatRow
        items={[
          { label: 'Questions', value: String(topic.question_count) },
          { label: 'Answers', value: String(topic.attempts) },
          { label: 'Accuracy', value: accuracy },
        ]}
      />

      <Card>
        <Muted>
          {topic.course.code}, topic {topic.ordinal}
        </Muted>
        <H2>{topic.title}</H2>
        <Body>{topic.summary ?? `A topic in ${topic.course.title}.`}</Body>
      </Card>

      <Card tone="tinted">
        <Row>
          <H2>Practice state</H2>
          <TopicStateBadge topic={topic} />
        </Row>
        <Muted>
          {topic.attempts === 0
            ? 'No answer recorded for this topic yet. Accuracy is filled by practice, not by reading.'
            : `${topic.correct} of ${topic.attempts} answers were correct. CBT history shows each question, your answer and the explanation.`}
        </Muted>
      </Card>

      <Button
        label="Practise this course"
        onPress={() => nav.navigate({ name: 'cbt-adaptive', courseId: topic.course.id })}
      />
      <Row>
        <Button
          label="Open the course"
          onPress={() => nav.navigate({ name: 'course', code: topic.course.code })}
          tone="ghost"
        />
        <Button label="Review CBT history" onPress={() => nav.navigate({ name: 'cbt-history' })} tone="ghost" />
      </Row>

      <Section title={`Materials for the course (${topic.materials.length})`}>
        {topic.materials.length === 0 ? (
          <Empty
            title="No material attached yet"
            body="Material is attached at course level, so this stays empty until the course has a note, textbook or past question."
          />
        ) : (
          topic.materials.map((material) => (
            <ListRow
              key={material.id}
              title={material.title}
              meta={material.source || 'Source not recorded'}
              onPress={() => nav.navigate({ name: 'material', id: material.id })}
            />
          ))
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// CBT history
// ---------------------------------------------------------------------------

export function CbtHistoryScreen(): JSX.Element {
  const nav = useNav();
  const history = useApi<CbtHistoryOut>('/academia/cbt/history?limit=300');
  const state = useApi<OnboardingStateOut>('/onboarding/state');
  const [course, setCourse] = React.useState<string | null>(null);

  // The filter offers the student's enrolments, plus any course that only
  // appears in older history (a course dropped since it was practised).
  const options = React.useMemo(() => {
    const byId = new Map<string, string>();
    if (state.remote.status === 'ready') {
      for (const row of state.remote.data.enrolments) byId.set(String(row.course_id), row.code);
    }
    if (history.remote.status === 'ready') {
      for (const item of history.remote.data.items) {
        if (item.course_code && !byId.has(String(item.course_id))) byId.set(String(item.course_id), item.course_code);
      }
    }
    return Array.from(byId, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [state.remote, history.remote]);

  function reload(): void {
    history.reload();
    state.reload();
  }

  const practise = (): void =>
    nav.navigate(course ? { name: 'cbt-adaptive', courseId: Number(course) } : { name: 'cbt-adaptive' });

  return (
    <Screen title="CBT history" onBack={nav.back} onRefresh={reload}>
      {history.remote.status === 'loading' ? <Loading /> : null}
      {history.remote.status === 'error' ? (
        <Empty
          title="The attempt history did not load"
          body={history.remote.message}
          action={<Button label="Try again" onPress={reload} tone="ghost" />}
        />
      ) : null}
      {history.remote.status === 'ready' ? (
        (() => {
          const data = history.remote.data;
          const items = course === null ? data.items : data.items.filter((item) => String(item.course_id) === course);
          if (data.items.length === 0) {
            return (
              <Empty
                title="No answered questions yet"
                body="Practice records an answer as soon as you submit it. Your first attempt will appear here."
                action={<Button label="Start practice" onPress={practise} />}
              />
            );
          }
          return (
            <>
              <StatRow
                items={[
                  { label: 'Answers', value: String(data.attempts) },
                  { label: 'Correct', value: String(data.correct) },
                  { label: 'Accuracy', value: data.attempts === 0 ? '—' : `${data.accuracy}%` },
                ]}
              />
              <Muted>Every answered practice question, newest first. Tap one for the answer key and explanation.</Muted>
              {options.length > 1 ? (
                <Chips allLabel="All courses" onChange={setCourse} options={options} value={course} />
              ) : null}
              <Button label="Practise now" onPress={practise} />
              {items.length === 0 ? (
                <Empty
                  title="No attempts in this course"
                  body="Choose another course, or all courses, to see the rest of your history."
                  action={<Button label="Show all courses" onPress={() => setCourse(null)} tone="ghost" />}
                />
              ) : (
                items.map((item) => <HistoryItem key={item.attempt_id} item={item} />)
              )}
            </>
          );
        })()
      ) : null}
    </Screen>
  );
}

function HistoryItem({ item }: { item: CbtHistoryItemOut }): JSX.Element {
  const [open, setOpen] = React.useState(false);
  const correct = Boolean(item.is_correct);
  return (
    <Pressable
      accessibilityHint={open ? 'Hides the answer key' : 'Shows your answer, the correct answer and the explanation'}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen((value) => !value)}
    >
      <Card>
        <Row>
          <Badge label={correct ? 'Correct' : 'Incorrect'} tone={correct ? 'ok' : 'warn'} />
          <Muted>
            {item.course_code ?? `Course ${item.course_id}`}, {item.topic ?? 'general'}
          </Muted>
        </Row>
        <Body>{item.prompt}</Body>
        <Muted>{whenLabel(item.answered_at)}</Muted>
        {open ? (
          <>
            <Divider />
            <Muted>Your answer: {item.selected_key ?? 'none'}</Muted>
            <Muted>Correct answer: {item.correct_key ?? 'not recorded'}</Muted>
            {item.explanation ? <Body>{item.explanation}</Body> : <Muted>No explanation recorded.</Muted>}
          </>
        ) : null}
      </Card>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Adaptive practice
// ---------------------------------------------------------------------------

export function AdaptivePracticeScreen({ courseId: initialCourseId }: { courseId?: number }): JSX.Element {
  const nav = useNav();
  const state = useApi<OnboardingStateOut>('/onboarding/state');
  const [courseId, setCourseId] = React.useState<number | null>(initialCourseId ?? null);
  const [practice, setPractice] = React.useState<CbtPracticeNextOut | null>(null);
  const [index, setIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<number, CbtAnswerOut>>({});
  const [selected, setSelected] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // One key per question shown, so a retry after a dropped connection records
  // one answer rather than two.
  const keys = React.useRef<Record<number, string>>({});

  const courses = state.remote.status === 'ready' ? state.remote.data.enrolments : [];
  const course = courses.find((row) => row.course_id === courseId);
  const current = practice?.questions[index] ?? null;
  const answered = current ? answers[current.id] : undefined;

  const draw = React.useCallback(async (id: number): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.get<CbtPracticeNextOut>(`/academia/cbt/practice-next?course_id=${id}&limit=5`);
      setPractice(next);
      setIndex(0);
      setAnswers({});
      setSelected(null);
      keys.current = {};
    } catch (err) {
      setError(messageOf(err, 'Could not load adaptive practice.'));
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    if (courseId !== null) void draw(courseId);
  }, [courseId, draw]);

  async function check(): Promise<void> {
    if (!current || !selected) return;
    const clientKey = (keys.current[current.id] ??= `cbt-adaptive-${current.id}-${Crypto.randomUUID()}`);
    setBusy(true);
    setError(null);
    try {
      const answer = await api.post<CbtAnswerOut>('/academia/cbt/answer', {
        question_id: current.id,
        selected_key: selected,
        client_key: clientKey,
      });
      setAnswers((rows) => ({ ...rows, [current.id]: answer }));
      setSelected(null);
    } catch (err) {
      setError(messageOf(err, 'Could not save that answer.'));
    } finally {
      setBusy(false);
    }
  }

  function next(): void {
    if (practice && index + 1 < practice.questions.length) setIndex(index + 1);
    else setPractice(null);
  }

  const focus = practice?.focus_topics.length ?? 0;

  return (
    <Screen
      title="Adaptive practice"
      onBack={nav.back}
      onRefresh={state.reload}
    >
      <Muted>
        Questions come from the topics where your accuracy is lowest. It is still practice: nothing here counts
        towards verification.
      </Muted>

      {state.remote.status === 'loading' ? <Loading /> : null}
      {state.remote.status === 'error' ? <ErrorText message={state.remote.message} /> : null}
      {state.remote.status === 'ready' && courses.length === 0 ? (
        <Empty
          title="No courses yet"
          body="Practice draws from the courses you are enrolled in. Add your courses first."
          action={<Button label="Add your courses" onPress={() => nav.navigate({ name: 'onboarding' })} />}
        />
      ) : null}

      {courses.length > 0 ? (
        <Section title="Course">
          <Chips
            allLabel={null}
            onChange={(value) => {
              if (value === null) return;
              setPractice(null);
              setCourseId(Number(value));
            }}
            options={courses.map((row) => ({ value: String(row.course_id), label: row.code }))}
            value={courseId === null ? null : String(courseId)}
          />
          {courseId === null ? <Muted>Pick a course to draw five questions.</Muted> : null}
          {course ? <Muted>{course.title}</Muted> : null}
        </Section>
      ) : null}

      <ErrorText message={error} />
      {busy && !practice ? <Loading /> : null}

      {practice ? (
        <Row>
          <Badge
            label={focus > 0 ? `${focus} weak ${focus === 1 ? 'topic' : 'topics'}` : 'Whole course'}
            tone={focus > 0 ? 'warn' : 'muted'}
          />
        </Row>
      ) : null}

      {practice && practice.questions.length === 0 ? (
        <Empty
          title="No questions to draw from"
          body="This course has no active questions yet. Read the material first, or try a full paper."
          action={<Button label="Open materials" onPress={() => nav.navigate({ name: 'materials' })} tone="ghost" />}
        />
      ) : null}

      {current ? (
        <Card>
          <Muted>
            Question {index + 1} of {practice?.questions.length ?? 0}
          </Muted>
          <H2>{current.prompt}</H2>
          {answered ? (
            <>
              <Row>
                <Badge label={answered.is_correct ? 'Correct' : 'Not yet'} tone={answered.is_correct ? 'ok' : 'warn'} />
                {answered.correct_key ? <Muted>Correct option {answered.correct_key}</Muted> : null}
              </Row>
              {answered.explanation ? <Body>{answered.explanation}</Body> : null}
            </>
          ) : (
            <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
              {current.options.map((option) => {
                const key = String(option.key ?? '');
                const isSelected = selected === key;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    key={key}
                    onPress={() => setSelected(key)}
                  >
                    <Card tone={isSelected ? 'tinted' : 'default'}>
                      <Body>
                        {key}. {String(option.text ?? option.label ?? key)}
                      </Body>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>
      ) : null}

      {current && answered ? (
        <Button
          label={practice && index + 1 < practice.questions.length ? 'Next question' : 'Done for now'}
          onPress={next}
        />
      ) : null}
      {current && !answered ? (
        <Button
          disabled={busy || !selected}
          label={busy ? 'Saving…' : 'Check answer'}
          onPress={() => void check()}
        />
      ) : null}

      {courseId !== null ? (
        <Row>
          <Button
            disabled={busy}
            label={practice ? 'Draw a new set' : 'Draw 5 questions'}
            onPress={() => void draw(courseId)}
            tone={current ? 'ghost' : 'primary'}
          />
          <Button label="CBT history" onPress={() => nav.navigate({ name: 'cbt-history' })} tone="ghost" />
        </Row>
      ) : null}
    </Screen>
  );
}
