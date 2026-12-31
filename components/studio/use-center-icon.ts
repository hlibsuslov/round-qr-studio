import { useEffect, useState } from 'react';

const TIMEOUT_MS = 12_000;

/** Loads the Classic center icon from Iconify in the given color. Asks for nothing unless `enabled`. */
export function useCenterIcon(icon: string, color: string, enabled: boolean) {
  const [loaded, setLoaded] = useState({ key: '', data: '', error: '' });
  const [attempt, setAttempt] = useState(0);
  const key = icon && enabled ? `${icon}:${color}:${attempt}` : '';
  const arrived = loaded.key === key;

  useEffect(() => {
    if (!key) return;
    const [prefix, ...parts] = icon.split(':');
    const controller = new AbortController();
    fetch(
      `https://api.iconify.design/${prefix}/${parts.join(':')}.svg?color=${encodeURIComponent(color)}`,
      {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(TIMEOUT_MS),
        ]),
      },
    )
      .then((response) =>
        response.ok
          ? response.text()
          : Promise.reject(new Error('Icon unavailable')),
      )
      .then((svg) => {
        if (!controller.signal.aborted)
          setLoaded({
            key,
            data: `data:image/svg+xml,${encodeURIComponent(svg)}`,
            error: '',
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoaded({
            key,
            data: '',
            error: 'Center icon could not be loaded. Retry or remove it.',
          });
      });
    return () => controller.abort();
  }, [icon, color, key]);

  return {
    data: key && arrived ? loaded.data : '',
    error: key && arrived ? loaded.error : '',
    pending: !!key && !arrived,
    retry: () => setAttempt((current) => current + 1),
  };
}
