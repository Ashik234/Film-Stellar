import { describe, expect, it } from 'vitest';
import { insetsFor } from './insets';

describe('insetsFor', () => {
  it('desktop: side panels cover left/right', () => {
    expect(insetsFor({ wide: true, conOpen: true, filmOpen: true, vh: 900 })).toEqual({ top: 60, left: 324, right: 404, bottom: 24 });
    expect(insetsFor({ wide: true, conOpen: false, filmOpen: false, vh: 900 })).toEqual({ top: 60, left: 0, right: 0, bottom: 24 });
  });

  it('phone: a bottom sheet covers 40% of the height', () => {
    expect(insetsFor({ wide: false, conOpen: false, filmOpen: true, vh: 800 })).toEqual({ top: 108, left: 0, right: 0, bottom: 320 });
    expect(insetsFor({ wide: false, conOpen: false, filmOpen: false, vh: 800 })).toEqual({ top: 108, left: 0, right: 0, bottom: 24 });
  });
});
