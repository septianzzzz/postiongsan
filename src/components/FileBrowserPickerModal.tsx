import { useEffect, useState } from 'react';
import { FolderOpen, RefreshCw, X } from 'lucide-react';
import {
  listFileBrowserImages,
  type FileBrowserItem,
  type StorageUploadFolder,
} from '../utils/filebrowserStorage';

interface FileBrowserPickerModalProps {
  open: boolean;
  folder: StorageUploadFolder | 'all';
  baseFolder?: string;
  title?: string;
  onClose: () => void;
  onSelect: (url: string, item: FileBrowserItem) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileBrowserPickerModal({
  open,
  folder,
  baseFolder,
  title = 'Pilih Gambar dari FileBrowser',
  onClose,
  onSelect,
}: FileBrowserPickerModalProps) {
  const [items, setItems] = useState<FileBrowserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadItems = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listFileBrowserImages(folder, baseFolder);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat gambar dari FileBrowser.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadItems();
    }
  }, [open, folder, baseFolder]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#111827]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="w-4 h-4 text-[#0F5132] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-[15.5px] font-semibold text-[#111827] truncate">
                {title}
              </h3>
              <p className="text-[12px] text-[#6B7280] truncate">
                browser.septianari.my.id · folder {baseFolder || 'sajipos'}/
                {folder === 'all' ? '' : folder}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadItems()}
              disabled={loading}
              aria-label="Muat ulang daftar FileBrowser"
              className="p-1.5 rounded-lg text-[#4B5563] hover:bg-[#E4E7EC] hover:text-[#111827] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemilih FileBrowser"
              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 max-h-[65vh] overflow-y-auto">
          {loading ? (
            <p className="py-12 text-center text-[13.5px] text-[#6B7280]">
              Memuat gambar dari FileBrowser...
            </p>
          ) : error ? (
            <div className="p-4 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] text-[#BE123C] space-y-1">
              <p className="font-medium">{error}</p>
              <p className="text-[12px] text-[#9F1239]">
                Pastikan kredensial server FileBrowser sudah terpasang dan folder target sudah tersedia.
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-[14px] font-medium text-[#111827]">
                Belum ada gambar di folder FileBrowser ini
              </p>
              <p className="text-[12.5px] text-[#6B7280]">
                Gunakan tombol Upload ke FileBrowser untuk menambahkan gambar baru.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {items.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    onSelect(item.url, item);
                    onClose();
                  }}
                  className="group text-left rounded-lg border border-[#E4E7EC] hover:border-[#0F5132] bg-white overflow-hidden transition-colors cursor-pointer"
                >
                  <div className="aspect-[16/10] bg-[#F2F4F7] overflow-hidden border-b border-[#F2F4F7]">
                    <img
                      src={item.url}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      loading="lazy"
                    />
                  </div>
                  <div className="p-2.5">
                    <p className="text-[12.5px] font-medium text-[#111827] truncate" title={item.name}>
                      {item.name}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-[#6B7280] mt-0.5">
                      {formatSize(item.size)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
