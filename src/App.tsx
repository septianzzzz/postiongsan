/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CalendarEventRecord,
  Category,
  Customer,
  EquipmentNeed,
  EventRecord,
  EventStatus,
  GlobalSettings,
  IngredientRecord,
  MenuItem,
  Order,
  OrderStatus,
  PackageRecord,
  PaymentType,
  PermissionAction,
  RoleDefinition,
  RouteKey,
  TableRecord,
  TableStatus,
  ToastMessage,
  UserAccount,
} from './types';
import {
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CATEGORIES,
  INITIAL_CUSTOMERS,
  INITIAL_EQUIPMENT_NEEDS,
  INITIAL_EVENTS,
  INITIAL_INGREDIENTS,
  INITIAL_MENU_ITEMS,
  INITIAL_ORDERS,
  INITIAL_PACKAGES,
  INITIAL_ROLES,
  INITIAL_SETTINGS,
  INITIAL_TABLES,
  INITIAL_USERS,
  MODULE_LIST,
} from './data/mockData';
import { auth, firebaseAppletConfig, googleProvider } from './firebase';
import {
  applyPermissionToggle,
  clearAllWorkspaceData,
  createOrderDoc,
  deleteCalendarEventDoc,
  deleteCategoryDoc,
  deleteCustomerDoc,
  deleteEquipmentNeedDoc,
  deleteEventDoc,
  deleteIngredientDoc,
  deleteMenuItemDoc,
  deletePackageDoc,
  deleteRoleDoc,
  deleteSelectedWorkspaceData,
  deleteStaffMemberDoc,
  deleteStaffUserDoc,
  deleteTableDoc,
  ensureAdminAndWorkspace,
  importWorkspaceSnapshot,
  type DeleteDataKey,
  saveCalendarEventDoc,
  saveCategoryDoc,
  saveCustomerDoc,
  saveEquipmentNeedDoc,
  saveEventDoc,
  saveIngredientDoc,
  saveMenuItemDoc,
  savePackageDoc,
  saveRoleDoc,
  saveStaffMemberDoc,
  saveStaffUserDoc,
  saveTableDoc,
  saveTablesBatchDoc,
  saveWorkspaceSettings,
  subscribeWorkspaceData,
  touchStaffUserLastActive,
  updateCategoryOrdersBatch,
  updateEventStatusDoc,
  updateOrderStatusDoc,
  updateStaffMemberDoc,
  updateTableStatusDoc,
  getOrderBySlugOrId,
} from './lib/firestoreRepo';
import { formatShortDate, getTodayIso } from './utils/format';
import { isOrderBlockingNow, normalizeTableNumber } from './utils/tableStatus';
import { applyAutoEventStatus, computeEventStatus } from './utils/eventStatus';
import {
  buildOrderSlug,
  doesOrderMatchSlug,
  extractInvoiceSlugFromLocation,
} from './utils/invoiceSlug';
import { extractRouteFromLocation, syncAppUrl } from './utils/appRoutes';
import { syncBrowserTabBranding } from './utils/browserBranding';
import {
  INITIAL_CODE_COUNTERS,
  SYSTEM_CODE_PREFIXES,
  generateUniqueMenuCode,
  generateUniquePackageCode,
  type CodeCounters,
} from './utils/codeGenerator';
import { Sidebar } from './components/Sidebar';
import { ROUTE_META, TopHeader } from './components/TopHeader';
import { ReceiptModal } from './components/ReceiptModal';
import { InvoiceModal } from './components/InvoiceModal';
import { PublicInvoicePage } from './components/PublicInvoicePage';
import { Toast } from './components/Toast';
import { LoginPage } from './components/LoginPage';
import { useDialog } from './components/ConfirmDialog';
import { DashboardPage } from './pages/DashboardPage';
import { PointOfSalePage } from './pages/PointOfSalePage';
import { InputPesananPage } from './pages/InputPesananPage';
import { RekapHarianPage } from './pages/RekapHarianPage';
import { RekapEventPage } from './pages/RekapEventPage';
import { RekapPesananPage } from './pages/RekapPesananPage';
import { RekapMenuPage } from './pages/RekapMenuPage';
import { RekapPaketPage } from './pages/RekapPaketPage';
import { MenuMakananPage } from './pages/MenuMakananPage';
import { PaketPage } from './pages/PaketPage';
import { PelangganPage } from './pages/PelangganPage';
import { BahanPage } from './pages/BahanPage';
import { KalenderPage } from './pages/KalenderPage';
import { PerlengkapanPage } from './pages/PerlengkapanPage';
import { PengaturanGlobalPage } from './pages/PengaturanGlobalPage';
import { PengaturanPosPage } from './pages/PengaturanPosPage';
import { PengaturanMejaPage } from './pages/PengaturanMejaPage';
import { PengaturanPesananPage } from './pages/PengaturanPesananPage';
import { PengaturanEventPage } from './pages/PengaturanEventPage';
import { PengaturanInvoicePage } from './pages/PengaturanInvoicePage';
import { PengaturanMenuPage } from './pages/PengaturanMenuPage';
import { PengaturanBahanPage } from './pages/PengaturanBahanPage';
import { PengaturanPerlengkapanPage } from './pages/PengaturanPerlengkapanPage';
import { PengaturanUserPage } from './pages/PengaturanUserPage';
import { PengaturanRolePage } from './pages/PengaturanRolePage';
import {
  PengaturanDatabasePage,
  type AppDataSnapshot,
} from './pages/PengaturanDatabasePage';

const DEFAULT_CONNECTED_SETTINGS: GlobalSettings = {
  ...INITIAL_SETTINGS,
  databaseMode: 'eksternal',
  databaseProvider: 'Cloud Firestore',
  databaseHost: firebaseAppletConfig.projectId,
  databaseName: firebaseAppletConfig.firestoreDatabaseId,
};

const STAFF_SESSION_KEY = 'sajipos_staff_user_id';

function readSessionUserId(): string | null {
  try {
    return window.sessionStorage.getItem(STAFF_SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionUserId(userId: string | null) {
  try {
    if (userId) {
      window.sessionStorage.setItem(STAFF_SESSION_KEY, userId);
    } else {
      window.sessionStorage.removeItem(STAFF_SESSION_KEY);
    }
  } catch {
    // Abaikan error sessionStorage
  }
}

function formatNowShort(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${formatShortDate(getTodayIso())}, ${hh}:${mm}`;
}

export default function App() {
  const { confirm, alert } = useDialog();
  const [authReady, setAuthReady] = useState(true);
  const [cloudWorkspaceReady] = useState(true);
  const [usersSnapshotLoaded, setUsersSnapshotLoaded] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [loggedInUserId, setLoggedInUserId] = useState<string | null>(() => readSessionUserId());
  const [initialSetupMode, setInitialSetupMode] = useState(false);

  const [activeRoute, setActiveRoute] = useState<RouteKey>(
    () => extractRouteFromLocation() ?? 'dashboard',
  );
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Seluruh data disinkronkan langsung dengan Cloud Firestore
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_CONNECTED_SETTINGS);
  const [codeCounters, setCodeCounters] = useState<CodeCounters>(INITIAL_CODE_COUNTERS);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(INITIAL_MENU_ITEMS);
  const [packages, setPackages] = useState<PackageRecord[]>(INITIAL_PACKAGES);
  const [tables, setTables] = useState<TableRecord[]>(INITIAL_TABLES);
  const [events, setEvents] = useState<EventRecord[]>(INITIAL_EVENTS);
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIso());
  const syncedEventStatusKeysRef = useRef<Set<string>>(new Set());
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [roles, setRoles] = useState<RoleDefinition[]>(INITIAL_ROLES);
  const [users, setUsers] = useState<UserAccount[]>(INITIAL_USERS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [ingredients, setIngredients] = useState<IngredientRecord[]>(INITIAL_INGREDIENTS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventRecord[]>(INITIAL_CALENDAR_EVENTS);
  const [equipmentNeeds, setEquipmentNeeds] = useState<EquipmentNeed[]>(INITIAL_EQUIPMENT_NEEDS);

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [publicInvoiceOrderId, setPublicInvoiceOrderId] = useState<string | null>(() =>
    extractInvoiceSlugFromLocation(),
  );
  const [fetchedPublicOrder, setFetchedPublicOrder] = useState<Order | null>(null);
  const [fetchingPublicOrder, setFetchingPublicOrder] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const navigateRoute = useCallback((route: RouteKey, replace = false) => {
    setActiveRoute(route);
    syncAppUrl(`/${route}`, replace);
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      const nextSlug = extractInvoiceSlugFromLocation();
      setPublicInvoiceOrderId(nextSlug);
      if (!nextSlug) {
        setFetchedPublicOrder(null);
        const nextRoute = extractRouteFromLocation();
        if (nextRoute) {
          setActiveRoute(nextRoute);
        }
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (!publicInvoiceOrderId) {
      setFetchedPublicOrder(null);
      return;
    }
    const found = orders.find((o) =>
      doesOrderMatchSlug(o, publicInvoiceOrderId, settings.invoicePrefix),
    );
    if (found) {
      setFetchedPublicOrder(found);
      return;
    }
    setFetchingPublicOrder(true);
    getOrderBySlugOrId(publicInvoiceOrderId, settings.invoicePrefix)
      .then((ord) => {
        if (ord) setFetchedPublicOrder(ord);
      })
      .finally(() => setFetchingPublicOrder(false));
  }, [publicInvoiceOrderId, orders, settings.invoicePrefix]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: String(Date.now()), text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Deteksi pergantian hari lokal agar status event otomatis berubah saat memasuki/melewati tanggal event
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getTodayIso();
      setTodayIso((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const effectiveEvents = useMemo(
    () => events.map((evt) => applyAutoEventStatus(evt, todayIso)),
    [events, todayIso],
  );

  // Sinkronkan status event yang belum sesuai tanggal ke Cloud Firestore sekali saja per perubahan
  useEffect(() => {
    for (const evt of events) {
      const nextStatus = computeEventStatus(evt.date, evt.endDate, todayIso);
      if (evt.status === nextStatus) continue;
      const syncKey = `${evt.id}:${evt.date}:${evt.endDate || ''}:${nextStatus}`;
      if (syncedEventStatusKeysRef.current.has(syncKey)) continue;
      syncedEventStatusKeysRef.current.add(syncKey);
      updateEventStatusDoc(evt.id, nextStatus).catch((err) => {
        console.error('Gagal menyinkronkan status event otomatis:', err);
      });
    }
  }, [events, todayIso]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeData: (() => void) | undefined;

    (async () => {
      try {
        unsubscribeData = subscribeWorkspaceData({
          onSettings: setSettings,
          onCodeCounters: setCodeCounters,
          onCategories: setCategories,
          onMenuItems: setMenuItems,
          onPackages: setPackages,
          onTables: setTables,
          onCustomers: setCustomers,
          onEvents: setEvents,
          onOrders: setOrders,
          onRoles: setRoles,
          onUsers: (list) => {
            setUsers(list);
            setUsersSnapshotLoaded(true);
          },
          onIngredients: setIngredients,
          onCalendarEvents: setCalendarEvents,
          onEquipmentNeeds: setEquipmentNeeds,
        });
      } catch (err) {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeData) unsubscribeData();
    };
  }, []);

  const uid = 'sajipos-main';
  const isCloudConnected = true;

  const loggedInUser = useMemo(
    () => (loggedInUserId ? users.find((u) => u.id === loggedInUserId && u.active) || null : null),
    [loggedInUserId, users],
  );

  // Jika akun user yang sedang login dihapus atau dinonaktifkan, keluarkan sesi otomatis
  useEffect(() => {
    if (!usersSnapshotLoaded || !loggedInUserId) return;
    const stillValid = users.some((u) => u.id === loggedInUserId && u.active);
    if (!stillValid) {
      setLoggedInUserId(null);
      writeSessionUserId(null);
    }
  }, [usersSnapshotLoaded, loggedInUserId, users]);

  const loggedInRole = useMemo(
    () => (loggedInUser ? roles.find((r) => r.id === loggedInUser.roleId) || null : null),
    [loggedInUser, roles],
  );

  const allowedRoutes = useMemo<Set<RouteKey> | null>(() => {
    if (!loggedInUser || !loggedInRole) return null;
    const allowed = new Set<RouteKey>();
    for (const mod of MODULE_LIST) {
      if (loggedInRole.permissions[mod.key]?.view) {
        allowed.add(mod.key);
      }
    }
    // Bagi role lama yang belum menyimpan izin eksplisit untuk rekap-menu / rekap-paket / paket,
    // izinkan tampil mengikuti izin modul sejenis agar menu baru langsung terlihat.
    if (
      loggedInRole.permissions['rekap-menu'] === undefined &&
      (allowed.has('rekap-harian') || allowed.has('rekap-event') || allowed.has('rekap-pesanan'))
    ) {
      allowed.add('rekap-menu');
    }
    if (
      loggedInRole.permissions['rekap-paket'] === undefined &&
      (allowed.has('rekap-harian') ||
        allowed.has('rekap-event') ||
        allowed.has('rekap-pesanan') ||
        allowed.has('rekap-menu'))
    ) {
      allowed.add('rekap-paket');
    }
    if (loggedInRole.permissions.paket === undefined && allowed.has('menu-makanan')) {
      allowed.add('paket');
    }
    if (
      loggedInRole.permissions['pengaturan-meja'] === undefined &&
      allowed.has('pengaturan-pos')
    ) {
      allowed.add('pengaturan-meja');
    }
    if (
      loggedInRole.permissions['lain-bahan'] === undefined &&
      (allowed.has('menu-makanan') || allowed.has('pengaturan-global'))
    ) {
      allowed.add('lain-bahan');
    }
    if (
      loggedInRole.permissions['lain-kalender'] === undefined &&
      (allowed.has('rekap-event') || allowed.has('menu-makanan') || allowed.has('pengaturan-global'))
    ) {
      allowed.add('lain-kalender');
    }
    if (
      loggedInRole.permissions['lain-perlengkapan'] === undefined &&
      (allowed.has('menu-makanan') || allowed.has('pengaturan-global'))
    ) {
      allowed.add('lain-perlengkapan');
    }
    if (
      loggedInRole.permissions['pengaturan-bahan'] === undefined &&
      (allowed.has('pengaturan-menu') || allowed.has('pengaturan-global'))
    ) {
      allowed.add('pengaturan-bahan');
    }
    if (
      loggedInRole.permissions['pengaturan-perlengkapan'] === undefined &&
      (allowed.has('pengaturan-menu') || allowed.has('pengaturan-global'))
    ) {
      allowed.add('pengaturan-perlengkapan');
    }
    return allowed.size > 0 ? allowed : null;
  }, [loggedInUser, loggedInRole]);

  const needsLogin = !loggedInUser && !(initialSetupMode && users.length === 0);

  useEffect(() => {
    if (allowedRoutes && !allowedRoutes.has(activeRoute)) {
      const first = MODULE_LIST.find((m) => allowedRoutes.has(m.key))?.key;
      if (first) navigateRoute(first, true);
    }
  }, [allowedRoutes, activeRoute, navigateRoute]);

  useEffect(() => {
    if (publicInvoiceOrderId) return;
    if (needsLogin) {
      syncAppUrl('/login', true);
    } else {
      syncAppUrl(`/${activeRoute}`, true);
    }
  }, [publicInvoiceOrderId, needsLogin, activeRoute]);

  useEffect(() => {
    const pageTitle = publicInvoiceOrderId
      ? 'Invoice'
      : needsLogin
      ? 'Masuk'
      : ROUTE_META[activeRoute]?.title;
    syncBrowserTabBranding({
      businessName: settings.businessName,
      logoUrl: settings.logoUrl,
      pageTitle,
    });
  }, [settings.businessName, settings.logoUrl, publicInvoiceOrderId, needsLogin, activeRoute]);

  if (fatalError) {
    throw fatalError;
  }

  const runFirestoreAction = (
    task: Promise<unknown>,
    successMessage?: string,
    tone: ToastMessage['tone'] = 'success',
  ) => {
    task
      .then(() => {
        if (successMessage) showToast(successMessage, tone);
      })
      .catch((err) => {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        if (
          errorObj.message.includes('Missing or insufficient permissions') ||
          errorObj.message.includes('"operationType"')
        ) {
          setFatalError(errorObj);
        } else if (errorObj.message.includes('Quota exceeded')) {
          void alert({
            title: 'Kuota Database Tercapai',
            message: 'Kuota harian Firestore tercapai. Silakan coba lagi besok.',
            tone: 'warning',
          });
        } else {
          void alert({
            title: 'Gagal Menyimpan Perubahan',
            message: 'Terjadi kendala saat menyimpan perubahan ke database. Silakan coba lagi.',
            tone: 'warning',
          });
        }
      });
  };

  const requireDatabaseConnection = (): boolean => {
    if (isCloudConnected) return true;
    void alert({
      title: 'Database Belum Terhubung',
      message: 'Hubungkan akun Google terlebih dahulu agar data dapat disimpan ke database.',
      tone: 'warning',
    });
    return false;
  };

  const handleStaffLoginSuccess = (user: UserAccount) => {
    setInitialSetupMode(false);
    setLoggedInUserId(user.id);
    writeSessionUserId(user.id);
    navigateRoute(activeRoute);
    void touchStaffUserLastActive(user.id, formatNowShort()).catch(() => undefined);
    showToast(`Selamat datang, ${user.name}.`);
  };

  const handleStaffLogout = async () => {
    const confirmed = await confirm({
      title: 'Keluar dari Aplikasi?',
      message: 'Anda akan keluar dari sesi akun staf dan kembali ke halaman login.',
      confirmLabel: 'Ya, Keluar',
      tone: 'primary',
    });
    if (!confirmed) return;

    setInitialSetupMode(false);
    setLoggedInUserId(null);
    writeSessionUserId(null);
    setActiveRoute('dashboard');
    syncAppUrl('/login');
    showToast('Anda telah keluar dari sesi aplikasi.', 'info');
  };

  const handleEnterInitialSetup = () => {
    setInitialSetupMode(true);
    navigateRoute('pengaturan-user');
  };



  if (publicInvoiceOrderId) {
    const activeOrder =
      fetchedPublicOrder ||
      orders.find((o) => doesOrderMatchSlug(o, publicInvoiceOrderId, settings.invoicePrefix));
    return (
      <>
        <PublicInvoicePage
          order={activeOrder}
          orderId={publicInvoiceOrderId}
          loading={fetchingPublicOrder && !activeOrder}
          settings={settings}
          events={effectiveEvents}
          packages={packages}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Tampilkan Login Page jika belum login sebagai user dari submenu User (kecuali sedang setup awal saat user masih kosong)
  if (needsLogin) {
    return (
      <>
        <LoginPage
          businessName={settings.businessName}
          businessLogoUrl={settings.logoUrl}
          users={users}
          onLoginSuccess={handleStaffLoginSuccess}
          onEnterInitialSetup={handleEnterInitialSetup}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const activeUserName = loggedInUser?.name || 'Setup Awal';
  const activeUserRole = loggedInUser ? loggedInRole?.name || 'Tanpa Role' : 'Setup Awal User';

  // Orders handlers
  const handleCreateOrder = (order: Order) => {
    if (!requireDatabaseConnection()) return;
    const orderWithSlug: Order = {
      ...order,
      slug: order.slug || buildOrderSlug(order, SYSTEM_CODE_PREFIXES.invoice),
    };
    const shouldLockTableNow =
      orderWithSlug.source === 'pos' || isOrderBlockingNow(orderWithSlug);
    const normTable =
      orderWithSlug.orderType === 'dine_in' && shouldLockTableNow
        ? normalizeTableNumber(orderWithSlug.tableNumber)
        : '';
    const matchedTable =
      normTable !== ''
        ? tables.find((t) => t.active && normalizeTableNumber(t.number) === normTable)
        : undefined;

    const orderTask = createOrderDoc(
      uid,
      orderWithSlug,
      orders,
      SYSTEM_CODE_PREFIXES.invoice,
    ).then(async (savedOrder) => {
      setReceiptOrder((prev) => (prev && prev.id === savedOrder.id ? savedOrder : prev));
      if (matchedTable) {
        const notePrefix = savedOrder.source === 'pos' ? 'Order POS' : 'Pesanan';
        await updateTableStatusDoc(matchedTable.id, 'dipesan', {
          reservedBy: savedOrder.customerName || 'Pelanggan Umum',
          reservedNote: `${notePrefix} ${savedOrder.code}`,
          activeOrderId: savedOrder.id,
        });
      }
      if (matchedTable) {
        showToast(
          `Pesanan ${savedOrder.code} disimpan & ${matchedTable.number} ditandai dipesan.`,
        );
      } else {
        showToast(`Pesanan ${savedOrder.code} disimpan ke database.`);
      }
    });

    runFirestoreAction(orderTask);
  };

  const handleUpdateOrderPaymentStatus = (
    orderId: string,
    payload: {
      paymentType: PaymentType;
      settlementAmount?: number;
      settlementNote?: string;
      settlementDate?: string;
    },
  ) => {
    if (!requireDatabaseConnection()) return;
    const nextStatus: OrderStatus = payload.paymentType === 'lunas' ? 'Selesai' : 'Diproses';
    const shouldRelease = nextStatus === 'Selesai';
    const linkedTables = shouldRelease
      ? tables.filter((t) => t.activeOrderId === orderId && t.status !== 'reservasi')
      : [];

    const task = updateOrderStatusDoc(orderId, {
      status: nextStatus,
      paymentType: payload.paymentType,
      settlementAmount: payload.settlementAmount,
      settlementNote: payload.settlementNote,
      settlementDate: payload.settlementDate,
    }).then(async () => {
      for (const tbl of linkedTables) {
        await updateTableStatusDoc(tbl.id, 'tersedia');
      }
      const applyUpdate = (prev: Order | null): Order | null => {
        if (!prev || prev.id !== orderId) return prev;
        if (payload.paymentType === 'sebagian') {
          const { settlementAmount: _a, settlementNote: _n, settlementDate: _d, ...rest } = prev;
          return { ...rest, status: nextStatus, paymentType: 'sebagian' };
        }
        return {
          ...prev,
          status: nextStatus,
          paymentType: 'lunas',
          settlementAmount: payload.settlementAmount ?? prev.settlementAmount,
          settlementNote: payload.settlementNote?.trim() || undefined,
          settlementDate: payload.settlementDate ?? prev.settlementDate,
        };
      };
      setInvoiceOrder(applyUpdate);
      setReceiptOrder(applyUpdate);
    });

    const statusLabel = payload.paymentType === 'lunas' ? 'Lunas' : 'Sebagian';
    runFirestoreAction(
      task,
      linkedTables.length > 0
        ? `Status pembayaran diperbarui menjadi ${statusLabel} & ${linkedTables.map((t) => t.number).join(', ')} dikosongkan.`
        : `Status pembayaran diperbarui menjadi ${statusLabel}.`,
      'info',
    );
  };

  // Events handlers
  const handleCreateEvent = (event: EventRecord) => {
    if (!requireDatabaseConnection()) return;
    const normalized: EventRecord = {
      ...event,
      endDate: event.endDate && event.endDate >= event.date ? event.endDate : event.date,
      status: computeEventStatus(event.date, event.endDate, todayIso),
    };
    runFirestoreAction(
      saveEventDoc(uid, normalized, true),
      `Event "${normalized.name}" disimpan dengan status ${normalized.status}.`,
    );
  };

  const handleUpdateEventStatus = (eventId: string, status: EventStatus) => {
    if (!requireDatabaseConnection()) return;
    const target = events.find((e) => e.id === eventId);
    const enforced = target
      ? computeEventStatus(target.date, target.endDate, todayIso)
      : status;
    runFirestoreAction(
      updateEventStatusDoc(eventId, enforced),
      `Status event diselaraskan otomatis menjadi ${enforced}.`,
      'info',
    );
  };

  const handleSaveEvent = (event: EventRecord, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    const normalized: EventRecord = {
      ...event,
      endDate: event.endDate && event.endDate >= event.date ? event.endDate : event.date,
      status: computeEventStatus(event.date, event.endDate, todayIso),
    };
    runFirestoreAction(
      saveEventDoc(uid, normalized, isNew),
      isNew
        ? `Event "${normalized.name}" disimpan dengan status ${normalized.status}.`
        : `Event "${normalized.name}" diperbarui (status: ${normalized.status}).`,
    );
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!requireDatabaseConnection()) return;
    const linked = orders.some((o) => o.eventId === eventId);
    if (linked) {
      await alert({
        title: 'Event Tidak Dapat Dihapus',
        message: 'Event ini masih memiliki pesanan terkait dan tidak dapat dihapus.',
        tone: 'warning',
      });
      return;
    }
    const target = events.find((e) => e.id === eventId);
    const confirmed = await confirm({
      title: 'Hapus Event?',
      message: 'Data event yang dihapus tidak dapat dikembalikan lagi.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Event',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteEventDoc(eventId),
      target ? `Event "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Menu items handlers
  const handleSaveMenuItem = (item: MenuItem, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    const existing = !isNew ? menuItems.find((m) => m.id === item.id) : undefined;
    const safeItem: MenuItem = {
      ...item,
      code: isNew
        ? generateUniqueMenuCode(menuItems, codeCounters.lastMenuSeq)
        : existing?.code || item.code,
    };
    runFirestoreAction(
      saveMenuItemDoc(uid, safeItem, isNew, menuItems).then((assignedCode) => {
        showToast(
          isNew
            ? `Menu "${safeItem.name}" (${assignedCode}) disimpan ke database.`
            : `Perubahan menu "${safeItem.name}" disimpan.`,
        );
      }),
    );
  };

  const handleToggleMenuAvailability = (itemId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = menuItems.find((m) => m.id === itemId);
    if (!target) return;
    runFirestoreAction(saveMenuItemDoc(uid, { ...target, available: !target.available }, false));
  };

  const handleDeleteMenuItem = async (itemId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = menuItems.find((m) => m.id === itemId);
    const confirmed = await confirm({
      title: 'Hapus Menu Makanan?',
      message: 'Menu ini akan dihapus permanen dari daftar menu dan kasir POS.',
      detail: target ? `${target.name} (${target.code})` : undefined,
      confirmLabel: 'Ya, Hapus Menu',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteMenuItemDoc(itemId),
      target ? `Menu "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Packages handlers
  const handleSavePackage = (pkg: PackageRecord, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    const existing = !isNew ? packages.find((p) => p.id === pkg.id) : undefined;
    const safePkg: PackageRecord = {
      ...pkg,
      code: isNew
        ? generateUniquePackageCode(packages, codeCounters.lastPackageSeq)
        : existing?.code || pkg.code,
    };
    runFirestoreAction(
      savePackageDoc(uid, safePkg, isNew, packages).then((assignedCode) => {
        showToast(
          isNew
            ? `Paket "${safePkg.name}" (${assignedCode}) disimpan ke database.`
            : `Perubahan paket "${safePkg.name}" disimpan.`,
        );
      }),
    );
  };

  const handleTogglePackageAvailability = (packageId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = packages.find((p) => p.id === packageId);
    if (!target) return;
    runFirestoreAction(savePackageDoc(uid, { ...target, available: !target.available }, false));
  };

  const handleDeletePackage = async (packageId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = packages.find((p) => p.id === packageId);
    const confirmed = await confirm({
      title: 'Hapus Paket?',
      message: 'Paket ini akan dihapus permanen dari daftar paket, kasir POS, dan input pesanan.',
      detail: target ? `${target.name} (${target.code})` : undefined,
      confirmLabel: 'Ya, Hapus Paket',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deletePackageDoc(packageId),
      target ? `Paket "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Tables handlers
  const handleSaveTable = (table: TableRecord, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveTableDoc(uid, table, isNew),
      isNew
        ? `Meja "${table.number}" disimpan ke database.`
        : `Perubahan meja "${table.number}" disimpan.`,
    );
  };

  const handleBulkCreateTables = (newTables: TableRecord[]) => {
    if (!requireDatabaseConnection() || newTables.length === 0) return;
    runFirestoreAction(
      saveTablesBatchDoc(uid, newTables),
      `${newTables.length} nomor meja baru berhasil ditambahkan.`,
    );
  };

  const handleUpdateTableStatus = (
    tableId: string,
    status: TableStatus,
    extra?: { reservedBy?: string; reservedNote?: string; activeOrderId?: string },
  ) => {
    if (!requireDatabaseConnection()) return;
    const target = tables.find((t) => t.id === tableId);
    const labelMap: Record<TableStatus, string> = {
      tersedia: 'dikosongkan (Tersedia)',
      dipesan: 'ditandai Dipesan',
      reservasi: 'ditandai Reservasi',
    };
    runFirestoreAction(
      updateTableStatusDoc(tableId, status, extra),
      target ? `${target.number} ${labelMap[status]}.` : 'Status meja diperbarui.',
      'info',
    );
  };

  const handleToggleTableActive = (tableId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = tables.find((t) => t.id === tableId);
    if (!target) return;
    runFirestoreAction(saveTableDoc(uid, { ...target, active: !target.active }, false));
  };

  const handleDeleteTable = async (tableId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = tables.find((t) => t.id === tableId);
    const confirmed = await confirm({
      title: 'Hapus Nomor Meja?',
      message: 'Nomor meja ini akan dihapus permanen dari daftar meja dan pilihan kasir.',
      detail: target ? target.number : undefined,
      confirmLabel: 'Ya, Hapus Meja',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteTableDoc(tableId),
      target ? `Meja "${target.number}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Category handlers
  const handleSaveCategory = (category: Category, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveCategoryDoc(uid, category, isNew),
      isNew
        ? `Kategori "${category.name}" disimpan ke database.`
        : `Kategori "${category.name}" diperbarui.`,
    );
  };

  const handleToggleCategory = (categoryId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = categories.find((c) => c.id === categoryId);
    if (!target) return;
    runFirestoreAction(saveCategoryDoc(uid, { ...target, active: !target.active }, false));
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!requireDatabaseConnection()) return;
    const inUse = menuItems.some((m) => m.categoryId === categoryId);
    if (inUse) {
      await alert({
        title: 'Kategori Tidak Dapat Dihapus',
        message:
          'Kategori masih digunakan oleh menu makanan. Ubah kategori menu tersebut terlebih dahulu.',
        tone: 'warning',
      });
      return;
    }
    const target = categories.find((c) => c.id === categoryId);
    const confirmed = await confirm({
      title: 'Hapus Kategori Menu?',
      message: 'Kategori yang dihapus tidak akan muncul lagi pada daftar filter menu.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Kategori',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteCategoryDoc(categoryId),
      target ? `Kategori "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  const handleMoveCategory = (categoryId: string, direction: 'up' | 'down') => {
    if (!requireDatabaseConnection()) return;
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const index = sorted.findIndex((c) => c.id === categoryId);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= sorted.length) return;
    const next = [...sorted];
    const temp = next[index];
    next[index] = next[swapIndex];
    next[swapIndex] = temp;
    const reordered = next.map((c, i) => ({ ...c, sortOrder: i + 1 }));
    runFirestoreAction(updateCategoryOrdersBatch(reordered));
  };

  // Settings handlers
  const handleSaveSettings = (next: GlobalSettings, label = 'Pengaturan disimpan ke database.') => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(saveWorkspaceSettings(next), label);
  };

  const handleUpdateSettingsPatch = (patch: Partial<GlobalSettings>) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveWorkspaceSettings({ ...settings, ...patch }),
      'Preferensi tampilan menu diperbarui.',
      'info',
    );
  };

  const handleResetDefault = () => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      clearAllWorkspaceData(),
      'Seluruh data di database telah dikosongkan ke pengaturan awal.',
      'info',
    );
  };

  const handleResetDefaultWithConfirm = async () => {
    if (!requireDatabaseConnection()) return;
    const confirmed = await confirm({
      title: 'Reset Pengaturan & Kosongkan Data?',
      message:
        'Tindakan ini akan menghapus seluruh data pesanan, menu, kategori, pelanggan, event, user, dan role serta mengembalikan pengaturan ke kondisi awal.',
      confirmLabel: 'Ya, Reset Semua',
      tone: 'danger',
    });
    if (!confirmed) return;
    handleResetDefault();
  };

  const handleImportData = (payload: Partial<AppDataSnapshot>) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      importWorkspaceSnapshot(uid, payload),
      'Data backup JSON berhasil diimpor ke database.',
    );
  };

  const handleDeleteSelectedData = async (
    keys: DeleteDataKey[],
    authorizedByName: string,
  ): Promise<{ totalDeleted: number }> => {
    if (!requireDatabaseConnection()) {
      throw new Error('Koneksi database belum aktif.');
    }
    const result = await deleteSelectedWorkspaceData(keys, settings);
    showToast(
      `${result.totalDeleted} rekord data terpilih berhasil dihapus (otorisasi: ${authorizedByName}).`,
      'info',
    );
    return result;
  };

  // Customers handlers
  const handleSaveCustomer = (customer: Customer, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveCustomerDoc(uid, customer, isNew),
      isNew
        ? `Pelanggan "${customer.name}" disimpan ke database.`
        : `Data pelanggan "${customer.name}" diperbarui.`,
    );
  };

  const handleDeleteCustomer = async (customerId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = customers.find((c) => c.id === customerId);
    const confirmed = await confirm({
      title: 'Hapus Data Pelanggan?',
      message: 'Data pelanggan yang dihapus tidak akan muncul pada daftar pelanggan lagi.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Pelanggan',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteCustomerDoc(customerId),
      target ? `Pelanggan "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Bahan handlers
  const handleSaveIngredient = (item: IngredientRecord, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveIngredientDoc(uid, item, isNew),
      isNew ? `Bahan "${item.name}" disimpan ke database.` : `Data bahan "${item.name}" diperbarui.`,
    );
  };

  const handleDeleteIngredient = async (ingredientId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = ingredients.find((i) => i.id === ingredientId);
    const confirmed = await confirm({
      title: 'Hapus Bahan?',
      message: 'Data bahan yang dihapus tidak dapat dikembalikan lagi.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Bahan',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteIngredientDoc(ingredientId),
      target ? `Bahan "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Kalender handlers
  const handleSaveCalendarEvent = (entry: CalendarEventRecord, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveCalendarEventDoc(uid, entry, isNew),
      isNew
        ? `Agenda "${entry.title}" disimpan ke kalender.`
        : `Agenda "${entry.title}" diperbarui.`,
    );
  };

  const handleDeleteCalendarEvent = async (entryId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = calendarEvents.find((c) => c.id === entryId);
    const confirmed = await confirm({
      title: 'Hapus Agenda Kalender?',
      message: 'Agenda ini akan dihapus permanen dari kalender.',
      detail: target ? target.title : undefined,
      confirmLabel: 'Ya, Hapus Agenda',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteCalendarEventDoc(entryId),
      target ? `Agenda "${target.title}" dihapus dari kalender.` : undefined,
      'info',
    );
  };

  // Kebutuhan perlengkapan handlers
  const handleSaveEquipmentNeed = (item: EquipmentNeed, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    runFirestoreAction(
      saveEquipmentNeedDoc(uid, item, isNew),
      isNew
        ? `Perlengkapan "${item.name}" ditambahkan ke daftar kebutuhan.`
        : `Data perlengkapan "${item.name}" diperbarui.`,
    );
  };

  const handleDeleteEquipmentNeed = async (equipmentId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = equipmentNeeds.find((e) => e.id === equipmentId);
    const confirmed = await confirm({
      title: 'Hapus Kebutuhan Perlengkapan?',
      message: 'Item perlengkapan ini akan dihapus dari daftar kebutuhan.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Perlengkapan',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteEquipmentNeedDoc(equipmentId),
      target ? `Perlengkapan "${target.name}" dihapus dari daftar.` : undefined,
      'info',
    );
  };

  // Users handlers
  const handleSaveUser = (user: UserAccount, isNew: boolean) => {
    if (!requireDatabaseConnection()) return;
    const creatingFirstUserInSetup = isNew && initialSetupMode && users.length === 0;
    runFirestoreAction(
      saveStaffUserDoc(uid, user, isNew).then(() => {
        if (creatingFirstUserInSetup && user.active) {
          setInitialSetupMode(false);
          setLoggedInUserId(user.id);
          writeSessionUserId(user.id);
        }
      }),
      isNew
        ? `User "${user.name}" berhasil disimpan ke database.`
        : `Data user "${user.name}" diperbarui.`,
    );
  };

  const handleToggleUser = (userId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    runFirestoreAction(saveStaffUserDoc(uid, { ...target, active: !target.active }, false));
  };

  const handleDeleteUser = async (userId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = users.find((u) => u.id === userId);
    const isSelf = userId === loggedInUserId;
    const confirmed = await confirm({
      title: 'Hapus Akun User?',
      message: isSelf
        ? 'Akun ini sedang digunakan untuk masuk sekarang. Setelah dihapus, sesi Anda akan keluar otomatis.'
        : 'Akun user ini akan dihapus permanen dan tidak bisa digunakan untuk masuk lagi.',
      detail: target ? `${target.name} (${target.username || target.email || '-'})` : undefined,
      confirmLabel: 'Ya, Hapus User',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteStaffUserDoc(userId),
      target ? `User "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Roles handlers
  const handleCreateRole = (
    name: string,
    description: string,
    hideUsersFromList = false,
  ): RoleDefinition => {
    const emptyPerms = Object.fromEntries(
      MODULE_LIST.map((m) => [m.key, { view: m.key === 'pos', create: false, edit: false, delete: false }]),
    ) as RoleDefinition['permissions'];
    const created: RoleDefinition = {
      id: `role-${Date.now()}`,
      name,
      description: description || 'Role kustom untuk kebutuhan operasional.',
      hideUsersFromList: Boolean(hideUsersFromList),
      permissions: emptyPerms,
    };
    if (!requireDatabaseConnection()) return created;
    runFirestoreAction(saveRoleDoc(uid, created, true), `Role "${name}" disimpan ke database.`);
    return created;
  };

  const handleUpdateRoleMeta = (roleId: string, name: string, description: string) => {
    if (!requireDatabaseConnection()) return;
    const target = roles.find((r) => r.id === roleId);
    if (!target) return;
    runFirestoreAction(saveRoleDoc(uid, { ...target, name, description }, false));
  };

  const handleToggleRoleHideUsers = (roleId: string) => {
    if (!requireDatabaseConnection()) return;
    const target = roles.find((r) => r.id === roleId);
    if (!target) return;
    const nextHidden = !target.hideUsersFromList;
    runFirestoreAction(
      saveRoleDoc(uid, { ...target, hideUsersFromList: nextHidden }, false),
      nextHidden
        ? `User dengan role "${target.name}" disembunyikan dari daftar user.`
        : `User dengan role "${target.name}" ditampilkan kembali di daftar user.`,
    );
  };

  const handleTogglePermission = (
    roleId: string,
    moduleKey: RouteKey,
    action: PermissionAction,
  ) => {
    if (!requireDatabaseConnection()) return;
    const target = roles.find((r) => r.id === roleId);
    if (!target) return;
    const updated = applyPermissionToggle(target, moduleKey, action);
    runFirestoreAction(saveRoleDoc(uid, updated, false));
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!requireDatabaseConnection()) return;
    const inUse = users.some((u) => u.roleId === roleId);
    if (inUse) {
      await alert({
        title: 'Role Tidak Dapat Dihapus',
        message: 'Role masih digunakan oleh user. Ubah role user tersebut terlebih dahulu.',
        tone: 'warning',
      });
      return;
    }
    const target = roles.find((r) => r.id === roleId);
    const confirmed = await confirm({
      title: 'Hapus Role User?',
      message: 'Role beserta pengaturan hak aksesnya akan dihapus dari database.',
      detail: target ? target.name : undefined,
      confirmLabel: 'Ya, Hapus Role',
      tone: 'danger',
    });
    if (!confirmed) return;

    runFirestoreAction(
      deleteRoleDoc(roleId),
      target ? `Role "${target.name}" dihapus dari database.` : undefined,
      'info',
    );
  };

  // Contextual single top-bar action
  const headerAction =
    activeRoute === 'pos' && (!allowedRoutes || allowedRoutes.has('input-pesanan'))
      ? { label: 'Input Pesanan', onClick: () => navigateRoute('input-pesanan') }
      : (activeRoute === 'dashboard' ||
          activeRoute === 'rekap-harian' ||
          activeRoute === 'rekap-pesanan' ||
          activeRoute === 'rekap-event' ||
          activeRoute === 'rekap-menu' ||
          activeRoute === 'rekap-paket') &&
        (!allowedRoutes || allowedRoutes.has('pos'))
      ? { label: 'Buka POS', onClick: () => navigateRoute('pos') }
      : undefined;

  return (
    <div className="min-h-screen flex bg-[#F8F9FA] text-[#111827]">
      <Sidebar
        businessName={settings.businessName}
        businessLogoUrl={settings.logoUrl}
        activeRoute={activeRoute}
        onNavigate={navigateRoute}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activeUserName={activeUserName}
        activeUserRole={activeUserRole}
        isCloudConnected={isCloudConnected}
        allowedRoutes={allowedRoutes}
        onSignIn={() => {}}
        onSignOut={() => void handleStaffLogout()}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          activeRoute={activeRoute}
          desktopSidebarOpen={desktopSidebarOpen}
          onToggleDesktopSidebar={() => setDesktopSidebarOpen((prev) => !prev)}
          onOpenMobile={() => setMobileMenuOpen(true)}
          actionLabel={headerAction?.label}
          onAction={headerAction?.onClick}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full max-w-[1440px] mx-auto">
          {activeRoute === 'dashboard' && (
            <DashboardPage
              orders={orders}
              menuItems={menuItems}
              onNavigate={navigateRoute}
              onOpenReceipt={setReceiptOrder}
              onOpenInvoice={setInvoiceOrder}
            />
          )}

          {activeRoute === 'pos' && (
            <PointOfSalePage
              categories={categories}
              menuItems={menuItems}
              packages={packages}
              events={effectiveEvents}
              customers={customers}
              tables={tables}
              orders={orders}
              lastOrderSeq={codeCounters.lastOrderSeq}
              settings={settings}
              cashierName={activeUserName}
              onCreateOrder={handleCreateOrder}
              onOpenReceipt={setReceiptOrder}
              onOpenTableSettings={
                !allowedRoutes || allowedRoutes.has('pengaturan-meja')
                  ? () => navigateRoute('pengaturan-meja')
                  : undefined
              }
            />
          )}

          {activeRoute === 'input-pesanan' && (
            <InputPesananPage
              menuItems={menuItems}
              packages={packages}
              categories={categories}
              events={effectiveEvents}
              customers={customers}
              tables={tables}
              orders={orders}
              lastOrderSeq={codeCounters.lastOrderSeq}
              settings={settings}
              cashierName={activeUserName}
              onCreateOrder={handleCreateOrder}
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'rekap-harian' && (
            <RekapHarianPage
              orders={orders}
              settings={settings}
              onOpenReceipt={setReceiptOrder}
              onOpenInvoice={setInvoiceOrder}
            />
          )}

          {activeRoute === 'rekap-event' && (
            <RekapEventPage
              events={effectiveEvents}
              orders={orders}
              settings={settings}
              onCreateEvent={handleCreateEvent}
              onUpdateEventStatus={handleUpdateEventStatus}
              onOpenReceipt={setReceiptOrder}
              onOpenInvoice={setInvoiceOrder}
            />
          )}

          {activeRoute === 'rekap-pesanan' && (
            <RekapPesananPage
              orders={orders}
              events={effectiveEvents}
              settings={settings}
              onUpdatePaymentStatus={handleUpdateOrderPaymentStatus}
              onOpenReceipt={setReceiptOrder}
              onOpenInvoice={setInvoiceOrder}
            />
          )}

          {activeRoute === 'rekap-menu' && (
            <RekapMenuPage
              orders={orders}
              menuItems={menuItems}
              categories={categories}
              settings={settings}
            />
          )}

          {activeRoute === 'rekap-paket' && (
            <RekapPaketPage
              orders={orders}
              packages={packages}
              settings={settings}
            />
          )}

          {activeRoute === 'menu-makanan' && (
            <MenuMakananPage
              categories={categories}
              menuItems={menuItems}
              ingredients={ingredients}
              lastMenuSeq={codeCounters.lastMenuSeq}
              settings={settings}
              onSaveItem={handleSaveMenuItem}
              onToggleAvailability={handleToggleMenuAvailability}
              onDeleteItem={(id) => void handleDeleteMenuItem(id)}
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'paket' && (
            <PaketPage
              packages={packages}
              lastPackageSeq={codeCounters.lastPackageSeq}
              menuItems={menuItems}
              settings={settings}
              onSavePackage={handleSavePackage}
              onToggleAvailability={handleTogglePackageAvailability}
              onDeletePackage={(id) => void handleDeletePackage(id)}
            />
          )}

          {activeRoute === 'pelanggan' && (
            <PelangganPage
              customers={customers}
              onSaveCustomer={handleSaveCustomer}
              onDeleteCustomer={(id) => void handleDeleteCustomer(id)}
            />
          )}

          {activeRoute === 'lain-bahan' && (
            <BahanPage
              ingredients={ingredients}
              orders={orders}
              menuItems={menuItems}
              packages={packages}
              settings={settings}
              onSaveIngredient={handleSaveIngredient}
              onDeleteIngredient={(id) => void handleDeleteIngredient(id)}
            />
          )}

          {activeRoute === 'lain-kalender' && (
            <KalenderPage
              calendarEvents={calendarEvents}
              events={effectiveEvents}
              orders={orders}
              onSaveCalendarEvent={handleSaveCalendarEvent}
              onDeleteCalendarEvent={(id) => void handleDeleteCalendarEvent(id)}
              onOpenReceipt={setReceiptOrder}
            />
          )}

          {activeRoute === 'lain-perlengkapan' && (
            <PerlengkapanPage
              equipmentNeeds={equipmentNeeds}
              settings={settings}
              onSaveEquipmentNeed={handleSaveEquipmentNeed}
              onDeleteEquipmentNeed={(id) => void handleDeleteEquipmentNeed(id)}
            />
          )}

          {activeRoute === 'pengaturan-global' && (
            <PengaturanGlobalPage
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan global berhasil disimpan.')
              }
              onResetDefault={() => void handleResetDefaultWithConfirm()}
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-pos' && (
            <PengaturanPosPage
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan Point of Sale berhasil disimpan.')
              }
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-meja' && (
            <PengaturanMejaPage
              tables={tables}
              orders={orders}
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Daftar area / lokasi meja berhasil disimpan.')
              }
              onSaveTable={handleSaveTable}
              onBulkCreateTables={handleBulkCreateTables}
              onUpdateTableStatus={handleUpdateTableStatus}
              onToggleActive={handleToggleTableActive}
              onDeleteTable={(id) => void handleDeleteTable(id)}
            />
          )}

          {activeRoute === 'pengaturan-pesanan' && (
            <PengaturanPesananPage
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan pesanan berhasil disimpan.')
              }
            />
          )}

          {activeRoute === 'pengaturan-event' && (
            <PengaturanEventPage
              settings={settings}
              events={effectiveEvents}
              orders={orders}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan event berhasil disimpan.')
              }
              onSaveEvent={handleSaveEvent}
              onDeleteEvent={(id) => void handleDeleteEvent(id)}
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-invoice' && (
            <PengaturanInvoicePage
              settings={settings}
              activeUserName={activeUserName}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan invoice berhasil disimpan.')
              }
            />
          )}

          {activeRoute === 'pengaturan-menu' && (
            <PengaturanMenuPage
              categories={categories}
              menuItems={menuItems}
              settings={settings}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={(id) => void handleDeleteCategory(id)}
              onToggleCategory={handleToggleCategory}
              onMoveCategory={handleMoveCategory}
              onUpdateSettings={handleUpdateSettingsPatch}
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-bahan' && (
            <PengaturanBahanPage
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan bahan berhasil disimpan.')
              }
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-perlengkapan' && (
            <PengaturanPerlengkapanPage
              settings={settings}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan list kebutuhan perlengkapan berhasil disimpan.')
              }
              onNavigate={navigateRoute}
            />
          )}

          {activeRoute === 'pengaturan-user' && (
            <PengaturanUserPage
              users={users}
              roles={roles}
              onSaveUser={handleSaveUser}
              onToggleUser={handleToggleUser}
              onDeleteUser={(id) => void handleDeleteUser(id)}
            />
          )}

          {activeRoute === 'pengaturan-role' && (
            <PengaturanRolePage
              roles={roles}
              users={users}
              onCreateRole={handleCreateRole}
              onUpdateRoleMeta={handleUpdateRoleMeta}
              onToggleHideUsers={handleToggleRoleHideUsers}
              onTogglePermission={handleTogglePermission}
              onDeleteRole={(id) => void handleDeleteRole(id)}
            />
          )}

          {activeRoute === 'pengaturan-database' && (
            <PengaturanDatabasePage
              settings={settings}
              dataSnapshot={{
                settings,
                categories,
                menuItems,
                packages,
                tables,
                events: effectiveEvents,
                orders,
                customers,
                roles,
                users,
                ingredients,
                calendarEvents,
                equipmentNeeds,
              }}
              isCloudConnected={isCloudConnected}
              cloudUserEmail={loggedInUser ? `Staf: ${loggedInUser.username}` : null}
              onSaveSettings={(next) =>
                handleSaveSettings(next, 'Pengaturan database dan storage berhasil disimpan.')
              }
              onImportData={handleImportData}
              onDeleteSelectedData={handleDeleteSelectedData}
              onResetDefault={handleResetDefault}
            />
          )}
        </main>
      </div>

      <ReceiptModal
        order={receiptOrder}
        settings={settings}
        events={effectiveEvents}
        packages={packages}
        onClose={() => setReceiptOrder(null)}
        onSwitchToInvoice={(order) => {
          setReceiptOrder(null);
          setInvoiceOrder(order);
        }}
      />

      <InvoiceModal
        order={invoiceOrder}
        settings={settings}
        events={effectiveEvents}
        packages={packages}
        onClose={() => setInvoiceOrder(null)}
        onSwitchToReceipt={(order) => {
          setInvoiceOrder(null);
          setReceiptOrder(order);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
