import { View } from 'react-native';

import { attendeeNames, type Meeting } from '@/api/hub/meetings';
import { AppText } from '@/components/app-text';
import { PropertyRow } from '@/components/property-row';
import { colors } from '@/theme';

import { dueLabel } from './format';

/** When a meeting was: "Tue, 1 Dec · 10:00", in the phone's own time. */
export function meetingWhenLabel(startedAt: string): string {
  const date = new Date(startedAt);
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${dueLabel(startedAt)} · ${time}`;
}

/** Whether the notes are still being taken (the web's "In progress") or the meeting has ended. */
export function meetingStatusLabel(status: string): string {
  return status === 'ended' ? 'Ended' : 'In progress';
}

/**
 * A meeting's notes in place of a page's properties: when it was, whether it has ended, and who was there. Read only,
 * as on the web, where the meeting's time and people come from its calendar event.
 */
export function MeetingProperties({ meeting }: { meeting: Meeting }) {
  const people = attendeeNames(meeting);
  const { session } = meeting;
  return (
    <View>
      <PropertyRow icon="calendar" label="When" value={meetingWhenLabel(session.startedAt)} />
      <PropertyRow icon="sparkle" label="Status" tag={`● ${meetingStatusLabel(session.status)}`} tagTone={session.status === 'ended' ? 'green' : 'blue'} />
      <PropertyRow
        icon="group"
        label="People"
        trailing={
          <AppText variant="property" numberOfLines={2} style={people.length ? undefined : { color: colors.mu }}>
            {people.length ? people.join(', ') : 'No one listed'}
          </AppText>
        }
      />
    </View>
  );
}
