// The naming test: a vision model sees one drawing, without its name or theme, and says what it is.
//
//   node scripts/doodles/blind.mjs <set|originals> --judge <model> [--checker <model>] [--as design|code|both]
//        [--only a,b] [--pages 3] [--copies 1] [--out results.json]
//
// The judge gives three guesses; the checker says which of them mean the drawing's name. "first" counts
// a hit on the first guess, "any" one on any of the three. See models.mjs for the address and the key.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  asDesigned,
  loadSet,
  looksOf,
  operands,
  option,
  pngOf,
} from './look.mjs';
import { ask, bill, jsonIn, picture } from './models.mjs';
import { spread, survive } from './survive.mjs';

const QUESTION =
  'This is a small hand-drawn doodle in black pen. What does it show? Give your three best guesses, best first, each one to three words naming a concrete thing. Answer with JSON only: {"guesses":["...","...","..."]}';

/** A name in the code as words: coffeeMachine, coffee-machine. */
export const words = (name) =>
  name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .toLowerCase();
const plain = (text) =>
  text
    .toLowerCase()
    .replace(/^(an?|the) /, '')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();

/** An answer in JSON; asked again with more room if the model thought until its limit was used up. */
async function answer(model, content, good) {
  for (const limit of [900, 3000]) {
    const { text } = await ask({
      model,
      limit,
      effort: 'low',
      messages: [{ role: 'user', content }],
    });
    const found = jsonIn(text);
    if (good(found)) return found;
  }
  return null;
}

/** The judge's guesses for one picture, or null if it gave no readable answer. */
export async function guess(png, judge) {
  const found = await answer(
    judge,
    [{ type: 'text', text: QUESTION }, picture(png)],
    (o) => Array.isArray(o?.guesses),
  );
  return found ? found.guesses.slice(0, 3).map(String) : null;
}

const stems = (text) =>
  plain(text)
    .split(' ')
    .map((word) => word.replace(/s$/, ''));
/** "cat face" names a cat, "gift box" a gift. */
const names = (guessed, subject) => {
  const said = stems(guessed);
  return stems(subject).every((word) => said.includes(word));
};

/** Which guess (1 to 3) names the thing; 0 if none does, null if there are no guesses to judge. */
export async function rankOf(subject, guesses, checker) {
  if (!guesses) return null;
  const exact = guesses.findIndex((g) => names(g, subject));
  if (exact === 0 || !guesses.length || !checker) return exact + 1;
  const found = await answer(
    checker,
    `A drawing is meant to show: "${subject}". Someone who saw only the drawing guessed: ${guesses.map((g, i) => `${i + 1}. ${g}`).join('; ')}. Which guesses name that thing, a synonym, or a kind or close variant of it that the same drawing would serve for? A different object of a similar outline does not count. Answer with JSON only: {"right":[numbers]}`,
    (o) => Array.isArray(o?.right),
  );
  const right = (found?.right ?? [])
    .concat(exact + 1)
    .filter((k) => k >= 1 && k <= guesses.length);
  return right.length ? Math.min(...right) : 0;
}

/** Judges { subject, png } items; adds guesses and rank to each. */
export const judgeAll = (items, { judge, checker }) =>
  Promise.all(
    items.map(async (item) => {
      const guesses = await guess(item.png, judge);
      return {
        ...item,
        guesses,
        rank: await rankOf(item.subject, guesses, checker),
      };
    }),
  );

const share = (list, test) => `${list.filter(test).length}/${list.length}`;

async function main() {
  const [source] = operands();
  const judge = option('judge');
  const checker = option('checker', judge);
  if (!source || typeof judge !== 'string')
    throw new Error(
      'Usage: blind.mjs <set|originals> --judge <model> [--checker <model>] [--as design|code|both]',
    );
  const as = option('as', 'design');
  const looks = looksOf(await loadSet(source), option('only'));
  const items = [];
  const push = (entry, form, art) =>
    art &&
    items.push({
      id: entry.id,
      kind: entry.kind,
      subject: words(entry.name),
      form,
      png: pngOf(art),
    });
  if (as !== 'code')
    for (const entry of looks) push(entry, 'design', asDesigned(entry.look));
  if (as !== 'design') {
    const after = await survive(looks, { pages: Number(option('pages', 3)) });
    // Several copies, from the least to the most damaged: one of them alone says little.
    const copies = Number(option('copies', 1));
    looks.forEach((entry, i) => {
      for (const art of spread(after[i].all, copies)) push(entry, 'code', art);
    });
  }
  const results = await judgeAll(items, { judge, checker });
  for (const { id, form, rank, guesses } of results)
    if (rank !== 1)
      console.log(
        guesses
          ? `${rank ? `${rank}.  ` : 'miss'} ${id} (${form}): ${guesses.join(', ')}`
          : `????  ${id} (${form}): no readable answer, not counted`,
      );
  for (const form of ['design', 'code'])
    for (const kind of ['big', 'mini']) {
      const list = results.filter(
        (o) => o.guesses && o.form === form && o.kind === kind,
      );
      if (list.length)
        console.log(
          `${form} ${kind}: first ${share(list, (o) => o.rank === 1)}, any ${share(list, (o) => o.rank)}`,
        );
    }
  const out = option('out');
  if (typeof out === 'string')
    writeFileSync(
      out,
      JSON.stringify(
        results.map(({ png: _, ...rest }) => rest),
        null,
        1,
      ),
    );
  console.log(bill());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
