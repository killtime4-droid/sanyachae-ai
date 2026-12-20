/**
 * Browser-native Korean Speech-to-Text (STT) utility using Web Speech API.
 * No external paid API required. Safe fallback when unsupported, denied, or offline.
 */

export const STT_FALLBACK_MESSAGE = '음성 인식을 사용할 수 없어 직접 입력해 주세요';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface SpeechSessionHandle {
  stop: () => void;
}

export interface KoreanSpeechCallbacks {
  onStart?: () => void;
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}

/**
 * Must be called directly inside a user click event handler.
 */
export function startKoreanSpeechRecognition(
  callbacks: KoreanSpeechCallbacks
): SpeechSessionHandle | null {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    callbacks.onError(STT_FALLBACK_MESSAGE);
    callbacks.onEnd?.();
    return null;
  }

  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError(STT_FALLBACK_MESSAGE);
    callbacks.onEnd?.();
    return null;
  }

  try {
    const recognition = new Ctor();
    recognition.lang = 'ko-KR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let stoppedByUser = false;
    let receivedResult = false;

    recognition.onstart = () => {
      callbacks.onStart?.();
    };

    recognition.onresult = (event) => {
      try {
        const results = event?.results;
        if (!results || results.length === 0) return;
        const transcript = (results[0]?.[0]?.transcript || '').trim();
        if (transcript) {
          receivedResult = true;
          callbacks.onResult(transcript);
        }
      } catch {
        callbacks.onError(STT_FALLBACK_MESSAGE);
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || '';
      if (stoppedByUser && code === 'aborted') {
        return;
      }
      callbacks.onError(STT_FALLBACK_MESSAGE);
    };

    recognition.onend = () => {
      if (!stoppedByUser && !receivedResult) {
        // Silent end without result — keep UI clean
      }
      callbacks.onEnd?.();
    };

    recognition.start();

    return {
      stop: () => {
        stoppedByUser = true;
        try {
          recognition.stop();
        } catch {
          try {
            recognition.abort();
          } catch {
            // ignore
          }
        }
      },
    };
  } catch {
    callbacks.onError(STT_FALLBACK_MESSAGE);
    callbacks.onEnd?.();
    return null;
  }
}
