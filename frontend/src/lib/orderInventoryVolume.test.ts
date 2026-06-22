import { describe, expect, it } from 'vitest';
import { computeVolumeLbsFromInventoryDetail } from './orderInventoryVolume';

describe('computeVolumeLbsFromInventoryDetail', () => {
  const weights = new Map([['monitor', 8]]);

  it('sums rough summary manual lbs for orders list volume', () => {
    const total = computeVolumeLbsFromInventoryDetail(
      {
        rough_summary: {
          lines: [{ device_type: 'Monitor', count: '35', weight_lbs: '280', weight_mode: 'manual' }],
        },
      },
      weights,
    );
    expect(total).toBe(280);
  });

  it('computes rough summary auto lbs from count and settings weight', () => {
    const total = computeVolumeLbsFromInventoryDetail(
      {
        rough_summary: {
          lines: [{ device_type: 'Monitor', count: '35', weight_lbs: '', weight_mode: 'settings' }],
        },
      },
      weights,
    );
    expect(total).toBe(280);
  });
});
