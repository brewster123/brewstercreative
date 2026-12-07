import { Commission, User } from '../types';

const SYNTHETIC_CLIENT_NAMES = new Set([
  'test client',
  'demo client',
]);

const SYNTHETIC_CLIENT_HANDLES = new Set([
  'test_client',
  'demo_client',
]);

const SYNTHETIC_HANDLE_PREFIX_RE = /^(client\.test\.\d+|testclient\d*|tempchecktesting)/i;
const SYNTHETIC_EMAIL_LOCAL_RE = /^(tempchecktesting|client\.test\.\d+|testclient\d*|demo\.?client)/i;
const SYNTHETIC_FALLBACK_EMAIL_RE = /^client-\d+@example\.(com|org|net)$/i;

/**
 * Identifies automated/QA test or demo client profiles so residual signup rows
 * do not clutter the Admin Client Directory when they hold zero studio commissions.
 */
export function isSyntheticTestClientProfile(
  user: Pick<User, 'role' | 'name' | 'email' | 'handle'> | null | undefined
): boolean {
  if (!user || user.role !== 'client') return false;

  const normalizedName = (user.name || '').trim().toLowerCase();
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const emailLocalPart = normalizedEmail.split('@')[0] || '';
  const normalizedHandle = (user.handle || '').trim().toLowerCase().replace(/^@+/, '');

  if (SYNTHETIC_CLIENT_NAMES.has(normalizedName)) return true;
  if (normalizedHandle && (SYNTHETIC_CLIENT_HANDLES.has(normalizedHandle) || SYNTHETIC_HANDLE_PREFIX_RE.test(normalizedHandle))) {
    return true;
  }
  if (emailLocalPart && SYNTHETIC_EMAIL_LOCAL_RE.test(emailLocalPart)) {
    return true;
  }
  if (normalizedEmail && SYNTHETIC_FALLBACK_EMAIL_RE.test(normalizedEmail)) {
    return true;
  }

  return false;
}

/**
 * Filters out synthetic/demo client profiles unless they actually own at least one
 * commission record in the workspace.
 */
export function filterDirectoryUsers(
  users: User[],
  commissions: Commission[] = []
): User[] {
  const commissionOwnerIds = new Set<string>();
  const commissionOwnerEmails = new Set<string>();

  for (const comm of commissions) {
    if (!comm) continue;
    if (comm.clientId) commissionOwnerIds.add(comm.clientId);
    const cleanEmail = comm.clientEmail?.trim().toLowerCase();
    if (cleanEmail) commissionOwnerEmails.add(cleanEmail);
  }

  return (users || []).filter((user) => {
    if (!user) return false;
    if (user.role !== 'client') return true;
    if (!isSyntheticTestClientProfile(user)) return true;

    const cleanEmail = user.email?.trim().toLowerCase();
    const hasCommission =
      commissionOwnerIds.has(user.id) ||
      (Boolean(cleanEmail) && commissionOwnerEmails.has(cleanEmail));

    return hasCommission;
  });
}

/**
 * Single source of truth for the total number of non-demo clients displayed
 * across AdminDashboardView, StudioOverview, and ClientStudioManagement.
 */
export function getStudioClientsCount(
  users: User[],
  commissions: Commission[],
  currentUserId?: string
): number {
  const filteredUsers = filterDirectoryUsers(users || [], commissions || []);
  const registeredClientsCount = filteredUsers.filter((u) => u && u.role === 'client').length;
  const knownUserIds = new Set(filteredUsers.map((u) => u?.id).filter(Boolean));
  const unseenCommissionClientIds = new Set(
    (commissions || [])
      .map((c) => c?.clientId)
      .filter((id): id is string => Boolean(id) && id !== currentUserId && !knownUserIds.has(id))
  );
  return registeredClientsCount + unseenCommissionClientIds.size;
}
