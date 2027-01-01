import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { INITIAL_SETTINGS, MODULE_LIST } from '../data/mockData';
import {
  OperationType,
  db,
  firebaseAppletConfig,
  handleFirestoreError,
} from '../firebase';
import type {
  Category,
  Customer,
  EventRecord,
  EventStatus,
  GlobalSettings,
  MenuItem,
  Order,
  OrderStatus,
  PackageItem,
  PackageRecord,
  PermissionAction,
  RoleDefinition,
  RouteKey,
  TableRecord,
  TableStatus,
  UserAccount,
} from '../types';
import { getTodayIso } from '../utils/format';
import { doesOrderMatchSlug, slugify } from '../utils/invoiceSlug';

export interface WorkspaceSnapshotData {
  settings: GlobalSettings;
  categories: Category[];
  menuItems: MenuItem[];
  packages: PackageRecord[];
  tables: TableRecord[];
  events: EventRecord[];
  orders: Order[];
  customers: Customer[];
  roles: RoleDefinition[];
  users: UserAccount[];
}

function clampText(value: string | undefined, maxLen: number): string {
  return (value || '').slice(0, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

function sanitizeSettingsPayload(next: GlobalSettings): GlobalSettings {
  return {
    ...INITIAL_SETTINGS,
    ...next,
    businessName: clampText(next.businessName.trim() || 'SajiPOS', 100),
    logoUrl: next.logoUrl ? clampText(next.logoUrl, 450000) : undefined,
    tagline: clampText(next.tagline, 200),
    address: clampText(next.address, 300),
    phone: clampText(next.phone, 40),
    email: clampText(next.email, 120),
    receiptFooter: clampText(next.receiptFooter, 250),
    whatsappMessageFormat: clampText(
      typeof next.whatsappMessageFormat === 'string'
        ? next.whatsappMessageFormat
        : INITIAL_SETTINGS.whatsappMessageFormat,
      2000,
    ),
    currency: 'IDR',
    taxPercent: Math.max(0, Math.min(100, Number(next.taxPercent) || 0)),
    serviceChargePercent: Math.max(0, Math.min(100, Number(next.serviceChargePercent) || 0)),
    orderCodePrefix: clampText(next.orderCodePrefix.trim() || 'ORD', 10),
    enabledPaymentMethods:
      next.enabledPaymentMethods?.length > 0
        ? next.enabledPaymentMethods.slice(0, 4)
        : INITIAL_SETTINGS.enabledPaymentMethods,
    defaultEventTargetOrders: Math.max(
      0,
      Math.min(100000, Number(next.defaultEventTargetOrders) || 0),
    ),
    orderInputCodePrefix: clampText(next.orderInputCodePrefix.trim() || 'PSN', 10),
    eventOrderCodePrefix: clampText(next.eventOrderCodePrefix.trim() || 'EVT', 10),
    invoicePrefix: clampText(next.invoicePrefix.trim() || 'INV', 10),
    invoiceBankName: clampText(next.invoiceBankName, 80),
    invoiceBankAccount: clampText(next.invoiceBankAccount, 60),
    invoiceBankHolder: clampText(next.invoiceBankHolder, 100),
    invoiceTerms: clampText(next.invoiceTerms, 500),
    databaseProvider: clampText(next.databaseProvider, 60),
    databaseHost: clampText(next.databaseHost, 200),
    databaseName: clampText(next.databaseName, 120),
    storageProvider:
      next.storageProvider === 'filebrowser' ||
      next.storageProvider === 'object_storage' ||
      next.storageProvider === 'lokal'
        ? next.storageProvider
        : 'filebrowser',
    storageBucketName: clampText(next.storageBucketName, 120),
    storageBaseUrl: clampText(next.storageBaseUrl, 300),
    storageMaxFileSizeMb: Math.max(1, Math.min(20, Number(next.storageMaxFileSizeMb) || 5)),
    storageAllowedFormats:
      next.storageAllowedFormats?.length > 0
        ? next.storageAllowedFormats.slice(0, 4)
        : INITIAL_SETTINGS.storageAllowedFormats,
  };
}

function buildDefaultWorkspaceSettings(): GlobalSettings {
  return {
    ...INITIAL_SETTINGS,
    databaseMode: 'eksternal',
    databaseProvider: 'Cloud Firestore',
    databaseHost: firebaseAppletConfig.projectId,
    databaseName: firebaseAppletConfig.firestoreDatabaseId,
  };
}

function extractSettingsFromDoc(data: DocumentData | undefined): GlobalSettings {
  if (!data) return buildDefaultWorkspaceSettings();
  return sanitizeSettingsPayload({
    ...buildDefaultWorkspaceSettings(),
    ...data,
  } as GlobalSettings);
}

export const STORE_WORKSPACE_ID = 'sajipos-main';

export interface WorkspaceAccessResult {
  ok: boolean;
  reason?: 'not-registered' | 'inactive' | 'workspace-missing';
}

export async function ensureAdminAndWorkspace(
  uid: string,
  email: string | null,
  isGoogleAdmin: boolean,
): Promise<WorkspaceAccessResult> {
  const wsPath = `workspaces/${STORE_WORKSPACE_ID}`;
  try {
    if (isGoogleAdmin) {
      if (email === 'septian76an@gmail.com') {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            email,
            createdAt: serverTimestamp(),
          });
        }
      }

      const mainWsRef = doc(db, 'workspaces', STORE_WORKSPACE_ID);
      const mainWsSnap = await getDoc(mainWsRef);
      if (!mainWsSnap.exists()) {
        // Cek apakah ada workspace lama berbasis Google UID untuk dimigrasikan ke workspace bersama
        const legacyWsRef = doc(db, 'workspaces', uid);
        const legacyWsSnap = await getDoc(legacyWsRef);
        const initialData = legacyWsSnap.exists()
          ? extractSettingsFromDoc(legacyWsSnap.data())
          : sanitizeSettingsPayload(buildDefaultWorkspaceSettings());

        await setDoc(
          mainWsRef,
          stripUndefined({
            ownerId: uid,
            ...initialData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );

        if (legacyWsSnap.exists()) {
          const collectionsToMigrate = [
            'roles',
            'categories',
            'menuItems',
            'packages',
            'tables',
            'customers',
            'events',
            'orders',
            'staffUsers',
          ];
          for (const colName of collectionsToMigrate) {
            const legacySnap = await getDocs(
              query(collection(db, colName), where('ownerId', '==', uid), limit(500)),
            );
            if (legacySnap.empty) continue;
            const batch = writeBatch(db);
            legacySnap.docs.forEach((d) => {
              if (d.data().workspaceId !== STORE_WORKSPACE_ID) {
                batch.update(d.ref, {
                  workspaceId: STORE_WORKSPACE_ID,
                  updatedAt: serverTimestamp(),
                });
              }
            });
            await batch.commit();
          }
        }
      }
      return { ok: true };
    }

    // Untuk akun staf yang login langsung dengan username & password
    const memberSnap = await getDoc(doc(db, 'staffMembers', uid));
    if (!memberSnap.exists()) {
      return { ok: false, reason: 'not-registered' };
    }
    const memberData = memberSnap.data();
    if (!memberData.active || memberData.workspaceId !== STORE_WORKSPACE_ID) {
      return { ok: false, reason: 'inactive' };
    }

    const mainWsSnap = await getDoc(doc(db, 'workspaces', STORE_WORKSPACE_ID));
    if (!mainWsSnap.exists()) {
      return { ok: false, reason: 'workspace-missing' };
    }
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export function subscribeWorkspaceData(
  callbacks: {
    onSettings: (settings: GlobalSettings) => void;
    onCategories: (items: Category[]) => void;
    onMenuItems: (items: MenuItem[]) => void;
    onPackages: (items: PackageRecord[]) => void;
    onTables: (items: TableRecord[]) => void;
    onCustomers: (items: Customer[]) => void;
    onEvents: (items: EventRecord[]) => void;
    onOrders: (items: Order[]) => void;
    onRoles: (items: RoleDefinition[]) => void;
    onUsers: (items: UserAccount[]) => void;
  },
): () => void {
  const unsubscribers: Array<() => void> = [];

  unsubscribers.push(
    onSnapshot(
      doc(db, 'workspaces', STORE_WORKSPACE_ID),
      (snap) => {
        callbacks.onSettings(extractSettingsFromDoc(snap.data()));
      },
      (err) => handleFirestoreError(err, OperationType.GET, `workspaces/${STORE_WORKSPACE_ID}`),
    ),
  );

  const watchCollection = <T>(
    colName: string,
    maxDocs: number,
    mapper: (data: DocumentData) => T,
    setter: (items: T[]) => void,
  ) => {
    const q = query(
      collection(db, colName),
      where('workspaceId', '==', STORE_WORKSPACE_ID),
      limit(maxDocs),
    );
    unsubscribers.push(
      onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => mapper(d.data())));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colName),
      ),
    );
  };

  watchCollection<Category>(
    'categories',
    100,
    (d) => ({
      id: String(d.id),
      name: String(d.name || ''),
      description: String(d.description || ''),
      active: Boolean(d.active),
      sortOrder: Number(d.sortOrder || 0),
    }),
    callbacks.onCategories,
  );

  watchCollection<MenuItem>(
    'menuItems',
    300,
    (d) => ({
      id: String(d.id),
      code: String(d.code || ''),
      name: String(d.name || ''),
      categoryId: String(d.categoryId || ''),
      price: Number(d.price || 0),
      description: String(d.description || ''),
      imageUrl: typeof d.imageUrl === 'string' && d.imageUrl ? d.imageUrl : undefined,
      available: Boolean(d.available),
    }),
    callbacks.onMenuItems,
  );

  watchCollection<PackageRecord>(
    'packages',
    200,
    (d) => ({
      id: String(d.id),
      code: String(d.code || ''),
      name: String(d.name || ''),
      pax: Math.max(1, Math.round(Number(d.pax) || 1)),
      price: Number(d.price || 0),
      description: String(d.description || ''),
      imageUrl: typeof d.imageUrl === 'string' && d.imageUrl ? d.imageUrl : undefined,
      items: Array.isArray(d.items)
        ? d.items.map(
            (it: Record<string, unknown>): PackageItem => ({
              menuItemId: String(it.menuItemId || ''),
              name: String(it.name || ''),
              qty: Math.max(1, Number(it.qty) || 1),
            }),
          )
        : [],
      available: Boolean(d.available),
    }),
    callbacks.onPackages,
  );

  watchCollection<TableRecord>(
    'tables',
    300,
    (d) => ({
      id: String(d.id),
      number: String(d.number || ''),
      area: typeof d.area === 'string' && d.area ? d.area : undefined,
      capacity: Math.max(1, Math.round(Number(d.capacity) || 4)),
      status:
        d.status === 'dipesan' || d.status === 'reservasi' || d.status === 'tersedia'
          ? (d.status as TableStatus)
          : 'tersedia',
      reservedBy: typeof d.reservedBy === 'string' && d.reservedBy ? d.reservedBy : undefined,
      reservedNote:
        typeof d.reservedNote === 'string' && d.reservedNote ? d.reservedNote : undefined,
      activeOrderId:
        typeof d.activeOrderId === 'string' && d.activeOrderId ? d.activeOrderId : undefined,
      active: typeof d.active === 'boolean' ? d.active : true,
    }),
    callbacks.onTables,
  );

  watchCollection<Customer>(
    'customers',
    500,
    (d) => ({
      id: String(d.id),
      name: String(d.name || ''),
      phone: String(d.phone || ''),
      address: String(d.address || ''),
      createdAt: String(d.createdDate || getTodayIso()),
    }),
    callbacks.onCustomers,
  );

  watchCollection<EventRecord>(
    'events',
    200,
    (d) => ({
      id: String(d.id),
      name: String(d.name || ''),
      date: String(d.date || getTodayIso()),
      location: String(d.location || ''),
      organizer: String(d.organizer || ''),
      targetOrders: Number(d.targetOrders || 0),
      status: (d.status as EventStatus) || 'Terjadwal',
      description: String(d.description || ''),
    }),
    callbacks.onEvents,
  );

  watchCollection<Order>('orders', 300, mapOrderDoc, callbacks.onOrders);

  watchCollection<RoleDefinition>(
    'roles',
    100,
    (d) => ({
      id: String(d.id),
      name: String(d.name || ''),
      description: String(d.description || ''),
      isSystem: typeof d.isSystem === 'boolean' ? d.isSystem : undefined,
      hideUsersFromList: Boolean(d.hideUsersFromList),
      permissions: (d.permissions || {}) as RoleDefinition['permissions'],
    }),
    callbacks.onRoles,
  );

  watchCollection<UserAccount>(
    'staffUsers',
    200,
    (d) => ({
      id: String(d.id),
      name: String(d.name || ''),
      username: String(d.username || d.email || ''),
      authUid: typeof d.authUid === 'string' && d.authUid ? d.authUid : undefined,
      passwordHash: typeof d.passwordHash === 'string' && d.passwordHash ? d.passwordHash : undefined,
      email: typeof d.email === 'string' && d.email ? d.email : undefined,
      roleId: String(d.roleId || ''),
      outlet: typeof d.outlet === 'string' && d.outlet ? d.outlet : undefined,
      active: Boolean(d.active),
      hidden: Boolean(d.hidden),
      lastActive: String(d.lastActive || ''),
    }),
    callbacks.onUsers,
  );

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

export async function saveWorkspaceSettings(next: GlobalSettings) {
  const path = `workspaces/${STORE_WORKSPACE_ID}`;
  const clean = sanitizeSettingsPayload(next);
  try {
    await updateDoc(
      doc(db, 'workspaces', STORE_WORKSPACE_ID),
      stripUndefined({
        ...clean,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCategoryDoc(uid: string, category: Category, isNew: boolean) {
  const path = `categories/${category.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'categories', category.id), {
        id: category.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        name: clampText(category.name, 100),
        description: clampText(category.description, 300),
        active: Boolean(category.active),
        sortOrder: Math.max(0, Math.min(10000, Number(category.sortOrder) || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', category.id), {
        name: clampText(category.name, 100),
        description: clampText(category.description, 300),
        active: Boolean(category.active),
        sortOrder: Math.max(0, Math.min(10000, Number(category.sortOrder) || 0)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateCategoryOrdersBatch(categories: Category[]) {
  try {
    const batch = writeBatch(db);
    categories.forEach((cat) => {
      batch.update(doc(db, 'categories', cat.id), {
        sortOrder: Math.max(0, Math.min(10000, Number(cat.sortOrder) || 0)),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'categories');
  }
}

export async function deleteCategoryDoc(categoryId: string) {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMenuItemDoc(uid: string, item: MenuItem, isNew: boolean) {
  const path = `menuItems/${item.id}`;
  const base = stripUndefined({
    code: clampText(item.code, 40),
    name: clampText(item.name, 120),
    categoryId: clampText(item.categoryId, 128),
    price: Math.max(0, Number(item.price) || 0),
    description: clampText(item.description, 500),
    imageUrl: item.imageUrl ? clampText(item.imageUrl, 450000) : undefined,
    available: Boolean(item.available),
  });
  try {
    if (isNew) {
      await setDoc(doc(db, 'menuItems', item.id), {
        id: item.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'menuItems', item.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteMenuItemDoc(itemId: string) {
  const path = `menuItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'menuItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePackageDoc(uid: string, pkg: PackageRecord, isNew: boolean) {
  const path = `packages/${pkg.id}`;
  const sanitizedItems = pkg.items
    .slice(0, 50)
    .map((it) => ({
      menuItemId: clampText(it.menuItemId, 128),
      name: clampText(it.name, 120),
      qty: Math.max(1, Number(it.qty) || 1),
    }));
  const base = stripUndefined({
    code: clampText(pkg.code, 40),
    name: clampText(pkg.name, 120),
    pax: Math.max(1, Math.min(10000, Math.round(Number(pkg.pax) || 1))),
    price: Math.max(0, Number(pkg.price) || 0),
    description: clampText(pkg.description, 500),
    imageUrl: pkg.imageUrl ? clampText(pkg.imageUrl, 450000) : undefined,
    items: sanitizedItems,
    available: Boolean(pkg.available),
  });
  try {
    if (isNew) {
      await setDoc(doc(db, 'packages', pkg.id), {
        id: pkg.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'packages', pkg.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePackageDoc(packageId: string) {
  const path = `packages/${packageId}`;
  try {
    await deleteDoc(doc(db, 'packages', packageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTableDoc(uid: string, table: TableRecord, isNew: boolean) {
  const path = `tables/${table.id}`;
  const isAvailable = table.status === 'tersedia';
  const base: Record<string, unknown> = {
    number: clampText(table.number.trim(), 40),
    area: table.area?.trim() ? clampText(table.area.trim(), 80) : deleteField(),
    capacity: Math.max(1, Math.min(200, Math.round(Number(table.capacity) || 4))),
    status: table.status,
    reservedBy:
      !isAvailable && table.reservedBy?.trim()
        ? clampText(table.reservedBy.trim(), 120)
        : deleteField(),
    reservedNote:
      !isAvailable && table.reservedNote?.trim()
        ? clampText(table.reservedNote.trim(), 250)
        : deleteField(),
    activeOrderId:
      !isAvailable && table.activeOrderId?.trim()
        ? clampText(table.activeOrderId.trim(), 128)
        : deleteField(),
    active: Boolean(table.active),
  };

  try {
    if (isNew) {
      await setDoc(
        doc(db, 'tables', table.id),
        stripUndefined({
          id: table.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          number: clampText(table.number.trim(), 40),
          area: table.area?.trim() ? clampText(table.area.trim(), 80) : undefined,
          capacity: Math.max(1, Math.min(200, Math.round(Number(table.capacity) || 4))),
          status: table.status,
          reservedBy:
            !isAvailable && table.reservedBy?.trim()
              ? clampText(table.reservedBy.trim(), 120)
              : undefined,
          reservedNote:
            !isAvailable && table.reservedNote?.trim()
              ? clampText(table.reservedNote.trim(), 250)
              : undefined,
          activeOrderId:
            !isAvailable && table.activeOrderId?.trim()
              ? clampText(table.activeOrderId.trim(), 128)
              : undefined,
          active: Boolean(table.active),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'tables', table.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveTablesBatchDoc(uid: string, tables: TableRecord[]) {
  if (tables.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < tables.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const table of tables.slice(i, i + chunkSize)) {
        const isAvailable = table.status === 'tersedia';
        batch.set(
          doc(db, 'tables', table.id),
          stripUndefined({
            id: table.id,
            ownerId: uid,
            workspaceId: STORE_WORKSPACE_ID,
            number: clampText(table.number.trim(), 40),
            area: table.area?.trim() ? clampText(table.area.trim(), 80) : undefined,
            capacity: Math.max(1, Math.min(200, Math.round(Number(table.capacity) || 4))),
            status: table.status,
            reservedBy:
              !isAvailable && table.reservedBy?.trim()
                ? clampText(table.reservedBy.trim(), 120)
                : undefined,
            reservedNote:
              !isAvailable && table.reservedNote?.trim()
                ? clampText(table.reservedNote.trim(), 250)
                : undefined,
            activeOrderId:
              !isAvailable && table.activeOrderId?.trim()
                ? clampText(table.activeOrderId.trim(), 128)
                : undefined,
            active: Boolean(table.active),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tables');
  }
}

export async function updateTableStatusDoc(
  tableId: string,
  status: TableStatus,
  extra?: { reservedBy?: string; reservedNote?: string; activeOrderId?: string },
) {
  const path = `tables/${tableId}`;
  const isAvailable = status === 'tersedia';
  try {
    await updateDoc(doc(db, 'tables', tableId), {
      status,
      reservedBy:
        !isAvailable && extra?.reservedBy?.trim()
          ? clampText(extra.reservedBy.trim(), 120)
          : deleteField(),
      reservedNote:
        !isAvailable && extra?.reservedNote?.trim()
          ? clampText(extra.reservedNote.trim(), 250)
          : deleteField(),
      activeOrderId:
        !isAvailable && extra?.activeOrderId?.trim()
          ? clampText(extra.activeOrderId.trim(), 128)
          : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTableDoc(tableId: string) {
  const path = `tables/${tableId}`;
  try {
    await deleteDoc(doc(db, 'tables', tableId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCustomerDoc(uid: string, customer: Customer, isNew: boolean) {
  const path = `customers/${customer.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'customers', customer.id), {
        id: customer.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        name: clampText(customer.name, 120),
        phone: clampText(customer.phone, 40),
        address: clampText(customer.address, 400),
        createdDate: customer.createdAt || getTodayIso(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'customers', customer.id), {
        name: clampText(customer.name, 120),
        phone: clampText(customer.phone, 40),
        address: clampText(customer.address, 400),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCustomerDoc(customerId: string) {
  const path = `customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveEventDoc(uid: string, event: EventRecord, isNew: boolean) {
  const path = `events/${event.id}`;
  const base = {
    name: clampText(event.name, 140),
    date: event.date || getTodayIso(),
    location: clampText(event.location, 200),
    organizer: clampText(event.organizer, 120),
    targetOrders: Math.max(0, Math.min(1000000, Number(event.targetOrders) || 0)),
    status: event.status,
    description: clampText(event.description, 500),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'events', event.id), {
        id: event.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'events', event.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateEventStatusDoc(eventId: string, status: EventStatus) {
  const path = `events/${eventId}`;
  try {
    await updateDoc(doc(db, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEventDoc(eventId: string) {
  const path = `events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildOrderPayload(uid: string, order: Order): Record<string, unknown> {
  const sanitizedItems = order.items.slice(0, 50).map((item) =>
    stripUndefined({
      menuItemId: clampText(item.menuItemId, 128),
      itemType: item.itemType === 'paket' ? 'paket' : item.itemType === 'menu' ? 'menu' : undefined,
      packageId: item.packageId ? clampText(item.packageId, 128) : undefined,
      packagePax:
        typeof item.packagePax === 'number' && item.packagePax > 0
          ? Math.max(1, Math.min(10000, Math.round(item.packagePax)))
          : undefined,
      name: clampText(item.name, 120),
      categoryName: clampText(item.categoryName, 100),
      price: Math.max(0, Number(item.price) || 0),
      qty: Math.max(1, Number(item.qty) || 1),
      note: item.note ? clampText(item.note, 200) : undefined,
    }),
  );

  return stripUndefined({
    id: order.id,
    ownerId: uid,
    workspaceId: STORE_WORKSPACE_ID,
    code: clampText(order.code, 40),
    slug: order.slug ? clampText(slugify(order.slug), 120) : undefined,
    source: order.source,
    date: order.date || getTodayIso(),
    time: order.time || '00:00',
    orderType: order.orderType,
    customerName: clampText(order.customerName, 120),
    customerPhone: order.customerPhone ? clampText(order.customerPhone, 40) : undefined,
    tableNumber: order.tableNumber ? clampText(order.tableNumber, 40) : undefined,
    pickupNote: order.pickupNote ? clampText(order.pickupNote, 400) : undefined,
    eventId: order.eventId ? clampText(order.eventId, 128) : undefined,
    items: sanitizedItems,
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    discount: Math.max(0, Number(order.discount) || 0),
    taxAmount: Math.max(0, Number(order.taxAmount) || 0),
    serviceCharge: Math.max(0, Number(order.serviceCharge) || 0),
    shippingFee:
      typeof order.shippingFee === 'number' ? Math.max(0, order.shippingFee) : undefined,
    total: Math.max(0, Number(order.total) || 0),
    paymentMethod: order.paymentMethod,
    paymentType: order.paymentType,
    partialPaymentAmount:
      typeof order.partialPaymentAmount === 'number'
        ? Math.max(0, order.partialPaymentAmount)
        : undefined,
    amountPaid: typeof order.amountPaid === 'number' ? Math.max(0, order.amountPaid) : undefined,
    change: typeof order.change === 'number' ? Math.max(0, order.change) : undefined,
    status: order.status,
    cashierName: clampText(order.cashierName, 120),
    note: order.note ? clampText(order.note, 500) : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createOrderDoc(uid: string, order: Order) {
  const path = `orders/${order.id}`;
  try {
    await setDoc(doc(db, 'orders', order.id), buildOrderPayload(uid, order));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusDoc(orderId: string, status: OrderStatus) {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveRoleDoc(uid: string, role: RoleDefinition, isNew: boolean) {
  const path = `roles/${role.id}`;
  const filteredPermissions = Object.fromEntries(
    MODULE_LIST.map((m) => [
      m.key,
      role.permissions[m.key] || { view: false, create: false, edit: false, delete: false },
    ]),
  ) as RoleDefinition['permissions'];

  try {
    if (isNew) {
      await setDoc(
        doc(db, 'roles', role.id),
        stripUndefined({
          id: role.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          name: clampText(role.name, 100),
          description: clampText(role.description, 300),
          isSystem: role.isSystem,
          hideUsersFromList: Boolean(role.hideUsersFromList),
          permissions: filteredPermissions,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'roles', role.id), {
        name: clampText(role.name, 100),
        description: clampText(role.description, 300),
        hideUsersFromList: Boolean(role.hideUsersFromList),
        permissions: filteredPermissions,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export function applyPermissionToggle(
  role: RoleDefinition,
  moduleKey: RouteKey,
  action: PermissionAction,
): RoleDefinition {
  const current = role.permissions[moduleKey] || {
    view: false,
    create: false,
    edit: false,
    delete: false,
  };
  const updatedValue = !current[action];
  const nextModule = {
    ...current,
    [action]: updatedValue,
    ...(action !== 'view' && updatedValue ? { view: true } : {}),
    ...(action === 'view' && !updatedValue ? { create: false, edit: false, delete: false } : {}),
  };
  return {
    ...role,
    permissions: {
      ...role.permissions,
      [moduleKey]: nextModule,
    },
  };
}

export async function deleteRoleDoc(roleId: string) {
  const path = `roles/${roleId}`;
  try {
    await deleteDoc(doc(db, 'roles', roleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStaffUserDoc(uid: string, user: UserAccount, isNew: boolean) {
  const path = `staffUsers/${user.id}`;
  const base = stripUndefined({
    name: clampText(user.name, 120),
    username: clampText(user.username || user.email || '', 80),
    authUid: user.authUid ? clampText(user.authUid, 128) : undefined,
    passwordHash: user.passwordHash ? clampText(user.passwordHash, 128) : undefined,
    email: user.email ? clampText(user.email, 120) : undefined,
    roleId: clampText(user.roleId, 128),
    outlet: user.outlet ? clampText(user.outlet, 120) : undefined,
    active: Boolean(user.active),
    hidden: Boolean(user.hidden),
    lastActive: clampText(user.lastActive, 80),
  });
  try {
    if (isNew) {
      await setDoc(doc(db, 'staffUsers', user.id), {
        id: user.id,
        ownerId: uid,
        workspaceId: STORE_WORKSPACE_ID,
        ...base,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'staffUsers', user.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveStaffMemberDoc(ownerUid: string, user: UserAccount, authUid: string) {
  const path = `staffMembers/${authUid}`;
  try {
    await setDoc(doc(db, 'staffMembers', authUid), {
      authUid,
      workspaceId: STORE_WORKSPACE_ID,
      staffUserId: user.id,
      username: clampText(user.username || user.email || '', 80),
      active: Boolean(user.active),
      ownerId: ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStaffMemberDoc(
  authUid: string,
  updates: { username?: string; active?: boolean },
) {
  const path = `staffMembers/${authUid}`;
  try {
    await updateDoc(
      doc(db, 'staffMembers', authUid),
      stripUndefined({
        username: updates.username ? clampText(updates.username, 80) : undefined,
        active: typeof updates.active === 'boolean' ? updates.active : undefined,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffMemberDoc(authUid: string) {
  const path = `staffMembers/${authUid}`;
  try {
    await deleteDoc(doc(db, 'staffMembers', authUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function touchStaffUserLastActive(userId: string, lastActive: string) {
  const path = `staffUsers/${userId}`;
  try {
    await updateDoc(doc(db, 'staffUsers', userId), {
      lastActive: clampText(lastActive, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffUserDoc(userId: string) {
  const path = `staffUsers/${userId}`;
  try {
    await deleteDoc(doc(db, 'staffUsers', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllWorkspaceData() {
  const collections = [
    'orders',
    'tables',
    'packages',
    'menuItems',
    'categories',
    'customers',
    'events',
    'staffUsers',
    'roles',
    'staffMembers',
  ];
  try {
    await saveWorkspaceSettings(buildDefaultWorkspaceSettings());
    for (const colName of collections) {
      const snap = await getDocs(
        query(collection(db, colName), where('workspaceId', '==', STORE_WORKSPACE_ID), limit(500)),
      );
      if (snap.empty) continue;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'workspaces');
  }
}

export async function importWorkspaceSnapshot(
  uid: string,
  payload: Partial<WorkspaceSnapshotData>,
) {
  try {
    if (payload.settings) {
      await saveWorkspaceSettings(payload.settings);
    }
    if (payload.categories) {
      for (const cat of payload.categories) {
        await saveCategoryDoc(uid, cat, true);
      }
    }
    if (payload.menuItems) {
      for (const item of payload.menuItems) {
        await saveMenuItemDoc(uid, item, true);
      }
    }
    if (payload.packages) {
      for (const pkg of payload.packages) {
        await savePackageDoc(uid, pkg, true);
      }
    }
    if (payload.tables) {
      await saveTablesBatchDoc(uid, payload.tables);
    }
    if (payload.events) {
      for (const ev of payload.events) {
        await saveEventDoc(uid, ev, true);
      }
    }
    if (payload.customers) {
      for (const cust of payload.customers) {
        await saveCustomerDoc(uid, cust, true);
      }
    }
    if (payload.roles) {
      for (const role of payload.roles) {
        await saveRoleDoc(uid, role, true);
      }
    }
    if (payload.users) {
      for (const usr of payload.users) {
        await saveStaffUserDoc(uid, usr, true);
      }
    }
    if (payload.orders) {
      for (const ord of payload.orders) {
        await createOrderDoc(uid, ord);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspaces');
  }
}

function mapOrderDoc(d: DocumentData): Order {
  return {
    id: String(d.id),
    code: String(d.code || ''),
    slug: typeof d.slug === 'string' && d.slug ? d.slug : undefined,
    source: d.source === 'pos' || d.source === 'input_pesanan' ? d.source : undefined,
    date: String(d.date || getTodayIso()),
    time: String(d.time || '00:00'),
    orderType: d.orderType || 'dine_in',
    customerName: String(d.customerName || ''),
    customerPhone: typeof d.customerPhone === 'string' ? d.customerPhone : undefined,
    tableNumber: typeof d.tableNumber === 'string' ? d.tableNumber : undefined,
    pickupNote: typeof d.pickupNote === 'string' ? d.pickupNote : undefined,
    eventId: typeof d.eventId === 'string' && d.eventId ? d.eventId : undefined,
    items: Array.isArray(d.items) ? d.items : [],
    subtotal: Number(d.subtotal || 0),
    discount: Number(d.discount || 0),
    taxAmount: Number(d.taxAmount || 0),
    serviceCharge: Number(d.serviceCharge || 0),
    shippingFee: typeof d.shippingFee === 'number' ? d.shippingFee : undefined,
    total: Number(d.total || 0),
    paymentMethod: d.paymentMethod || 'Tunai',
    paymentType: d.paymentType,
    partialPaymentAmount: typeof d.partialPaymentAmount === 'number' ? d.partialPaymentAmount : undefined,
    amountPaid: typeof d.amountPaid === 'number' ? d.amountPaid : undefined,
    change: typeof d.change === 'number' ? d.change : undefined,
    status: (d.status as OrderStatus) || 'Menunggu',
    cashierName: String(d.cashierName || ''),
    note: typeof d.note === 'string' ? d.note : undefined,
  };
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    return mapOrderDoc(snap.data());
  } catch {
    return null;
  }
}

export async function getOrderBySlugOrId(
  slugOrId: string,
  invoicePrefix: string,
): Promise<Order | null> {
  const clean = slugOrId.trim();
  if (!clean) return null;

  try {
    const directSnap = await getDoc(doc(db, 'orders', clean));
    if (directSnap.exists()) {
      return mapOrderDoc(directSnap.data());
    }

    const normalized = slugify(clean);
    if (normalized) {
      const slugSnap = await getDocs(
        query(
          collection(db, 'orders'),
          where('workspaceId', '==', STORE_WORKSPACE_ID),
          where('slug', '==', normalized),
          limit(1),
        ),
      );
      if (!slugSnap.empty) {
        return mapOrderDoc(slugSnap.docs[0].data());
      }
    }

    const allSnap = await getDocs(
      query(collection(db, 'orders'), where('workspaceId', '==', STORE_WORKSPACE_ID), limit(300)),
    );
    for (const d of allSnap.docs) {
      const ord = mapOrderDoc(d.data());
      if (doesOrderMatchSlug(ord, clean, invoicePrefix)) {
        return ord;
      }
    }

    return null;
  } catch {
    return null;
  }
}

