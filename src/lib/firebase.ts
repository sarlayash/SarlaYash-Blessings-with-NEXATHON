import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getDatabase,
  ref,
  set,
  get,
  push,
  serverTimestamp,
  type Database,
} from 'firebase/database';
import { CHAMPIONSHIP_CONFIG, type CredentialRecord } from '../data/championship';

// Public client configuration from the user's reference repository
const firebaseConfig = {
  apiKey: 'AIzaSyCz6bAcN9kCvU6Fp822wq_W9Jc4hfupS48',
  authDomain: 'picture-connect-with-kapil.firebaseapp.com',
  databaseURL: 'https://picture-connect-with-kapil-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'picture-connect-with-kapil',
  storageBucket: 'picture-connect-with-kapil.firebasestorage.app',
  messagingSenderId: '461344041752',
  appId: '1:461344041752:web:be01873e0d4eff25d04c6d',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Database | null = null;

try {
  appInstance = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  dbInstance = getDatabase(appInstance);
} catch {
  appInstance = null;
  authInstance = null;
  dbInstance = null;
}

export const firebaseAuth = authInstance;
export const firebaseDb = dbInstance;

export function isAdminEmail(email: string | null | undefined): boolean {
  return String(email ?? '').trim().toLowerCase() === CHAMPIONSHIP_CONFIG.adminEmail;
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, callback);
}

export async function signInWithGoogleAccount(): Promise<{ user?: User; error?: string }> {
  if (!authInstance) {
    return { error: 'Authentication service is unavailable in this environment.' };
  }
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(authInstance, provider);
    if (dbInstance && result.user) {
      try {
        await set(ref(dbInstance, `sessions/${result.user.uid}/${Date.now()}`), {
          email: result.user.email ?? '',
          displayName: result.user.displayName ?? '',
          signedInAt: serverTimestamp(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : '',
        });
      } catch {
        // Ignore session write denial if RTDB rules restrict path
      }
    }
    return { user: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-blocked') {
      return { error: 'Browser blocked the sign-in popup. Please allow popups and try again.' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        error:
          'This preview domain is not yet added under Firebase Authorized Domains. You may explore all credential tools and registration preview below.',
      };
    }
    if (code === 'auth/popup-closed-by-user') {
      return { error: 'Sign-in was cancelled before completion.' };
    }
    return { error: 'Google sign-in could not be completed. Please try again.' };
  }
}

export async function signOutAccount(): Promise<void> {
  if (authInstance) {
    await signOut(authInstance);
  }
}

export interface RegistrationPayload {
  fullName: string;
  mobile: string;
  track: string;
  educationLevel: string;
  utr: string;
  receiptFileName?: string;
  edition: string;
  fee: number;
  email?: string;
}

export async function submitRegistrationToFirebase(
  user: User,
  payload: RegistrationPayload
): Promise<{ key?: string; error?: string }> {
  if (!dbInstance) {
    return { error: 'Database unavailable.' };
  }
  try {
    const listRef = ref(dbInstance, `registrations/${user.uid}`);
    const newRef = push(listRef);
    await set(newRef, {
      ...payload,
      uid: user.uid,
      email: user.email ?? '',
      paymentStatus: 'pending_verification',
      submittedAt: serverTimestamp(),
    });
    return { key: newRef.key ?? undefined };
  } catch {
    return {
      error: 'Saved locally for preview; configure Firebase rules to sync live submissions.',
    };
  }
}

export interface ProfileData {
  name: string;
  awardName: string;
  mobile: string;
  linkedin: string;
  github: string;
  upi: string;
  updatedAt?: number;
}

export async function loadProfileFromFirebase(uid: string): Promise<ProfileData | null> {
  if (!dbInstance) return null;
  try {
    const snap = await get(ref(dbInstance, `users/${uid}/profile`));
    if (snap.exists()) {
      return snap.val() as ProfileData;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveProfileToFirebase(
  uid: string,
  profile: ProfileData,
  email: string
): Promise<boolean> {
  if (!dbInstance) return false;
  try {
    await set(ref(dbInstance, `users/${uid}/profile`), {
      ...profile,
      email,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function publishRecognitionToFirebase(
  record: CredentialRecord
): Promise<boolean> {
  if (!dbInstance || !authInstance?.currentUser) return false;
  if (!isAdminEmail(authInstance.currentUser.email)) return false;
  try {
    await set(ref(dbInstance, `recognition/${record.id}`), {
      ...record,
      issuedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function lookupRecognitionFromFirebase(
  id: string
): Promise<CredentialRecord | null> {
  if (!dbInstance || !id.trim()) return null;
  try {
    const snap = await get(ref(dbInstance, `recognition/${id.trim()}`));
    if (!snap.exists()) return null;
    const val = snap.val() as Partial<CredentialRecord>;
    if (!val.name || !val.edition) return null;
    return {
      id: val.id ?? id.trim(),
      name: val.name,
      edition: val.edition,
      track: val.track ?? 'Aptitude + Soft Skills + DSA',
      score: val.score ?? 'Not published',
      date: val.date ?? '2027-01-31',
      prizeAmount: val.prizeAmount ?? CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted,
      title: val.title ?? 'Monthly Champion',
      issuedBy: val.issuedBy ?? 'Kapil · Authorised Signatory',
      status: val.status === 'revoked' ? 'revoked' : 'valid',
      source: 'firebase',
    };
  } catch {
    return null;
  }
}
