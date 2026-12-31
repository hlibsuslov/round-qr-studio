import { search, type Found, type SearchJob } from './search.ts';

export type SearchMessage =
  | { type: 'search'; id: number; job: SearchJob }
  | { type: 'cancel' };
export type SearchReply = { id: number; pages: Found[]; error?: string };

// Typed by hand: the DOM and worker libraries of TypeScript cannot be loaded side by side.
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchMessage>) => void) | null;
  postMessage(reply: SearchReply): void;
};

let latest = 0;
scope.onmessage = ({ data }) => {
  if (data.type === 'cancel') {
    latest = 0;
    return;
  }
  const { id, job } = data;
  latest = id;
  search(job, () => latest === id)
    .then((pages) => scope.postMessage({ id, pages }))
    .catch((error: unknown) =>
      scope.postMessage({ id, pages: [], error: String(error) }),
    );
};
