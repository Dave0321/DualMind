const APPROVED_POLICY_IDS_KEY = "approvedPolicyIds";
const LEGACY_APPROVED_POLICIES_KEY = "approvedPolicies";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .map((item) => item.trim())
    .filter(Boolean);
}

function legacyIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) =>
      item && typeof item === "object" && "id" in item && typeof item.id === "string"
        ? item.id.trim()
        : ""
    )
    .filter(Boolean);
}

export function migrateApprovedPolicyIds(): string[] {
  if (!isBrowser()) return [];

  const current = normalizeIds(
    safeParse(window.localStorage.getItem(APPROVED_POLICY_IDS_KEY))
  );
  const legacy = legacyIds(
    safeParse(window.localStorage.getItem(LEGACY_APPROVED_POLICIES_KEY))
  );
  const merged = Array.from(new Set([...current, ...legacy]));

  window.localStorage.setItem(APPROVED_POLICY_IDS_KEY, JSON.stringify(merged));

  if (window.localStorage.getItem(LEGACY_APPROVED_POLICIES_KEY) !== null) {
    window.localStorage.removeItem(LEGACY_APPROVED_POLICIES_KEY);
  }

  return merged;
}

export function getApprovedPolicyIds(): string[] {
  return migrateApprovedPolicyIds();
}

export function approvePolicyId(id: string): string[] {
  if (!isBrowser()) return [];

  const merged = Array.from(new Set([...migrateApprovedPolicyIds(), id]));
  window.localStorage.setItem(APPROVED_POLICY_IDS_KEY, JSON.stringify(merged));
  return merged;
}

export function revokePolicyId(id: string): string[] {
  if (!isBrowser()) return [];

  const filtered = migrateApprovedPolicyIds().filter((existingId) => existingId !== id);
  window.localStorage.setItem(APPROVED_POLICY_IDS_KEY, JSON.stringify(filtered));
  return filtered;
}
