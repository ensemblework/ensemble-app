import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, tint } from '@expo/ui/swift-ui/modifiers';

import { colors } from '@/theme';

import type { DuePickerProps } from './due-picker';
import { isoDate } from './page-suggestions';

export type { DuePickerProps } from './due-picker';

/** SwiftUI's calendar, as Reminders and Calendar show it. The modifiers are imported only here: they would crash on Android and the web. */
export function DuePicker({ day, onDay }: DuePickerProps) {
  return (
    <Host matchContents colorScheme="dark" style={{ alignSelf: 'center' }}>
      <DatePicker
        title="Due date"
        selection={new Date(`${day}T12:00:00`)}
        displayedComponents={['date']}
        range={{ start: new Date('1900-01-01T12:00:00'), end: new Date('2200-12-31T12:00:00') }}
        onDateChange={(date) => onDay(isoDate(date))}
        modifiers={[datePickerStyle('graphical'), tint(colors.blue)]}
      />
    </Host>
  );
}
