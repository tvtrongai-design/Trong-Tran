import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechLang = 'vi-VN' | 'en-US';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onerror:
    | ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionErrorEventLike) => void)
    | null;
  onresult:
    | ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionEventLike) => void)
    | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapSpeechErrorMessage(code: string): string | null {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Trình duyệt chưa cấp quyền Micro. Vui lòng bật quyền Micro cho trang này rồi thử lại.';
    case 'audio-capture':
      return 'Không tìm thấy thiết bị Micro. Vui lòng kiểm tra kết nối micro của thiết bị.';
    case 'no-speech':
      return 'Chưa nghe thấy giọng nói. Hãy nói rõ hơn gần micro hoặc bấm bắt đầu lại.';
    case 'network':
      return 'Không thể kết nối dịch vụ nhận diện giọng nói. Vui lòng kiểm tra kết nối mạng.';
    case 'language-not-supported':
      return 'Trình duyệt chưa hỗ trợ gói ngôn ngữ đã chọn.';
    case 'aborted':
      return null;
    default:
      return `Lỗi nhận diện giọng nói (${code}). Vui lòng thử lại.`;
  }
}

export interface UseSpeechRecognitionOptions {
  initialLang?: SpeechLang;
  onFinalTranscript: (segment: string) => void;
}

export interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  error: string | null;
  lang: SpeechLang;
  elapsedSeconds: number;
  setLang: (lang: SpeechLang) => void;
  start: (overrideLang?: SpeechLang) => boolean;
  stop: () => void;
  clearError: () => void;
}

export function useSpeechRecognition({
  initialLang = 'vi-VN',
  onFinalTranscript,
}: UseSpeechRecognitionOptions): UseSpeechRecognitionReturn {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lang, setLangState] = useState<SpeechLang>(initialLang);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;
  const langRef = useRef<SpeechLang>(lang);
  langRef.current = lang;

  const manualStopRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const restartCountRef = useRef(0);
  const interimRef = useRef('');

  // Elapsed recording timer
  useEffect(() => {
    if (!isListening) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isListening]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    const rec = recognitionRef.current;
    // Flush any remaining interim text if browser drops it on stop
    const pendingInterim = interimRef.current.trim();
    if (pendingInterim) {
      interimRef.current = '';
      setInterimTranscript('');
      onFinalRef.current(pendingInterim);
    }
    if (rec) {
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore teardown errors
        }
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const start = useCallback(
    (overrideLang?: SpeechLang): boolean => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError('Trình duyệt hiện tại chưa hỗ trợ Web Speech API (nên dùng Chrome hoặc Edge).');
        return false;
      }

      // Stop any existing session cleanly before starting a new one
      if (recognitionRef.current) {
        manualStopRef.current = true;
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }

      const activeLang = overrideLang ?? langRef.current;
      manualStopRef.current = false;
      fatalErrorRef.current = false;
      restartCountRef.current = 0;
      interimRef.current = '';
      setInterimTranscript('');
      setError(null);

      const rec = new Ctor();
      rec.lang = activeLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListening(true);
        setError(null);
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        restartCountRef.current = 0;
        let finalChunk = '';
        let interimChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        if (finalChunk.trim()) {
          interimRef.current = '';
          setInterimTranscript('');
          onFinalRef.current(finalChunk);
        }

        if (interimChunk) {
          interimRef.current = interimChunk;
          setInterimTranscript(interimChunk);
        } else if (!finalChunk) {
          interimRef.current = '';
          setInterimTranscript('');
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const msg = mapSpeechErrorMessage(event.error);
        if (event.error === 'no-speech') {
          // Non-fatal: let user see hint without breaking state
          if (msg) setError(msg);
          return;
        }
        fatalErrorRef.current = true;
        if (msg) setError(msg);
        setIsListening(false);
        interimRef.current = '';
        setInterimTranscript('');
      };

      rec.onend = () => {
        // Only handle if this instance is still the active one
        if (recognitionRef.current !== rec) return;

        // Auto-resume on brief silence cutoffs in continuous field dictation (up to 4 silent restarts)
        if (!manualStopRef.current && !fatalErrorRef.current && restartCountRef.current < 4) {
          restartCountRef.current += 1;
          try {
            rec.start();
            return;
          } catch {
            // Fall through to clean stop
          }
        }

        const leftover = interimRef.current.trim();
        if (leftover) {
          interimRef.current = '';
          setInterimTranscript('');
          onFinalRef.current(leftover);
        }
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = rec;

      try {
        rec.start();
        setIsListening(true);
        return true;
      } catch {
        recognitionRef.current = null;
        setIsListening(false);
        setError('Không thể khởi động micro. Vui lòng bấm nút Micro để bắt đầu ghi âm.');
        return false;
      }
    },
    []
  );

  const setLang = useCallback(
    (nextLang: SpeechLang) => {
      setLangState(nextLang);
      langRef.current = nextLang;
      if (isListening) {
        start(nextLang);
      }
    },
    [isListening, start]
  );

  const clearError = useCallback(() => setError(null), []);

  // Ensure mic is always released on unmount
  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    lang,
    elapsedSeconds,
    setLang,
    start,
    stop,
    clearError,
  };
}
