import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Customer } from '../types';
import { formatShortDate, getTodayIso } from '../utils/format';

interface PelangganPageProps {
  customers: Customer[];
  onSaveCustomer: (customer: Customer, isNew: boolean) => void;
  onDeleteCustomer: (customerId: string) => void;
}

export function PelangganPage({
  customers,
  onSaveCustomer,
  onDeleteCustomer,
}: PelangganPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setName('');
    setPhone('');
    setAddress('');
    setFormError('');
  };

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setAddress('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (customer: Customer) => {
    setEditingId(customer.id);
    setName(customer.name);
    setPhone(customer.phone);
    setAddress(customer.address);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (!cleanName) {
      setFormError('Mohon isi nama pelanggan terlebih dahulu.');
      return;
    }

    if (editingId) {
      const existing = customers.find((c) => c.id === editingId);
      onSaveCustomer(
        {
          id: editingId,
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          createdAt: existing?.createdAt || getTodayIso(),
        },
        false,
      );
    } else {
      onSaveCustomer(
        {
          id: `cust-${Date.now()}`,
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          createdAt: getTodayIso(),
        },
        true,
      );
    }

    closeModal();
  };

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, search]);

  return (
    <div className="space-y-6">
      {/* Daftar Pelanggan (Full Width) */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Daftar Pelanggan
            </h2>
            <p className="text-[12.5px] text-[#6B7280] tabular-nums">
              {filteredCustomers.length} dari {customers.length} pelanggan
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari pelanggan"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, telepon, alamat..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D0D5DD] text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pelanggan</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#E4E7EC] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama</th>
                <th className="py-3 px-4">No. Telepon / WA</th>
                <th className="py-3 px-4">Alamat</th>
                <th className="py-3 px-5 text-right w-32">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 px-5 text-center text-[#6B7280]">
                    {search.trim()
                      ? 'Tidak ada pelanggan yang sesuai dengan pencarian.'
                      : 'Belum ada data pelanggan. Klik tombol Tambah Pelanggan di pojok kanan atas.'}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-[#111827]">{customer.name}</p>
                      <p className="text-[12px] text-[#6B7280] tabular-nums">
                        Terdaftar {formatShortDate(customer.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-[#374151] tabular-nums whitespace-nowrap">
                      {customer.phone || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563] max-w-md">
                      {customer.address || '-'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditModal(customer)}
                          className="text-[13px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === customer.id) closeModal();
                            onDeleteCustomer(customer.id);
                          }}
                          className="text-[13px] font-medium text-[#BE123C] hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah / Edit Pelanggan */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA]">
              <h3 className="font-display text-[16px] font-semibold text-[#111827]">
                {editingId ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup formulir pelanggan"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="cust-modal-name"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Nama <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="cust-modal-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Nama lengkap atau instansi"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cust-modal-phone"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  id="cust-modal-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] tabular-nums focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cust-modal-address"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Alamat
                </label>
                <textarea
                  id="cust-modal-address"
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Alamat lengkap pelanggan"
                  className="w-full p-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#F2F4F7]">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#374151] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
                >
                  {editingId ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
