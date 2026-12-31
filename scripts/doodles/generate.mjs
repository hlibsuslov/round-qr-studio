// Asks a model to draw a subject as pen strokes, checks what comes back and lets it repair its work.
//
//   node scripts/doodles/generate.mjs --author <model> --subjects "wallet, chain links: two links joined"
//        --out drawings.json [--kind big|mini] [--count 3] [--rounds 2] [--effort low]
//        [--judge <model>] [--checker <model>] [--copies 4]
//
// A subject is a name, with a hint after a colon if it needs one. Every candidate is linted; the
// complaints, and a picture of what was drawn, go back for up to --rounds repairs. With a judge the
// candidates also take the naming test, clean and as --copies real codes leave them. The file is a set like any other (all candidates as looks of
// their subject, best first) and "notes" in it holds the scores.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { judgeAll, words } from './blind.mjs';
import { LIMITS, lint } from './lint.mjs';
import { asDesigned, option, pngOf } from './look.mjs';
import { ask, bill, jsonIn, picture } from './models.mjs';
import { spread, survive } from './survive.mjs';
import { DOODLES, MINIS } from '../../vendor/doodle-qr/render.js';

/** Originals that show the range: plain outlines, zones inside and outside, sharp and soft shapes. */
const EXAMPLES = {
  big: ['mug', 'rocket', 'letter', 'pine', 'duck', 'robot', 'key'],
  mini: ['boat', 'mushroom', 'cherry', 'letter', 'bolt'],
};

const compact = ({ ink, soft, size }) =>
  JSON.stringify({ ink, ...(soft ? { soft } : {}), size });
const examples = (kind) =>
  EXAMPLES[kind]
    .map(
      (name) =>
        `${name}: ${compact(kind === 'mini' ? MINIS[name][0] : DOODLES[name].looks[0])}`,
    )
    .join('\n');

const rules = (kind) => {
  const { short, long, strokes } = LIMITS[kind];
  return `You draw small doodles for a QR code whose dark modules become the lines of the drawing. You write pen strokes, not SVG.

FORMAT. A drawing is {"ink", "soft"?, "size"}. The unit is one QR module; x goes right, y goes DOWN.
"ink": strokes separated by " / ". A stroke is "x,y x,y ...", a smooth curve through its points. "!" right after a point makes it a sharp corner: without it every point is rounded, so mark all corners of boxes. One point alone is a dot. A final "z" closes the stroke. "o cx,cy,rx,ry" is an ellipse.
"soft": optional list of [mark, region, focus?]. Region is ONE closed stroke. Random modules inside it become little marks: spot, dash, seed, tick, ray, wave, steam, curl, cross, scale, sprinkle, chip, bubble, drop, puff. tick and ray also need a focus "x,y" to point away from. You cannot choose which modules are marked, so never use a zone for something the drawing needs.
"size": [low, high], scales at which it is still recognised, usually [1,1.2]; below 1 only for simple outlines.

RULES
- ${long[0]} to ${kind === 'mini' ? 4 : 8.5} modules along the longer side, at least ${short[0]} along the shorter. At most ${strokes} strokes; good ones have ${kind === 'mini' ? '1 to 3' : '2 to 6'}.
- The pen is about one module thick. Lines side by side, or a dot and a line, need 1.4 modules between them or they melt into a blot. Details smaller than 1.2 modules do not exist. Lines may cross or meet at an angle.
- The silhouette alone must say what it is. Then add ONE telling detail. Leave everything else out: no double outlines, no perspective unless the object needs it.
- Modules inside a closed outline are random. If the inside has more than about 2 by 2 empty modules, cover the emptiness with a soft zone that stays .6 modules away from every line. Zones outside (steam, rays) are welcome where they fit.
- Never a ring or a square around a solid or small round middle: a scanner takes it for a corner of the code.
- Every line gets gaps and half-module bumps later, so straight edges turn wavy. A plain box then says nothing: the thing must be told by its silhouette or by one big detail, never by a neat corner or a small part. Organic, uneven outlines survive best.
- The drawing is mirrored half of the time and tilted a little. Avoid what reads wrong in a mirror.
- No letters or words unless the subject is a sign. No logos.
- Style: friendly, simple, drawn by hand, slightly uneven coordinates, seen from the front or the side.

EXAMPLES that work well
${examples(kind)}`;
};

const answerIn = (text) => {
  const found = jsonIn(text);
  const list = Array.isArray(found)
    ? found
    : (found?.candidates ?? (found?.ink ? [found] : []));
  return list
    .filter((o) => typeof o?.ink === 'string')
    .map(({ ink, soft, size }) => ({
      ink: ink.trim(),
      ...(soft?.length ? { soft } : {}),
      size: size ?? [0.9, 1.15],
    }));
};

const check = (look, kind) => {
  try {
    return lint({ look, kind });
  } catch (error) {
    return {
      errors: [`cannot be drawn: ${error.message}`],
      warnings: [],
      numbers: null,
    };
  }
};
const flaws = ({ errors, warnings }) => errors.length * 3 + warnings.length;

/** Candidates for one subject after the repairs, each with the round it comes from and its verdict. */
export async function draw(
  subject,
  hint,
  { author, kind, count, rounds, effort },
) {
  const what = `${words(subject)}${hint ? ` (${hint})` : ''}`;
  const send = (messages) =>
    ask({ model: author, effort, limit: 6000, messages });
  const messages = [
    { role: 'system', content: rules(kind) },
    {
      role: 'user',
      content: `Draw: ${what}. Give ${count} candidates that differ in idea or view, not in detail. Plan the main points on the grid before you answer. Answer with JSON only: {"candidates":[{"ink":"...","soft":[...],"size":[..,..]}]}`,
    },
  ];
  const best = [];
  for (let round = 0; round <= rounds; round++) {
    const { text } = await send(messages);
    const looks = answerIn(text).slice(0, count);
    looks.forEach((look, i) => {
      const verdict = check(look, kind);
      if (!best[i] || flaws(verdict) <= flaws(best[i].verdict))
        best[i] = { look, verdict, round };
    });
    if (
      round === rounds ||
      (looks.length && best.every((o) => !flaws(o.verdict)))
    )
      break;
    messages.push(
      { role: 'assistant', content: text },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: looks.length
              ? `Here is what you drew, in order. Look at each picture: would a stranger name it at once? A checker says:\n${looks
                  .map((look, i) => {
                    const { errors, warnings } = check(look, kind);
                    return `${i + 1}: ${[...errors, ...warnings].join('; ') || 'no complaints'}`;
                  })
                  .join(
                    '\n',
                  )}\nRepair what is wrong or hard to recognise and return all ${count} in the same JSON format. Keep what works.`
              : 'That was not the JSON I asked for. Answer again with JSON only.',
          },
          ...looks
            .filter((look) => check(look, kind).numbers)
            .map((look) => picture(pngOf(asDesigned(look), 224))),
        ],
      },
    );
  }
  return best;
}

/** The naming test for each candidate, on the clean drawing and on `copies` of it cut out of real codes. */
async function examine(found, subject, { kind, judge, checker, copies }) {
  const sound = found.filter((o) => o.verdict.numbers);
  const after = await survive(sound.map(({ look }) => ({ look, kind })));
  const models = { judge, checker };
  const clean = await judgeAll(
    sound.map(({ look }) => ({ subject, png: pngOf(asDesigned(look)) })),
    models,
  );
  const cut = await judgeAll(
    after.flatMap(({ all }, i) =>
      spread(all, copies).map((art) => ({ i, subject, png: pngOf(art) })),
    ),
    models,
  );
  return found.map((o) => {
    const i = sound.indexOf(o);
    if (i < 0) return { ...o, rank: 0, inCode: 0, fits: 0, guesses: [] };
    const seen = cut.filter((c) => c.i === i && c.guesses);
    const named = seen.filter((c) => c.rank).length;
    return {
      ...o,
      rank: clean[i].rank,
      guesses: clean[i].guesses,
      inCode: seen.length ? named / seen.length : 0,
      fits: after[i].fits,
    };
  });
}

async function main() {
  const author = option('author');
  const out = option('out');
  const subjects = String(option('subjects', ''))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (typeof author !== 'string' || typeof out !== 'string' || !subjects.length)
    throw new Error(
      'Usage: generate.mjs --author <model> --subjects "wallet, chain: two links" --out drawings.json',
    );
  const kind = option('kind', 'big');
  const judge = option('judge');
  const settings = {
    author,
    kind,
    count: Number(option('count', 3)),
    rounds: Number(option('rounds', 2)),
    effort: option('effort', 'low'),
  };
  const set = existsSync(out)
    ? JSON.parse(readFileSync(out, 'utf8'))
    : { doodles: {}, minis: {}, notes: {} };
  await Promise.all(
    subjects.map(async (entry) => {
      const [name, hint] = entry.split(':').map((s) => s.trim());
      const key = name.replace(/[ -]+(\w)/g, (_, c) => c.toUpperCase());
      try {
        let found = await draw(name, hint, settings);
        if (typeof judge === 'string') {
          found = await examine(found, words(name), {
            kind,
            judge,
            checker: option('checker', judge),
            copies: Number(option('copies', 4)),
          });
        }
        // Without errors first, then what was named most often in codes, then the cleaner one.
        const order = (o) =>
          (o.verdict.errors.length ? 100 : 0) +
          (o.rank == null ? 0 : [20, 0, 5, 10][o.rank]) +
          (o.inCode === undefined ? 0 : 40 * (1 - o.inCode)) +
          flaws(o.verdict);
        found.sort((a, b) => order(a) - order(b));
        const looks = found.map((o) => o.look);
        if (kind === 'mini') set.minis[key] = looks;
        else set.doodles[key] = { looks };
        set.notes[key] = found.map(
          ({ verdict, round, rank, inCode, fits, guesses }) => ({
            round,
            rank,
            inCode,
            fits,
            guesses,
            errors: verdict.errors,
            warnings: verdict.warnings,
          }),
        );
        console.log(
          `${key}: ${found.map((o) => `${o.verdict.errors.length ? 'errors' : o.verdict.warnings.length ? 'warnings' : 'clean'}${o.rank == null ? '' : `, named ${o.rank || 'never'}`}${o.inCode === undefined ? '' : `, in codes ${Math.round(o.inCode * 100)}%`}`).join(' | ')}`,
        );
      } catch (error) {
        console.log(`${key}: failed, ${error.message}`);
      }
    }),
  );
  writeFileSync(out, `${JSON.stringify(set, null, 1)}\n`);
  console.log(bill());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
