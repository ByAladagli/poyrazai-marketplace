export const REQUEST_CONTINUATION = '/musteri?taslak=talep';
export const PROJECT_CONTINUATION = '/musteri?taslak=proje';
const DRAFT_KEY = 'poyrazai:intent-draft:v1';
const TTL = 30 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IntentDraft = {
  kind: 'talep' | 'proje';
  key: string;
  categoryId: string;
  description: string;
  title: string;
  city: string;
  district: string;
  createdAt: number;
};

export function allowedLoginDestination(value: string | null) {
  return value === REQUEST_CONTINUATION || value === PROJECT_CONTINUATION ? value : '/musteri';
}

export function saveIntentDraft(draft: IntentDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function readIntentDraft(kind: string | null): IntentDraft | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!value || (kind !== 'talep' && kind !== 'proje') || value.kind !== kind ||
      !Number.isFinite(value.createdAt) || value.createdAt > Date.now() || Date.now() - value.createdAt > TTL ||
      typeof value.key !== 'string' || !UUID.test(value.key) ||
      typeof value.categoryId !== 'string' || (value.categoryId !== '' && !UUID.test(value.categoryId)) ||
      typeof value.title !== 'string' || value.title.length > 180 ||
      typeof value.description !== 'string' || value.description.length > 2000 ||
      typeof value.city !== 'string' || value.city.length > 100 ||
      typeof value.district !== 'string' || value.district.length > 100) {
      if (value?.kind === kind) clearIntentDraft();
      return null;
    }
    return value as IntentDraft;
  } catch {
    return null;
  }
}

export function clearIntentDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* optional browser storage */ }
}
