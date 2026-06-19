import { describe, expect, it } from 'vitest';
import {
  LAPTOP_PHYSICAL_DESTRUCTION_SERVICE,
  NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE,
  marketplaceRowExcludedFromMarketplace,
  orderHasLaptopPhysicalDestructionService,
  orderHasNetworkingDevicePhysicalDestructionService,
} from '@/src/lib/marketplaceServiceExclusion';
import {
  marketplaceRowCanPushToMarketplace,
  marketplaceInventoryRowsFromOrder,
} from '@/src/lib/marketplaceProcessedRows';
import { isLaptopInventoryType } from '@/src/lib/isLaptopInventoryType';

describe('isLaptopInventoryType', () => {
  it('matches laptop labels', () => {
    expect(isLaptopInventoryType('Laptop')).toBe(true);
    expect(isLaptopInventoryType('Gaming Laptop')).toBe(true);
    expect(isLaptopInventoryType('Desktop')).toBe(false);
  });
});

describe('marketplace laptop exclusion', () => {
  const order = {
    id: 1,
    crm_payload_json: {
      manual: { services: [LAPTOP_PHYSICAL_DESTRUCTION_SERVICE, 'Recycle'] },
      inventory_detail: {
        devices: [
          {
            id: 'd1',
            inventory_type: 'Laptop',
            summary: { serial_number: 'LAP-1', order_id: 'HB-1' },
          },
          {
            id: 'd2',
            inventory_type: 'Desktop',
            summary: { serial_number: 'DESK-1', order_id: 'HB-2' },
          },
        ],
      },
    },
  };

  it('detects the laptop physical destruction service', () => {
    expect(orderHasLaptopPhysicalDestructionService(order.crm_payload_json)).toBe(true);
  });

  it('excludes laptop rows from marketplace eligibility', () => {
    expect(
      marketplaceRowExcludedFromMarketplace({
        order,
        inventoryType: 'Laptop',
        summary: {},
      }),
    ).toBe(true);
    expect(
      marketplaceRowExcludedFromMarketplace({
        order,
        inventoryType: 'Desktop',
        summary: {},
      }),
    ).toBe(false);
  });

  it('blocks laptop push while allowing desktop push', () => {
    expect(
      marketplaceRowCanPushToMarketplace(
        { serial_number: 'LAP-1' },
        { order, inventoryType: 'Laptop' },
      ),
    ).toBe(false);
    expect(
      marketplaceRowCanPushToMarketplace(
        { serial_number: 'DESK-1' },
        { order, inventoryType: 'Desktop' },
      ),
    ).toBe(true);
  });

  it('omits laptop rows from marketplace inventory rows', () => {
    const rows = marketplaceInventoryRowsFromOrder(order as never);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.inventoryType).toBe('Desktop');
  });
});

describe('marketplace networking device exclusion', () => {
  const order = {
    id: 2,
    crm_payload_json: {
      manual: { services: [NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE] },
      inventory_detail: {
        devices: [
          {
            id: 'd1',
            inventory_type: 'Networking Gear',
            summary: {
              serial_number: 'NET-1',
              order_id: 'HB-10',
              data_classification: 'non_data_bearing',
            },
          },
          {
            id: 'd2',
            inventory_type: 'Laptop',
            summary: {
              serial_number: 'LAP-1',
              order_id: 'HB-11',
              data_classification: 'data_bearing',
            },
          },
        ],
      },
    },
  };

  it('detects the networking device physical destruction service', () => {
    expect(orderHasNetworkingDevicePhysicalDestructionService(order.crm_payload_json)).toBe(true);
  });

  it('excludes non-data-bearing rows but keeps data-bearing rows', () => {
    expect(
      marketplaceRowExcludedFromMarketplace({
        order,
        inventoryType: 'Networking Gear',
        summary: { data_classification: 'non_data_bearing' },
      }),
    ).toBe(true);
    expect(
      marketplaceRowExcludedFromMarketplace({
        order,
        inventoryType: 'Laptop',
        summary: { data_classification: 'data_bearing' },
      }),
    ).toBe(false);
  });

  it('omits non-data-bearing rows from marketplace inventory rows', () => {
    const rows = marketplaceInventoryRowsFromOrder(order as never);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.inventoryType).toBe('Laptop');
  });
});
