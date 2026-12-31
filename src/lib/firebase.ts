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
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp,
  writeBatch,
  type Firestore,
  type DocumentSnapshot,
  type QueryConstraint,
} from 'firebase/firestore';
import {
  CHAMPIONSHIP_CONFIG,
  DEFAULT_EDITIONS,
  type BadgeTier,
  type CredentialRecord,
  type EditionRecord,
  type PaymentStatus,
} from '../data/championship';
import { RoyalTimeService } from '../domain/NexathonOOP';
import { generateReceiptNumber, validateUtr } from './utr';

// Client Firebase configuration (Google Sign-In only)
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
export function getFirestoreDb(): Firestore | null {
  return firestoreInstance;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return String(email ?? '').trim().toLowerCase() === CHAMPIONSHIP_CONFIG.adminEmail;
}

export function isGoogleUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export function isVerifiedAdmin(user: User | null | undefined): boolean {
  return Boolean(user && isGoogleUser(user) && isAdminEmail(user.email));
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: 'admin' | 'participant' | 'system';
  action: string;
  target: string;
  details: string;
  createdAtMs: number;
}

export async function recordAuditLog(
  actorEmail: string,
  actorRole: 'admin' | 'participant' | 'system',
  action: string,
  target: string,
  details: string
): Promise<void> {
  if (!firestoreInstance) return;
  try {
    await addDoc(collection(firestoreInstance, 'audit_logs'), {
      actorEmail,
      actorRole,
      action,
      target,
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
      createdAtMs: Date.now(),
    });
  } catch {
    // Non-blocking when rules disallow client-side logging
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, (user) => {
    if (user && !isGoogleUser(user)) {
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
      const role = isAdminEmail(result.user.email) ? 'admin' : 'participant';
      const nowMs = Date.now();
      const userRef = doc(firestoreInstance, 'users', result.user.uid);
      try {
        const existingUser = await getDoc(userRef);
        const existingData = existingUser.exists()
          ? (existingUser.data() as Record<string, unknown>)
          : null;
        const signupAtMs =
          typeof existingData?.signupAtMs === 'number' ? existingData.signupAtMs : nowMs;
        const paymentDeadlineMs =
          typeof existingData?.paymentDeadlineMs === 'number'
            ? existingData.paymentDeadlineMs
            : signupAtMs + 24 * 60 * 60 * 1000;

        const hasImmutableFields = Boolean(
          existingData &&
            typeof existingData.signupAtMs === 'number' &&
            typeof existingData.paymentDeadlineMs === 'number' &&
            existingData.uid &&
            existingData.email &&
            existingData.role
        );

        const updatePayload: Record<string, unknown> = {
          displayName: (result.user.displayName ?? result.user.email ?? '').slice(0, 120),
          authProvider: 'google.com',
          lastSignInAtMs: nowMs,
          lastSignInAt: serverTimestamp(),
        };

        if (!hasImmutableFields) {
          updatePayload.uid = result.user.uid;
          updatePayload.email = (result.user.email ?? '').toLowerCase();
          updatePayload.role = role;
          updatePayload.signupAtMs = signupAtMs;
          updatePayload.paymentDeadlineMs = paymentDeadlineMs;
        }
        if (!existingData) {
          updatePayload.signupAt = serverTimestamp();
          updatePayload.blocked = false;
          updatePayload.hasSubmittedPayment = false;
          updatePayload.paymentConfirmed = false;
        }

        await setDoc(userRef, updatePayload, { merge: true });
      } catch (profileErr) {
        console.warn('[NEXATHON] Could not sync user profile:', profileErr);
      }
      try {
        await addDoc(collection(firestoreInstance, 'users', result.user.uid, 'sessions'), {
          email: result.user.email ?? '',
          displayName: result.user.displayName ?? '',
          provider: 'google.com',
          role,
          signedInAt: serverTimestamp(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : '',
        });
      } catch {
        // Non-blocking
      }
      void recordAuditLog(
        result.user.email ?? 'unknown',
        role,
        'SIGN_IN',
        result.user.uid,
        `${role === 'admin' ? 'Administrator' : 'Participant'} authenticated via Google.`
      );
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
        error: `Enable Google sign-in under Firebase Console → Authentication → Sign-in method for project "${firebaseConfig.projectId}".`,
      };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { error: 'Google sign-in was cancelled before completion.' };
    }
    return { error: 'Google sign-in could not be completed. Please try again.' };
  }
}

export async function signOutAccount(): Promise<void> {
  if (authInstance?.currentUser) {
    const u = authInstance.currentUser;
    void recordAuditLog(
      u.email ?? 'unknown',
      isAdminEmail(u.email) ? 'admin' : 'participant',
      'SIGN_OUT',
      u.uid,
      'User signed out cleanly.'
    );
  }
  if (authInstance) {
    await signOut(authInstance);
  }
}

export interface RegistrationPayload {
  fullName: string;
  mobile: string;
  country: string;
  institution: string;
  track: string;
  educationLevel: string;
  utr: string;
  receiptFileName?: string;
  receiptSizeBytes?: number;
  editionId: string;
  edition: string;
  fee: number;
  email: string;
}

export interface RegistrationRecord extends RegistrationPayload {
  id: string;
  uid: string;
  paymentStatus: PaymentStatus;
  submittedAtMs: number;
  verifiedBy?: string;
  verifiedAtMs?: number;
  verifiedAtDisplay?: string;
  receiptNumber?: string;
  adminNote?: string;
  score?: string;
  disqualified?: boolean;
}

export function sanitizeSerialId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 64);
}

export function sanitizeFileName(name?: string): string | undefined {
  if (!name) return undefined;
  const base = name.split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .trim()
    .slice(0, 120);
  return cleaned || undefined;
}

function toTimestampMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function fetchUserRegistrations(uid: string): Promise<RegistrationRecord[]> {
  if (!firestoreInstance || !uid) return [];
  const mapReg = (id: string, data: Record<string, unknown>): RegistrationRecord => ({
    id,
    uid: String(data.uid ?? uid),
    fullName: String(data.fullName ?? ''),
    mobile: String(data.mobile ?? ''),
    country: String(data.country ?? 'India'),
    institution: String(data.institution ?? ''),
    track: String(data.track ?? ''),
    educationLevel: String(data.educationLevel ?? ''),
    utr: String(data.utr ?? ''),
    receiptFileName: data.receiptFileName ? String(data.receiptFileName) : undefined,
    editionId: String(data.editionId ?? 'nexathon-2027-01'),
    edition: String(data.edition ?? CHAMPIONSHIP_CONFIG.edition),
    fee: Number(data.fee ?? CHAMPIONSHIP_CONFIG.registrationFee),
    email: String(data.email ?? ''),
    paymentStatus: (data.paymentStatus as PaymentStatus) ?? 'pending_verification',
    submittedAtMs: toTimestampMs(data.submittedAtMs ?? data.submittedAt),
    verifiedBy: data.verifiedBy ? String(data.verifiedBy) : undefined,
    verifiedAtMs: typeof data.verifiedAtMs === 'number' ? data.verifiedAtMs : undefined,
    verifiedAtDisplay: data.verifiedAtDisplay ? String(data.verifiedAtDisplay) : undefined,
    receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
    adminNote: data.adminNote ? String(data.adminNote) : undefined,
    score: data.score ? String(data.score) : undefined,
    disqualified: Boolean(data.disqualified),
  });

  try {
    const q = query(
      collection(firestoreInstance, 'registrations'),
      where('uid', '==', uid),
      orderBy('submittedAtMs', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapReg(d.id, d.data() as Record<string, unknown>));
  } catch {
    // Graceful fallback if composite index (uid + submittedAtMs) is not deployed yet
    try {
      const fallbackQ = query(
        collection(firestoreInstance, 'registrations'),
        where('uid', '==', uid),
        limit(50)
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => mapReg(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.submittedAtMs - a.submittedAtMs);
    } catch {
      return [];
    }
  }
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
    // Prevent duplicate seat submission for same user & edition
    const existingQ = query(
      collection(firestoreInstance, 'registrations'),
      where('uid', '==', user.uid),
      where('editionId', '==', payload.editionId),
      limit(1)
    );
    try {
      const existingSnap = await getDocs(existingQ);
      if (!existingSnap.empty) {
        return {
          error: `You already have a registration recorded for ${payload.edition}. Open "My Registrations" to track verification status.`,
        };
      }
    } catch {
      // Proceed if composite index is not created yet
    }

    // Enforce 5,000-registration capacity guard via server aggregation
    try {
      const countSnap = await getCountFromServer(
        query(
          collection(firestoreInstance, 'registrations'),
          where('editionId', '==', payload.editionId)
        )
      );
      if (countSnap.data().count >= CHAMPIONSHIP_CONFIG.maxCapacityPerEdition) {
        return {
          error: `${payload.edition} has reached the maximum capacity of ${CHAMPIONSHIP_CONFIG.maxCapacityPerEdition.toLocaleString()} registrations.`,
        };
      }
    } catch {
      // Proceed if count permission requires index/rules update
    }

    const utrCheck = validateUtr(payload.utr);
    if (!utrCheck.valid) {
      return { error: utrCheck.reason ?? 'Please enter a valid 12-digit UPI UTR reference.' };
    }
    const cleanUtr = utrCheck.normalized;

    const cleanFullName = payload.fullName.trim().slice(0, 120);
    if (!cleanFullName) {
      return { error: 'Full legal name is required for registration.' };
    }
    const numericFee = Number(payload.fee);
    const safeFee =
      Number.isFinite(numericFee) && numericFee >= 1 && numericFee <= 100000
        ? numericFee
        : CHAMPIONSHIP_CONFIG.registrationFee;
    const cleanReceiptName = sanitizeFileName(payload.receiptFileName);
    const cleanReceiptSize =
      typeof payload.receiptSizeBytes === 'number' &&
      Number.isFinite(payload.receiptSizeBytes) &&
      payload.receiptSizeBytes > 0
        ? Math.min(Math.round(payload.receiptSizeBytes), 2 * 1024 * 1024)
        : undefined;
    const cleanEditionId = payload.editionId.trim().slice(0, 64);
    const cleanEdition = payload.edition.trim().slice(0, 80);
    const cleanTrack = payload.track.trim().slice(0, 120);
    const cleanCountry = payload.country.trim().slice(0, 80);
    const cleanMobile = payload.mobile.trim().slice(0, 24);
    const cleanInstitution = payload.institution.trim().slice(0, 160);
    const cleanEducation = payload.educationLevel.trim().slice(0, 80);

    // Pre-check if this user already claimed this exact UTR
    try {
      const ownClaim = await getDoc(doc(firestoreInstance, 'utr_claims', cleanUtr));
      if (ownClaim.exists()) {
        return {
          error: `UTR ${cleanUtr} has already been submitted. Each UPI transaction reference can only be used once.`,
        };
      }
    } catch {
      // Claim may belong to another user; atomic batch below will enforce global uniqueness
    }

    const nowMs = Date.now();
    const regRef = doc(collection(firestoreInstance, 'registrations'));
    const claimRef = doc(firestoreInstance, 'utr_claims', cleanUtr);
    const docData: Record<string, unknown> = {
      fullName: cleanFullName,
      mobile: cleanMobile,
      country: cleanCountry,
      institution: cleanInstitution,
      track: cleanTrack,
      educationLevel: cleanEducation,
      editionId: cleanEditionId,
      edition: cleanEdition,
      fee: safeFee,
      utr: cleanUtr,
      uid: user.uid,
      email: (user.email ?? '').trim().toLowerCase(),
      authProvider: 'google.com',
      paymentStatus: 'pending_verification',
      submittedAt: serverTimestamp(),
      submittedAtMs: nowMs,
      disqualified: false,
    };
    if (cleanReceiptName) docData.receiptFileName = cleanReceiptName;
    if (cleanReceiptSize !== undefined) docData.receiptSizeBytes = cleanReceiptSize;

    // Atomically lock UTR globally and create registration in one commit
    const batch = writeBatch(firestoreInstance);
    batch.set(claimRef, {
      uid: user.uid,
      editionId: cleanEditionId,
      claimedAt: serverTimestamp(),
      claimedAtMs: nowMs,
    });
    batch.set(regRef, docData);
    await batch.commit();

    void recordAuditLog(
      user.email ?? 'unknown',
      'participant',
      'REGISTRATION_SUBMITTED',
      regRef.id,
      `${cleanEdition} · ${cleanTrack} · ${cleanCountry} · UTR ${cleanUtr}${cleanReceiptName ? ' · Screenshot attached' : ' · No screenshot (optional)'}`.slice(0, 400)
    );

    return { key: regRef.id };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      return {
        error:
          'This UTR could not be claimed — it may already be registered by another entry, or updated firestore.rules have not been published in digital-empowerment-bootcamp yet.',
      };
    }
    return {
      error:
        'Could not save registration to Firestore. Deploy the provided firestore.rules in project digital-empowerment-bootcamp.',
    };
  }
}

export interface ProfileData {
  name: string;
  awardName: string;
  mobile: string;
  country?: string;
  institution?: string;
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
    void recordAuditLog(email, isAdminEmail(email) ? 'admin' : 'participant', 'PROFILE_UPDATED', uid, `Award name set to ${profile.awardName}`);
    return true;
  } catch {
    return false;
  }
}

/* ---------------- SCALABLE ADMIN QUERIES (UP TO 5,000+ REGISTRATIONS) ---------------- */

export interface AdminStatsSummary {
  total: number;
  confirmed: number;
  pending: number;
  rejected: number;
  flagged: number;
  refunded: number;
  grossConfirmedRevenue: number;
}

export async function fetchAdminAggregatedStats(editionId?: string): Promise<AdminStatsSummary> {
  const empty: AdminStatsSummary = {
    total: 0,
    confirmed: 0,
    pending: 0,
    rejected: 0,
    flagged: 0,
    refunded: 0,
    grossConfirmedRevenue: 0,
  };
  if (!firestoreInstance) return empty;
  try {
    const col = collection(firestoreInstance, 'registrations');
    const baseFilter = editionId && editionId !== 'all' ? [where('editionId', '==', editionId)] : [];

    const [totalSnap, confirmedSnap, pendingSnap, rejectedSnap, flaggedSnap, refundedSnap] =
      await Promise.all([
        getCountFromServer(query(col, ...baseFilter)),
        getCountFromServer(query(col, ...baseFilter, where('paymentStatus', '==', 'confirmed'))),
        getCountFromServer(query(col, ...baseFilter, where('paymentStatus', '==', 'pending_verification'))),
        getCountFromServer(query(col, ...baseFilter, where('paymentStatus', '==', 'rejected'))),
        getCountFromServer(query(col, ...baseFilter, where('paymentStatus', '==', 'flagged'))),
        getCountFromServer(query(col, ...baseFilter, where('paymentStatus', '==', 'refunded'))),
      ]);

    const confirmed = confirmedSnap.data().count;
    return {
      total: totalSnap.data().count,
      confirmed,
      pending: pendingSnap.data().count,
      rejected: rejectedSnap.data().count,
      flagged: flaggedSnap.data().count,
      refunded: refundedSnap.data().count,
      grossConfirmedRevenue: confirmed * CHAMPIONSHIP_CONFIG.registrationFee,
    };
  } catch {
    return empty;
  }
}

export interface PaginatedRegistrationsResult {
  rows: RegistrationRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
  error?: string;
}

export async function fetchAdminRegistrationsPage(opts: {
  editionId?: string;
  statusFilter?: PaymentStatus | 'all';
  trackFilter?: string;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedRegistrationsResult> {
  if (!firestoreInstance) {
    return { rows: [], lastDoc: null, hasMore: false, error: 'Firestore unavailable.' };
  }
  const pageSize = opts.pageSize ?? 50;
  try {
    const constraints: QueryConstraint[] = [];
    if (opts.editionId && opts.editionId !== 'all') {
      constraints.push(where('editionId', '==', opts.editionId));
    }
    if (opts.statusFilter && opts.statusFilter !== 'all') {
      constraints.push(where('paymentStatus', '==', opts.statusFilter));
    }
    if (opts.trackFilter && opts.trackFilter !== 'all') {
      constraints.push(where('track', '==', opts.trackFilter));
    }
    constraints.push(orderBy('submittedAtMs', 'desc'));
    if (opts.cursor) {
      constraints.push(startAfter(opts.cursor));
    }
    constraints.push(limit(pageSize + 1));

    const snap = await getDocs(query(collection(firestoreInstance, 'registrations'), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

    const rows: RegistrationRecord[] = docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        uid: String(data.uid ?? ''),
        fullName: String(data.fullName ?? ''),
        mobile: String(data.mobile ?? ''),
        country: String(data.country ?? 'India'),
        institution: String(data.institution ?? ''),
        track: String(data.track ?? ''),
        educationLevel: String(data.educationLevel ?? ''),
        utr: String(data.utr ?? ''),
        receiptFileName: data.receiptFileName ? String(data.receiptFileName) : undefined,
        editionId: String(data.editionId ?? 'nexathon-2027-01'),
        edition: String(data.edition ?? CHAMPIONSHIP_CONFIG.edition),
        fee: Number(data.fee ?? CHAMPIONSHIP_CONFIG.registrationFee),
        email: String(data.email ?? ''),
        paymentStatus: (data.paymentStatus as PaymentStatus) ?? 'pending_verification',
        submittedAtMs: toTimestampMs(data.submittedAtMs ?? data.submittedAt),
        verifiedBy: data.verifiedBy ? String(data.verifiedBy) : undefined,
        verifiedAtMs: typeof data.verifiedAtMs === 'number' ? data.verifiedAtMs : undefined,
        verifiedAtDisplay: data.verifiedAtDisplay ? String(data.verifiedAtDisplay) : undefined,
        receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
        adminNote: data.adminNote ? String(data.adminNote) : undefined,
        score: data.score ? String(data.score) : undefined,
        disqualified: Boolean(data.disqualified),
      };
    });

    return {
      rows,
      lastDoc: docs.length ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch {
    return {
      rows: [],
      lastDoc: null,
      hasMore: false,
      error:
        'Query requires Firestore rules & indexes (firestore.rules + firestore.indexes.json) deployed in digital-empowerment-bootcamp.',
    };
  }
}

export async function searchRegistrationExact(term: string): Promise<RegistrationRecord[]> {
  if (!firestoreInstance || !term.trim()) return [];
  const clean = term.trim();
  const results = new Map<string, RegistrationRecord>();

  const parseDoc = (d: DocumentSnapshot): RegistrationRecord => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    return {
      id: d.id,
      uid: String(data.uid ?? ''),
      fullName: String(data.fullName ?? ''),
      mobile: String(data.mobile ?? ''),
      country: String(data.country ?? 'India'),
      institution: String(data.institution ?? ''),
      track: String(data.track ?? ''),
      educationLevel: String(data.educationLevel ?? ''),
      utr: String(data.utr ?? ''),
      receiptFileName: data.receiptFileName ? String(data.receiptFileName) : undefined,
      editionId: String(data.editionId ?? 'nexathon-2027-01'),
      edition: String(data.edition ?? CHAMPIONSHIP_CONFIG.edition),
      fee: Number(data.fee ?? CHAMPIONSHIP_CONFIG.registrationFee),
      email: String(data.email ?? ''),
      paymentStatus: (data.paymentStatus as PaymentStatus) ?? 'pending_verification',
      submittedAtMs: toTimestampMs(data.submittedAtMs ?? data.submittedAt),
      verifiedBy: data.verifiedBy ? String(data.verifiedBy) : undefined,
      verifiedAtMs: typeof data.verifiedAtMs === 'number' ? data.verifiedAtMs : undefined,
      verifiedAtDisplay: data.verifiedAtDisplay ? String(data.verifiedAtDisplay) : undefined,
      receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
      adminNote: data.adminNote ? String(data.adminNote) : undefined,
      score: data.score ? String(data.score) : undefined,
      disqualified: Boolean(data.disqualified),
    };
  };

  try {
    const col = collection(firestoreInstance, 'registrations');
    const queries = [
      getDocs(query(col, where('utr', '==', clean.toUpperCase()), limit(10))),
      getDocs(query(col, where('receiptNumber', '==', clean.toUpperCase()), limit(5))),
      getDocs(query(col, where('email', '==', clean.toLowerCase()), limit(10))),
      getDoc(doc(firestoreInstance, 'registrations', clean)),
    ];
    const [utrSnap, rcptSnap, emailSnap, idSnap] = await Promise.allSettled(queries);

    if (utrSnap.status === 'fulfilled' && 'docs' in utrSnap.value) {
      utrSnap.value.docs.forEach((d) => results.set(d.id, parseDoc(d)));
    }
    if (rcptSnap.status === 'fulfilled' && 'docs' in rcptSnap.value) {
      rcptSnap.value.docs.forEach((d) => results.set(d.id, parseDoc(d)));
    }
    if (emailSnap.status === 'fulfilled' && 'docs' in emailSnap.value) {
      emailSnap.value.docs.forEach((d) => results.set(d.id, parseDoc(d)));
    }
    if (idSnap.status === 'fulfilled' && 'exists' in idSnap.value && idSnap.value.exists()) {
      results.set(idSnap.value.id, parseDoc(idSnap.value));
    }
  } catch {
    return [];
  }
  return Array.from(results.values());
}

export interface StatusUpdateResult {
  ok: boolean;
  receiptNumber?: string;
  verifiedAtMs?: number;
  verifiedAtDisplay?: string;
}

export async function updateRegistrationStatusAdmin(
  adminUser: User,
  recordId: string,
  status: PaymentStatus,
  adminNote = '',
  score?: string
): Promise<StatusUpdateResult> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return { ok: false };
  try {
    const regRef = doc(firestoreInstance, 'registrations', recordId);
    const snap = await getDoc(regRef);
    const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const nowMs = Date.now();
    const verifiedAtDisplay = `${RoyalTimeService.formatFullDateTime(nowMs)} IST`;

    const existingReceipt =
      typeof existing.receiptNumber === 'string' && existing.receiptNumber.trim()
        ? existing.receiptNumber.trim()
        : undefined;
    const receiptNumber =
      status === 'confirmed' ? existingReceipt ?? generateReceiptNumber(nowMs) : existingReceipt;

    const patch: Record<string, unknown> = {
      paymentStatus: status,
      verifiedBy: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      verifiedAt: serverTimestamp(),
      verifiedAtMs: nowMs,
      verifiedAtDisplay,
      adminNote: adminNote.slice(0, 300),
    };
    if (receiptNumber) patch.receiptNumber = receiptNumber;
    if (score !== undefined) patch.score = score.slice(0, 30);

    await updateDoc(regRef, patch);

    const participantUid = String(existing.uid ?? '');
    const participantEmail = String(existing.email ?? '').toLowerCase();
    const participantName = String(existing.fullName ?? participantEmail ?? 'Participant');
    const edition = String(existing.edition ?? CHAMPIONSHIP_CONFIG.edition);
    const track = String(existing.track ?? '');
    const utr = String(existing.utr ?? '');
    const fee = Number(existing.fee ?? CHAMPIONSHIP_CONFIG.registrationFee);

    // Automatically unlock user standing & issue official receipt notification on confirmation
    if (status === 'confirmed' && participantUid) {
      try {
        await setDoc(
          doc(firestoreInstance, 'users', participantUid),
          {
            paymentConfirmed: true,
            hasSubmittedPayment: true,
            blocked: false,
            lastReceiptNumber: receiptNumber,
            lastVerifiedAtMs: nowMs,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Non-blocking if user profile doc was missing
      }

      try {
        await setDoc(doc(firestoreInstance, 'notifications', `receipt_${recordId}`), {
          recipientUid: participantUid,
          recipientEmail: participantEmail,
          kind: 'payment',
          title: `Payment Verified · Receipt ${receiptNumber}`,
          body: `Namaste ${participantName}, your INR ${fee} payment (UTR ${utr}) for ${edition}${track ? ` · ${track}` : ''} was verified on ${verifiedAtDisplay}. Receipt ${receiptNumber} is now ready to download in My Registrations. Your 24-hour auto-block timer is permanently cleared. Certificates, LORs, and Badges remain locked until issued separately by the Administrator.`,
          read: false,
          smsPreview: true,
          receiptNumber,
          registrationId: recordId,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking notification failure
      }

      try {
        await setDoc(doc(firestoreInstance, 'notifications', `admin_receipt_${recordId}`), {
          recipientUid: 'ADMIN',
          recipientEmail: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
          kind: 'admin_alert',
          title: `Auto-Receipt Issued: ${receiptNumber}`,
          body: `Verified ${participantName} (${participantEmail}) · UTR ${utr} · INR ${fee} · ${edition}. Receipt notification delivered to participant inbox.`,
          read: false,
          smsPreview: true,
          receiptNumber,
          registrationId: recordId,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking admin alert failure
      }

      void recordAuditLog(
        adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        'admin',
        'PAYMENT_VERIFIED_RECEIPT_ISSUED',
        recordId,
        `${receiptNumber} · ${participantEmail} · UTR ${utr} · INR ${fee} · ${verifiedAtDisplay}`
      );
    } else if (participantUid && (status === 'rejected' || status === 'flagged' || status === 'refunded')) {
      const statusTitleMap: Record<'rejected' | 'flagged' | 'refunded', string> = {
        rejected: 'Payment Verification Failed — Action Needed',
        flagged: 'Registration Flagged for Review',
        refunded: 'Payment Marked Refunded',
      };
      const statusBodyMap: Record<'rejected' | 'flagged' | 'refunded', string> = {
        rejected: `Your UTR ${utr} for ${edition} could not be verified${adminNote ? ` (${adminNote})` : ''}. Please check your UPI app and contact the administrator with a valid 12-digit transaction reference.`,
        flagged: `Your registration (UTR ${utr}) for ${edition} has been flagged for manual integrity review${adminNote ? `: ${adminNote}` : '.'}`,
        refunded: `Your INR ${fee} registration payment (UTR ${utr}) for ${edition} has been recorded as refunded${adminNote ? `: ${adminNote}` : '.'}`,
      };
      try {
        await addDoc(collection(firestoreInstance, 'notifications'), {
          recipientUid: participantUid,
          recipientEmail: participantEmail,
          kind: status === 'rejected' ? 'warning' : 'payment',
          title: statusTitleMap[status],
          body: statusBodyMap[status].slice(0, 580),
          read: false,
          smsPreview: true,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
      void recordAuditLog(
        adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        'admin',
        'PAYMENT_STATUS_UPDATED',
        recordId,
        `Status → ${status} · UTR ${utr}${adminNote ? ` · ${adminNote}` : ''}`
      );
    } else {
      void recordAuditLog(
        adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        'admin',
        'PAYMENT_STATUS_UPDATED',
        recordId,
        `Status → ${status}${adminNote ? ` · ${adminNote}` : ''}`
      );
    }

    return {
      ok: true,
      receiptNumber,
      verifiedAtMs: status === 'confirmed' ? nowMs : undefined,
      verifiedAtDisplay: status === 'confirmed' ? verifiedAtDisplay : undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function releaseUtrClaimAdmin(
  adminUser: User,
  utr: string,
  target?: { uid?: string; email?: string; edition?: string }
): Promise<boolean> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return false;
  const clean = utr.trim().toUpperCase();
  if (!clean) return false;
  const nowMs = Date.now();
  try {
    await deleteDoc(doc(firestoreInstance, 'utr_claims', clean));
    if (target?.uid) {
      try {
        await addDoc(collection(firestoreInstance, 'notifications'), {
          recipientUid: target.uid,
          recipientEmail: (target.email ?? '').trim().toLowerCase(),
          kind: 'warning',
          title: `UTR Released for Resubmission (${clean})`,
          body: `The administrator released your previous rejected payment reference ${clean}${target.edition ? ` for ${target.edition}` : ''}. You may now submit a corrected 12-digit UPI UTR reference.`,
          read: false,
          smsPreview: true,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking participant notification
      }
    }
    try {
      await addDoc(collection(firestoreInstance, 'notifications'), {
        recipientUid: 'ADMIN',
        recipientEmail: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        kind: 'admin_alert',
        title: `UTR Claim Released: ${clean}`,
        body: `Released UTR ${clean}${target?.email ? ` (${target.email})` : ''} so a corrected payment reference can be submitted.`,
        read: false,
        smsPreview: false,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking admin alert
    }
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'UTR_CLAIM_RELEASED',
      clean,
      'Released UTR claim so participant can submit a corrected entry.'
    );
    return true;
  } catch {
    return false;
  }
}

/* ---------------- EDITIONS ---------------- */

export async function fetchEditions(): Promise<EditionRecord[]> {
  if (!firestoreInstance) return DEFAULT_EDITIONS;
  try {
    const snap = await getDocs(query(collection(firestoreInstance, 'editions'), orderBy('examDate', 'asc'), limit(36)));
    if (snap.empty) return DEFAULT_EDITIONS;
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<EditionRecord, 'id'>),
      id: d.id,
    }));
  } catch {
    return DEFAULT_EDITIONS;
  }
}

export async function saveEditionAdmin(adminUser: User, edition: EditionRecord): Promise<boolean> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return false;
  try {
    await setDoc(doc(firestoreInstance, 'editions', edition.id), {
      ...edition,
      updatedBy: adminUser.email,
      updatedAt: serverTimestamp(),
    });
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'EDITION_SAVED',
      edition.id,
      `${edition.name} (${edition.status}) · Cap ${edition.maxCapacity} · Prize ₹${edition.prizeAmount}`
    );
    return true;
  } catch {
    return false;
  }
}

/* ---------------- ANNOUNCEMENTS ---------------- */

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'confirmed' | 'pending';
  editionId: string;
  createdAtMs: number;
  createdBy: string;
}

export async function fetchAnnouncements(): Promise<AnnouncementRecord[]> {
  if (!firestoreInstance) return [];
  try {
    const snap = await getDocs(
      query(collection(firestoreInstance, 'announcements'), orderBy('createdAtMs', 'desc'), limit(20))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AnnouncementRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function createAnnouncementAdmin(
  adminUser: User,
  payload: Omit<AnnouncementRecord, 'id' | 'createdAtMs' | 'createdBy'>
): Promise<AnnouncementRecord | null> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return null;
  try {
    const nowMs = Date.now();
    const ref = await addDoc(collection(firestoreInstance, 'announcements'), {
      ...payload,
      createdBy: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
    try {
      await setDoc(doc(firestoreInstance, 'notifications', `admin_ann_${ref.id}`), {
        recipientUid: 'ADMIN',
        recipientEmail: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        kind: 'broadcast',
        title: `Announcement Published: ${payload.title}`,
        body: `Live in participant notification inboxes (${payload.audience}): ${payload.message.slice(0, 420)}`,
        read: false,
        smsPreview: false,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking admin alert
    }
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'ANNOUNCEMENT_POSTED',
      ref.id,
      `${payload.title} (${payload.audience})`
    );
    return {
      id: ref.id,
      ...payload,
      createdAtMs: nowMs,
      createdBy: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
    };
  } catch {
    return null;
  }
}

/* ---------------- PRIZE PAYOUTS ---------------- */

export interface PayoutRecord {
  id: string;
  edition: string;
  winnerName: string;
  winnerEmail: string;
  upiId: string;
  amount: number;
  payoutUtr: string;
  status: 'scheduled' | 'disbursed' | 'held';
  updatedAtMs: number;
}

export async function fetchPayouts(): Promise<PayoutRecord[]> {
  if (!firestoreInstance) return [];
  try {
    const snap = await getDocs(
      query(collection(firestoreInstance, 'payouts'), orderBy('updatedAtMs', 'desc'), limit(50))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PayoutRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function savePayoutAdmin(
  adminUser: User,
  payout: Omit<PayoutRecord, 'id' | 'updatedAtMs'> & { id?: string }
): Promise<PayoutRecord | null> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return null;
  try {
    const nowMs = Date.now();
    const id = payout.id || `PAY-${nowMs}`;
    const record: PayoutRecord = {
      id,
      edition: payout.edition,
      winnerName: payout.winnerName,
      winnerEmail: payout.winnerEmail,
      upiId: payout.upiId,
      amount: payout.amount,
      payoutUtr: payout.payoutUtr,
      status: payout.status,
      updatedAtMs: nowMs,
    };
    await setDoc(doc(firestoreInstance, 'payouts', id), {
      ...record,
      recordedBy: adminUser.email,
      updatedAt: serverTimestamp(),
    });
    try {
      await setDoc(doc(firestoreInstance, 'notifications', `admin_payout_${id}_${nowMs}`), {
        recipientUid: 'ADMIN',
        recipientEmail: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        kind: 'payment',
        title: `Prize Payout ${record.status === 'disbursed' ? 'Disbursed' : 'Recorded'}: INR ${record.amount}`,
        body: `${record.winnerName} (${record.winnerEmail}) · ${record.edition} · UPI ${record.upiId}${record.payoutUtr ? ` · Ref ${record.payoutUtr}` : ''}.`,
        read: false,
        smsPreview: false,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking admin alert
    }
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'PAYOUT_RECORDED',
      id,
      `${record.edition} · ${record.winnerName} · ₹${record.amount} (${record.status})`
    );
    return record;
  } catch {
    return null;
  }
}

/* ---------------- CREDENTIALS / RECOGNITION ---------------- */

export async function publishRecognitionToFirebase(
  record: CredentialRecord
): Promise<boolean> {
  if (!firestoreInstance || !authInstance?.currentUser) return false;
  if (!isVerifiedAdmin(authInstance.currentUser)) return false;
  try {
    const nowMs = record.issuedAtMs ?? Date.now();
    const issuedAtDisplay =
      record.issuedAtDisplay ?? RoyalTimeService.formatFullDateTime(nowMs);
    const cleanEmail = (record.recipientEmail ?? '').trim().toLowerCase();
    const cleanUid = (record.recipientUid ?? '').trim();
    await setDoc(doc(firestoreInstance, 'recognition', record.id), {
      ...record,
      recipientEmail: cleanEmail,
      recipientUid: cleanUid,
      issuedAt: serverTimestamp(),
      issuedAtMs: nowMs,
      issuedAtDisplay,
    });
    if (cleanUid) {
      try {
        await setDoc(doc(firestoreInstance, 'notifications', `cred_issued_${record.id}`), {
          recipientUid: cleanUid,
          recipientEmail: cleanEmail,
          kind: 'credential',
          title: `Credential Issued · ${record.title}`,
          body: `Congratulations ${record.name}! Your official QR-verifiable credential (${record.id}) for ${record.edition} has been issued on ${issuedAtDisplay}. Download your Certificate, LOR, or Badge from the Credentials section.`,
          read: false,
          smsPreview: true,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking participant notification
      }
    }
    try {
      await setDoc(doc(firestoreInstance, 'notifications', `admin_cred_issued_${record.id}`), {
        recipientUid: 'ADMIN',
        recipientEmail: authInstance.currentUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        kind: 'credential',
        title: `Credential Published: ${record.id}`,
        body: `Issued ${record.title} to ${record.name} (${cleanEmail || 'no email'}) for ${record.edition}.`,
        read: false,
        smsPreview: false,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking admin alert
    }
    void recordAuditLog(
      authInstance.currentUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'CREDENTIAL_ISSUED',
      record.id,
      `${record.name} (${cleanEmail || 'no email'}) · ${record.title} · ${record.edition} · ${issuedAtDisplay}`
    );
    return true;
  } catch {
    return false;
  }
}

function parseCredentialDoc(id: string, val: Partial<CredentialRecord>): CredentialRecord {
  const issuedAtMs = typeof val.issuedAtMs === 'number' ? val.issuedAtMs : undefined;
  return {
    id: val.id ?? id,
    name: val.name ?? '',
    edition: val.edition ?? CHAMPIONSHIP_CONFIG.edition,
    track: val.track ?? 'Aptitude + Soft Skills + DSA',
    score: val.score ?? '—',
    date: val.date ?? RoyalTimeService.todayIso(),
    prizeAmount: val.prizeAmount ?? CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted,
    title: val.title ?? 'Monthly Champion',
    issuedBy: val.issuedBy ?? 'Kapil · Founder & Authorised Signatory',
    status: val.status === 'revoked' ? 'revoked' : 'valid',
    source: 'firebase',
    recipientEmail: val.recipientEmail ? String(val.recipientEmail).toLowerCase() : undefined,
    recipientUid: val.recipientUid ? String(val.recipientUid) : undefined,
    badgeTier: val.badgeTier as BadgeTier | undefined,
    issuedAtMs,
    issuedAtDisplay:
      val.issuedAtDisplay ??
      (issuedAtMs ? RoyalTimeService.formatFullDateTime(issuedAtMs) : undefined),
  };
}

export async function fetchAllRecognitionsAdmin(): Promise<CredentialRecord[]> {
  if (!firestoreInstance) return [];
  try {
    const snap = await getDocs(
      query(collection(firestoreInstance, 'recognition'), limit(200))
    );
    return snap.docs
      .map((d) => parseCredentialDoc(d.id, d.data() as Partial<CredentialRecord>))
      .sort((a, b) => (b.issuedAtMs ?? 0) - (a.issuedAtMs ?? 0));
  } catch {
    return [];
  }
}

/**
 * Loads ONLY credentials explicitly issued by Admin to this verified Google user.
 */
export async function fetchParticipantIssuedCredentials(
  uid: string,
  email: string
): Promise<CredentialRecord[]> {
  if (!firestoreInstance || (!uid && !email)) return [];
  const cleanEmail = email.trim().toLowerCase();
  const map = new Map<string, CredentialRecord>();
  try {
    const col = collection(firestoreInstance, 'recognition');
    const tasks: Promise<unknown>[] = [];
    if (uid) {
      tasks.push(
        getDocs(query(col, where('recipientUid', '==', uid), limit(30))).then((snap) => {
          snap.docs.forEach((d) => {
            const parsed = parseCredentialDoc(d.id, d.data() as Partial<CredentialRecord>);
            if (parsed.status === 'valid') map.set(parsed.id, parsed);
          });
        })
      );
    }
    if (cleanEmail) {
      tasks.push(
        getDocs(query(col, where('recipientEmail', '==', cleanEmail), limit(30))).then((snap) => {
          snap.docs.forEach((d) => {
            const parsed = parseCredentialDoc(d.id, d.data() as Partial<CredentialRecord>);
            if (parsed.status === 'valid') map.set(parsed.id, parsed);
          });
        })
      );
    }
    await Promise.allSettled(tasks);
    return Array.from(map.values()).sort((a, b) => (b.issuedAtMs ?? 0) - (a.issuedAtMs ?? 0));
  } catch {
    return [];
  }
}

export async function setRecognitionStatusAdmin(
  adminUser: User,
  id: string,
  status: 'valid' | 'revoked'
): Promise<boolean> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return false;
  const nowMs = Date.now();
  try {
    const ref = doc(firestoreInstance, 'recognition', id);
    const existingSnap = await getDoc(ref).catch(() => null);
    const existing = existingSnap?.exists()
      ? (existingSnap.data() as Partial<CredentialRecord>)
      : null;
    await updateDoc(ref, { status });
    const recipientUid = (existing?.recipientUid ?? '').trim();
    const recipientEmail = (existing?.recipientEmail ?? '').trim().toLowerCase();
    const credTitle = existing?.title ?? 'Credential';
    const recipientName = existing?.name ?? 'Participant';
    if (recipientUid) {
      try {
        await addDoc(collection(firestoreInstance, 'notifications'), {
          recipientUid,
          recipientEmail,
          kind: status === 'revoked' ? 'warning' : 'credential',
          title:
            status === 'revoked'
              ? `Credential Revoked (${id})`
              : `Credential Reinstated (${id})`,
          body:
            status === 'revoked'
              ? `Your ${credTitle} (${id}) issued to ${recipientName} has been revoked by the administrator. Public QR verification now reflects Revoked status.`
              : `Your ${credTitle} (${id}) issued to ${recipientName} has been reinstated and is active for QR verification and download.`,
          read: false,
          smsPreview: true,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking participant notification
      }
    }
    try {
      await addDoc(collection(firestoreInstance, 'notifications'), {
        recipientUid: 'ADMIN',
        recipientEmail: adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
        kind: 'credential',
        title: `Credential ${status === 'revoked' ? 'Revoked' : 'Reinstated'}: ${id}`,
        body: `${recipientName} (${recipientEmail || 'no email'}) · ${credTitle} status changed to ${status.toUpperCase()}.`,
        read: false,
        smsPreview: false,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking admin alert
    }
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      status === 'revoked' ? 'CREDENTIAL_REVOKED' : 'CREDENTIAL_REINSTATED',
      id,
      `Standing changed to ${status}`
    );
    return true;
  } catch {
    return false;
  }
}

export async function deleteAnnouncementAdmin(adminUser: User, id: string): Promise<boolean> {
  if (!firestoreInstance || !isVerifiedAdmin(adminUser)) return false;
  try {
    await deleteDoc(doc(firestoreInstance, 'announcements', id));
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      'ANNOUNCEMENT_DELETED',
      id,
      'Removed bulletin from public stream.'
    );
    return true;
  } catch {
    return false;
  }
}

export async function lookupRecognitionFromFirebase(
  id: string
): Promise<CredentialRecord | null> {
  const cleanId = sanitizeSerialId(id);
  if (!firestoreInstance || !cleanId) return null;
  try {
    const snap = await getDoc(doc(firestoreInstance, 'recognition', cleanId));
    if (!snap.exists()) return null;
    const val = snap.data() as Partial<CredentialRecord>;
    if (!val.name || !val.edition) return null;
    const full = parseCredentialDoc(snap.id, val);
    // Minimize PII exposure on public verification lookups
    return {
      ...full,
      recipientEmail: undefined,
      recipientUid: undefined,
    };
  } catch {
    return null;
  }
}

/* ---------------- AUDIT LOGS ---------------- */

export async function fetchAuditLogsAdmin(maxRows = 100): Promise<AuditLogEntry[]> {
  if (!firestoreInstance) return [];
  try {
    const snap = await getDocs(
      query(collection(firestoreInstance, 'audit_logs'), orderBy('createdAtMs', 'desc'), limit(maxRows))
    );
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        actorEmail: String(data.actorEmail ?? ''),
        actorRole: (data.actorRole as AuditLogEntry['actorRole']) ?? 'system',
        action: String(data.action ?? ''),
        target: String(data.target ?? ''),
        details: String(data.details ?? ''),
        createdAtMs: toTimestampMs(data.createdAtMs ?? data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export function exportSafeCsv(filename: string, headers: string[], rows: (string | number | undefined)[][]): void {
  const neutralize = (cell: string | number | undefined): string => {
    const str = String(cell ?? '');
    const isNumeric = typeof cell === 'number' && Number.isFinite(cell);
    const needsPrefix = isNumeric
      ? false
      : /^[\t\r\n]/.test(str) || /^[\s\u0000-\u001f]*[=+\-@|]/.test(str);
    const safe = needsPrefix ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(neutralize).join(','),
    ...rows.map((r) => r.map(neutralize).join(',')),
  ].join('\n');

  const safeFilename = sanitizeFileName(filename) ?? 'export.csv';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
