import type { ViewStyle } from 'react-native';

import { size } from '@/theme';

/**
 * A scroll view's content at a readable width (iPad and tablets): add it to
 * `contentContainerStyle`. Full width on a phone; on a wider window or pane
 * the content is centred and at most `size.readable` wide, like Apple's
 * readable content guide, while the scroll view (and its indicator, and the
 * swipe to scroll) still spans the whole screen.
 */
export const readableContent: ViewStyle = { width: '100%', maxWidth: size.readable, alignSelf: 'center' };

/** The same for a form on its own (sign-in): about an iPad form sheet's width. */
export const formContent: ViewStyle = { width: '100%', maxWidth: size.form, alignSelf: 'center' };
