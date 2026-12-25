import { useState, useCallback, useRef, useEffect } from 'react';
import { useSpeechSynthesis } from './useSpeechSynthesis';
import { api } from '../api';
import type { TTSConfig } from '../types';

interface UseSpeechReturn {
  speak: (text: string, onWordBoundary?: (charIndex: number) => void) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  isSpeaking: boolean;
  isPaused: boolean;
  isSupported: boolean;
}

/**
 * Reads Chinese text aloud using whichever engine is configured in Settings
 * (browser / edge-tts / melotts), behind the same interface as the original
 * browser-only useSpeechSynthesis hook so callers don't need to change.
 *
 * The browser engine delegates straight to useSpeechSynthesis. The two
 * server-side engines fetch a pre-rendered audio clip and play it back with
 * a plain Audio element - there's no word-boundary event stream for a static
 * file, so onWordBoundary is driven by an estimate (elapsed time / duration
 * of playback) rather than exact word positions.
 */
export const useSpeech = (): UseSpeechReturn => {
  const browserSpeech = useSpeechSynthesis();
  const [tts, setTts] = useState<TTSConfig | undefined>(undefined);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api.getSettings()
      .then((settings) => setTts(settings.tts))
      .catch(() => setTts(undefined));
  }, []);

  const engine = tts?.engine || 'browser';

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      // Clear handlers first - pause() fires its 'pause' event asynchronously,
      // which would otherwise re-set isPaused=true right after this resets it.
      audioRef.current.onplay = null;
      audioRef.current.onended = null;
      audioRef.current.onpause = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }, []);

  const speakWithAudio = useCallback(async (text: string, onWordBoundary?: (charIndex: number) => void) => {
    stopAudio();

    const voice = engine === 'edge-tts' ? tts?.edge_voice : tts?.melotts_voice;
    const { audio_url } = await api.speak(text, engine, voice);

    const audio = new Audio(audio_url);
    audioRef.current = audio;

    audio.onplay = () => {
      setIsSpeaking(true);
      setIsPaused(false);
    };
    audio.onended = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    audio.onpause = () => {
      setIsPaused(true);
    };
    if (onWordBoundary) {
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          const estimatedIndex = Math.floor((audio.currentTime / audio.duration) * text.length);
          onWordBoundary(estimatedIndex);
        }
      };
    }

    audio.play();
  }, [engine, tts, stopAudio]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    audioRef.current?.play();
    setIsPaused(false);
  }, []);

  // Browser engine (the common/default case) delegates entirely to the existing
  // hook - speakWithAudio/stopAudio/pause/resume above are only ever reached
  // for the two server-rendered engines.
  if (engine === 'browser') {
    return browserSpeech;
  }

  return {
    speak: speakWithAudio,
    stop: stopAudio,
    pause,
    resume,
    isSpeaking,
    isPaused,
    isSupported: true,
  };
};
