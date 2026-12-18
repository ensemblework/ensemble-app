import { modalCardFor } from './modal-card';

describe('modalCardFor', () => {
  it('leaves phones and iPads alone', () => {
    expect(modalCardFor('android', 412, 915)).toBeNull();
    expect(modalCardFor('android', 600, 960)).toBeNull();
    expect(modalCardFor('ios', 1024, 1366)).toBeNull();
    expect(modalCardFor('ios', 393, 852)).toBeNull();
  });

  it('draws a centred card on an Android tablet in either orientation', () => {
    expect(modalCardFor('android', 800, 1280)).toEqual({ width: 680, height: 1000 });
    expect(modalCardFor('android', 1280, 800)).toEqual({ width: 680, height: 704 });
  });

  it('keeps clear of the edges on a narrow tablet window', () => {
    expect(modalCardFor('android', 720, 900)?.width).toBe(624);
  });
});
