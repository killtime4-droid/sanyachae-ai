/**
 * Lightweight local diagnostic event log (max 5 recent entries).
 * Strictly excludes image/base64 payloads and API keys/tokens.
 */

export type SystemEventType =
  | '판별 실패'
  | '오프라인 차단'
  | 'JSON 파싱 보정'
  | '백업 복원'
  | '검색 실패';

export interface SystemEventLogEntry {
  id: string;
  timestamp: number;
  type: SystemEventType;
  summary: string;
}

const SYSTEM_EVENT_LOG_STORAGE_KEY = 'sanyachae_system_event_log_v1';
const MAX_SYSTEM_EVENT_LOGS = 5;

function sanitizeSummary(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, '[이미지 생략]')
    .replace(/(AIza[0-9A-Za-z\-_]{12,}|sk-[0-9A-Za-z\-_]{12,}|Bearer\s+[0-9A-Za-z._\-]{12,})/gi, '[키 생략]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '상세 정보 없음';
  return cleaned.length > 88 ? `${cleaned.slice(0, 87)}…` : cleaned;
}

export function getSystemEventLogs(): SystemEventLogEntry[] {
  try {
    const raw = localStorage.getItem(SYSTEM_EVENT_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SystemEventLogEntry =>
          Boolean(item) &&
          typeof item.timestamp === 'number' &&
          Number.isFinite(item.timestamp) &&
          typeof item.type === 'string' &&
          typeof item.summary === 'string'
      )
      .slice(0, MAX_SYSTEM_EVENT_LOGS);
  } catch {
    return [];
  }
}

export function recordSystemEvent(type: SystemEventType, summary: string): void {
  try {
    const existing = getSystemEventLogs();
    const entry: SystemEventLogEntry = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      type,
      summary: sanitizeSummary(summary),
    };
    const next = [entry, ...existing].slice(0, MAX_SYSTEM_EVENT_LOGS);
    localStorage.setItem(SYSTEM_EVENT_LOG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors silently
  }
}

export function formatSystemEventTime(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${min}`;
  } catch {
    return '--/-- --:--';
  }
}
