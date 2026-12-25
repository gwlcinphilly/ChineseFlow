import { useState, useCallback, useRef, useEffect } from 'react';

interface UseSpeechSynthesisReturn {
  speak: (text: string, onWordBoundary?: (charIndex: number) => void) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  isSpeaking: boolean;
  isPaused: boolean;
  isSupported: boolean;
}

export const useSpeechSynthesis = (): UseSpeechSynthesisReturn => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const isSupported = 'speechSynthesis' in window;

  // Chrome loads voices asynchronously; force a load and refresh on voiceschanged
  // so the first speak() call isn't stuck with an empty voice list.
  useEffect(() => {
    if (!isSupported) return;
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [isSupported]);

  // Preference order: known high-quality Mandarin voices first, then any zh-CN voice,
  // then any Mandarin-family voice as a last resort before falling back to browser default.
  const pickChineseVoice = useCallback((): SpeechSynthesisVoice | null => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;

    const preferredNames = ['Tingting', 'Xiaoxiao', 'Yaoyao', 'Google 普通话（中国大陆）'];
    for (const name of preferredNames) {
      const match = voices.find((v) => v.name.includes(name));
      if (match) return match;
    }

    const zhCN = voices.find((v) => v.lang === 'zh-CN');
    if (zhCN) return zhCN;

    const anyMandarin = voices.find((v) => v.lang.startsWith('zh'));
    return anyMandarin ?? null;
  }, []);

  const speak = useCallback((text: string, onWordBoundary?: (charIndex: number) => void) => {
    if (!isSupported) {
      console.error('Speech synthesis is not supported');
      return;
    }

    // Stop any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN'; // Chinese language
    utterance.rate = 0.8; // Slightly slower for learning
    utterance.pitch = 1;

    const voice = pickChineseVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
      setIsPaused(false);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utterance.onpause = () => {
      setIsPaused(true);
    };

    utterance.onresume = () => {
      setIsPaused(false);
    };

    // Word boundary callback for highlighting
    if (onWordBoundary) {
      utterance.onboundary = (event) => {
        if (event.name === 'word') {
          onWordBoundary(event.charIndex);
        }
      };
    }

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [isSupported, pickChineseVoice]);

  const stop = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
    }
  }, [isSupported]);

  const pause = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, [isSupported]);

  const resume = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, [isSupported]);

  return {
    speak,
    stop,
    pause,
    resume,
    isSpeaking,
    isPaused,
    isSupported,
  };
};
