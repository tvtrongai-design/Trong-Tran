import { AnnotationCategory } from '../types/annotations';

export const AUTO_VOICE_STORAGE_KEY = 'htxlnt_mmqn1025_auto_voice_pin_v1';

export function loadAutoVoicePreference(): boolean {
  try {
    return window.localStorage.getItem(AUTO_VOICE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAutoVoicePreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_VOICE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors cleanly
  }
}

export function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function appendSpokenText(existing: string, segment: string): string {
  const cleanedSegment = segment.replace(/\s+/g, ' ').trim();
  if (!cleanedSegment) return existing;

  const trimmedExisting = existing.trimEnd();
  if (!trimmedExisting) {
    return capitalizeFirst(cleanedSegment);
  }

  const endsWithSentencePunct = /[.!?:\n]$/.test(trimmedExisting);
  const nextChunk = endsWithSentencePunct ? capitalizeFirst(cleanedSegment) : cleanedSegment;
  const separator = trimmedExisting.endsWith('\n') ? '' : ' ';
  return `${trimmedExisting}${separator}${nextChunk}`;
}

export function deriveTitleFromSpeech(fullText: string, maxLen = 68): string {
  const normalized = fullText.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  // Prefer the first sentence if it ends reasonably early
  const sentenceMatch = normalized.match(/^[^.!?\n]+/);
  let candidate = (sentenceMatch ? sentenceMatch[0] : normalized).trim();

  // If the first sentence is still long, try splitting on a natural clause separator
  if (candidate.length > maxLen) {
    const clauseParts = candidate.split(/[,;–—]/);
    if (clauseParts[0] && clauseParts[0].trim().length >= 16 && clauseParts[0].trim().length <= maxLen) {
      candidate = clauseParts[0].trim();
    }
  }

  if (candidate.length > maxLen) {
    const sliced = candidate.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    candidate = `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
  }

  return capitalizeFirst(candidate);
}

const CATEGORY_KEYWORDS: { category: AnnotationCategory; patterns: RegExp[] }[] = [
  {
    category: 'issue',
    patterns: [
      /\blỗi\b/i,
      /\bsự cố\b/i,
      /\brò rỉ\b/i,
      /\bhỏng\b/i,
      /\bnứt\b/i,
      /\btắc nghẽn\b/i,
      /\bsai khác\b/i,
      /\bkhông chạy\b/i,
      /\btràn ngược\b/i,
      /\bdefect\b/i,
      /\bleak/i,
    ],
  },
  {
    category: 'maintenance',
    patterns: [
      /\bbảo trì\b/i,
      /\bbảo dưỡng\b/i,
      /\bvệ sinh\b/i,
      /\bthay dầu\b/i,
      /\bbôi trơn\b/i,
      /\bđịnh kỳ\b/i,
      /\bmaintenance\b/i,
    ],
  },
  {
    category: 'suggestion',
    patterns: [
      /\bđề xuất\b/i,
      /\bđiều chỉnh\b/i,
      /\bbổ sung\b/i,
      /\bcải tiến\b/i,
      /\bnên đổi\b/i,
      /\bsuggest/i,
    ],
  },
  {
    category: 'approved',
    patterns: [
      /\bđã xác nhận\b/i,
      /\bđạt yêu cầu\b/i,
      /\bnghiệm thu đạt\b/i,
      /\bđúng bản vẽ\b/i,
      /\bđã hoàn thành\b/i,
      /\bapproved\b/i,
    ],
  },
  {
    category: 'check',
    patterns: [
      /\bkiểm tra\b/i,
      /\bxem lại\b/i,
      /\bđối chiếu\b/i,
      /\bđo lại\b/i,
      /\bcheck\b/i,
    ],
  },
];

export function detectCategoryFromSpeech(text: string): AnnotationCategory | null {
  const sample = text.trim();
  if (sample.length < 4) return null;
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.patterns.some((re) => re.test(sample))) {
      return rule.category;
    }
  }
  return null;
}

export function formatDurationMMSS(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
