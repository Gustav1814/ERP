/** True when inventory / device type label refers to laptops. */
export function isLaptopInventoryType(value: string | null | undefined): boolean {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return false;
  return normalized === 'laptop' || normalized.includes('laptop');
}
