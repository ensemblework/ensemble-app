import type { GestureResponderEvent } from 'react-native';

import { freshAnchor, noteAnchor, noteTouch, popoverFrame } from './popover';

const touchAt = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } }) as unknown as GestureResponderEvent;

const ipad = { width: 1366, height: 1024 };
const insets = { top: 24, bottom: 20 };

describe('popoverFrame', () => {
  it('opens under a control at the top, centred on it', () => {
    expect(popoverFrame({ x: 300, y: 80, width: 44, height: 44 }, ipad, insets)).toEqual({ left: 152, width: 340, top: 132, maxHeight: 860 });
  });

  it('stays inside the window by a control at the edge', () => {
    expect(popoverFrame({ x: 1310, y: 80, width: 44, height: 44 }, ipad, insets).left).toBe(1366 - 340 - 12);
    expect(popoverFrame({ x: 0, y: 80, width: 44, height: 44 }, ipad, insets).left).toBe(12);
  });

  it('opens above a control low on the screen', () => {
    const frame = popoverFrame({ x: 600, y: 900, width: 44, height: 44 }, ipad, insets);
    expect(frame.top).toBeUndefined();
    expect(frame.bottom).toBe(1024 - 900 + 8);
    expect(frame.maxHeight).toBe(900 - 8 - 24 - 12);
  });
});

describe('freshAnchor', () => {
  it('is the control tapped just before, and nothing a while later', () => {
    noteAnchor({ x: 10, y: 20, width: 44, height: 44 });
    expect(freshAnchor()).toMatchObject({ x: 10, y: 20 });
    expect(freshAnchor(Date.now() + 5000)).toBeNull();
  });
});

describe('noteAnchor', () => {
  it('keeps a measured frame that holds the touch', () => {
    noteTouch(touchAt(320, 100));
    noteAnchor({ x: 300, y: 78, width: 44, height: 44 });
    expect(freshAnchor()).toMatchObject({ x: 300, y: 78, width: 44, height: 44 });
  });

  it('keeps the touch point when the frame was measured somewhere else', () => {
    noteTouch(touchAt(320, 100));
    noteAnchor({ x: 900, y: 600, width: 44, height: 44 });
    expect(freshAnchor()).toMatchObject({ x: 298, y: 78, width: 44, height: 44 });
  });
});
