import { useEffect, useRef, useState } from 'react';

/** Copies text and reports the outcome for exactly that text. */
export function useCopy(text: string) {
  const [state, setState] = useState({ text: '', status: '' });
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      attempt.current++;
      clearTimeout(timer.current);
    },
    [],
  );
  async function copy() {
    if (!text) return;
    const mine = ++attempt.current;
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      if (mine !== attempt.current) return;
      setState({ text, status: 'success' });
      timer.current = setTimeout(
        () => setState({ text: '', status: '' }),
        1600,
      );
    } catch {
      if (mine === attempt.current) setState({ text, status: 'error' });
    }
  }
  return { copy, status: state.text === text ? state.status : '' };
}
