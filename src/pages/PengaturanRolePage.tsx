import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { PermissionAction, RoleDefinition, RouteKey, UserAccount } from '../types';
import { MODULE_LIST } from '../data/mockData';

interface PengaturanRolePageProps {
  roles: RoleDefinition[];
  users: UserAccount[];
  onCreateRole: (name: string, description: string, hideUsersFromList?: boolean) => RoleDefinition;
  onUpdateRoleMeta: (roleId: string, name: string, description: string) => void;
  onToggleHideUsers: (roleId: string) => void;
  onTogglePermission: (roleId: string, moduleKey: RouteKey, action: PermissionAction) => void;
  onDeleteRole: (roleId: string) => void;
}

const ACTIONS: Array<{ key: PermissionAction; label: string }> = [
  { key: 'view', label: 'Lihat' },
  { key: 'create', label: 'Tambah' },
  { key: 'edit', label: 'Ubah' },
  { key: 'delete', label: 'Hapus' },
];

export function PengaturanRolePage({
  roles,
  users,
  onCreateRole,
  onUpdateRoleMeta,
  onToggleHideUsers,
  onTogglePermission,
  onDeleteRole,
}: PengaturanRolePageProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newHideUsersFromList, setNewHideUsersFromList] = useState(false);
  const [formError, setFormError] = useState('');

  const selectedRole = roles.find((r) => r.id === selectedRoleId) || roles[0];
  const userCountForRole = (roleId: string) => users.filter((u) => u.roleId === roleId).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setFormError('Nama role wajib diisi.');
      return;
    }
    setFormError('');
    const created = onCreateRole(newName.trim(), newDesc.trim(), newHideUsersFromList);
    setSelectedRoleId(created.id);
    setNewName('');
    setNewDesc('');
    setNewHideUsersFromList(false);
    setModalOpen(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Role List */}
      <aside className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-2">
          <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">Daftar Role</h2>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setNewHideUsersFromList(false);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[12.5px] font-medium whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        <ul className="divide-y divide-[#F2F4F7]">
          {roles.length === 0 ? (
            <li className="px-5 py-8 text-center text-[13px] text-[#6B7280]">
              Belum ada role. Klik <strong>Tambah</strong> untuk membuat role baru.
            </li>
          ) : (
            roles.map((role) => {
              const active = selectedRole?.id === role.id;
              const count = userCountForRole(role.id);
              return (
                <li key={role.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                      active ? 'bg-[#EBF3EE]' : 'hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[14px] font-semibold truncate ${
                            active ? 'text-[#0F5132]' : 'text-[#111827]'
                          }`}
                        >
                          {role.name}
                        </span>
                        {role.hideUsersFromList && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-[#F2F4F7] text-[#4B5563] border border-[#D0D5DD] shrink-0">
                            Tersembunyi
                          </span>
                        )}
                      </div>
                      <span className="text-[12px] text-[#6B7280] tabular-nums shrink-0">
                        {count} user
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#6B7280] mt-1 line-clamp-2 leading-relaxed">
                      {role.description}
                    </p>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </aside>

      {/* Right Permission Matrix */}
      {selectedRole ? (
        <section className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-[#E4E7EC] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="role-edit-name"
                      className="block text-[12px] font-medium text-[#6B7280] mb-1"
                    >
                      Nama Role
                    </label>
                    <input
                      id="role-edit-name"
                      type="text"
                      value={selectedRole.name}
                      onChange={(e) =>
                        onUpdateRoleMeta(selectedRole.id, e.target.value, selectedRole.description)
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-[14px] font-semibold text-[#111827] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="role-edit-desc"
                      className="block text-[12px] font-medium text-[#6B7280] mb-1"
                    >
                      Deskripsi
                    </label>
                    <input
                      id="role-edit-desc"
                      type="text"
                      value={selectedRole.description}
                      onChange={(e) =>
                        onUpdateRoleMeta(selectedRole.id, selectedRole.name, e.target.value)
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#374151] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {!selectedRole.isSystem && (
                <button
                  type="button"
                  onClick={() => onDeleteRole(selectedRole.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FECDD3] text-[#BE123C] hover:bg-[#FFF1F2] text-[12.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer self-start sm:mt-5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Role</span>
                </button>
              )}
            </div>

            <div className="pt-1 border-t border-[#F2F4F7]">
              <label className="flex items-start gap-2.5 cursor-pointer select-none pt-2">
                <input
                  type="checkbox"
                  checked={Boolean(selectedRole.hideUsersFromList)}
                  onChange={() => onToggleHideUsers(selectedRole.id)}
                  className="mt-0.5 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132] cursor-pointer"
                />
                <span>
                  <span className="block text-[13.5px] font-medium text-[#111827]">
                    Sembunyikan user dari daftar
                  </span>
                  <span className="block text-[12px] text-[#6B7280]">
                    Seluruh user dengan role ini tidak akan tampil di daftar user, namun tetap dapat digunakan untuk masuk aplikasi.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-3 px-5">Modul Aplikasi</th>
                  <th className="py-3 px-3">Kelompok</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} className="py-3 px-3 text-center w-20">
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
                {MODULE_LIST.map((mod) => {
                  const perms = selectedRole.permissions[mod.key] || {
                    view: false,
                    create: false,
                    edit: false,
                    delete: false,
                  };
                  return (
                    <tr key={mod.key} className="hover:bg-[#F8F9FA]">
                      <td className="py-3 px-5 font-medium text-[#111827]">{mod.label}</td>
                      <td className="py-3 px-3 text-[12.5px] text-[#6B7280]">{mod.group}</td>
                      {ACTIONS.map((action) => (
                        <td key={action.key} className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${action.label} ${mod.label} untuk ${selectedRole.name}`}
                            checked={Boolean(perms[action.key])}
                            onChange={() => onTogglePermission(selectedRole.id, mod.key, action.key)}
                            className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132] cursor-pointer"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] text-[12.5px] text-[#6B7280]">
            Perubahan pengaturan role langsung tersimpan ke database.
          </div>
        </section>
      ) : (
        <section className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-xl p-10 text-center">
          <p className="text-[14.5px] font-medium text-[#111827]">Belum ada role yang tersedia</p>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Tambahkan role baru di panel kiri untuk mulai mengatur hak akses setiap modul.
          </p>
        </section>
      )}

      {/* Modal Tambah Role */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Role Baru"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Tambah Role Baru
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
                >
                  {formError}
                </div>
              )}
              <div>
                <label htmlFor="nr-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Nama Role <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="nr-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Supervisor Shift"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="nr-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="nr-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Tanggung jawab utama role ini..."
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={newHideUsersFromList}
                  onChange={(e) => setNewHideUsersFromList(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132] cursor-pointer"
                />
                <span>
                  <span className="block text-[13.5px] font-medium text-[#111827]">
                    Sembunyikan user dari daftar
                  </span>
                  <span className="block text-[12px] text-[#6B7280]">
                    User dengan role ini disembunyikan dari daftar user, namun tetap dapat login.
                  </span>
                </span>
              </label>
            </div>
            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
              >
                Simpan Role
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
