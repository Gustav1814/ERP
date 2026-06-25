import { describe, expect, it } from 'vitest';
import { orderMatchesInhouseQueue } from './inhouseOrders';

describe('orderMatchesInhouseQueue', () => {
  const baseOrder = {
    current_statuses: {
      serialization: 'serialization_completed' as const,
      itad_serialization: 'itad_serialization_scheduled' as const,
    },
    crm_payload_json: {
      manual: {
        serialization_services: ['Summary with Serial Numbers of data devices'],
      },
    },
  };

  it('includes ITAD serialization pending when status is itad_serialization_scheduled', () => {
    expect(orderMatchesInhouseQueue(baseOrder, 'itad_serialization', 'scheduled')).toBe(true);
  });

  it('includes ITAD serialization pending when status is itad_serialization_pending', () => {
    expect(
      orderMatchesInhouseQueue(
        {
          ...baseOrder,
          current_statuses: {
            ...baseOrder.current_statuses,
            itad_serialization: 'itad_serialization_pending',
          },
        },
        'itad_serialization',
        'scheduled',
      ),
    ).toBe(true);
  });

  it('excludes ITAD serialization pending when inbound sorting is not complete', () => {
    expect(
      orderMatchesInhouseQueue(
        {
          ...baseOrder,
          current_statuses: {
            serialization: 'serialization_in_progress',
            itad_serialization: 'itad_serialization_scheduled',
          },
        },
        'itad_serialization',
        'scheduled',
      ),
    ).toBe(false);
  });

  it('includes ITAD serialization when no serialization services were explicitly selected', () => {
    expect(
      orderMatchesInhouseQueue(
        {
          current_statuses: {
            serialization: 'serialization_completed' as const,
            itad_serialization: 'itad_serialization_scheduled' as const,
          },
          crm_payload_json: {
            manual: {
              services: ['Data Wipe'],
            },
          },
        },
        'itad_serialization',
        'scheduled',
      ),
    ).toBe(true);
  });

  it('includes ITAD serialization when inbound processing is Summary Only', () => {
    expect(
      orderMatchesInhouseQueue(
        {
          current_statuses: {
            serialization: 'serialization_completed' as const,
            itad_serialization: 'itad_serialization_scheduled' as const,
          },
          crm_payload_json: {
            manual: {
              serialization_services: ['Summary Only'],
            },
          },
        },
        'itad_serialization',
        'scheduled',
      ),
    ).toBe(true);
  });
});
