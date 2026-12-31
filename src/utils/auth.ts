import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { auth, firebaseAppletConfig } from '../firebase';

export async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(password);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return password;
}

export function usernameToAuthEmail(username: string): string {
  const clean = username.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  const safeLocal = clean.replace(/[^a-z0-9._-]/g, '_');
  return `${safeLocal}@sajipos.app`;
}

function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === 'StaffProvisioner');
  const secondaryApp = existing || initializeApp(firebaseAppletConfig, 'StaffProvisioner');
  return getAuth(secondaryApp);
}

export async function createSecondaryStaffAuthUser(
  username: string,
  password: string,
): Promise<string> {
  const secondaryAuth = getSecondaryAuth();
  const email = usernameToAuthEmail(username);
  const credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
  const uid = credential.user.uid;
  await signOut(secondaryAuth);
  return uid;
}

export async function updateCurrentAuthPassword(newPassword: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Tidak ada sesi akun yang aktif.');
  }
  await updatePassword(auth.currentUser, newPassword);
}
