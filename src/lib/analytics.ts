import { supabase } from './supabase';
import type { AnalyticsEventType } from '../types/database';

const SOURCE_STORAGE_KEY = 'thalikar_source_loc';

export function sanitizeSourceTag(raw: string | null): string {
  const cleaned = (raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);
  return cleaned || 'direct';
}

export function captureSourceTagFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const locParam = params.get('loc');

  if (locParam && locParam.trim()) {
    const clean = sanitizeSourceTag(locParam);
    try {
      sessionStorage.setItem(SOURCE_STORAGE_KEY, clean);
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
    return clean;
  }

  try {
    const saved = sessionStorage.getItem(SOURCE_STORAGE_KEY);
    if (saved) return sanitizeSourceTag(saved);
  } catch {
    // Ignore storage failures
  }

  return 'direct';
}

function sendEvent(
  editionId: string,
  eventType: AnalyticsEventType,
  sourceTag: string,
  adContractId: string | null = null,
): void {
  if (!supabase || !editionId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  void supabase
    .rpc('track_reader_event', {
      p_edition_id: editionId,
      p_event_type: eventType,
      p_source_tag: sanitizeSourceTag(sourceTag),
      p_ad_contract_id: adContractId,
    })
    .then(
      () => undefined,
      () => undefined,
    );
}

function markOnceInSession(key: string): boolean {
  try {
    if (sessionStorage.getItem(key) === '1') return false;
    sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return true;
  }
}

export function trackScanOnce(editionId: string, sourceTag: string): void {
  const cleanTag = sanitizeSourceTag(sourceTag);
  const key = `thalikar_ev:scan:${editionId}:${cleanTag}`;
  if (!markOnceInSession(key)) return;
  sendEvent(editionId, 'scan', cleanTag, null);
}

export function trackAdImpressionsOnce(
  editionId: string,
  sourceTag: string,
  contractIds: string[],
): void {
  const cleanTag = sanitizeSourceTag(sourceTag);
  const uniqueIds = Array.from(new Set(contractIds.filter(Boolean)));
  uniqueIds.forEach((contractId) => {
    const key = `thalikar_ev:imp:${editionId}:${cleanTag}:${contractId}`;
    if (!markOnceInSession(key)) return;
    sendEvent(editionId, 'impression', cleanTag, contractId);
  });
}

export function trackAdClick(
  editionId: string,
  sourceTag: string,
  contractId: string,
): void {
  if (!contractId) return;
  sendEvent(editionId, 'click', sourceTag, contractId);
}