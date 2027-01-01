import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { RouteKey } from '../types';

interface TopHeaderProps {
  activeRoute: RouteKey;
  desktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobile: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export const ROUTE_META: Record<RouteKey, { parent?: string; title: string }> = {
  dashboard: { title: 'Dashboard' },
  pos: { title: 'Point of Sale' },
  'input-pesanan': { title: 'Input Pesanan' },
  'rekap-harian': { parent: 'Rekap', title: 'Rekap Harian' },
  'rekap-event': { parent: 'Rekap', title: 'Rekap Event' },
  'rekap-pesanan': { parent: 'Rekap', title: 'Rekap Pesanan' },
  'rekap-menu': { parent: 'Rekap', title: 'Rekap Menu Makanan' },
  'rekap-paket': { parent: 'Rekap', title: 'Rekap Paket' },
  'menu-makanan': { title: 'Menu Makanan' },
  paket: { title: 'Paket' },
  pelanggan: { title: 'Pelanggan' },
  'lain-bahan': { parent: 'Lain-lain', title: 'Bahan' },
  'lain-kalender': { parent: 'Lain-lain', title: 'Kalender' },
  'lain-perlengkapan': { parent: 'Lain-lain', title: 'List Kebutuhan Perlengkapan' },
  'pengaturan-global': { parent: 'Pengaturan', title: 'Pengaturan Global' },
  'pengaturan-pos': { parent: 'Pengaturan', title: 'Pengaturan Point of Sale' },
  'pengaturan-meja': { parent: 'Pengaturan', title: 'Pengaturan Nomor Meja' },
  'pengaturan-pesanan': { parent: 'Pengaturan', title: 'Pengaturan Pesanan' },
  'pengaturan-event': { parent: 'Pengaturan', title: 'Pengaturan Event' },
  'pengaturan-invoice': { parent: 'Pengaturan', title: 'Pengaturan Invoice' },
  'pengaturan-menu': { parent: 'Pengaturan', title: 'Pengaturan Menu Makanan' },
  'pengaturan-bahan': { parent: 'Pengaturan', title: 'Pengaturan Bahan' },
  'pengaturan-perlengkapan': { parent: 'Pengaturan', title: 'Pengaturan List Kebutuhan Perlengkapan' },
  'pengaturan-user': { parent: 'Pengaturan', title: 'User' },
  'pengaturan-role': { parent: 'Pengaturan', title: 'Modul Role User' },
  'pengaturan-database': { parent: 'Pengaturan', title: 'Database & Storage' },
};

export function TopHeader({
  activeRoute,
  desktopSidebarOpen,
  onToggleDesktopSidebar,
  onOpenMobile,
  actionLabel,
  onAction,
}: TopHeaderProps) {
  const meta = ROUTE_META[activeRoute];

  return (
    <header className="h-16 bg-white border-b border-[#E4E7EC] sticky top-0 z-10 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-label={desktopSidebarOpen ? 'Sembunyikan menu' : 'Tampilkan menu'}
          aria-expanded={desktopSidebarOpen}
          title={desktopSidebarOpen ? 'Sembunyikan menu' : 'Tampilkan menu'}
          className="hidden lg:inline-flex items-center justify-center p-2 -ml-2 rounded-lg text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] transition-colors cursor-pointer shrink-0"
        >
          {desktopSidebarOpen ? (
            <PanelLeftClose className="w-5 h-5" />
          ) : (
            <PanelLeftOpen className="w-5 h-5" />
          )}
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] min-w-0">
          {meta.parent && (
            <>
              <span className="text-[#6B7280] whitespace-nowrap shrink-0 hidden sm:inline">{meta.parent}</span>
              <span className="text-[#9CA3AF] hidden sm:inline" aria-hidden="true">
                /
              </span>
            </>
          )}
          <h1 className="font-display text-[17px] sm:text-[18px] font-semibold text-[#111827] truncate">
            {meta.title}
          </h1>
        </nav>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </header>
  );
}
