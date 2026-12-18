import type {
  AssignmentDetailOut,
  AssignmentListOut,
  AssignmentStateOut,
  CohortInviteListOut,
  CohortInviteOut,
} from '@nelavista/api-client';
import * as React from 'react';
import { Alert } from 'react-native';

import { TaskControl, type TaskValue } from '../components/TaskControl';
import type { Route } from '../lib/deepLink';
import { ApiError, api } from '../lib/api';
import { answerFor, controlFor } from '../lib/taskForm';
import { enqueue, due } from '../lib/offlineQueue';
import { flushQueue, queueStore } from '../lib/sync';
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
  Row,
  Screen,
  Section,
  useNav,
} from '../ui';

const STATUS_COPY: Record<string, string> = {
  assigned: 'Ready to start',
  in_progress: 'In progress',
  submitted: 'Waiting for review',
  approved: 'Approved',
  rework: 'Rework needed',
  rejected: 'Not accepted',
};

function statusTone(status: string): 'ok' | 'warn' | 'bad' | 'info' | 'muted' {
  if (status === 'approved') return 'ok';
  if (status === 'submitted' || status === 'in_progress') return 'info';
  if (status === 'rework') return 'warn';
  if (status === 'rejected') return 'bad';
  return 'muted';
}

function statusLabel(status: string): string {
  return STATUS_COPY[status] ?? status.replace(/_/g, ' ');
}

export function Work({ navigate }: { navigate: (route: Route) => void }): JSX.Element {
  const nav = useNav();
  const list = useApi<AssignmentListOut>('/work/assignments');
  const invites = useApi<CohortInviteListOut>('/work/invites');
  const [queued, setQueued] = React.useState(0);
  const [inviteBusy, setInviteBusy] = React.useState(false);
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const [inviteNote, setInviteNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    void (async () => setQueued(due(await queueStore.load()).length))();
  }, []);

  async function respond(invite: CohortInviteOut, accept: boolean): Promise<void> {
    setInviteBusy(true);
    setInviteError(null);
    setInviteNote(null);
    try {
      await api.post(`/work/cohorts/${invite.cohort_id}/respond`, { accept });
      invites.reload();
      if (accept) list.reload();
      setInviteNote(
        accept
          ? `You joined ${invite.project_title}. The work now appears in your assignments.`
          : `You declined ${invite.project_title}. No work was assigned.`,
      );
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : 'Could not answer that invitation.');
    } finally {
      setInviteBusy(false);
    }
  }

  function confirmDecline(invite: CohortInviteOut): void {
    Alert.alert(
      `Decline ${invite.project_title}?`,
      'Declining removes the invitation. The project will not be assigned to you, and joining later needs a new invitation.',
      [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Decline invitation', style: 'destructive', onPress: () => void respond(invite, false) },
      ],
    );
  }

  const rows = list.remote.status === 'ready' ? list.remote.data.assignments : [];
  const open = rows.filter((row) => !['approved', 'rejected'].includes(row.status));
  const pendingInvites = invites.remote.status === 'ready' ? invites.remote.data.invites : [];

  return (
    <Screen
      title="My work"
      onBack={nav.back}
      onRefresh={() => {
        list.reload();
        invites.reload();
      }}
    >
      {queued > 0 ? <Note message={`${queued} submission(s) waiting to sync. They will send automatically.`} /> : null}

      {list.remote.status === 'ready' ? (
        <Muted>
          {open.length === 0
            ? 'Nothing needs you right now. Accepted work is paid as it is approved.'
            : `${open.length} piece${open.length === 1 ? '' : 's'} of work still need${open.length === 1 ? 's' : ''} you.`}
        </Muted>
      ) : null}

      {invites.remote.status === 'error' ? <ErrorText message={invites.remote.message} /> : null}
      {pendingInvites.length > 0 || inviteNote || inviteError ? (
        <Section title={`Invitations (${pendingInvites.length})`}>
          <ErrorText message={inviteError} />
          <Note message={inviteNote} />
          {pendingInvites.map((invite, index) => (
            <Card key={invite.member_id} tone={index === 0 ? 'inverted' : 'default'}>
              <Row>
                <Badge label="Invited" tone="warn" />
              </Row>
              <H2>{invite.project_title}</H2>
              <Muted>
                {invite.cohort_name}
                {invite.capacity === null || invite.capacity === undefined ? '' : `, ${invite.capacity} seats`}
              </Muted>
              <Muted>Accepting checks age, contributor terms and available seats before anything is assigned.</Muted>
              <Button
                disabled={inviteBusy}
                label={inviteBusy ? 'Answering…' : 'Accept invitation'}
                onPress={() => void respond(invite, true)}
                tone={index === 0 ? 'primary' : 'ghost'}
              />
              <Button disabled={inviteBusy} label="Decline" onPress={() => confirmDecline(invite)} tone="danger" />
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title={`Assignments (${rows.length})`}>
        {list.remote.status === 'loading' ? <Loading /> : null}
        {list.remote.status === 'error' ? <ErrorText message={list.remote.message} /> : null}
        {list.remote.status === 'ready' && rows.length === 0 ? (
          <Empty
            title="No assignment yet"
            body="Managed work starts with an invitation, and matching uses your verified skills."
            action={
              <Button
                label="Browse opportunities"
                onPress={() => navigate({ name: 'opportunities' })}
                tone={pendingInvites.length > 0 ? 'ghost' : 'primary'}
              />
            }
          />
        ) : null}
        {rows.map((row) => (
          <ListRow
            key={row.id}
            title={row.title}
            meta={`${row.project.title}${row.due_at ? `, due ${row.due_at.slice(0, 10)}` : ''}`}
            badge={<Badge label={statusLabel(row.status)} tone={statusTone(row.status)} />}
            onPress={() => navigate({ name: 'assignment', id: row.id })}
          />
        ))}
      </Section>

      <Section title="Your record">
        <ListRow title="What you sent" meta="Every submission and its status" onPress={() => navigate({ name: 'submissions' })} />
        <ListRow
          title="Quality record"
          meta="The reviews behind your quality, and what they changed"
          onPress={() => navigate({ name: 'quality' })}
        />
        <ListRow title="Earnings" meta="What approved work has paid" onPress={() => navigate({ name: 'earnings' })} />
      </Section>
    </Screen>
  );
}

export function AssignmentScreen({
  id,
  navigate,
}: {
  id: number;
  navigate: (route: Route) => void;
}): JSX.Element {
  const nav = useNav();
  const detail = useApi<AssignmentDetailOut>(`/work/assignments/${id}`);
  const [value, setValue] = React.useState<TaskValue>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const control =
    detail.remote.status === 'ready'
      ? controlFor(detail.remote.data.task?.input_schema, detail.remote.data.task?.answer_schema)
      : { kind: 'unsupported' as const, reason: 'Loading…' };
  const answer = answerFor(control, value);

  async function start(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await api.post<AssignmentStateOut>(`/work/assignments/${id}/start`);
      detail.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start this assignment.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(): Promise<void> {
    if (!answer) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const item = await enqueue(queueStore, id, answer);
      const report = await flushQueue();
      const remaining = await queueStore.load();
      const stillQueued = remaining.some((row) => row.clientKey === item.clientKey);
      if (stillQueued) {
        const stored = remaining.find((row) => row.clientKey === item.clientKey);
        setNote(
          `Saved on this device and will retry automatically${stored?.lastError ? ` (${stored.lastError})` : ''}. Nothing you wrote is lost.`,
        );
      } else if (report.saved > 0) {
        setNote('Submitted. It will be reviewed; you can leave this screen.');
      } else {
        setNote('Already submitted. This retry did not create a duplicate.');
      }
      detail.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save that submission.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Assignment" onBack={nav.back} onRefresh={detail.reload}>
      {detail.remote.status === 'loading' ? <Loading /> : null}
      {detail.remote.status === 'error' ? <ErrorText message={detail.remote.message} /> : null}
      {detail.remote.status === 'ready' ? (
        <>
          <Card>
            <H2>{detail.remote.data.title}</H2>
            <Row>
              <Badge label={statusLabel(detail.remote.data.status)} tone={statusTone(detail.remote.data.status)} />
            </Row>
            <Muted>
              {detail.remote.data.project.title}
              {detail.remote.data.due_at ? `, due ${detail.remote.data.due_at.slice(0, 10)}` : ', no deadline set'}
            </Muted>
            {detail.remote.data.status === 'rework' ? (
              <Muted>This needs rework. The reviewer's reason is in Messages; a new version is expected, not penalised.</Muted>
            ) : null}
          </Card>

          {detail.remote.data.status === 'assigned' ? (
            <Card tone="inverted">
              <H2>Start when you are ready</H2>
              <Muted>Starting does not use up a try.</Muted>
              <Button
                disabled={busy}
                label={busy ? 'Starting…' : 'Start this assignment'}
                onPress={() => void start()}
                tone="ghost"
              />
            </Card>
          ) : null}

          {detail.remote.data.task ? (
            <Card>
              <H2>{detail.remote.data.task.name}</H2>
              <Body>{detail.remote.data.task.instructions_md}</Body>
              <TaskControl control={control} value={value} onChange={setValue} />
            </Card>
          ) : (
            <Muted>{control.kind === 'unsupported' ? control.reason : null}</Muted>
          )}

          <Note message={note} />
          <ErrorText message={error} />
          <Button
            disabled={
              busy ||
              !detail.remote.data.task ||
              !answer ||
              detail.remote.data.status === 'approved' ||
              detail.remote.data.status === 'rejected'
            }
            label={busy ? 'Saving…' : detail.remote.data.last_submission ? 'Send a new version' : 'Send this work'}
            onPress={() => void submit()}
          />
          <Muted>
            Submissions are saved on the device before sending. A retry uses the same key, so it cannot
            create two submissions.
          </Muted>
          {detail.remote.data.last_submission ? (
            <Muted>
              Last sent {detail.remote.data.last_submission.submitted_at?.slice(0, 10) ?? 'just now'}. Status:{' '}
              {detail.remote.data.last_submission.status.replace(/_/g, ' ')}
            </Muted>
          ) : null}
          <ListRow
            title="Messages"
            meta="Questions and rework reasons about this work"
            onPress={() => navigate({ name: 'messages', assignmentId: id })}
          />
        </>
      ) : null}
    </Screen>
  );
}
