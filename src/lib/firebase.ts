import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  addDoc,
  collection,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import { CHAMPIONSHIP_CONFIG, type CredentialRecord } from '../data/championship';

// Supplied client Firebase configuration (Google Sign-In only)
const firebaseConfig = {
  apiKey: 'AIzaSyDEOdzVzaqKflsuH_NHbklZIQJlg9aAwOA',
  authDomain: 'digital-empowerment-bootcamp.firebaseapp.com',
  projectId: 'digital-empowerment-bootcamp',
  storageBucket: 'digital-empowerment-bootcamp.firebasestorage.app',
  messagingSenderId: '825499771558',
  appId: '1:825499771558:web:621e1417d40c012b678a67',
  measurementId: 'G-M2V9CJRE35',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;

try {
  appInstance = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  void setPersistence(authInstance, browserLocalPersistence).catch(() => {});
  firestoreInstance = getFirestore(appInstance);
} catch {
  appInstance = null;
  authInstance = null;
  firestoreInstance = null;
}

export const firebaseAuth = authInstance;
export const firebaseProjectId = firebaseConfig.projectId;

export function isAdminEmail(email: string | null | undefined): boolean {
  return String(email ?? '').trim().toLowerCase() === CHAMPIONSHIP_CONFIG.adminEmail;
}

export function isGoogleUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, (user) => {
    if (user && !isGoogleUser(user)) {
      // Strictly enforce Google-only accounts
      void signOut(authInstance!);
      callback(null);
      return;
    }
    callback(user);
  });
}

export async function signInWithGoogleAccount(): Promise<{ user?: User; error?: string }> {
  if (!authInstance) {
    return { error: 'Google authentication is unavailable in this browser environment.' };
  }
  try {
    const provider = new GoogleAuthProvider();
    provider.addScope('email');
    provider.addScope('profile');
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(authInstance, provider);
    if (!isGoogleUser(result.user)) {
      await signOut(authInstance);
      return { error: 'Only verified Google accounts are permitted to sign up or sign in.' };
    }

    if (firestoreInstance && result.user) {
      try {
        await addDoc(collection(firestoreInstance, 'users', result.user.uid, 'sessions'), {
          email: result.user.email ?? '',
          displayName: result.user.displayName ?? '',
          provider: 'google.com',
          signedInAt: serverTimestamp(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : '',
        });
      } catch {
        // Non-blocking if Firestore rules restrict session logging
      }
    }

    return { user: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-blocked') {
      return { error: 'Your browser blocked the Google sign-in popup. Please allow popups and try again.' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        error: `Add this domain (${typeof window !== 'undefined' ? window.location.hostname : 'current host'}) under Firebase Console → Authentication → Settings → Authorized domains in project "${firebaseConfig.projectId}".`,
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        error: `Enable the Google sign-in provider in Firebase Console → Authentication → Sign-in method for project "${firebaseConfig.projectId}".`,
      };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { error: 'Google sign-in was cancelled before completion.' };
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
  email: string;
}

export async function submitRegistrationToFirebase(
  user: User,
  payload: RegistrationPayload
): Promise<{ key?: string; error?: string }> {
  if (!firestoreInstance) {
    return { error: 'Database unavailable. Please try again shortly.' };
  }
  if (!isGoogleUser(user)) {
    return { error: 'Only verified Google accounts may submit a registration.' };
  }
  try {
    const docRef = await addDoc(collection(firestoreInstance, 'registrations'), {
      ...payload,
      uid: user.uid,
      email: user.email ?? '',
      authProvider: 'google.com',
      paymentStatus: 'pending_verification',
      submittedAt: serverTimestamp(),
    });
    return { key: docRef.id };
  } catch {
    return {
      error:
        'Could not save registration to Firestore. Confirm Firestore rules allow authenticated Google users to create documents in "registrations".',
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
  if (!firestoreInstance) return null;
  try {
    const snap = await getDoc(doc(firestoreInstance, 'users', uid));
    if (snap.exists()) {
      const data = snap.data() as { profile?: ProfileData };
      return data.profile ?? null;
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
  if (!firestoreInstance) return false;
  try {
    await setDoc(
      doc(firestoreInstance, 'users', uid),
      {
        email,
        authProvider: 'google.com',
        profile,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function publishRecognitionToFirebase(
  record: CredentialRecord
): Promise<boolean> {
  if (!firestoreInstance || !authInstance?.currentUser) return false;
  if (!isGoogleUser(authInstance.currentUser) || !isAdminEmail(authInstance.currentUser.email)) {
    return false;
  }
  try {
    await setDoc(doc(firestoreInstance, 'recognition', record.id), {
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
  if (!firestoreInstance || !id.trim()) return null;
  try {
    const snap = await getDoc(doc(firestoreInstance, 'recognition', id.trim()));
    if (!snap.exists()) return null;
    const val = snap.data() as Partial<CredentialRecord>;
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
