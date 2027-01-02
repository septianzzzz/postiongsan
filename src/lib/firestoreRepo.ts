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
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from 'firebase/firestore';
import { INITIAL_SETTINGS, MODULE_LIST } from '../data/mockData';
import {
  OperationType,
  db,
  firebaseAppletConfig,
  handleFirestoreError,
} from '../firebase';
import type {
  CalendarEventCategory,
  CalendarEventRecord,
  Category,
  Customer,
  EquipmentNeed,
  EquipmentPriority,
  EquipmentStatus,
  EventRecord,
  EventStatus,
  GlobalSettings,
  IngredientRecord,
  MenuCompositionItem,
  MenuItem,
  Order,
  OrderStatus,
  PackageItem,
  PackageRecord,
  PaymentType,
  PermissionAction,
  RoleDefinition,
  RouteKey,
  TableRecord,
  TableStatus,
  UserAccount,
} from '../types';
import { getTodayIso } from '../utils/format';
import { buildOrderSlug, doesOrderMatchSlug, slugify } from '../utils/invoiceSlug';
import { isPosTransaction } from '../utils/orderFilters';
import { computeEventStatus } from '../utils/eventStatus';
import {
  INITIAL_CODE_COUNTERS,
  SYSTEM_CODE_PREFIXES,
  extractNumericSuffix,
  extractOrderPrefix,
  formatSequenceCode,
  getMaxSequenceFromCodes,
  type CodeCounters,
} from '../utils/codeGenerator';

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
  ingredients?: IngredientRecord[];
  calendarEvents?: CalendarEventRecord[];
  equipmentNeeds?: EquipmentNeed[];
}

function clampText(value: string | undefined, maxLen: number): string {
  return (value || '').slice(0, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

function sanitizeSettingsPayload(next: GlobalSettings): GlobalSettings {
  const {
    lastOrderSeq: _ignoredOrderSeq,
    lastMenuSeq: _ignoredMenuSeq,
    lastPackageSeq: _ignoredPkgSeq,
    ...rest
  } = next as GlobalSettings & Partial<CodeCounters>;
  return {
    ...INITIAL_SETTINGS,
    ...rest,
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
    orderCodePrefix: SYSTEM_CODE_PREFIXES.posOrder,
    enabledPaymentMethods:
      next.enabledPaymentMethods?.length > 0
        ? next.enabledPaymentMethods.slice(0, 4)
        : INITIAL_SETTINGS.enabledPaymentMethods,
    defaultEventTargetOrders: Math.max(
      0,
      Math.min(100000, Number(next.defaultEventTargetOrders) || 0),
    ),
    orderInputCodePrefix: SYSTEM_CODE_PREFIXES.inputOrder,
    eventOrderCodePrefix: SYSTEM_CODE_PREFIXES.eventOrder,
    invoicePrefix: SYSTEM_CODE_PREFIXES.invoice,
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
    ingredientCategories:
      Array.isArray(next.ingredientCategories) && next.ingredientCategories.length > 0
        ? Array.from(
            new Set(
              next.ingredientCategories
                .map((c) => clampText(String(c || '').trim(), 80))
                .filter(Boolean),
            ),
          ).slice(0, 30)
        : INITIAL_SETTINGS.ingredientCategories,
    ingredientUnits:
      Array.isArray(next.ingredientUnits) && next.ingredientUnits.length > 0
        ? Array.from(
            new Set(
              next.ingredientUnits
                .map((u) => clampText(String(u || '').trim(), 30))
                .filter(Boolean),
            ),
          ).slice(0, 30)
        : INITIAL_SETTINGS.ingredientUnits,
    defaultIngredientCategory: clampText(
      (next.defaultIngredientCategory || '').trim() || INITIAL_SETTINGS.defaultIngredientCategory,
      80,
    ),
    defaultIngredientUnit: clampText(
      (next.defaultIngredientUnit || '').trim() || INITIAL_SETTINGS.defaultIngredientUnit,
      30,
    ),
    defaultIngredientMinStock: Math.max(
      0,
      Math.min(100000, Number(next.defaultIngredientMinStock ?? INITIAL_SETTINGS.defaultIngredientMinStock) || 0),
    ),
    ingredientStockStep: Math.max(
      0.1,
      Math.min(1000, Number(next.ingredientStockStep ?? INITIAL_SETTINGS.ingredientStockStep) || 1),
    ),
    showIngredientLowStockAlert:
      typeof next.showIngredientLowStockAlert === 'boolean'
        ? next.showIngredientLowStockAlert
        : INITIAL_SETTINGS.showIngredientLowStockAlert,
    equipmentCategories:
      Array.isArray(next.equipmentCategories) && next.equipmentCategories.length > 0
        ? Array.from(
            new Set(
              next.equipmentCategories
                .map((c) => clampText(String(c || '').trim(), 80))
                .filter(Boolean),
            ),
          ).slice(0, 30)
        : INITIAL_SETTINGS.equipmentCategories,
    equipmentUnits:
      Array.isArray(next.equipmentUnits) && next.equipmentUnits.length > 0
        ? Array.from(
            new Set(
              next.equipmentUnits
                .map((u) => clampText(String(u || '').trim(), 30))
                .filter(Boolean),
            ),
          ).slice(0, 30)
        : INITIAL_SETTINGS.equipmentUnits,
    defaultEquipmentCategory: clampText(
      (next.defaultEquipmentCategory || '').trim() || INITIAL_SETTINGS.defaultEquipmentCategory,
      80,
    ),
    defaultEquipmentUnit: clampText(
      (next.defaultEquipmentUnit || '').trim() || INITIAL_SETTINGS.defaultEquipmentUnit,
      30,
    ),
    defaultEquipmentPriority:
      next.defaultEquipmentPriority === 'Tinggi' ||
      next.defaultEquipmentPriority === 'Sedang' ||
      next.defaultEquipmentPriority === 'Rendah'
        ? next.defaultEquipmentPriority
        : INITIAL_SETTINGS.defaultEquipmentPriority,
    defaultEquipmentStatus:
      next.defaultEquipmentStatus === 'Perlu Dibeli' ||
      next.defaultEquipmentStatus === 'Dipesan' ||
      next.defaultEquipmentStatus === 'Tersedia'
        ? next.defaultEquipmentStatus
        : INITIAL_SETTINGS.defaultEquipmentStatus,
    hideCompletedEquipmentByDefault:
      typeof next.hideCompletedEquipmentByDefault === 'boolean'
        ? next.hideCompletedEquipmentByDefault
        : INITIAL_SETTINGS.hideCompletedEquipmentByDefault,
    requireEquipmentEstimatedPrice:
      typeof next.requireEquipmentEstimatedPrice === 'boolean'
        ? next.requireEquipmentEstimatedPrice
        : INITIAL_SETTINGS.requireEquipmentEstimatedPrice,
    tableAreas: Array.isArray(next.tableAreas)
      ? Array.from(
          new Set(
            next.tableAreas
              .map((a) => clampText(String(a || '').trim(), 80))
              .filter(Boolean),
          ),
        ).slice(0, 50)
      : INITIAL_SETTINGS.tableAreas,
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

function extractCountersFromDoc(data: DocumentData | undefined): CodeCounters {
  if (!data) return { ...INITIAL_CODE_COUNTERS };
  return {
    lastOrderSeq: Math.max(0, Math.floor(Number(data.lastOrderSeq) || 0)),
    lastMenuSeq: Math.max(0, Math.floor(Number(data.lastMenuSeq) || 0)),
    lastPackageSeq: Math.max(0, Math.floor(Number(data.lastPackageSeq) || 0)),
  };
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
    onCodeCounters?: (counters: CodeCounters) => void;
    onCategories: (items: Category[]) => void;
    onMenuItems: (items: MenuItem[]) => void;
    onPackages: (items: PackageRecord[]) => void;
    onTables: (items: TableRecord[]) => void;
    onCustomers: (items: Customer[]) => void;
    onEvents: (items: EventRecord[]) => void;
    onOrders: (items: Order[]) => void;
    onRoles: (items: RoleDefinition[]) => void;
    onUsers: (items: UserAccount[]) => void;
    onIngredients?: (items: IngredientRecord[]) => void;
    onCalendarEvents?: (items: CalendarEventRecord[]) => void;
    onEquipmentNeeds?: (items: EquipmentNeed[]) => void;
  },
): () => void {
  const unsubscribers: Array<() => void> = [];

  unsubscribers.push(
    onSnapshot(
      doc(db, 'workspaces', STORE_WORKSPACE_ID),
      (snap) => {
        const docData = snap.data();
        callbacks.onSettings(extractSettingsFromDoc(docData));
        callbacks.onCodeCounters?.(extractCountersFromDoc(docData));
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
      compositions: Array.isArray(d.compositions)
        ? d.compositions
            .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
            .map(
              (it): MenuCompositionItem => ({
                ingredientId:
                  typeof it.ingredientId === 'string' && it.ingredientId
                    ? it.ingredientId
                    : undefined,
                name: String(it.name || ''),
                qty: Math.max(0, Number(it.qty) || 0),
                unit: String(it.unit || ''),
              }),
            )
            .filter((it) => it.name.trim().length > 0)
        : [],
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
      endDate: d.endDate ? String(d.endDate) : undefined,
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

  if (callbacks.onIngredients) {
    watchCollection<IngredientRecord>(
      'ingredients',
      500,
      (d) => ({
        id: String(d.id),
        name: String(d.name || ''),
        category: String(d.category || 'Lainnya'),
        stock: Math.max(0, Number(d.stock) || 0),
        minStock: Math.max(0, Number(d.minStock) || 0),
        unit: String(d.unit || 'pcs'),
        unitPrice: typeof d.unitPrice === 'number' ? Math.max(0, d.unitPrice) : undefined,
        supplier: typeof d.supplier === 'string' && d.supplier ? d.supplier : undefined,
        note: typeof d.note === 'string' && d.note ? d.note : undefined,
        updatedDate: typeof d.updatedDate === 'string' && d.updatedDate ? d.updatedDate : undefined,
      }),
      callbacks.onIngredients,
    );
  }

  if (callbacks.onCalendarEvents) {
    watchCollection<CalendarEventRecord>(
      'calendarEvents',
      500,
      (d) => ({
        id: String(d.id),
        title: String(d.title || ''),
        date: String(d.date || getTodayIso()),
        time: typeof d.time === 'string' && d.time ? d.time : undefined,
        category: (['Jadwal', 'Belanja', 'Persiapan', 'Libur', 'Lainnya'].includes(String(d.category))
          ? d.category
          : 'Jadwal') as CalendarEventCategory,
        note: typeof d.note === 'string' && d.note ? d.note : undefined,
        done: Boolean(d.done),
      }),
      callbacks.onCalendarEvents,
    );
  }

  if (callbacks.onEquipmentNeeds) {
    watchCollection<EquipmentNeed>(
      'equipmentNeeds',
      500,
      (d) => ({
        id: String(d.id),
        name: String(d.name || ''),
        category: String(d.category || 'Lainnya'),
        qty: Math.max(1, Number(d.qty) || 1),
        unit: String(d.unit || 'unit'),
        estimatedPrice:
          typeof d.estimatedPrice === 'number' ? Math.max(0, d.estimatedPrice) : undefined,
        priority: (['Rendah', 'Sedang', 'Tinggi'].includes(String(d.priority))
          ? d.priority
          : 'Sedang') as EquipmentPriority,
        status: (['Perlu Dibeli', 'Dipesan', 'Tersedia'].includes(String(d.status))
          ? d.status
          : 'Perlu Dibeli') as EquipmentStatus,
        neededDate: typeof d.neededDate === 'string' && d.neededDate ? d.neededDate : undefined,
        note: typeof d.note === 'string' && d.note ? d.note : undefined,
      }),
      callbacks.onEquipmentNeeds,
    );
  }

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

export async function saveMenuItemDoc(
  uid: string,
  item: MenuItem,
  isNew: boolean,
  existingItems: Array<{ code?: string }> = [],
): Promise<string> {
  const path = `menuItems/${item.id}`;
  const sanitizedCompositions = Array.isArray(item.compositions)
    ? item.compositions
        .slice(0, 50)
        .map((c) =>
          stripUndefined({
            ingredientId: c.ingredientId ? clampText(c.ingredientId.trim(), 128) : undefined,
            name: clampText(String(c.name || '').trim(), 120),
            qty: Math.max(0, Number(c.qty) || 0),
            unit: clampText(String(c.unit || '').trim(), 30),
          }),
        )
        .filter((c) => String(c.name || '').length > 0)
    : [];
  const mutableFields = stripUndefined({
    name: clampText(item.name, 120),
    categoryId: clampText(item.categoryId, 128),
    price: Math.max(0, Number(item.price) || 0),
    description: clampText(item.description, 500),
    imageUrl: item.imageUrl ? clampText(item.imageUrl, 450000) : undefined,
    compositions: sanitizedCompositions,
    available: Boolean(item.available),
  });
  try {
    if (isNew) {
      const usedCodes = new Set(
        existingItems.map((m) => (m.code || '').trim().toUpperCase()).filter(Boolean),
      );
      const maxExisting = getMaxSequenceFromCodes(existingItems);
      const wsRef = doc(db, 'workspaces', STORE_WORKSPACE_ID);
      const itemRef = doc(db, 'menuItems', item.id);

      const finalCode = await runTransaction(db, async (tx) => {
        const wsSnap = await tx.get(wsRef);
        const wsLastSeq = wsSnap.exists()
          ? Math.max(0, Math.floor(Number(wsSnap.data()?.lastMenuSeq) || 0))
          : 0;
        let seq = Math.max(wsLastSeq, maxExisting, 0) + 1;
        while (usedCodes.has(formatSequenceCode(SYSTEM_CODE_PREFIXES.menu, seq, 3))) {
          seq += 1;
        }
        const assignedCode = formatSequenceCode(SYSTEM_CODE_PREFIXES.menu, seq, 3);

        if (wsSnap.exists()) {
          tx.update(wsRef, {
            lastMenuSeq: seq,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(
            wsRef,
            stripUndefined({
              ownerId: uid,
              ...buildDefaultWorkspaceSettings(),
              lastMenuSeq: seq,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }

        tx.set(itemRef, {
          id: item.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          code: assignedCode,
          ...mutableFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return assignedCode;
      });
      return finalCode;
    }

    await updateDoc(doc(db, 'menuItems', item.id), {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    return item.code;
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

export async function savePackageDoc(
  uid: string,
  pkg: PackageRecord,
  isNew: boolean,
  existingPackages: Array<{ code?: string }> = [],
): Promise<string> {
  const path = `packages/${pkg.id}`;
  const sanitizedItems = pkg.items
    .slice(0, 50)
    .map((it) => ({
      menuItemId: clampText(it.menuItemId, 128),
      name: clampText(it.name, 120),
      qty: Math.max(1, Number(it.qty) || 1),
    }));
  const mutableFields = stripUndefined({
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
      const usedCodes = new Set(
        existingPackages.map((p) => (p.code || '').trim().toUpperCase()).filter(Boolean),
      );
      const maxExisting = getMaxSequenceFromCodes(existingPackages);
      const wsRef = doc(db, 'workspaces', STORE_WORKSPACE_ID);
      const pkgRef = doc(db, 'packages', pkg.id);

      const finalCode = await runTransaction(db, async (tx) => {
        const wsSnap = await tx.get(wsRef);
        const wsLastSeq = wsSnap.exists()
          ? Math.max(0, Math.floor(Number(wsSnap.data()?.lastPackageSeq) || 0))
          : 0;
        let seq = Math.max(wsLastSeq, maxExisting, 0) + 1;
        while (usedCodes.has(formatSequenceCode(SYSTEM_CODE_PREFIXES.package, seq, 3))) {
          seq += 1;
        }
        const assignedCode = formatSequenceCode(SYSTEM_CODE_PREFIXES.package, seq, 3);

        if (wsSnap.exists()) {
          tx.update(wsRef, {
            lastPackageSeq: seq,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(
            wsRef,
            stripUndefined({
              ownerId: uid,
              ...buildDefaultWorkspaceSettings(),
              lastPackageSeq: seq,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }

        tx.set(pkgRef, {
          id: pkg.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          code: assignedCode,
          ...mutableFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return assignedCode;
      });
      return finalCode;
    }

    await updateDoc(doc(db, 'packages', pkg.id), {
      ...mutableFields,
      updatedAt: serverTimestamp(),
    });
    return pkg.code;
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
  const startDate = event.date || getTodayIso();
  const rawEndDate = (event.endDate || '').trim();
  const endDate = rawEndDate && rawEndDate >= startDate ? rawEndDate : startDate;
  const base = {
    name: clampText(event.name, 140),
    date: startDate,
    endDate,
    location: clampText(event.location, 200),
    organizer: clampText(event.organizer, 120),
    targetOrders: Math.max(0, Math.min(1000000, Number(event.targetOrders) || 0)),
    status: computeEventStatus(startDate, endDate),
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

export async function saveIngredientDoc(uid: string, item: IngredientRecord, isNew: boolean) {
  const path = `ingredients/${item.id}`;
  const base = {
    name: clampText(item.name.trim(), 120),
    category: clampText(item.category.trim() || 'Lainnya', 60),
    stock: Math.max(0, Number(item.stock) || 0),
    minStock: Math.max(0, Number(item.minStock) || 0),
    unit: clampText(item.unit.trim() || 'pcs', 30),
    unitPrice:
      typeof item.unitPrice === 'number' && item.unitPrice > 0
        ? Math.max(0, Math.round(item.unitPrice))
        : isNew
        ? undefined
        : deleteField(),
    supplier: item.supplier?.trim()
      ? clampText(item.supplier.trim(), 120)
      : isNew
      ? undefined
      : deleteField(),
    note: item.note?.trim()
      ? clampText(item.note.trim(), 400)
      : isNew
      ? undefined
      : deleteField(),
    updatedDate: clampText(item.updatedDate || getTodayIso(), 10),
  };
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'ingredients', item.id),
        stripUndefined({
          id: item.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'ingredients', item.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteIngredientDoc(ingredientId: string) {
  const path = `ingredients/${ingredientId}`;
  try {
    await deleteDoc(doc(db, 'ingredients', ingredientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCalendarEventDoc(
  uid: string,
  entry: CalendarEventRecord,
  isNew: boolean,
) {
  const path = `calendarEvents/${entry.id}`;
  const base = {
    title: clampText(entry.title.trim(), 140),
    date: clampText(entry.date || getTodayIso(), 10),
    time: entry.time?.trim()
      ? clampText(entry.time.trim(), 5)
      : isNew
      ? undefined
      : deleteField(),
    category: entry.category,
    note: entry.note?.trim()
      ? clampText(entry.note.trim(), 400)
      : isNew
      ? undefined
      : deleteField(),
    done: Boolean(entry.done),
  };
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'calendarEvents', entry.id),
        stripUndefined({
          id: entry.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'calendarEvents', entry.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEventDoc(entryId: string) {
  const path = `calendarEvents/${entryId}`;
  try {
    await deleteDoc(doc(db, 'calendarEvents', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveEquipmentNeedDoc(
  uid: string,
  item: EquipmentNeed,
  isNew: boolean,
) {
  const path = `equipmentNeeds/${item.id}`;
  const base = {
    name: clampText(item.name.trim(), 140),
    category: clampText(item.category.trim() || 'Lainnya', 60),
    qty: Math.max(1, Math.round(Number(item.qty) || 1)),
    unit: clampText(item.unit.trim() || 'unit', 30),
    estimatedPrice:
      typeof item.estimatedPrice === 'number' && item.estimatedPrice > 0
        ? Math.max(0, Math.round(item.estimatedPrice))
        : isNew
        ? undefined
        : deleteField(),
    priority: item.priority,
    status: item.status,
    neededDate: item.neededDate?.trim()
      ? clampText(item.neededDate.trim(), 10)
      : isNew
      ? undefined
      : deleteField(),
    note: item.note?.trim()
      ? clampText(item.note.trim(), 400)
      : isNew
      ? undefined
      : deleteField(),
  };
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'equipmentNeeds', item.id),
        stripUndefined({
          id: item.id,
          ownerId: uid,
          workspaceId: STORE_WORKSPACE_ID,
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'equipmentNeeds', item.id), {
        ...base,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteEquipmentNeedDoc(equipmentId: string) {
  const path = `equipmentNeeds/${equipmentId}`;
  try {
    await deleteDoc(doc(db, 'equipmentNeeds', equipmentId));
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
      packageItems:
        Array.isArray(item.packageItems) && item.packageItems.length > 0
          ? item.packageItems.slice(0, 50).map((sub) => ({
              menuItemId: clampText(sub.menuItemId, 128),
              name: clampText(sub.name, 120),
              qty: Math.max(1, Number(sub.qty) || 1),
            }))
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
    inputDate: order.inputDate ? clampText(order.inputDate, 10) : undefined,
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
    settlementAmount:
      typeof order.settlementAmount === 'number'
        ? Math.max(0, order.settlementAmount)
        : undefined,
    settlementNote: order.settlementNote ? clampText(order.settlementNote, 500) : undefined,
    settlementDate: order.settlementDate ? clampText(order.settlementDate, 10) : undefined,
    amountPaid: typeof order.amountPaid === 'number' ? Math.max(0, order.amountPaid) : undefined,
    change: typeof order.change === 'number' ? Math.max(0, order.change) : undefined,
    status: order.status,
    cashierName: clampText(order.cashierName, 120),
    note: order.note ? clampText(order.note, 500) : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createOrderDoc(
  uid: string,
  order: Order,
  existingOrders: Array<{ code?: string }> = [],
  invoicePrefix: string = SYSTEM_CODE_PREFIXES.invoice,
): Promise<Order> {
  const path = `orders/${order.id}`;
  try {
    const fallbackPrefix = order.eventId
      ? SYSTEM_CODE_PREFIXES.eventOrder
      : order.source === 'input_pesanan'
      ? SYSTEM_CODE_PREFIXES.inputOrder
      : SYSTEM_CODE_PREFIXES.posOrder;
    const prefix = extractOrderPrefix(order.code, fallbackPrefix);
    const usedCodes = new Set(
      existingOrders.map((o) => (o.code || '').trim().toUpperCase()).filter(Boolean),
    );
    const usedSuffixNumbers = new Set(
      existingOrders.map((o) => extractNumericSuffix(o.code)).filter((n) => n > 0),
    );
    const maxExisting = getMaxSequenceFromCodes(existingOrders);

    const wsRef = doc(db, 'workspaces', STORE_WORKSPACE_ID);
    const orderRef = doc(db, 'orders', order.id);

    const finalizedOrder = await runTransaction(db, async (tx) => {
      const wsSnap = await tx.get(wsRef);
      const wsLastSeq = wsSnap.exists()
        ? Math.max(0, Math.floor(Number(wsSnap.data()?.lastOrderSeq) || 0))
        : 0;
      let seq = Math.max(wsLastSeq, maxExisting, 0) + 1;
      while (
        usedCodes.has(formatSequenceCode(prefix, seq, 4)) ||
        usedSuffixNumbers.has(seq)
      ) {
        seq += 1;
      }
      const assignedCode = formatSequenceCode(prefix, seq, 4);
      const nextOrder: Order = {
        ...order,
        code: assignedCode,
        slug: buildOrderSlug({ ...order, code: assignedCode }, invoicePrefix),
      };

      if (wsSnap.exists()) {
        tx.update(wsRef, {
          lastOrderSeq: seq,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(
          wsRef,
          stripUndefined({
            ownerId: uid,
            ...buildDefaultWorkspaceSettings(),
            lastOrderSeq: seq,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }

      tx.set(orderRef, buildOrderPayload(uid, nextOrder));
      return nextOrder;
    });

    return finalizedOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface OrderPaymentStatusUpdate {
  status: OrderStatus;
  paymentType?: PaymentType;
  settlementAmount?: number;
  settlementNote?: string;
  settlementDate?: string;
}

export async function updateOrderStatusDoc(
  orderId: string,
  update: OrderStatus | OrderPaymentStatusUpdate,
) {
  const path = `orders/${orderId}`;
  const normalized: OrderPaymentStatusUpdate =
    typeof update === 'string' ? { status: update } : update;
  const payload: Record<string, unknown> = {
    status: normalized.status,
    updatedAt: serverTimestamp(),
  };

  if (normalized.paymentType !== undefined) {
    payload.paymentType = normalized.paymentType;
  }

  if (normalized.paymentType === 'sebagian') {
    payload.settlementAmount = deleteField();
    payload.settlementNote = deleteField();
    payload.settlementDate = deleteField();
  } else {
    if (typeof normalized.settlementAmount === 'number') {
      payload.settlementAmount = Math.max(0, normalized.settlementAmount);
    }
    if (normalized.settlementNote !== undefined) {
      payload.settlementNote = normalized.settlementNote.trim()
        ? clampText(normalized.settlementNote.trim(), 500)
        : deleteField();
    }
    if (normalized.settlementDate) {
      payload.settlementDate = clampText(normalized.settlementDate, 10);
    }
  }

  try {
    await updateDoc(doc(db, 'orders', orderId), payload);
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
    'ingredients',
    'calendarEvents',
    'equipmentNeeds',
    'staffUsers',
    'roles',
    'staffMembers',
  ];
  try {
    await saveWorkspaceSettings(buildDefaultWorkspaceSettings());
    await updateDoc(doc(db, 'workspaces', STORE_WORKSPACE_ID), {
      lastOrderSeq: 0,
      lastMenuSeq: 0,
      lastPackageSeq: 0,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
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

export type DeleteDataKey =
  | 'rekap-harian'
  | 'rekap-event'
  | 'rekap-pesanan'
  | 'rekap-menu'
  | 'rekap-paket'
  | 'paket'
  | 'menu-makanan'
  | 'pelanggan'
  | 'lain-bahan'
  | 'lain-perlengkapan';

async function deleteRefsInChunks(refs: DocumentReference[]): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK_SIZE).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

export async function deleteSelectedWorkspaceData(
  keys: DeleteDataKey[],
  settings: GlobalSettings,
): Promise<{ totalDeleted: number }> {
  const keySet = new Set<DeleteDataKey>(keys);
  if (keySet.size === 0) return { totalDeleted: 0 };

  const refsToDelete = new Map<string, DocumentReference>();
  const deletedOrderIds = new Set<string>();
  const wsResetPatch: Record<string, unknown> = {};

  try {
    const needsOrders =
      keySet.has('rekap-harian') ||
      keySet.has('rekap-event') ||
      keySet.has('rekap-pesanan') ||
      keySet.has('rekap-menu') ||
      keySet.has('rekap-paket');

    if (needsOrders) {
      const ordersSnap = await getDocs(
        query(collection(db, 'orders'), where('workspaceId', '==', STORE_WORKSPACE_ID), limit(1000)),
      );
      let matchedOrders = 0;

      ordersSnap.docs.forEach((d) => {
        const order = mapOrderDoc(d.data());
        const items = Array.isArray(order.items) ? order.items : [];
        const hasMenuItems = items.some((it) => it.itemType !== 'paket' && !it.packageId);
        const hasPackageItems = items.some((it) => it.itemType === 'paket' || Boolean(it.packageId));

        const shouldDelete =
          keySet.has('rekap-harian') ||
          (keySet.has('rekap-event') && Boolean(order.eventId)) ||
          (keySet.has('rekap-pesanan') && !isPosTransaction(order, settings)) ||
          (keySet.has('rekap-menu') && hasMenuItems) ||
          (keySet.has('rekap-paket') && hasPackageItems);

        if (shouldDelete) {
          refsToDelete.set(`orders/${d.id}`, d.ref);
          deletedOrderIds.add(d.id);
          matchedOrders += 1;
        }
      });

      if (ordersSnap.size > 0 && matchedOrders === ordersSnap.size) {
        wsResetPatch.lastOrderSeq = 0;
      }
    }

    const directCollections: Array<{ key: DeleteDataKey; colName: string; seqField?: string }> = [
      { key: 'rekap-event', colName: 'events' },
      { key: 'paket', colName: 'packages', seqField: 'lastPackageSeq' },
      { key: 'menu-makanan', colName: 'menuItems', seqField: 'lastMenuSeq' },
      { key: 'pelanggan', colName: 'customers' },
      { key: 'lain-bahan', colName: 'ingredients' },
      { key: 'lain-perlengkapan', colName: 'equipmentNeeds' },
    ];

    for (const target of directCollections) {
      if (!keySet.has(target.key)) continue;
      const snap = await getDocs(
        query(collection(db, target.colName), where('workspaceId', '==', STORE_WORKSPACE_ID), limit(1000)),
      );
      snap.docs.forEach((d) => {
        refsToDelete.set(`${target.colName}/${d.id}`, d.ref);
      });
      if (target.seqField) {
        wsResetPatch[target.seqField] = 0;
      }
    }

    const allRefs = Array.from(refsToDelete.values());
    if (allRefs.length > 0) {
      await deleteRefsInChunks(allRefs);
    }

    // Bebaskan meja yang masih tertaut ke pesanan yang sudah dihapus
    if (deletedOrderIds.size > 0) {
      const tablesSnap = await getDocs(
        query(collection(db, 'tables'), where('workspaceId', '==', STORE_WORKSPACE_ID), limit(500)),
      );
      const releaseBatch = writeBatch(db);
      let releaseCount = 0;
      tablesSnap.docs.forEach((d) => {
        const data = d.data();
        const activeId = typeof data.activeOrderId === 'string' ? data.activeOrderId : '';
        if (activeId && deletedOrderIds.has(activeId) && data.status !== 'reservasi') {
          releaseBatch.update(d.ref, {
            status: 'tersedia',
            reservedBy: deleteField(),
            reservedNote: deleteField(),
            activeOrderId: deleteField(),
            updatedAt: serverTimestamp(),
          });
          releaseCount += 1;
        }
      });
      if (releaseCount > 0) {
        await releaseBatch.commit();
      }
    }

    if (Object.keys(wsResetPatch).length > 0) {
      await updateDoc(doc(db, 'workspaces', STORE_WORKSPACE_ID), {
        ...wsResetPatch,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }

    return { totalDeleted: allRefs.length };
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
      const importedMenus: MenuItem[] = [];
      for (const item of payload.menuItems) {
        const assignedCode = await saveMenuItemDoc(uid, item, true, importedMenus);
        importedMenus.push({ ...item, code: assignedCode });
      }
    }
    if (payload.packages) {
      const importedPackages: PackageRecord[] = [];
      for (const pkg of payload.packages) {
        const assignedCode = await savePackageDoc(uid, pkg, true, importedPackages);
        importedPackages.push({ ...pkg, code: assignedCode });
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
      const importedOrders: Order[] = [];
      const invPrefix = SYSTEM_CODE_PREFIXES.invoice;
      for (const ord of payload.orders) {
        const savedOrder = await createOrderDoc(uid, ord, importedOrders, invPrefix);
        importedOrders.push(savedOrder);
      }
    }
    if (payload.ingredients) {
      for (const ing of payload.ingredients) {
        await saveIngredientDoc(uid, ing, true);
      }
    }
    if (payload.calendarEvents) {
      for (const cal of payload.calendarEvents) {
        await saveCalendarEventDoc(uid, cal, true);
      }
    }
    if (payload.equipmentNeeds) {
      for (const eq of payload.equipmentNeeds) {
        await saveEquipmentNeedDoc(uid, eq, true);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspaces');
  }
}

function formatTimestampToIsoDate(ts: unknown): string | undefined {
  if (!ts || typeof ts !== 'object') return undefined;
  const maybeTs = ts as { toDate?: () => Date };
  if (typeof maybeTs.toDate !== 'function') return undefined;
  const dt = maybeTs.toDate();
  if (Number.isNaN(dt.getTime())) return undefined;
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function mapOrderDoc(d: DocumentData): Order {
  return {
    id: String(d.id),
    code: String(d.code || ''),
    slug: typeof d.slug === 'string' && d.slug ? d.slug : undefined,
    source: d.source === 'pos' || d.source === 'input_pesanan' ? d.source : undefined,
    inputDate:
      typeof d.inputDate === 'string' && d.inputDate
        ? d.inputDate
        : formatTimestampToIsoDate(d.createdAt),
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
    settlementAmount: typeof d.settlementAmount === 'number' ? d.settlementAmount : undefined,
    settlementNote: typeof d.settlementNote === 'string' && d.settlementNote ? d.settlementNote : undefined,
    settlementDate: typeof d.settlementDate === 'string' && d.settlementDate ? d.settlementDate : undefined,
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

