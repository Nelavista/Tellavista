/**
 * Onboarding and Choose Path, native (ADR-0012 amendment row "Onboarding, Choose
 * Path"). Same flow and copy as the web `routes/Onboarding.tsx`:
 *
 * 1. Your name and the space you want first (academia, skills, opportunities, campus).
 * 2. Only the context that space reads: Academia → university, faculty,
 *    department and courses; Campus → the university only. Skills and
 *    Opportunities finish at the choice.
 *
 * An uncovered university is a waitlist signal for ops, not a dead end.
 */
import type { MeOut, OnboardingStateOut, ProfileOut, UniversityOut } from '@nelavista/api-client';
import { colors } from '@nelavista/design-tokens';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import { ApiError, api } from '../lib/api';
import type {
  OnboardingCourseOut as CourseOut,
  OnboardingSemesterOut as SemesterOut,
  SubdivisionOut,
} from '../lib/contracts';
import type { Route } from '../lib/deepLink';
import { PATH_OPTIONS, pathNeedsStudies, pathRoute, type PreferredPath } from '../lib/paths';
import {
  Button,
  Card,
  Checkbox,
  Chips,
  Empty,
  ErrorText,
  Field,
  Headline,
  Loading,
  Muted,
  NavContext,
  Note,
  Section,
  Screen,
  shape,
  styles,
} from '../ui';


const LEVELS = ['100', '200', '300', '400', '500', '600'].map((value) => ({ value, label: `${value} level` }));

type Step = 'profile' | 'studies';

/** A vertical single-choice list: the selected row is inverted. */
function OptionList<T extends { id: number; name: string }>({
  items,
  selected,
  onSelect,
  label,
}: {
  items: T[];
  selected: number | null;
  onSelect: (id: number) => void;
  label: string;
}): JSX.Element {
  return (
    <View accessibilityLabel={label} style={{ gap: 8 }}>
      {items.map((item) => {
        const on = item.id === selected;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            key={item.id}
            onPress={() => onSelect(item.id)}
            style={({ pressed }) => [
              {
                backgroundColor: on ? colors.text : colors.surfaceRaised,
                borderRadius: shape.pill,
                minHeight: 48,
                paddingHorizontal: 20,
                justifyContent: 'center',
              },
              pressed ? styles.pressed : null,
            ]}
          >
            <Text style={{ color: on ? colors.bg : colors.text, fontWeight: on ? '700' : '400', fontSize: 15 }}>
              {item.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function OnboardingScreen({
  firstRun = false,
  onDone,
}: {
  /** Shown before the workspace opens for a new account (no back, no tab bar). */
  firstRun?: boolean;
  onDone: () => void;
}): JSX.Element {
  const nav = React.useContext(NavContext);
  const [step, setStep] = React.useState<Step>('profile');
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [displayName, setDisplayName] = React.useState('');
  const [path, setPath] = React.useState<PreferredPath | null>(null);
  const [state, setState] = React.useState<OnboardingStateOut | null>(null);
  const [semester, setSemester] = React.useState<SemesterOut | null>(null);

  const [universities, setUniversities] = React.useState<UniversityOut[]>([]);
  const [faculties, setFaculties] = React.useState<SubdivisionOut[]>([]);
  const [departments, setDepartments] = React.useState<SubdivisionOut[]>([]);
  const [courses, setCourses] = React.useState<CourseOut[]>([]);
  const [universityId, setUniversityId] = React.useState<number | null>(null);
  const [facultyId, setFacultyId] = React.useState<number | null>(null);
  const [departmentId, setDepartmentId] = React.useState<number | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [picked, setPicked] = React.useState<number[]>([]);
  const [listLoading, setListLoading] = React.useState(false);

  const [waitlistName, setWaitlistName] = React.useState('');
  const [waitlistNote, setWaitlistNote] = React.useState('');
  const [me, setMe] = React.useState<MeOut | null>(null);

  const load = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadError(null);
    try {
      const [snapshot, unis, current, profile, account] = await Promise.all([
        api.get<OnboardingStateOut>('/onboarding/state'),
        api.get<UniversityOut[]>('/onboarding/universities'),
        api.get<SemesterOut | null>('/onboarding/sessions/current'),
        api.get<ProfileOut>('/me'),
        api.get<MeOut>('/auth/me'),
      ]);
      setState(snapshot);
      setUniversities(unis);
      setSemester(current);
      setMe(account);
      setDisplayName(profile.display_name ?? account.name ?? '');
      const stored = PATH_OPTIONS.find((option) => option.value === profile.preferred_path)?.value ?? null;
      setPath(stored);
      if (stored && pathNeedsStudies(stored) && !snapshot.has_enrolment && !firstRun) setStep('studies');
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Could not load your setup. Try again.');
    } finally {
      setLoading(false);
    }
  }, [firstRun]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function run(work: () => Promise<void>, fallback: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  async function complete(destination: Route): Promise<void> {
    await api.post('/me/onboarding/complete');
    onDone();
    if (nav) nav.replace(destination);
  }

  function saveProfile(): void {
    if (displayName.trim().length === 0) {
      setError('Enter the name you want us to use.');
      return;
    }
    if (!path) {
      setError('Choose one of the four spaces to continue.');
      return;
    }
    void run(async () => {
      await api.patch<ProfileOut>('/me', { display_name: displayName.trim() });
      await api.post<ProfileOut>('/me/path', { path });
      if (pathNeedsStudies(path)) setStep('studies');
      else await complete(pathRoute(path));
    }, 'Could not save your profile.');
  }

  async function chooseUniversity(id: number): Promise<void> {
    setUniversityId(id);
    setFacultyId(null);
    setDepartmentId(null);
    setFaculties([]);
    setDepartments([]);
    setCourses([]);
    setPicked([]);
    if (path !== 'academia') return;
    setListLoading(true);
    await run(async () => {
      setFaculties(await api.get<SubdivisionOut[]>(`/onboarding/universities/${id}/faculties`));
    }, 'Could not load faculties.');
    setListLoading(false);
  }

  async function chooseFaculty(id: number): Promise<void> {
    setFacultyId(id);
    setDepartmentId(null);
    setDepartments([]);
    setCourses([]);
    setPicked([]);
    setListLoading(true);
    await run(async () => {
      setDepartments(await api.get<SubdivisionOut[]>(`/onboarding/faculties/${id}/departments`));
    }, 'Could not load departments.');
    setListLoading(false);
  }

  async function loadCourses(id: number, selectedLevel: string | null): Promise<void> {
    setDepartmentId(id);
    setCourses([]);
    setPicked([]);
    setListLoading(true);
    const query = selectedLevel ? `?level=${encodeURIComponent(selectedLevel)}` : '';
    await run(async () => {
      setCourses(await api.get<CourseOut[]>(`/onboarding/departments/${id}/courses${query}`));
    }, 'Could not load courses.');
    setListLoading(false);
  }

  function finishCampus(): void {
    if (!universityId) {
      setError('Choose your university to continue.');
      return;
    }
    void run(async () => {
      await api.put('/onboarding/university', { university_id: universityId });
      await complete({ name: 'campus' });
    }, 'Could not save your campus.');
  }

  function enrol(): void {
    if (!semester || picked.length === 0) {
      setError(semester ? 'Pick at least one course to continue.' : 'There is no open semester to enrol in yet.');
      return;
    }
    void run(async () => {
      const rows = await api.post<unknown[]>('/onboarding/enrol', {
        course_ids: picked,
        session_id: semester.session_id,
        semester_id: semester.id,
      });
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty');
      await complete({ name: 'academia' });
    }, 'Could not save your courses.');
  }

  function joinWaitlist(): void {
    if (waitlistName.trim().length < 2) {
      setError('Enter your university name.');
      return;
    }
    void run(async () => {
      const result = await api.post<{ message: string }>('/onboarding/waitlist', {
        university_name: waitlistName.trim(),
        email: me?.email ?? null,
        note: waitlistNote.trim() || null,
      });
      setNote(result.message);
    }, 'Could not add you to the list.');
  }

  const back = firstRun ? undefined : () => nav?.back();

  if (loading) {
    return (
      <Screen onBack={back} title="Set up your workspace">
        <Loading />
      </Screen>
    );
  }
  if (loadError) {
    return (
      <Screen onBack={back} title="Set up your workspace">
        <Empty action={<Button label="Try again" onPress={() => void load()} />} body={loadError} title="Setup did not load" />
      </Screen>
    );
  }

  if (step === 'profile') {
    return (
      <Screen onBack={back} title="You and your path">
        <Muted>Step 1 of 2. Your name and the space you start in.</Muted>
        <Headline soft="You can switch from Home at any time without losing work." strong="Pick the space you want first." />
        <Field autoComplete="name" label="Your name" onChangeText={setDisplayName} value={displayName} />
        <Section title="Your first space">
          {PATH_OPTIONS.map((option) => {
            const on = option.value === path;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                key={option.value}
                onPress={() => setPath(option.value)}
                style={({ pressed }) => [pressed ? styles.pressed : null]}
              >
                <Card tone={on ? 'inverted' : 'default'}>
                  <Headline strong={option.label} />
                  <Muted>{option.summary}</Muted>
                </Card>
              </Pressable>
            );
          })}
        </Section>
        {path ? (
          <Card tone="tinted">
            {PATH_OPTIONS.find((option) => option.value === path)?.next.map((line) => (
              <Muted key={line}>{line}</Muted>
            ))}
          </Card>
        ) : null}
        <ErrorText message={error} />
        <Button disabled={busy} label={busy ? 'Saving…' : 'Continue'} onPress={saveProfile} />
      </Screen>
    );
  }

  const isCampus = path === 'campus';
  return (
    <Screen
      onBack={() => setStep('profile')}
      title={isCampus ? 'Your campus' : 'Your studies'}
    >
      <Muted>
        {isCampus
          ? 'Step 2 of 2. Choose the university whose campus you want to read. You can add courses later.'
          : 'Step 2 of 2. Only what Academia reads: your university, department and courses.'}
      </Muted>
      {state?.current_semester ? <Muted>Current semester: {state.current_semester.name}</Muted> : null}

      <Section title="University">
        {universities.length === 0 ? <Muted>No universities are covered yet.</Muted> : null}
        <OptionList
          items={universities}
          label="Universities"
          onSelect={(id) => void chooseUniversity(id)}
          selected={universityId}
        />
      </Section>

      {!isCampus && universityId ? (
        <Section title="Faculty">
          <OptionList items={faculties} label="Faculties" onSelect={(id) => void chooseFaculty(id)} selected={facultyId} />
        </Section>
      ) : null}
      {!isCampus && facultyId ? (
        <Section title="Department">
          <OptionList
            items={departments}
            label="Departments"
            onSelect={(id) => void loadCourses(id, level)}
            selected={departmentId}
          />
        </Section>
      ) : null}
      {!isCampus && departmentId ? (
        <Section title="Courses">
          <Chips
            allLabel="All levels"
            onChange={(next) => {
              setLevel(next);
              void loadCourses(departmentId, next);
            }}
            options={LEVELS}
            value={level}
          />
          {courses.map((course) => (
            <Checkbox
              checked={picked.includes(course.id)}
              key={course.id}
              label={`${course.code}: ${course.title}`}
              onChange={() =>
                setPicked((current) =>
                  current.includes(course.id) ? current.filter((id) => id !== course.id) : [...current, course.id],
                )
              }
            />
          ))}
          {!listLoading && courses.length === 0 ? <Muted>No published courses for this choice yet.</Muted> : null}
        </Section>
      ) : null}
      {listLoading ? <Loading /> : null}

      <ErrorText message={error} />
      {isCampus ? (
        <Button disabled={busy || !universityId} label={busy ? 'Saving…' : 'Open my campus'} onPress={finishCampus} />
      ) : (
        <Button
          disabled={busy || picked.length === 0}
          label={busy ? 'Saving…' : `Enrol in ${picked.length || ''} course${picked.length === 1 ? '' : 's'}`.replace('  ', ' ')}
          onPress={enrol}
        />
      )}

      <Section title="University not listed?">
        <Card tone="tinted">
          <Muted>Tell us where you study. It is how we decide which university to add next.</Muted>
          <Field label="University name" onChangeText={setWaitlistName} value={waitlistName} />
          <Field label="Anything we should know (optional)" multiline onChangeText={setWaitlistNote} value={waitlistNote} />
          <Note message={note} />
          <Button disabled={busy} label="Join the waitlist" onPress={joinWaitlist} tone="ghost" />
        </Card>
      </Section>
    </Screen>
  );
}
