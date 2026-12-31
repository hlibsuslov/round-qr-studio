import type { Found, SearchJob } from './search.ts';
import type { SearchMessage, SearchReply } from './search.worker.ts';
import type { ScanMessage, ScanReply } from './scan.worker.ts';
import type { ScanRequest, ScanResult } from './scan.ts';

// The background workers. They are hired on first use and dismissed when they fail, hang or
// have had nothing to do for a while. Without workers the same code runs in the page, in short slices.

const IDLE_MS = 60_000;
const GRACE_MS = 6_000; // a search may finish its last step this long after its time is up
const SCAN_MS = 20_000;

/** Phones get two searchers, computers up to four; one core stays free for the page. */
export function crewSize() {
  const cores = navigator.hardwareConcurrency || 4;
  const small =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return Math.max(1, Math.min(small ? 2 : 4, cores - 1));
}

let searchers: Worker[] = [];
let scanner: Worker | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let busy = 0;
let nextId = 1;
/** Set once a worker could not be started, so that the page does not keep trying. */
let workersFail = false;

export function dismissCrew() {
  clearTimeout(idle);
  for (const worker of searchers) worker.terminate();
  searchers = [];
  scanner?.terminate();
  scanner = null;
}
const enter = () => {
  clearTimeout(idle);
  busy++;
};
const leave = () => {
  if (--busy === 0) idle = setTimeout(dismissCrew, IDLE_MS);
};

function hire() {
  if (searchers.length || workersFail) return;
  try {
    for (let i = crewSize(); i > 0; i--)
      searchers.push(
        new Worker(new URL('./search.worker.ts', import.meta.url), {
          type: 'module',
        }),
      );
  } catch {
    workersFail = true;
    dismissCrew();
  }
}

function askSearcher(
  worker: Worker,
  id: number,
  job: SearchJob,
  ms: number,
  signal: AbortSignal,
) {
  return new Promise<{ pages: Found[]; broken: boolean }>((resolve) => {
    const settle = (pages: Found[], broken: boolean) => {
      clearTimeout(timer);
      worker.removeEventListener('message', hear);
      worker.removeEventListener('error', fail);
      signal.removeEventListener('abort', stop);
      if (broken) {
        worker.terminate();
        searchers = searchers.filter((one) => one !== worker);
      }
      resolve({ pages, broken });
    };
    const hear = ({ data }: MessageEvent<SearchReply>) => {
      if (data.id === id) settle(data.pages, !!data.error);
    };
    const fail = () => settle([], true);
    const stop = () => {
      // Searches give way every few steps, so the worker can be kept for the next job.
      worker.postMessage({ type: 'cancel' } satisfies SearchMessage);
      settle([], false);
    };
    const timer = setTimeout(fail, ms + GRACE_MS);
    worker.addEventListener('message', hear);
    worker.addEventListener('error', fail);
    signal.addEventListener('abort', stop, { once: true });
    worker.postMessage({ type: 'search', id, job } satisfies SearchMessage);
  });
}

/** The best pages everyone could find in `ms`, best first. */
export async function searchPages(
  job: Omit<SearchJob, 'budget'>,
  ms: number,
  signal: AbortSignal,
): Promise<Found[]> {
  enter();
  try {
    hire();
    const crew = [...searchers];
    const answers = await Promise.all(
      crew.map((worker, i) =>
        askSearcher(
          worker,
          nextId++,
          {
            ...job,
            // Seeds far apart: every searcher looks somewhere else.
            seed: (job.seed + i * 0x9e3779b9) >>> 0,
            budget: { ms },
          },
          ms,
          signal,
        ),
      ),
    );
    if (signal.aborted) return [];
    if (answers.every(({ broken }) => broken)) {
      // Nobody could work, or there is nobody: search in the page itself.
      const { search } = await import('./search.ts');
      // Cloned like a worker's answer, because the engine keeps some of these points for itself.
      return structuredClone(
        await search({ ...job, budget: { ms } }, () => !signal.aborted),
      );
    }
    return answers
      .flatMap(({ pages }) => pages)
      .sort((a, b) => a.geometry.score - b.geometry.score);
  } finally {
    leave();
  }
}

async function scanHere(request: ScanRequest) {
  const { scan } = await import('./scan.ts');
  return scan(request);
}

/** Runs the scan check in its worker, or in the page if that does not work. */
export async function scanPixels(request: ScanRequest): Promise<ScanResult> {
  enter();
  try {
    if (!workersFail && !scanner)
      try {
        scanner = new Worker(new URL('./scan.worker.ts', import.meta.url), {
          type: 'module',
        });
      } catch {
        workersFail = true;
      }
    const worker = scanner;
    if (!worker) return await scanHere(request);
    const id = nextId++;
    const result = await new Promise<ScanResult | null>((resolve) => {
      const settle = (value: ScanResult | null) => {
        clearTimeout(timer);
        worker.removeEventListener('message', hear);
        worker.removeEventListener('error', fail);
        resolve(value);
      };
      const hear = ({ data }: MessageEvent<ScanReply>) => {
        if (data.id === id) settle(data.result ?? null);
      };
      const fail = () => settle(null);
      const timer = setTimeout(fail, SCAN_MS);
      worker.addEventListener('message', hear);
      worker.addEventListener('error', fail);
      worker.postMessage({ id, request } satisfies ScanMessage);
    });
    if (result) return result;
    worker.terminate();
    if (scanner === worker) scanner = null;
    return await scanHere(request);
  } finally {
    leave();
  }
}
