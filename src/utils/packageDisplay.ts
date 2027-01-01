import type { OrderItem, PackageItem, PackageRecord } from '../types';

export function resolveOrderItemPackageContents(
  item: OrderItem,
  packages?: PackageRecord[],
): PackageItem[] {
  if (Array.isArray(item.packageItems) && item.packageItems.length > 0) {
    return item.packageItems;
  }
  const isPackage = item.itemType === 'paket' || Boolean(item.packageId);
  if (!isPackage || !packages || packages.length === 0) {
    return [];
  }
  const targetId = item.packageId || item.menuItemId;
  const matched = packages.find((pkg) => pkg.id === targetId);
  return matched?.items ?? [];
}
