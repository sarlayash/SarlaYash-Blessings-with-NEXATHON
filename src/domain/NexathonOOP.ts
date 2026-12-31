import type { User } from 'firebase/auth';
import {
  CHAMPIONSHIP_CONFIG,
  type BadgeTier,
  type CredentialRecord,
  type OfficialBadge,
} from '../data/championship';

/**
 * Shared IST live date/time formatter encapsulated as a focused utility class.
 */
export class RoyalTimeService {
  static readonly TIMEZONE = 'Asia/Kolkata';

  static formatFullDateTime(dateInput: Date | number = new Date()): string {
    const date = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: RoyalTimeService.TIMEZONE,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
  }

  static formatShortDate(dateInput: Date | number = new Date()): string {
    const date = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: RoyalTimeService.TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  }

  static todayIso(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: RoyalTimeService.TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  }
}

export type SessionRole = 'guest' | 'participant' | 'admin';

export interface AccountAccessContract {
  canAccessAdminConsole(): boolean;
  canIssueCredentials(): boolean;
  canManageUsers(): boolean;
  canDownloadSpecimenArt(): boolean;
  canDownloadBadge(tier: BadgeTier, issuedRecords: CredentialRecord[]): boolean;
  canDownloadCredential(record: CredentialRecord | null, issuedRecords: CredentialRecord[]): boolean;
  getAllowedModules(): string[];
  getPrimaryActionLabel(adminViewActive: boolean): string;
}

/**
 * PILLAR 1 (ABSTRACTION) + PILLAR 2 (ENCAPSULATION)
 * Abstract base session encapsulating identity details behind private fields
 * and defining polymorphic role-authorization contracts for subclasses.
 */
export abstract class BaseAccountSession implements AccountAccessContract {
  readonly #uid: string;
  readonly #email: string;
  readonly #displayName: string;
  readonly #provider: string;
  readonly #createdAtMs: number;

  protected constructor(uid: string, email: string, displayName: string, provider: string) {
    this.#uid = uid;
    this.#email = email.trim().toLowerCase();
    this.#displayName = displayName.trim() || this.#email || 'Visitor';
    this.#provider = provider;
    this.#createdAtMs = Date.now();
  }

  get uid(): string {
    return this.#uid;
  }

  get email(): string {
    return this.#email;
  }

  get displayName(): string {
    return this.#displayName;
  }

  get provider(): string {
    return this.#provider;
  }

  get sessionStartedAtMs(): number {
    return this.#createdAtMs;
  }

  get isAuthenticated(): boolean {
    return this.role !== 'guest';
  }

  abstract get role(): SessionRole;
  abstract get roleBadgeLabel(): string;
  abstract canAccessAdminConsole(): boolean;
  abstract canIssueCredentials(): boolean;
  abstract canManageUsers(): boolean;
  abstract canDownloadSpecimenArt(): boolean;
  abstract canDownloadBadge(tier: BadgeTier, issuedRecords: CredentialRecord[]): boolean;
  abstract canDownloadCredential(
    record: CredentialRecord | null,
    issuedRecords: CredentialRecord[]
  ): boolean;
  abstract getAllowedModules(): string[];
  abstract getPrimaryActionLabel(adminViewActive: boolean): string;

  /**
   * Shared encapsulated ownership matcher — ensures a participant can ONLY
   * unlock credentials explicitly issued by Admin to their verified email or UID.
   */
  protected matchesIssuedOwner(record: CredentialRecord): boolean {
    if (record.status !== 'valid') return false;
    if (record.source !== 'firebase') return false;
    const ownerEmail = String(record.recipientEmail ?? '').trim().toLowerCase();
    const ownerUid = String(record.recipientUid ?? '').trim();
    return Boolean(
      (this.#uid && ownerUid && ownerUid === this.#uid) ||
        (this.#email && ownerEmail && ownerEmail === this.#email)
    );
  }
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Guest Session
 */
export class GuestSession extends BaseAccountSession {
  constructor() {
    super('', '', 'Guest Visitor', 'none');
  }

  get role(): SessionRole {
    return 'guest';
  }

  get roleBadgeLabel(): string {
    return 'Public Visitor';
  }

  canAccessAdminConsole(): boolean {
    return false;
  }

  canIssueCredentials(): boolean {
    return false;
  }

  canManageUsers(): boolean {
    return false;
  }

  canDownloadSpecimenArt(): boolean {
    return false;
  }

  canDownloadBadge(): boolean {
    return false;
  }

  canDownloadCredential(): boolean {
    return false;
  }

  getAllowedModules(): string[] {
    return ['public_showcase', 'verify_ledger_readonly', 'google_signin'];
  }

  getPrimaryActionLabel(): string {
    return 'Sign in with Google';
  }
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Verified Google Participant Session
 * Strictly isolated from admin issuance and unissued credential downloads.
 */
export class ParticipantAccountSession extends BaseAccountSession {
  constructor(user: User) {
    super(
      user.uid,
      user.email ?? '',
      user.displayName ?? user.email ?? 'Participant',
      'google.com'
    );
  }

  get role(): SessionRole {
    return 'participant';
  }

  get roleBadgeLabel(): string {
    return 'Verified Participant';
  }

  canAccessAdminConsole(): boolean {
    return false;
  }

  canIssueCredentials(): boolean {
    return false;
  }

  canManageUsers(): boolean {
    return false;
  }

  canDownloadSpecimenArt(): boolean {
    return false;
  }

  canDownloadBadge(tier: BadgeTier, issuedRecords: CredentialRecord[]): boolean {
    return issuedRecords.some((rec) => {
      if (!this.matchesIssuedOwner(rec)) return false;
      const recTier = rec.badgeTier ?? inferBadgeTierFromTitle(rec.title);
      return recTier === tier;
    });
  }

  canDownloadCredential(
    record: CredentialRecord | null,
    issuedRecords: CredentialRecord[]
  ): boolean {
    if (!record) return false;
    const matchInIssued = issuedRecords.find((item) => item.id === record.id);
    if (!matchInIssued) return false;
    return this.matchesIssuedOwner(matchInIssued);
  }

  getAllowedModules(): string[] {
    return [
      'public_showcase',
      'registration_portal',
      'payment_countdown',
      'notifications_inbox',
      'my_issued_credentials',
      'verify_ledger_readonly',
    ];
  }

  getPrimaryActionLabel(): string {
    return 'My Portal';
  }
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Verified Administrator Session
 * Full privileged authority isolated exclusively to kapilnarula27july@gmail.com.
 */
export class AdminAccountSession extends BaseAccountSession {
  readonly #authorizedEmail: string;

  constructor(user: User) {
    const email = String(user.email ?? '').trim().toLowerCase();
    if (email !== CHAMPIONSHIP_CONFIG.adminEmail.toLowerCase()) {
      throw new Error('Unauthorized attempt to construct AdminAccountSession.');
    }
    super(
      user.uid,
      email,
      user.displayName ?? 'Kapil (Administrator)',
      'google.com'
    );
    this.#authorizedEmail = email;
  }

  get role(): SessionRole {
    return 'admin';
  }

  get roleBadgeLabel(): string {
    return 'Authorised Administrator';
  }

  get authorizedEmail(): string {
    return this.#authorizedEmail;
  }

  canAccessAdminConsole(): boolean {
    return this.#authorizedEmail === CHAMPIONSHIP_CONFIG.adminEmail.toLowerCase();
  }

  canIssueCredentials(): boolean {
    return this.canAccessAdminConsole();
  }

  canManageUsers(): boolean {
    return this.canAccessAdminConsole();
  }

  canDownloadSpecimenArt(): boolean {
    return this.canAccessAdminConsole();
  }

  canDownloadBadge(): boolean {
    return this.canAccessAdminConsole();
  }

  canDownloadCredential(record: CredentialRecord | null): boolean {
    return Boolean(record && this.canAccessAdminConsole());
  }

  getAllowedModules(): string[] {
    return [
      'admin_command_center',
      'all_google_signups',
      'registrations_ledger',
      'editions_crud',
      'credential_issuance_studio',
      'prize_payouts',
      'announcements',
      'audit_log',
      'notifications_broadcast',
      'badge_exports',
      'banner_exports',
    ];
  }

  getPrimaryActionLabel(adminViewActive: boolean): string {
    return adminViewActive ? 'Public Site' : 'Admin Console';
  }
}

/**
 * Factory creating the exact polymorphic session subclass from Firebase Auth state.
 */
export class AccountSessionFactory {
  static fromFirebaseUser(user: User | null | undefined): BaseAccountSession {
    if (!user) return new GuestSession();
    const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
    if (!isGoogle) return new GuestSession();
    const email = String(user.email ?? '').trim().toLowerCase();
    if (email === CHAMPIONSHIP_CONFIG.adminEmail.toLowerCase()) {
      return new AdminAccountSession(user);
    }
    return new ParticipantAccountSession(user);
  }
}

export function inferBadgeTierFromTitle(title: string): BadgeTier {
  const lower = title.toLowerCase();
  if (lower.includes('champion')) return 'champion';
  if (lower.includes('finalist')) return 'finalist';
  if (lower.includes('distinction') || lower.includes('laureate')) return 'distinction';
  return 'contender';
}

/* ---------------- CREDENTIAL ARTIFACT OOP HIERARCHY ---------------- */

/**
 * PILLAR 1 (ABSTRACTION) + PILLAR 2 (ENCAPSULATION): Base Credential Artifact
 */
export abstract class BaseCredentialArtifact {
  readonly #id: string;
  readonly #recipientName: string;
  readonly #recipientEmail: string;
  readonly #issuedAtMs: number;
  readonly #issuedAtDisplay: string;
  readonly #status: 'valid' | 'revoked';

  protected constructor(params: {
    id: string;
    recipientName: string;
    recipientEmail?: string;
    issuedAtMs?: number;
    issuedAtDisplay?: string;
    status?: 'valid' | 'revoked';
  }) {
    this.#id = params.id;
    this.#recipientName = params.recipientName;
    this.#recipientEmail = (params.recipientEmail ?? '').trim().toLowerCase();
    this.#issuedAtMs = params.issuedAtMs ?? Date.now();
    this.#issuedAtDisplay =
      params.issuedAtDisplay ?? RoyalTimeService.formatFullDateTime(this.#issuedAtMs);
    this.#status = params.status ?? 'valid';
  }

  get id(): string {
    return this.#id;
  }

  get recipientName(): string {
    return this.#recipientName;
  }

  get recipientEmail(): string {
    return this.#recipientEmail;
  }

  get issuedAtMs(): number {
    return this.#issuedAtMs;
  }

  get issuedAtDisplay(): string {
    return this.#issuedAtDisplay;
  }

  get status(): 'valid' | 'revoked' {
    return this.#status;
  }

  abstract get artifactLabel(): string;
  abstract get exportFilename(): string;
  abstract isUnlockedFor(
    session: BaseAccountSession,
    issuedRecords: CredentialRecord[]
  ): boolean;
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Certificate Artifact
 */
export class CertificateArtifact extends BaseCredentialArtifact {
  readonly record: CredentialRecord;

  constructor(record: CredentialRecord) {
    super({
      id: record.id,
      recipientName: record.name,
      recipientEmail: record.recipientEmail,
      issuedAtMs: record.issuedAtMs,
      issuedAtDisplay: record.issuedAtDisplay,
      status: record.status,
    });
    this.record = record;
  }

  get artifactLabel(): string {
    return 'Certificate of Championship';
  }

  get exportFilename(): string {
    return `${this.id}-certificate.pdf`;
  }

  isUnlockedFor(
    session: BaseAccountSession,
    issuedRecords: CredentialRecord[]
  ): boolean {
    return session.canDownloadCredential(this.record, issuedRecords);
  }
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Letter of Recognition Artifact
 */
export class LetterOfRecognitionArtifact extends BaseCredentialArtifact {
  readonly record: CredentialRecord;

  constructor(record: CredentialRecord) {
    super({
      id: record.id,
      recipientName: record.name,
      recipientEmail: record.recipientEmail,
      issuedAtMs: record.issuedAtMs,
      issuedAtDisplay: record.issuedAtDisplay,
      status: record.status,
    });
    this.record = record;
  }

  get artifactLabel(): string {
    return 'Letter of Recognition';
  }

  get exportFilename(): string {
    return `${this.id}-letter-of-recognition.pdf`;
  }

  isUnlockedFor(
    session: BaseAccountSession,
    issuedRecords: CredentialRecord[]
  ): boolean {
    return session.canDownloadCredential(this.record, issuedRecords);
  }
}

/**
 * PILLAR 3 (INHERITANCE) + PILLAR 4 (POLYMORPHISM): Digital Badge Artifact
 */
export class DigitalBadgeArtifact extends BaseCredentialArtifact {
  readonly badge: OfficialBadge;

  constructor(badge: OfficialBadge, issuedRecord?: CredentialRecord) {
    super({
      id: issuedRecord?.id ?? `BADGE-${badge.id.toUpperCase()}`,
      recipientName: issuedRecord?.name ?? 'Pending Admin Issuance',
      recipientEmail: issuedRecord?.recipientEmail,
      issuedAtMs: issuedRecord?.issuedAtMs,
      issuedAtDisplay: issuedRecord?.issuedAtDisplay,
      status: issuedRecord?.status ?? 'valid',
    });
    this.badge = badge;
  }

  get artifactLabel(): string {
    return `${this.badge.title} Digital Badge`;
  }

  get exportFilename(): string {
    return `nexathon-badge-${this.badge.id}.png`;
  }

  isUnlockedFor(
    session: BaseAccountSession,
    issuedRecords: CredentialRecord[]
  ): boolean {
    return session.canDownloadBadge(this.badge.id, issuedRecords);
  }
}
