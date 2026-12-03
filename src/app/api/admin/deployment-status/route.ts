import { requireOwner, json, apiError } from '@/lib/auth';
import { ownerRecoveryURL } from '@/lib/owner-credentials';
import { readJSON } from '@/lib/storage';
import { fingerprint } from '@/lib/migration';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Owner-only diagnostics: never return environment values, credentials or records. */
export async function GET(request: Request) {
  try {
    await requireOwner(request);
    const backend = process.env.SUNRISE_STORAGE || 'local';
    const [database, registry] = await Promise.all([
      readJSON<Record<string, unknown> | null>('sunrise-cms', 'database-v1', () => null),
      readJSON<{ employees?: unknown[] } | null>('sunrise-auth', 'employees-v1', () => null),
    ]);
    // Read raw stored snapshots without running the content layer's seed/migration path.
    const collections = ['articles', 'revisions', 'epapers', 'subscribers'] as const;
    const dataStatus = database && registry && Array.isArray(registry.employees)
      && collections.every(key => Array.isArray(database[key])) ? {
        backend,
        databaseHash: fingerprint(database), employeesHash: fingerprint(registry),
        counts: Object.fromEntries([
          ...collections.map(key => [key, (database[key] as unknown[]).length]),
          ['employees', registry.employees.length],
        ]),
      } : null;
    let recoveryOrigin: string | null = null;
    try { recoveryOrigin = new URL(ownerRecoveryURL()).origin; } catch { /* Report invalid setup without disclosing values. */ }
    let backupCodesConfigured = false;
    try {
      const codes = JSON.parse(process.env.ADMIN_RECOVERY_CODE_HASHES || '[]');
      backupCodesConfigured = Array.isArray(codes) && codes.length > 0 && codes.length <= 20
        && codes.every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
    } catch { /* Invalid configuration stays false. */ }
    const commit = process.env.COMMIT_REF || process.env.SUNRISE_RELEASE_COMMIT;
    return json({
      requestOrigin: new URL(request.url).origin,
      backend,
      recoveryOrigin,
      releaseCommit: commit && /^[a-f0-9]{40}$/i.test(commit) ? commit : null,
      configured: {
        owner: !!process.env.ADMIN_EMAIL && (process.env.ADMIN_PASSWORD?.length || 0) >= 12,
        backupCodes: backupCodesConfigured,
        recoveryEmail: !!process.env.RESEND_API_KEY && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(process.env.RECOVERY_FROM_EMAIL?.trim() || ''),
      },
      dataStatus,
    });
  } catch (error) { return apiError(error); }
}
