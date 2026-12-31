import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { CHAMPIONSHIP_CONFIG } from '../data/championship';
import { getFirestoreDb, isVerifiedAdmin, recordAuditLog } from './firebase';

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
export const ADMIN_CHANNEL = 'ADMIN';

export type NotificationKind =
  | 'welcome'
  | 'reminder'
  | 'warning'
  | 'blocked'
  | 'payment'
  | 'credential'
  | 'admin_alert'
  | 'broadcast'
  | 'test';

export interface InAppNotification {
  id: string;
  recipientUid: string; // user uid OR 'ADMIN'
  recipientEmail?: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdAtMs: number;
  smsPreview?: boolean;
}

export interface LearnerStanding {
  uid: string;
  email: string;
  displayName: string;
  signupAtMs: number;
  paymentDeadlineMs: number;
  hasSubmittedPayment: boolean;
  paymentConfirmed: boolean;
  blocked: boolean;
  blockedReason?: string;
  blockedAtMs?: number;
  isExemptAdmin?: boolean;
  remainingMs: number;
  statusLabel: 'admin' | 'confirmed' | 'pending_review' | 'unpaid_active' | 'blocked';
}

function buildStatusLabel(
  standing: Omit<LearnerStanding, 'remainingMs' | 'statusLabel'>
): Pick<LearnerStanding, 'remainingMs' | 'statusLabel'> {
  if (standing.isExemptAdmin) {
    return { remainingMs: 0, statusLabel: 'admin' };
  }
  if (standing.blocked) {
    return { remainingMs: 0, statusLabel: 'blocked' };
  }
  if (standing.paymentConfirmed) {
    return { remainingMs: 0, statusLabel: 'confirmed' };
  }
  if (standing.hasSubmittedPayment) {
    return { remainingMs: 0, statusLabel: 'pending_review' };
  }
  const remainingMs = Math.max(0, standing.paymentDeadlineMs - Date.now());
  return { remainingMs, statusLabel: remainingMs === 0 ? 'blocked' : 'unpaid_active' };
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '00h 00m 00s';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export async function createDeterministicNotification(
  id: string,
  payload: Omit<InAppNotification, 'id' | 'read' | 'createdAtMs'>
): Promise<InAppNotification | null> {
  const db = getFirestoreDb();
  const nowMs = Date.now();
  const record: InAppNotification = {
    id,
    ...payload,
    read: false,
    createdAtMs: nowMs,
  };
  if (!db) return record;
  try {
    const ref = doc(db, 'notifications', id);
    const existing = await getDoc(ref);
    if (existing.exists()) return null;
    await setDoc(ref, {
      ...record,
      createdAt: serverTimestamp(),
    });
    return record;
  } catch {
    return null;
  }
}

export async function sendAdHocNotification(
  payload: Omit<InAppNotification, 'id' | 'read' | 'createdAtMs'>
): Promise<InAppNotification> {
  const db = getFirestoreDb();
  const nowMs = Date.now();
  const fallback: InAppNotification = {
    id: `local-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    ...payload,
    read: false,
    createdAtMs: nowMs,
  };
  if (!db) return fallback;
  try {
    const ref = await addDoc(collection(db, 'notifications'), {
      ...payload,
      read: false,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
    return {
      ...fallback,
      id: ref.id,
    };
  } catch {
    return fallback;
  }
}

export async function fetchNotificationsForUser(
  uid: string,
  isAdmin: boolean
): Promise<InAppNotification[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const channel = isAdmin ? ADMIN_CHANNEL : uid;
  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): InAppNotification => {
    const data = d.data();
    return {
      id: d.id,
      recipientUid: String(data.recipientUid ?? channel),
      recipientEmail: data.recipientEmail ? String(data.recipientEmail) : undefined,
      kind: (data.kind as NotificationKind) ?? 'broadcast',
      title: String(data.title ?? ''),
      body: String(data.body ?? ''),
      read: Boolean(data.read),
      createdAtMs: Number(data.createdAtMs ?? Date.now()),
      smsPreview: Boolean(data.smsPreview),
    };
  };

  let personal: InAppNotification[] = [];
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', channel),
      orderBy('createdAtMs', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    personal = snap.docs.map((d) => mapDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }));
  } catch (err) {
    // Graceful fallback if the composite index (recipientUid + createdAtMs) is not deployed yet
    try {
      const fallbackQ = query(
        collection(db, 'notifications'),
        where('recipientUid', '==', channel),
        limit(50)
      );
      const snap = await getDocs(fallbackQ);
      personal = snap.docs
        .map((d) => mapDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (fallbackErr) {
      console.warn('[NEXATHON] Failed to fetch notifications:', err, fallbackErr);
      personal = [];
    }
  }

  // Merge recent public announcements so participants see live broadcasts inside their inbox
  if (!isAdmin) {
    try {
      const annSnap = await getDocs(
        query(collection(db, 'announcements'), orderBy('createdAtMs', 'desc'), limit(10))
      );
      let readAnnIds: string[] = [];
      try {
        const raw = typeof window !== 'undefined' ? window.localStorage.getItem('nexathon_read_ann') : null;
        if (raw) readAnnIds = JSON.parse(raw) as string[];
      } catch {
        readAnnIds = [];
      }
      const broadcasts: InAppNotification[] = annSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const annId = `ann-${d.id}`;
        return {
          id: annId,
          recipientUid: uid,
          kind: 'broadcast',
          title: `Announcement: ${String(data.title ?? 'Official Bulletin')}`,
          body: String(data.message ?? ''),
          read: readAnnIds.includes(annId),
          createdAtMs: Number(data.createdAtMs ?? Date.now()),
        };
      });
      return [...personal, ...broadcasts].sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch {
      return personal;
    }
  }

  return personal;
}

export async function markNotificationRead(id: string): Promise<void> {
  if (id.startsWith('local-')) return;
  if (id.startsWith('ann-')) {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('nexathon_read_ann') : null;
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      if (!list.includes(id)) {
        list.push(id);
        window.localStorage.setItem('nexathon_read_ann', JSON.stringify(list.slice(-50)));
      }
    } catch {
      // ignore storage restrictions
    }
    return;
  }
  const db = getFirestoreDb();
  if (!db) return;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch {
    // Non-blocking
  }
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  await Promise.allSettled(ids.map((id) => markNotificationRead(id)));
}

export async function evaluateLearnerAccount(user: User): Promise<LearnerStanding> {
  const isAdmin = isVerifiedAdmin(user);
  const nowMs = Date.now();

  if (isAdmin) {
    return {
      uid: user.uid,
      email: user.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      displayName: user.displayName ?? 'Administrator',
      signupAtMs: nowMs,
      paymentDeadlineMs: nowMs,
      hasSubmittedPayment: true,
      paymentConfirmed: true,
      blocked: false,
      isExemptAdmin: true,
      remainingMs: 0,
      statusLabel: 'admin',
    };
  }

  const db = getFirestoreDb();
  let signupAtMs = nowMs;
  let paymentDeadlineMs = nowMs + TWENTY_FOUR_HOURS_MS;
  let blocked = false;
  let blockedReason = '';
  let blockedAtMs: number | undefined;
  let hasSubmittedPayment = false;
  let paymentConfirmed = false;

  if (db) {
    const userRef = doc(db, 'users', user.uid);
    let isNewSignup = false;

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        signupAtMs =
          typeof data.signupAtMs === 'number'
            ? data.signupAtMs
            : typeof data.lastSignInAtMs === 'number'
            ? data.lastSignInAtMs
            : nowMs;
        paymentDeadlineMs =
          typeof data.paymentDeadlineMs === 'number'
            ? data.paymentDeadlineMs
            : signupAtMs + TWENTY_FOUR_HOURS_MS;
        paymentConfirmed = Boolean(data.paymentConfirmed);
        hasSubmittedPayment = Boolean(data.hasSubmittedPayment) || paymentConfirmed;
        blocked = paymentConfirmed ? false : Boolean(data.blocked);
        blockedReason = data.blockedReason ? String(data.blockedReason) : '';
        blockedAtMs = data.blockedAtMs ? Number(data.blockedAtMs) : undefined;
        // Backfill missing metadata for legacy user docs once so Admin always sees them
        if (typeof data.signupAtMs !== 'number' || typeof data.paymentDeadlineMs !== 'number') {
          isNewSignup = false;
          await setDoc(
            userRef,
            {
              displayName: String(user.displayName ?? data.displayName ?? user.email ?? '').slice(0, 120),
              authProvider: 'google.com',
              ...(typeof data.signupAtMs !== 'number' ? { signupAtMs } : {}),
              ...(typeof data.paymentDeadlineMs !== 'number' ? { paymentDeadlineMs } : {}),
            },
            { merge: true }
          );
        }
      } else {
        isNewSignup = true;
        await setDoc(
          userRef,
          {
            uid: user.uid,
            email: (user.email ?? '').toLowerCase(),
            displayName: (user.displayName ?? '').slice(0, 120),
            authProvider: 'google.com',
            signupAtMs,
            signupAt: serverTimestamp(),
            paymentDeadlineMs,
            blocked: false,
            hasSubmittedPayment: false,
            paymentConfirmed: false,
          },
          { merge: true }
        );
      }
    } catch {
      // Fall through gracefully
    }

    // Check participant's real registration/payment status
    try {
      const regSnap = await getDocs(
        query(collection(db, 'registrations'), where('uid', '==', user.uid), limit(10))
      );
      if (!regSnap.empty) {
        hasSubmittedPayment = true;
        paymentConfirmed = regSnap.docs.some(
          (d) => (d.data() as { paymentStatus?: string }).paymentStatus === 'confirmed'
        );
      }
    } catch {
      // Ignore if rules pending
    }

    // Sync non-admin-restricted presence & submitted flag (paymentConfirmed is strictly admin-controlled)
    try {
      await setDoc(
        userRef,
        {
          ...(hasSubmittedPayment ? { hasSubmittedPayment: true } : {}),
          lastSeenAtMs: nowMs,
        },
        { merge: true }
      );
    } catch (syncErr) {
      console.warn('[NEXATHON] Presence sync skipped:', syncErr);
    }

    // Guaranteed idempotent welcome + admin signup notification (fixes missed alerts when
    // signInWithGoogleAccount creates users/{uid} before evaluateLearnerAccount runs)
    const createdWelcome = await createDeterministicNotification(`welcome_${user.uid}`, {
      recipientUid: user.uid,
      recipientEmail: user.email ?? '',
      kind: 'welcome',
      title: 'Welcome to NEXATHON — 24-Hour Payment Window Started',
      body: `Complete your ${CHAMPIONSHIP_CONFIG.registrationFeeFormatted} UPI registration to ${CHAMPIONSHIP_CONFIG.upiId} within 24 hours to lock your seat for the ${CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} monthly championship. Unpaid accounts are automatically blocked permanently after 24 hours.`,
      smsPreview: true,
    });

    await createDeterministicNotification(`admin_signup_${user.uid}`, {
      recipientUid: ADMIN_CHANNEL,
      recipientEmail: CHAMPIONSHIP_CONFIG.adminEmail,
      kind: 'admin_alert',
      title: `New Learner Signed Up: ${user.displayName ?? user.email}`,
      body: `${user.email} registered via Google. 24-hour payment deadline expires at ${new Date(paymentDeadlineMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.`,
    });

    if (isNewSignup || createdWelcome) {
      void recordAuditLog(
        user.email ?? 'unknown',
        'participant',
        'NEW_SIGNUP',
        user.uid,
        `24-hour payment window initialized (deadline ${new Date(paymentDeadlineMs).toISOString()})`
      );
    }

    // Auto-reminders & permanent block enforcement
    if (!hasSubmittedPayment && !paymentConfirmed && !blocked) {
      const remainingMs = paymentDeadlineMs - nowMs;

      if (remainingMs <= 0) {
        blocked = true;
        blockedReason = 'Payment not completed within 24 hours of sign-up.';
        blockedAtMs = nowMs;

        try {
          await setDoc(
            userRef,
            {
              blocked: true,
              blockedReason,
              blockedAtMs: nowMs,
              blockedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // Non-blocking
        }

        await createDeterministicNotification(`blocked_${user.uid}`, {
          recipientUid: user.uid,
          recipientEmail: user.email ?? '',
          kind: 'blocked',
          title: 'Account Permanently Blocked — Payment Deadline Missed',
          body: 'Your NEXATHON account was permanently blocked because payment was not completed within 24 hours of sign-up. Contact the championship administrator if you completed payment before the deadline.',
          smsPreview: true,
        });

        await createDeterministicNotification(`admin_blocked_${user.uid}`, {
          recipientUid: ADMIN_CHANNEL,
          recipientEmail: CHAMPIONSHIP_CONFIG.adminEmail,
          kind: 'admin_alert',
          title: `Auto-Blocked (24h Unpaid): ${user.displayName ?? user.email}`,
          body: `${user.email} did not complete payment within 24 hours of sign-up and has been permanently blocked.`,
        });

        void recordAuditLog(
          user.email ?? 'unknown',
          'participant',
          'AUTO_BLOCKED_24H',
          user.uid,
          `${user.email} permanently blocked after 24h without payment.`
        );
      } else if (remainingMs <= 60 * 60 * 1000) {
        await createDeterministicNotification(`rem_1h_${user.uid}`, {
          recipientUid: user.uid,
          recipientEmail: user.email ?? '',
          kind: 'warning',
          title: 'Final 1-Hour Warning — Complete Payment Now',
          body: `Less than 1 hour remains before your account is permanently blocked. Pay ${CHAMPIONSHIP_CONFIG.registrationFeeFormatted} to ${CHAMPIONSHIP_CONFIG.upiId} and submit your UTR immediately.`,
          smsPreview: true,
        });
      } else if (remainingMs <= 6 * 60 * 60 * 1000) {
        await createDeterministicNotification(`rem_6h_${user.uid}`, {
          recipientUid: user.uid,
          recipientEmail: user.email ?? '',
          kind: 'warning',
          title: '6-Hour Payment Reminder',
          body: `Only a few hours remain in your 24-hour sign-up window. Submit your ${CHAMPIONSHIP_CONFIG.registrationFeeFormatted} UPI UTR to avoid permanent blocking.`,
          smsPreview: true,
        });
      } else if (remainingMs <= 12 * 60 * 60 * 1000) {
        await createDeterministicNotification(`rem_12h_${user.uid}`, {
          recipientUid: user.uid,
          recipientEmail: user.email ?? '',
          kind: 'reminder',
          title: '12-Hour Payment Reminder',
          body: `Halfway through your 24-hour window. Complete ${CHAMPIONSHIP_CONFIG.registrationFeeFormatted} UPI payment to confirm eligibility for the ${CHAMPIONSHIP_CONFIG.monthlyPrizeFormatted} monthly championship.`,
          smsPreview: true,
        });
      }
    }
  }

  const base = {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? user.email ?? 'Learner',
    signupAtMs,
    paymentDeadlineMs,
    hasSubmittedPayment,
    paymentConfirmed,
    blocked,
    blockedReason,
    blockedAtMs,
  };
  return { ...base, ...buildStatusLabel(base) };
}

async function fetchAllDocsByDocumentId(
  collectionName: 'users' | 'registrations',
  batchSize = 500,
  maxDocs = 10000
): Promise<QueryDocumentSnapshot[]> {
  const db = getFirestoreDb();
  if (!db) return [];
  const results: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | null = null;

  while (results.length < maxDocs) {
    const constraints: QueryConstraint[] = cursor
      ? [orderBy(documentId()), startAfter(cursor), limit(batchSize)]
      : [orderBy(documentId()), limit(batchSize)];
    const snap: QuerySnapshot = await getDocs(
      query(collection(db, collectionName), ...constraints)
    );
    if (snap.empty) break;
    results.push(...snap.docs);
    if (snap.docs.length < batchSize) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return results;
}

export interface LearnerStandingsResult {
  standings: LearnerStanding[];
  error?: string;
}

export async function fetchLearnerStandingsWithMeta(): Promise<LearnerStandingsResult> {
  const db = getFirestoreDb();
  if (!db) {
    return { standings: [], error: 'Firestore database is unavailable in this browser session.' };
  }
  const errors: string[] = [];

  try {
    // Paginate by documentId() so ZERO docs missing signupAtMs are ever dropped,
    // and scale seamlessly past 500 up to 10,000+ Google sign-ups and registrations.
    const [usersRes, regsRes] = await Promise.allSettled([
      fetchAllDocsByDocumentId('users', 500, 10000),
      fetchAllDocsByDocumentId('registrations', 500, 10000),
    ]);

    if (usersRes.status === 'rejected') {
      const msg = (usersRes.reason as { message?: string })?.message ?? 'Could not read users ledger.';
      errors.push(`Users ledger: ${msg}`);
    }
    if (regsRes.status === 'rejected') {
      const msg =
        (regsRes.reason as { message?: string })?.message ?? 'Could not read registrations ledger.';
      errors.push(`Registrations ledger: ${msg}`);
    }

    const regByUid = new Map<
      string,
      { submitted: boolean; confirmed: boolean; email: string; name: string; submittedAtMs: number }
    >();
    if (regsRes.status === 'fulfilled') {
      regsRes.value.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        const uid = String(data.uid ?? '');
        if (!uid) return;
        const prev = regByUid.get(uid);
        const confirmed = String(data.paymentStatus ?? '') === 'confirmed';
        regByUid.set(uid, {
          submitted: true,
          confirmed: Boolean(prev?.confirmed || confirmed),
          email: String(data.email ?? prev?.email ?? '').toLowerCase(),
          name: String(data.fullName ?? prev?.name ?? ''),
          submittedAtMs:
            typeof data.submittedAtMs === 'number'
              ? data.submittedAtMs
              : prev?.submittedAtMs ?? Date.now(),
        });
      });
    }

    const byUid = new Map<string, LearnerStanding>();
    if (usersRes.status === 'fulfilled') {
      usersRes.value.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        const regInfo = regByUid.get(d.id);
        const signupAtMs =
          typeof data.signupAtMs === 'number'
            ? data.signupAtMs
            : typeof data.lastSignInAtMs === 'number'
            ? data.lastSignInAtMs
            : regInfo?.submittedAtMs ?? Date.now();
        const paymentDeadlineMs =
          typeof data.paymentDeadlineMs === 'number'
            ? data.paymentDeadlineMs
            : signupAtMs + TWENTY_FOUR_HOURS_MS;
        const email = String(data.email ?? regInfo?.email ?? '').toLowerCase();
        const base = {
          uid: d.id,
          email,
          displayName: String(data.displayName ?? regInfo?.name ?? email ?? 'Google User'),
          signupAtMs,
          paymentDeadlineMs,
          hasSubmittedPayment: Boolean(data.hasSubmittedPayment || regInfo?.submitted),
          paymentConfirmed: Boolean(data.paymentConfirmed || regInfo?.confirmed),
          blocked: Boolean(data.blocked),
          blockedReason: data.blockedReason ? String(data.blockedReason) : undefined,
          blockedAtMs: data.blockedAtMs ? Number(data.blockedAtMs) : undefined,
          isExemptAdmin: email === CHAMPIONSHIP_CONFIG.adminEmail.toLowerCase(),
        };
        byUid.set(d.id, { ...base, ...buildStatusLabel(base) });
      });
    }

    // Merge any registrations whose user doc wasn't returned yet
    regByUid.forEach((reg, uid) => {
      if (byUid.has(uid)) return;
      const signupAtMs = reg.submittedAtMs;
      const base = {
        uid,
        email: reg.email,
        displayName: reg.name || reg.email || 'Google User',
        signupAtMs,
        paymentDeadlineMs: signupAtMs + TWENTY_FOUR_HOURS_MS,
        hasSubmittedPayment: true,
        paymentConfirmed: reg.confirmed,
        blocked: false,
        isExemptAdmin: reg.email === CHAMPIONSHIP_CONFIG.adminEmail.toLowerCase(),
      };
      byUid.set(uid, { ...base, ...buildStatusLabel(base) });
    });

    const standings = Array.from(byUid.values()).sort((a, b) => b.signupAtMs - a.signupAtMs);
    return {
      standings,
      error: errors.length ? `${errors.join(' · ')} Ensure latest firestore.rules are deployed.` : undefined,
    };
  } catch (err) {
    const msg = (err as { message?: string })?.message ?? 'Unexpected error reading learner standings.';
    console.warn('[NEXATHON] fetchLearnerStandingsWithMeta failed:', err);
    return { standings: [], error: msg };
  }
}

export async function fetchLearnerStandingsAdmin(): Promise<LearnerStanding[]> {
  const { standings } = await fetchLearnerStandingsWithMeta();
  return standings;
}

export async function setLearnerBlockedAdmin(
  adminUser: User,
  targetUid: string,
  targetEmail: string,
  blocked: boolean,
  reason = 'Administrator manual standing update.'
): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db || !isVerifiedAdmin(adminUser)) return false;
  try {
    await setDoc(
      doc(db, 'users', targetUid),
      {
        blocked,
        blockedReason: blocked ? reason : '',
        blockedAtMs: blocked ? Date.now() : null,
      },
      { merge: true }
    );
    await sendAdHocNotification({
      recipientUid: targetUid,
      recipientEmail: targetEmail,
      kind: blocked ? 'blocked' : 'payment',
      title: blocked ? 'Account Blocked by Administrator' : 'Account Reinstated by Administrator',
      body: blocked
        ? `Your account has been permanently blocked: ${reason}`
        : 'Your NEXATHON account access has been reinstated by the administrator.',
      smsPreview: true,
    });
    void recordAuditLog(
      adminUser.email ?? CHAMPIONSHIP_CONFIG.adminEmail,
      'admin',
      blocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED',
      targetUid,
      `${targetEmail} · ${reason}`
    );
    return true;
  } catch {
    return false;
  }
}

export async function run24hBlockSweepAdmin(adminUser: User): Promise<number> {
  if (!isVerifiedAdmin(adminUser)) return 0;
  const standings = await fetchLearnerStandingsAdmin();
  const nowMs = Date.now();
  let blockedCount = 0;

  for (const s of standings) {
    if (
      !s.isExemptAdmin &&
      !s.blocked &&
      !s.hasSubmittedPayment &&
      !s.paymentConfirmed &&
      nowMs >= s.paymentDeadlineMs
    ) {
      const ok = await setLearnerBlockedAdmin(
        adminUser,
        s.uid,
        s.email,
        true,
        'Auto-blocked: no payment completed within 24 hours of sign-up.'
      );
      if (ok) blockedCount++;
    }
  }
  return blockedCount;
}

export async function notifyAdminPaymentSubmitted(
  user: User,
  edition: string,
  utr: string
): Promise<void> {
  await sendAdHocNotification({
    recipientUid: ADMIN_CHANNEL,
    recipientEmail: CHAMPIONSHIP_CONFIG.adminEmail,
    kind: 'payment',
    title: `Payment Submitted: ${user.displayName ?? user.email}`,
    body: `${user.email} submitted UTR ${utr} for ${edition}. Review in the Registrations queue.`,
  });

  await sendAdHocNotification({
    recipientUid: user.uid,
    recipientEmail: user.email ?? '',
    kind: 'payment',
    title: 'Payment Reference Received — Verification Underway',
    body: `We received UTR ${utr} for ${edition}. Your 24-hour auto-block timer is paused while the administrator verifies your payment.`,
    smsPreview: true,
  });
}
