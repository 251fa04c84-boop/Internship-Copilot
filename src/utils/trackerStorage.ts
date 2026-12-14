import { ApplicationStatus, TrackedApplication } from '../types/internpilot';

export const TRACKER_STORAGE_KEY = 'internpilot_tracker_v2';
export const LEGACY_TRACKER_STORAGE_KEY = 'internpilot_tracker_v1';

export const VALID_STATUSES: ApplicationStatus[] = [
  'Saved',
  'Applied',
  'Interview',
  'Rejected',
  'Offer',
];

export interface TrackerLoadResult {
  items: TrackedApplication[];
  corrupted: boolean;
  errorMessage?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined') return window.localStorage;
  } catch {
    // Some privacy/security contexts throw while accessing the localStorage getter.
  }
  return null;
}

/**
 * Creates a storage view isolated to one authenticated Supabase user.
 * Existing unscoped v1/v2 records are deliberately not migrated or exposed:
 * their owner cannot be established safely. They remain untouched in storage.
 */
export function createUserScopedTrackerStorage(
  userId: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): StorageLike | null {
  if (!userId || !storage || !userId.trim()) return null;
  const namespace = `:user:${encodeURIComponent(userId.trim())}`;
  const scopedKey = (key: string) => `${key}${namespace}`;
  return {
    getItem: (key) => storage.getItem(scopedKey(key)),
    setItem: (key, value) => storage.setItem(scopedKey(key), value),
    removeItem: (key) => storage.removeItem(scopedKey(key)),
  };
}

export const MAX_TRACKED_APPLICATIONS = 250;
const MAX_TRACKER_STORAGE_CHARS = 1_500_000;
const MAX_TRACKER_ID_LENGTH = 128;
const MAX_TRACKER_COMPANY_LENGTH = 160;
const MAX_TRACKER_ROLE_LENGTH = 160;

function isValidTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 40 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isValidOptionalDate(value: unknown): boolean {
  if (value === undefined || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidOptionalUrl(value: unknown): boolean {
  if (value === undefined || value === '') return true;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidOptionalNotes(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && value.length <= 2000);
}

function normalizeOptionalDate(value: string | undefined): string | undefined {
  return value && isValidOptionalDate(value) ? value : undefined;
}

function normalizeOptionalUrl(value: string | undefined): string | undefined {
  return value && isValidOptionalUrl(value) ? value.trim() : undefined;
}

function isValidTrackedItem(item: unknown): item is TrackedApplication {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    candidate.id.length <= MAX_TRACKER_ID_LENGTH &&
    typeof candidate.company === 'string' &&
    candidate.company.trim().length > 0 &&
    candidate.company.length <= MAX_TRACKER_COMPANY_LENGTH &&
    typeof candidate.role === 'string' &&
    candidate.role.trim().length > 0 &&
    candidate.role.length <= MAX_TRACKER_ROLE_LENGTH &&
    typeof candidate.score === 'number' &&
    Number.isFinite(candidate.score) &&
    candidate.score >= 0 &&
    candidate.score <= 100 &&
    typeof candidate.status === 'string' &&
    VALID_STATUSES.includes(candidate.status as ApplicationStatus) &&
    isValidTimestamp(candidate.createdAt) &&
    isValidTimestamp(candidate.updatedAt) &&
    isValidOptionalDate(candidate.deadline) &&
    isValidOptionalDate(candidate.followUpDate) &&
    isValidOptionalUrl(candidate.jobLink) &&
    isValidOptionalNotes(candidate.notes)
  );
}

function sanitizeTrackedItems(items: unknown[]): TrackedApplication[] {
  const sanitized: TrackedApplication[] = [];
  const seenIds = new Set<string>();
  for (const entry of items) {
    if (!isValidTrackedItem(entry)) continue;
    const id = entry.id.trim();
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    sanitized.push({
      id,
      company: entry.company.trim(),
      role: entry.role.trim(),
      score: Math.round(Math.min(100, Math.max(0, entry.score))),
      status: entry.status,
      ...(typeof entry.deadline === 'string' && entry.deadline ? { deadline: entry.deadline } : {}),
      ...(typeof entry.followUpDate === 'string' && entry.followUpDate ? { followUpDate: entry.followUpDate } : {}),
      ...(typeof entry.jobLink === 'string' && entry.jobLink ? { jobLink: entry.jobLink } : {}),
      ...(typeof entry.notes === 'string' && entry.notes ? { notes: entry.notes } : {}),
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    });
    if (sanitized.length >= MAX_TRACKED_APPLICATIONS) break;
  }
  return sanitized;
}
/**
 * Loads tracked applications from localStorage.
 * Handles corrupted JSON or invalid schemas gracefully without crashing.
 * Privacy boundary: stores application metadata only (company, role, score, status,
 * optional deadline, follow-up date, job link and notes, plus timestamps).
 * Never persists raw CVs or job descriptions.
 */
export function loadTrackedApplications(storage: StorageLike | null = getDefaultStorage()): TrackerLoadResult {
  if (!storage) {
    return {
      items: [],
      corrupted: false,
      errorMessage: 'Browser storage is unavailable. Tracker changes cannot be saved persistently in this browser.',
    };
  }

  try {
    const currentRaw = storage.getItem(TRACKER_STORAGE_KEY);
    const legacyRaw = currentRaw === null ? storage.getItem(LEGACY_TRACKER_STORAGE_KEY) : null;
    const raw = currentRaw ?? legacyRaw;
    const isLegacyMigration = currentRaw === null && legacyRaw !== null;
    if (!raw) {
      return { items: [], corrupted: false };
    }
    if (raw.length > MAX_TRACKER_STORAGE_CHARS) {
      try {
        storage.setItem(TRACKER_STORAGE_KEY, '[]');
      } catch {
        // Return a safe empty in-memory result even if storage cannot be rewritten.
      }
      return {
        items: [],
        corrupted: true,
        errorMessage: 'Stored tracker data exceeded the safe size limit and was cleared from the active tracker.',
      };
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {
        items: [],
        corrupted: true,
        errorMessage: 'Stored tracker data was not a valid list. You can reset the tracker storage to continue.',
      };
    }

    const validItems = sanitizeTrackedItems(parsed);
    // Invalid, duplicate, and excess records are discarded before the rewritten
    // representation is persisted, bounding storage and UI work on every load.
    const hadInvalid = validItems.length !== parsed.length;

    // Rewrite only when the stored representation contains unknown fields or invalid entries.
    // This removes injected CV/JD fields from persistent browser storage immediately on load.
    const sanitizedSerialized = JSON.stringify(validItems);
    if (sanitizedSerialized !== raw || isLegacyMigration) {
      try {
        storage.setItem(TRACKER_STORAGE_KEY, sanitizedSerialized);
      } catch {
        // Loading sanitized in-memory records must still work if browser storage is read-only/full.
      }
    }

    return {
      items: validItems,
      corrupted: hadInvalid,
      errorMessage: hadInvalid
        ? 'Some corrupted entries in browser storage were skipped to protect data integrity.'
        : undefined,
    };
  } catch {
    return {
      items: [],
      corrupted: true,
      errorMessage: 'Browser storage contained malformed JSON for application tracker. Reset storage to clear corruption.',
    };
  }
}

export function saveTrackedApplications(
  items: TrackedApplication[],
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) {
    throw new Error('Browser storage is unavailable. Allow site storage in your browser settings and try again.');
  }
  const sanitized = sanitizeTrackedItems(items);
  try {
    storage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    throw new Error('The tracker could not be saved. Browser storage may be full or blocked; free space or allow site storage, then try again.');
  }
}

export function addTrackedApplication(
  params: { company: string; role: string; score: number; status?: ApplicationStatus; deadline?: string; followUpDate?: string; jobLink?: string; notes?: string },
  storage: StorageLike | null = getDefaultStorage()
): TrackedApplication[] {
  const { items } = loadTrackedApplications(storage);
  const now = new Date().toISOString();
  const newItem: TrackedApplication = {
    id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    company: params.company.trim().slice(0, MAX_TRACKER_COMPANY_LENGTH) || 'Unspecified Company',
    role: params.role.trim().slice(0, MAX_TRACKER_ROLE_LENGTH) || 'Internship Role',
    score: Number.isFinite(params.score) ? Math.round(Math.min(100, Math.max(0, params.score))) : 0,
    status: params.status && VALID_STATUSES.includes(params.status) ? params.status : 'Saved',
    ...(normalizeOptionalDate(params.deadline) ? { deadline: normalizeOptionalDate(params.deadline) } : {}),
    ...(normalizeOptionalDate(params.followUpDate) ? { followUpDate: normalizeOptionalDate(params.followUpDate) } : {}),
    ...(normalizeOptionalUrl(params.jobLink) ? { jobLink: normalizeOptionalUrl(params.jobLink) } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 2000) } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const updated = sanitizeTrackedItems([newItem, ...items]);
  saveTrackedApplications(updated, storage);
  return updated;
}

export function updateTrackedApplicationStatus(
  id: string,
  newStatus: ApplicationStatus,
  storage: StorageLike | null = getDefaultStorage()
): TrackedApplication[] {
  if (!VALID_STATUSES.includes(newStatus)) {
    throw new Error(`Invalid status: ${newStatus}`);
  }
  const { items } = loadTrackedApplications(storage);
  const now = new Date().toISOString();
  const updated = items.map((item) =>
    item.id === id ? { ...item, status: newStatus, updatedAt: now } : item
  );
  saveTrackedApplications(updated, storage);
  return updated;
}

export function updateTrackedApplicationDetails(
  id: string,
  details: Partial<Pick<TrackedApplication, 'deadline' | 'followUpDate' | 'jobLink' | 'notes'>>,
  storage: StorageLike | null = getDefaultStorage()
): TrackedApplication[] {
  if (details.deadline !== undefined && !isValidOptionalDate(details.deadline)) {
    throw new Error('Deadline must be a valid calendar date.');
  }
  if (details.followUpDate !== undefined && !isValidOptionalDate(details.followUpDate)) {
    throw new Error('Follow-up date must be a valid calendar date.');
  }
  if (details.jobLink !== undefined && !isValidOptionalUrl(details.jobLink)) {
    throw new Error('Job link must use http or https.');
  }
  if (details.notes !== undefined && !isValidOptionalNotes(details.notes)) {
    throw new Error('Notes must be 2,000 characters or fewer.');
  }

  const { items } = loadTrackedApplications(storage);
  const now = new Date().toISOString();
  const updated = items.map((item) => {
    if (item.id !== id) return item;
    const patch: Partial<TrackedApplication> = { updatedAt: now };
    if (details.deadline !== undefined) patch.deadline = normalizeOptionalDate(details.deadline);
    if (details.followUpDate !== undefined) patch.followUpDate = normalizeOptionalDate(details.followUpDate);
    if (details.jobLink !== undefined) patch.jobLink = normalizeOptionalUrl(details.jobLink);
    if (details.notes !== undefined) patch.notes = details.notes.trim().slice(0, 2000) || undefined;
    return { ...item, ...patch };
  });
  saveTrackedApplications(updated, storage);
  return updated;
}

export function deleteTrackedApplication(
  id: string,
  storage: StorageLike | null = getDefaultStorage()
): TrackedApplication[] {
  const { items } = loadTrackedApplications(storage);
  const updated = items.filter((item) => item.id !== id);
  saveTrackedApplications(updated, storage);
  return updated;
}

export function filterTrackedApplications(
  items: TrackedApplication[],
  statusFilter: ApplicationStatus | 'ALL',
  searchQuery: string = ''
): TrackedApplication[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchesQuery =
      !normalizedQuery ||
      item.company.toLowerCase().includes(normalizedQuery) ||
      item.role.toLowerCase().includes(normalizedQuery);
    return matchesStatus && matchesQuery;
  });
}

export function resetCorruptedTrackerStorage(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) {
    throw new Error('Browser storage is unavailable. Tracker data could not be reset.');
  }
  storage.removeItem(TRACKER_STORAGE_KEY);
  storage.removeItem(LEGACY_TRACKER_STORAGE_KEY);
}
