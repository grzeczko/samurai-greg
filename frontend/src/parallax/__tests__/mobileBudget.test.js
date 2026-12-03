import { expect, it } from 'vitest';
import { createDrawCadence, MOBILE_RENDERING } from '../engine/mobileBudget.js';

it('draws near the mobile cadence on different display refresh rates and resets after pausing', () => {
  for (const hz of [60, 75, 120]) {
    for (const { motionFps, idleFps } of Object.values(MOBILE_RENDERING)) {
      for (const fps of [motionFps, idleFps]) {
        const cadence = createDrawCadence();
        let draws = 0;
        for (let tick = 0; tick < 10 * hz; tick++) {
          if (cadence.allows(tick * 1000 / hz, fps)) draws++;
        }
        expect(Math.abs(draws - 10 * fps)).toBeLessThanOrEqual(1);
        cadence.reset();
        expect(cadence.allows(20_000, fps)).toBe(true);
        expect(cadence.allows(20_001, fps)).toBe(false);
      }
    }
  }
});
