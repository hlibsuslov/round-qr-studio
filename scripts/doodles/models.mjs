// Asks a model over a chat completions API and never pays twice for the same question.
//
//   DOODLE_API     base address of the API, up to and without /chat/completions
//   DOODLE_HEADER  a file with one line, "Authorization: Bearer ..."; it is read here and shown nowhere
//   DOODLE_CACHE   folder for the answers, by default .doodle-cache in the system's temporary folder
//   DOODLE_AT_ONCE  requests under way together, by default 5; fewer if the account answers 402
//
// Behind a proxy also set NODE_USE_ENV_PROXY=1.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const API = process.env.DOODLE_API;
export const CACHE =
  process.env.DOODLE_CACHE ?? path.join(tmpdir(), '.doodle-cache');
const AT_ONCE = Number(process.env.DOODLE_AT_ONCE ?? 5);
const PATIENCE = 240_000; // ms per answer
// Too many at once; or 402, which also means that the answers under way have the rest of the credit reserved.
const RETRY = new Set([200, 402, 408, 429]);

/** What this run cost, and what the cached answers it used had cost before. */
export const spent = { now: 0, before: 0, calls: 0 };

function credentials() {
  if (!API) throw new Error('Set DOODLE_API to the address of the API');
  const file = process.env.DOODLE_HEADER;
  if (!file)
    throw new Error(
      'Set DOODLE_HEADER to a file with the Authorization header',
    );
  const [name, ...value] = readFileSync(file, 'utf8').trim().split(':');
  return { [name]: value.join(':').trim() };
}

let running = 0;
const waiting = [];
async function turn(work) {
  if (running >= AT_ONCE) await new Promise((go) => waiting.push(go));
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

async function request(body) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const answer = await fetch(`${API}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...credentials() },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PATIENCE),
      });
      const text = await answer.text();
      const data = text.trim().startsWith('{') ? JSON.parse(text) : {};
      if (answer.ok && data.choices) return data;
      problem = `${answer.status} ${data.error?.message ?? text.slice(0, 200)}`;
      if (!RETRY.has(answer.status) && answer.status < 500)
        throw new Error(problem);
    } catch (error) {
      if (error.message === problem) throw error;
      problem ??= error.message;
    }
    if (attempt === 5) throw new Error(`${body.model}: ${problem}`);
    await new Promise((go) => setTimeout(go, 3000 * attempt));
  }
}

/** A PNG as message content. */
export const picture = (png) => ({
  type: 'image_url',
  image_url: {
    url: `data:image/png;base64,${Buffer.from(png).toString('base64')}`,
  },
});

/** @returns {Promise<{text: string, cost: number}>} the answer, from the cache if it was given before */
export async function ask({ model, messages, effort, limit = 2000, nonce }) {
  const body = {
    model,
    messages,
    max_tokens: limit,
    usage: { include: true },
    ...(effort ? { reasoning: { effort } } : {}),
  };
  const key = createHash('sha256')
    .update(JSON.stringify([body, nonce]))
    .digest('hex')
    .slice(0, 32);
  const file = path.join(CACHE, `${key}.json`);
  if (existsSync(file)) {
    const known = JSON.parse(readFileSync(file, 'utf8'));
    spent.before += known.cost;
    return known;
  }
  const data = await turn(() => request(body));
  const [{ message, finish_reason: end }] = data.choices;
  const found = {
    model,
    text: message.content ?? '',
    end,
    cost: data.usage?.cost ?? 0,
    tokens: data.usage?.completion_tokens,
  };
  spent.now += found.cost;
  spent.calls++;
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(found));
  return found;
}

/** The first JSON value in an answer, with or without a fence around it. */
export function jsonIn(text) {
  const from = text.search(/[[{]/);
  const to = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (from < 0 || to < from) return null;
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}

export const bill = () =>
  `spent ${spent.now.toFixed(4)} USD in ${spent.calls} calls (answers from the cache had cost ${spent.before.toFixed(4)})`;
