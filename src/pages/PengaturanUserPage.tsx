import { useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { RoleDefinition, UserAccount } from '../types';
import { hashPassword } from '../utils/auth';

interface PengaturanUserPageProps {
  users: UserAccount[];
  roles: RoleDefinition[];
  onSaveUser: (user: UserAccount, isNew: boolean) => void;
  onToggleUser: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
}

export function PengaturanUserPage({
  users,
  roles,
  onSaveUser,
  onToggleUser,
  onDeleteUser,
}: PengaturanUserPageProps) {
  const roleMap = useMemo(() => Object.fromEntries(roles.map((r) => [r.id, r.name])), [roles]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleId, setRoleId] = useState(roles[0]?.id || '');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.roleId !== roleFilter) return false;
      const hay = `${u.name} ${u.username || ''} ${u.email || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      return true;
    });
  }, [users, search, roleFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setRoleId(roles[0]?.id || '');
    setActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (user: UserAccount) => {
    setEditing(user);
    setName(user.name);
    setUsername(user.username || user.email || '');
    setPassword('');
    setShowPassword(false);
    setRoleId(user.roleId);
    setActive(user.active);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (!cleanName || !cleanUsername) {
      setFormError('Nama lengkap dan username wajib diisi.');
      return;
    }

    const duplicateUsername = users.some(
      (u) =>
        u.id !== editing?.id &&
        (u.username || u.email || '').trim().toLowerCase() === cleanUsername,
    );
    if (duplicateUsername) {
      setFormError('Username sudah digunakan oleh user lain.');
      return;
    }

    if (!editing && password.length < 4) {
      setFormError('Password minimal 4 karakter.');
      return;
    }

    if (editing && password.length > 0 && password.length < 4) {
      setFormError('Password baru minimal 4 karakter.');
      return;
    }

    const passwordHash = password
      ? await hashPassword(password)
      : editing?.passwordHash;

    const saved: UserAccount = {
      id: editing ? editing.id : `usr-${Date.now()}`,
      name: cleanName,
      username: cleanUsername,
      ...(passwordHash ? { passwordHash } : {}),
      roleId: roleId || roles[0]?.id || '',
      active,
      lastActive: editing ? editing.lastActive : 'Belum pernah masuk',
    };

    onSaveUser(saved, !editing);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau username user..."
              className="w-full h-10 pl-10 pr-4 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter role user"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 px-3 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Role</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah User</span>
        </button>
      </div>

      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama Lengkap &amp; Username</th>
                <th className="py-3 px-4">Role Akses</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Terakhir Aktif</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-5 text-center text-[#6B7280]">
                    {users.length === 0
                      ? 'Belum ada data user. Klik Tambah User untuk membuat akun baru.'
                      : 'Tidak ada user yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-[#111827]">{user.name}</p>
                      <p className="text-[12.5px] font-mono text-[#6B7280]">
                        {user.username || user.email}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-[#111827]">
                      {roleMap[user.roleId] || 'Tanpa Role'}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onToggleUser(user.id)}
                        className={`text-[13px] font-medium cursor-pointer hover:underline ${
                          user.active ? 'text-[#15803D]' : 'text-[#6B7280]'
                        }`}
                      >
                        {user.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-[#6B7280] tabular-nums">{user.lastActive}</td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(user)}
                          aria-label={`Ubah ${user.name}`}
                          className="p-1.5 rounded-md text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteUser(user.id)}
                          aria-label={`Hapus ${user.name}`}
                          className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Ubah User' : 'Tambah User'}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                {editing ? 'Ubah Data User' : 'Tambah User Baru'}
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
              <div>
                <label htmlFor="usr-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Nama Lengkap <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="usr-username" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Username <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="usr-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="usr-password" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Password {!editing && <span className="text-[#BE123C]">*</span>}
                </label>
                <div className="relative">
                  <input
                    id="usr-password"
                    type={showPassword ? 'text' : 'password'}
                    required={!editing}
                    autoComplete="new-password"
                    placeholder={editing ? 'Kosongkan jika tidak diubah' : 'Minimal 4 karakter'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="usr-role" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Role Akses
                </label>
                <select
                  id="usr-role"
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  {roles.length === 0 ? (
                    <option value="">Belum ada role</option>
                  ) : (
                    roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] font-medium text-[#111827]">Akun aktif</span>
              </label>

              {formError && (
                <p role="alert" className="text-[12.5px] font-medium text-[#BE123C]">
                  {formError}
                </p>
              )}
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
                {editing ? 'Simpan Perubahan' : 'Simpan User'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
