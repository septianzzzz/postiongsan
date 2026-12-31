import { useState } from 'react';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import type { UserAccount } from '../types';
import { hashPassword } from '../utils/auth';

interface LoginPageProps {
  businessName: string;
  businessLogoUrl?: string;
  authReady: boolean;
  isCloudConnected: boolean;
  cloudUserEmail?: string | null;
  users: UserAccount[];
  onConnectGoogle: () => Promise<void>;
  onDisconnectGoogle: () => Promise<void>;
  onLoginSuccess: (user: UserAccount) => void;
  onEnterInitialSetup: () => void;
}

export function LoginPage({
  businessName,
  businessLogoUrl,
  authReady,
  isCloudConnected,
  cloudUserEmail,
  users,
  onConnectGoogle,
  onDisconnectGoogle,
  onLoginSuccess,
  onEnterInitialSetup,
}: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [errorText, setErrorText] = useState('');

  const handleGoogleConnect = async () => {
    setErrorText('');
    setConnectingGoogle(true);
    try {
      await onConnectGoogle();
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');

    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setErrorText('Mohon isi username dan password.');
      return;
    }

    setSubmitting(true);
    try {
      const target = users.find(
        (u) => (u.username || u.email || '').toLowerCase() === cleanUsername.toLowerCase(),
      );

      if (!target) {
        setErrorText('Username tidak ditemukan pada data user.');
        return;
      }

      if (!target.active) {
        setErrorText('Akun user ini sedang nonaktif. Hubungi admin untuk mengaktifkan kembali.');
        return;
      }

      if (!target.passwordHash) {
        setErrorText('Akun ini belum memiliki password. Atur password di menu Pengaturan > User.');
        return;
      }

      const inputHash = await hashPassword(password);
      if (inputHash !== target.passwordHash) {
        setErrorText('Password tidak sesuai.');
        return;
      }

      onLoginSuccess(target);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
      <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          {businessLogoUrl && (
            <img
              src={businessLogoUrl}
              alt=""
              className="w-10 h-10 rounded-lg object-contain border border-[#E4E7EC] p-1 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#0F5132] truncate">
              {businessName || 'SajiPOS'}
            </p>
            <h1 className="font-display text-[20px] font-bold text-[#111827] tracking-tight">
              Masuk ke Aplikasi
            </h1>
          </div>
        </div>

        {!authReady ? (
          <p className="text-[13.5px] text-[#6B7280] py-4">Memuat koneksi database...</p>
        ) : !isCloudConnected ? (
          <div className="space-y-4">
            <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
              Hubungkan akun Google terlebih dahulu untuk memuat daftar akun dari database Cloud
              Firestore.
            </p>
            <button
              type="button"
              disabled={connectingGoogle}
              onClick={() => void handleGoogleConnect()}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{connectingGoogle ? 'Menghubungkan...' : 'Hubungkan Akun Google'}</span>
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] space-y-1.5">
              <p className="text-[13.5px] font-semibold text-[#111827]">
                Belum Ada Akun User Terdaftar
              </p>
              <p className="text-[12.5px] text-[#6B7280] leading-relaxed">
                Data user di submenu <strong>Pengaturan &gt; User</strong> masih kosong. Masuk
                untuk membuat akun user pertama Anda terlebih dahulu.
              </p>
            </div>
            <button
              type="button"
              onClick={onEnterInitialSetup}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Buat User Pertama</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-[13px] font-medium text-[#374151] mb-1.5"
              >
                Username
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorText) setErrorText('');
                }}
                placeholder="Masukkan username"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono text-[14px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13px] font-medium text-[#374151] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorText) setErrorText('');
                  }}
                  placeholder="Masukkan password"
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

            {errorText && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
              >
                {errorText}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-60 text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{submitting ? 'Memeriksa...' : 'Masuk'}</span>
            </button>
          </form>
        )}

        {isCloudConnected && cloudUserEmail && (
          <div className="pt-4 border-t border-[#F2F4F7] flex items-center justify-between gap-2 text-[12px] text-[#6B7280]">
            <span className="truncate">Database: {cloudUserEmail}</span>
            <button
              type="button"
              onClick={() => void onDisconnectGoogle()}
              className="text-[#4B5563] hover:text-[#111827] underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ganti akun
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
