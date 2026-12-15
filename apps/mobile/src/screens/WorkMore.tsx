/**
 * Work, the deeper screens (B9): the message thread on one assignment, what the
 * student has sent, and the quality record. Web is the reference for content and
 * copy (routes/AssignmentDetail.tsx and routes/Work.tsx).
 */
import type { MeOut, MessageListOut, QualityOut, SubmissionListOut } from '@nelavista/api-client';
import * as React from 'react';
import { View } from 'react-native';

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
  Screen,
  Section,
  Stat,
  styles,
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

function whenLabel(value: string | null | undefined): string {
  if (!value) return 'just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'just now';
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

type ThreadMessage = MessageListOut['messages'][number];

export function MessagesScreen({ assignmentId }: { assignmentId: number }): JSX.Element {
  const nav = useNav();
  const thread = useApi<MessageListOut>(`/work/assignments/${assignmentId}/messages`);
  const me = useApi<MeOut>('/auth/me');
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Sent messages are shown at once, then replaced by the server's copy on reload.
  const [pending, setPending] = React.useState<ThreadMessage[]>([]);

  const myId = me.remote.status === 'ready' ? me.remote.data.id : null;
  const messages = thread.remote.status === 'ready' ? [...thread.remote.data.messages, ...pending] : pending;

  async function send(): Promise<void> {
    const body = draft.trim();
    if (body.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const sent = await api.post<{ id: number; created_at: string }>(
        `/work/assignments/${assignmentId}/messages`,
        { body },
      );
      setDraft('');
      setPending((rows) => [...rows, { id: sent.id, body, sender_user_id: myId, created_at: sent.created_at }]);
      thread.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send that message. It is still in the box.');
    } finally {
      setBusy(false);
    }
  }

  // Drop optimistic rows once the server's list includes them.
  React.useEffect(() => {
    if (thread.remote.status !== 'ready') return;
    const ids = new Set(thread.remote.data.messages.map((row) => row.id));
    setPending((rows) => rows.filter((row) => !ids.has(row.id)));
  }, [thread.remote]);

  return (
    <Screen title="Messages" onBack={nav.back} onRefresh={thread.reload}>
      <Muted>Work messages only: a message exists to move this task forward.</Muted>
      {thread.remote.status === 'loading' ? <Loading /> : null}
      {thread.remote.status === 'error' ? (
        <Empty
          title="The messages did not load"
          body={thread.remote.message}
          action={<Button label="Try again" onPress={thread.reload} tone="ghost" />}
        />
      ) : null}
      {thread.remote.status === 'ready' && messages.length === 0 ? (
        <Empty
          title="No messages yet"
          body="A reviewer's question or rework reason appears here, in place with the work. Ask below if something is unclear."
        />
      ) : null}
      {messages.map((message) => {
        const mine = myId !== null && message.sender_user_id === myId;
        return (
          <Card key={message.id} tone={mine ? 'tinted' : 'default'}>
            <Muted>
              {mine ? 'You' : 'Reviewer'} · {whenLabel(message.created_at)}
            </Muted>
            <Body>{message.body}</Body>
          </Card>
        );
      })}

      <Field
        label="Message"
        maxLength={4000}
        multiline
        onChangeText={setDraft}
        placeholder="Ask about the task or the review"
        value={draft}
      />
      <ErrorText message={error} />
      <Button
        disabled={busy || draft.trim().length === 0}
        label={busy ? 'Sending…' : 'Send message'}
        onPress={() => void send()}
      />
      <Button label="Open the assignment" onPress={() => nav.navigate({ name: 'assignment', id: assignmentId })} tone="ghost" />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Submissions
// ---------------------------------------------------------------------------

export function SubmissionsScreen(): JSX.Element {
  const nav = useNav();
  const list = useApi<SubmissionListOut>('/work/submissions');

  return (
    <Screen title="What you sent" onBack={nav.back} onRefresh={list.reload}>
      {list.remote.status === 'loading' ? <Loading /> : null}
      {list.remote.status === 'error' ? <ErrorText message={list.remote.message} /> : null}
      {list.remote.status === 'ready' && list.remote.data.submissions.length === 0 ? (
        <Empty
          title="No submission yet"
          body="Submit an assignment and its status appears here with the time it was sent."
          action={<Button label="Open your work" onPress={() => nav.navigate({ name: 'work' })} />}
        />
      ) : null}
      {list.remote.status === 'ready'
        ? list.remote.data.submissions.map((row) => (
            <ListRow
              key={row.submission_id}
              title={row.assignment_title}
              meta={`Sent ${whenLabel(row.submitted_at)}`}
              badge={
                <Badge label={STATUS_COPY[row.status] ?? row.status.replace(/_/g, ' ')} tone={statusTone(row.status)} />
              }
              onPress={() => nav.navigate({ name: 'assignment', id: row.assignment_id })}
            />
          ))
        : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Quality
// ---------------------------------------------------------------------------

export function QualityScreen(): JSX.Element {
  const nav = useNav();
  const quality = useApi<QualityOut>('/work/quality');

  return (
    <Screen title="Quality record" onBack={nav.back} onRefresh={quality.reload}>
      {quality.remote.status === 'loading' ? <Loading /> : null}
      {quality.remote.status === 'error' ? <ErrorText message={quality.remote.message} /> : null}
      {quality.remote.status === 'ready'
        ? (() => {
            const { record, consequences } = quality.remote.data;
            if (!record) {
              return (
                <Empty
                  title="No reviewed work yet"
                  body="Quality is built from real submissions. A missing record is not a bad one."
                  action={<Button label="Open your work" onPress={() => nav.navigate({ name: 'work' })} />}
                />
              );
            }
            return (
              <>
                <View style={styles.row}>
                  <Stat label="Reviews" value={String(record.reviews_count)} />
                  <Stat label="Approved" value={String(record.approvals)} />
                  <Stat label="Rework" value={String(record.reworks)} />
                  <Stat label="Rejected" value={String(record.rejections)} />
                </View>
                <Muted>The record shows the counts that produced it, because a score with no explanation is not actionable.</Muted>
                {record.average_score !== null && record.average_score !== undefined ? (
                  <Card>
                    <H2>Average score {record.average_score}%</H2>
                  </Card>
                ) : null}
                {record.gold_tasks > 0 ? (
                  <Card tone="tinted">
                    <H2>
                      Gold checks: {record.gold_correct} of {record.gold_tasks} correct
                    </H2>
                    <Muted>A gold task is normal work with a known answer, used to keep review honest.</Muted>
                  </Card>
                ) : null}
                {consequences.length > 0 ? (
                <Section title="What it changed">
                    <Card>
                      {consequences.map((row, index) => (
                        <React.Fragment key={`${row.kind}-${index}`}>
                          {index > 0 ? <Divider /> : null}
                          <H2>{row.kind.replace(/_/g, ' ')}</H2>
                          {row.reason ? <Muted>{row.reason}</Muted> : null}
                          <Muted>{whenLabel(row.created_at)}</Muted>
                        </React.Fragment>
                      ))}
                    </Card>
                </Section>
                ) : null}
                {consequences.length > 0 ? (
                  <Button
                    label="Re-verify in Verification"
                    onPress={() => nav.navigate({ name: 'verification' })}
                    tone="ghost"
                  />
                ) : null}
              </>
            );
          })()
        : null}
    </Screen>
  );
}
