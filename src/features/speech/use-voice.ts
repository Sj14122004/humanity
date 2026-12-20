import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Talking and listening for Nemo.
 *
 * Speaking uses expo-speech (works everywhere, including Expo Go).
 * Listening uses expo-speech-recognition, a native module that is only in a
 * development or store build. In Expo Go it can't load, so `canListen` is
 * false and screens fall back to typing (the keyboard's own mic still works).
 */

type RecognitionModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

let recognition: RecognitionModule | null = null;
try {
  // Loaded lazily: importing it in Expo Go throws because the native code is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
  recognition = mod.ExpoSpeechRecognitionModule.isRecognitionAvailable() ? mod.ExpoSpeechRecognitionModule : null;
} catch {
  recognition = null;
}

export const canListen = recognition !== null;

export type VoiceLang = 'en-IN' | 'en-US' | 'hi-IN';

export function useVoice({ onFinal }: { onFinal?: (text: string) => void } = {}) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    if (!recognition) return;
    const subs = [
      recognition.addListener('start', () => setListening(true)),
      recognition.addListener('end', () => setListening(false)),
      recognition.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) {
          setPartial('');
          if (text.trim()) finalRef.current?.(text.trim());
        } else setPartial(text);
      }),
      recognition.addListener('error', (e) => {
        setListening(false);
        setPartial('');
        // "No speech" just means silence; not worth an error message.
        if (e.error !== 'no-speech' && e.error !== 'aborted') setError(e.message || 'Couldn’t hear that. Try again or type your answer.');
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      recognition?.abort();
    };
  }, []);

  useEffect(() => () => void Speech.stop(), []);

  const listen = useCallback(async (lang: VoiceLang) => {
    if (!recognition) return false;
    setError(null);
    await Speech.stop();
    const perm = await recognition.requestPermissionsAsync();
    if (!perm.granted) {
      setError('Microphone access is off. Allow it in your phone’s settings, or type your answer.');
      return false;
    }
    recognition.start({ lang, interimResults: true, continuous: false, addsPunctuation: false });
    return true;
  }, []);

  const stopListening = useCallback(() => recognition?.stop(), []);

  const speak = useCallback((text: string, lang: VoiceLang, onDone?: () => void) => {
    Speech.stop();
    setSpeaking(true);
    // Read emoji and symbols as nothing rather than their names.
    const clean = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/[“”"]/g, '');
    Speech.speak(clean, {
      language: lang,
      rate: 1.0,
      onDone: () => {
        setSpeaking(false);
        onDone?.();
      },
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  }, []);

  const stopSpeaking = useCallback(() => {
    Speech.stop();
    setSpeaking(false);
  }, []);

  return { canListen, listening, speaking, partial, error, listen, stopListening, speak, stopSpeaking, clearError: () => setError(null) };
}
