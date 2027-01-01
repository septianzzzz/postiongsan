import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ClipboardPlus,
  FileBarChart2,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { RouteKey } from '../types';

interface SidebarProps {
  businessName: string;
  businessLogoUrl?: string;
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeUserName: string;
  activeUserRole: string;
  isCloudConnected?: boolean;
  allowedRoutes?: Set<RouteKey> | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
}

const REKAP_ITEMS: Array<{ key: RouteKey; label: string }> = [
  { key: 'rekap-harian', label: 'Rekap Harian' },
  { key: 'rekap-event', label: 'Rekap Event' },
  { key: 'rekap-pesanan', label: 'Rekap Pesanan' },
  { key: 'rekap-menu', label: 'Rekap Menu Makanan' },
  { key: 'rekap-paket', label: 'Rekap Paket' },
];

const LAIN_ITEMS: Array<{ key: RouteKey; label: string }> = [
  { key: 'lain-bahan', label: 'Bahan' },
  { key: 'lain-kalender', label: 'Kalender' },
  { key: 'lain-perlengkapan', label: 'List Kebutuhan Perlengkapan' },
];

const PENGATURAN_ITEMS: Array<{ key: RouteKey; label: string }> = [
  { key: 'pengaturan-global', label: 'Pengaturan Global' },
  { key: 'pengaturan-pos', label: 'Pengaturan Point of Sale' },
  { key: 'pengaturan-meja', label: 'Pengaturan Nomor Meja' },
  { key: 'pengaturan-pesanan', label: 'Pengaturan Pesanan' },
  { key: 'pengaturan-event', label: 'Pengaturan Event' },
  { key: 'pengaturan-invoice', label: 'Pengaturan Invoice' },
  { key: 'pengaturan-menu', label: 'Pengaturan Menu Makanan' },
  { key: 'pengaturan-bahan', label: 'Pengaturan Bahan' },
  { key: 'pengaturan-perlengkapan', label: 'Pengaturan List Kebutuhan Perlengkapan' },
  { key: 'pengaturan-user', label: 'User' },
  { key: 'pengaturan-role', label: 'Modul Role User' },
  { key: 'pengaturan-database', label: 'Database & Storage' },
];

export function Sidebar({
  businessName,
  businessLogoUrl,
  activeRoute,
  onNavigate,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  activeUserName,
  activeUserRole,
  isCloudConnected = false,
  allowedRoutes = null,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const canView = (key: RouteKey) => !allowedRoutes || allowedRoutes.has(key);
  const visibleRekapItems = REKAP_ITEMS.filter((item) => canView(item.key));
  const visibleLainItems = LAIN_ITEMS.filter((item) => canView(item.key));
  const visiblePengaturanItems = PENGATURAN_ITEMS.filter((item) => canView(item.key));

  const isRekapActive = visibleRekapItems.some((item) => item.key === activeRoute);
  const isLainActive = visibleLainItems.some((item) => item.key === activeRoute);
  const isPengaturanActive = visiblePengaturanItems.some((item) => item.key === activeRoute);

  const [rekapOpen, setRekapOpen] = useState(true);
  const [lainOpen, setLainOpen] = useState(isLainActive);
  const [pengaturanOpen, setPengaturanOpen] = useState(isPengaturanActive);

  useEffect(() => {
    if (isRekapActive) setRekapOpen(true);
  }, [isRekapActive]);

  useEffect(() => {
    if (isLainActive) setLainOpen(true);
  }, [isLainActive]);

  useEffect(() => {
    if (isPengaturanActive) setPengaturanOpen(true);
  }, [isPengaturanActive]);

  const handleSelect = (route: RouteKey) => {
    onNavigate(route);
    onCloseMobile();
  };

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors duration-150 whitespace-nowrap ${
      active
        ? 'bg-[#EBF3EE] text-[#0F5132]'
        : 'text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
    }`;

  const subItemClass = (active: boolean) =>
    `w-full flex items-center pl-10 pr-3 py-2 rounded-lg text-[13.5px] transition-colors duration-150 whitespace-nowrap truncate ${
      active
        ? 'bg-[#EBF3EE] text-[#0F5132] font-semibold'
        : 'text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] font-normal'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E4E7EC]">
      {/* Brand Zone */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#E4E7EC] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 min-w-0 font-display text-[19px] font-bold tracking-tight text-[#111827] whitespace-nowrap hover:text-[#0F5132] transition-colors cursor-pointer"
        >
          {businessLogoUrl && (
            <img
              src={businessLogoUrl}
              alt=""
              className="w-8 h-8 rounded-md object-contain shrink-0"
            />
          )}
          <span className="truncate">{businessName || 'SajiPOS'}</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup navigasi"
          className="lg:hidden p-1.5 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {canView('dashboard') && (
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className={`${navItemClass(activeRoute === 'dashboard')} cursor-pointer`}
            aria-current={activeRoute === 'dashboard' ? 'page' : undefined}
          >
            <LayoutDashboard className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Dashboard</span>
          </button>
        )}

        {canView('pos') && (
          <button
            type="button"
            onClick={() => handleSelect('pos')}
            className={`${navItemClass(activeRoute === 'pos')} cursor-pointer`}
            aria-current={activeRoute === 'pos' ? 'page' : undefined}
          >
            <ShoppingBag className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Point of Sale</span>
          </button>
        )}

        {canView('input-pesanan') && (
          <button
            type="button"
            onClick={() => handleSelect('input-pesanan')}
            className={`${navItemClass(activeRoute === 'input-pesanan')} cursor-pointer`}
            aria-current={activeRoute === 'input-pesanan' ? 'page' : undefined}
          >
            <ClipboardPlus className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Input Pesanan</span>
          </button>
        )}

        {/* Dropdown: Rekap */}
        {visibleRekapItems.length > 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setRekapOpen((prev) => !prev)}
              aria-expanded={rekapOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                isRekapActive && !rekapOpen
                  ? 'bg-[#EBF3EE] text-[#0F5132]'
                  : isRekapActive
                  ? 'text-[#111827]'
                  : 'text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <FileBarChart2 className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                <span>Rekap</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-[#6B7280] transition-transform duration-150 ${
                  rekapOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {rekapOpen && (
              <div className="mt-1 space-y-0.5">
                {visibleRekapItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    className={`${subItemClass(activeRoute === item.key)} cursor-pointer`}
                    aria-current={activeRoute === item.key ? 'page' : undefined}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {canView('menu-makanan') && (
          <button
            type="button"
            onClick={() => handleSelect('menu-makanan')}
            className={`${navItemClass(activeRoute === 'menu-makanan')} cursor-pointer`}
            aria-current={activeRoute === 'menu-makanan' ? 'page' : undefined}
          >
            <UtensilsCrossed className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Menu Makanan</span>
          </button>
        )}

        {canView('paket') && (
          <button
            type="button"
            onClick={() => handleSelect('paket')}
            className={`${navItemClass(activeRoute === 'paket')} cursor-pointer`}
            aria-current={activeRoute === 'paket' ? 'page' : undefined}
          >
            <Package className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Paket</span>
          </button>
        )}

        {canView('pelanggan') && (
          <button
            type="button"
            onClick={() => handleSelect('pelanggan')}
            className={`${navItemClass(activeRoute === 'pelanggan')} cursor-pointer`}
            aria-current={activeRoute === 'pelanggan' ? 'page' : undefined}
          >
            <Users className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
            <span>Pelanggan</span>
          </button>
        )}

        {/* Dropdown: Lain-lain */}
        {visibleLainItems.length > 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setLainOpen((prev) => !prev)}
              aria-expanded={lainOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                isLainActive && !lainOpen
                  ? 'bg-[#EBF3EE] text-[#0F5132]'
                  : isLainActive
                  ? 'text-[#111827]'
                  : 'text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Layers className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                <span>Lain-lain</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-[#6B7280] transition-transform duration-150 ${
                  lainOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {lainOpen && (
              <div className="mt-1 space-y-0.5">
                {visibleLainItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    className={`${subItemClass(activeRoute === item.key)} cursor-pointer`}
                    aria-current={activeRoute === item.key ? 'page' : undefined}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Dropdown: Pengaturan */}
        {visiblePengaturanItems.length > 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setPengaturanOpen((prev) => !prev)}
              aria-expanded={pengaturanOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                isPengaturanActive && !pengaturanOpen
                  ? 'bg-[#EBF3EE] text-[#0F5132]'
                  : isPengaturanActive
                  ? 'text-[#111827]'
                  : 'text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                <span>Pengaturan</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-[#6B7280] transition-transform duration-150 ${
                  pengaturanOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {pengaturanOpen && (
              <div className="mt-1 space-y-0.5">
                {visiblePengaturanItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    className={`${subItemClass(activeRoute === item.key)} cursor-pointer`}
                    aria-current={activeRoute === item.key ? 'page' : undefined}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Quiet Footer */}
      <div className="px-4 py-4 border-t border-[#E4E7EC] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-[13.5px] font-semibold text-[#111827] truncate">{activeUserName}</span>
            <span className="text-[12px] text-[#6B7280] truncate">{activeUserRole}</span>
          </div>
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar akun"
              aria-label="Keluar akun"
              className="p-2 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : !isCloudConnected && onSignIn ? (
            <button
              type="button"
              onClick={onSignIn}
              title="Masuk Google untuk sinkronisasi Firestore"
              aria-label="Masuk Google untuk sinkronisasi Firestore"
              className="p-2 rounded-lg text-[#0F5132] hover:bg-[#EBF3EE] transition-colors shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar (hide / unhide) */}
      {desktopOpen && (
        <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 z-20">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#111827]/35 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] h-full shadow-xl">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
