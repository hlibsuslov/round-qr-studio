// The naming test for any judge, a person included: numbered pictures without names, cut out of real codes.
//
//   node scripts/doodles/quiz.mjs <set|originals> --out folder [--copies 3] [--only a,b] [--seed 1]
//   node scripts/doodles/quiz.mjs --key folder/key.json --answers answers.json
//
// The first call writes round-<n>-<part>.png, each round with one copy of every drawing in an order of
// its own, and key.json. A judge who has not seen the set writes { "1-01": ["guess", "guess", "guess"], ... }.
// The second call puts names and guesses side by side. Guesses that contain the name are marked; whether
// the others mean the same thing is for the reader to say.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { words } from './blind.mjs';
import { loadSet, looksOf, operands, option, rng, toPng } from './look.mjs';
import { sheetSvg } from './sheet.mjs';
import { spread, survive } from './survive.mjs';

const PER_SHEET = 20;

async function pose(source, out) {
  const looks = looksOf(await loadSet(source), option('only'));
  const after = await survive(looks);
  const copies = Number(option('copies', 3));
  const r = rng(Number(option('seed', 1)));
  const key = {};
  mkdirSync(out, { recursive: true });
  for (let round = 1; round <= copies; round++) {
    const cells = r
      .shuffle([...looks.keys()])
      .flatMap((i) => {
        const art = spread(after[i].all, copies)[round - 1];
        return art ? [{ id: looks[i].id, art }] : [];
      })
      .map(({ id, art }, k) => {
        const label = `${round}-${String(k + 1).padStart(2, '0')}`;
        key[label] = id;
        return { label, arts: [art] };
      });
    for (let part = 0; part * PER_SHEET < cells.length; part++) {
      const file = path.join(out, `round-${round}-${part + 1}.png`);
      const some = cells.slice(part * PER_SHEET, (part + 1) * PER_SHEET);
      writeFileSync(file, toPng(sheetSvg(some, 5)));
      console.log(file);
    }
  }
  writeFileSync(path.join(out, 'key.json'), JSON.stringify(key, null, 1));
  for (const [i, { id }] of looks.entries())
    if (after[i].all.length < copies)
      console.log(`${id}: only ${after[i].all.length} copies fit a code`);
}

function compare(key, answers) {
  const found = new Map();
  for (const [label, id] of Object.entries(key))
    found.set(id, [...(found.get(id) ?? []), answers[label] ?? []]);
  for (const [id, rounds] of [...found].toSorted(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const name = words(id.replace(/^mini-|-\d+$/g, ''));
    const hits = rounds.filter((guesses) =>
      guesses.some((guess) => guess.toLowerCase().includes(name)),
    ).length;
    console.log(
      `${id}  ${hits}/${rounds.length}  ${rounds.map((guesses) => guesses.join(', ') || '-').join('  |  ')}`,
    );
  }
}

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const [source] = operands();
const out = option('out');
if (typeof option('key') === 'string')
  compare(read(option('key')), read(option('answers')));
else if (source && typeof out === 'string') await pose(source, out);
else throw new Error('Usage: quiz.mjs <set|originals> --out folder');
