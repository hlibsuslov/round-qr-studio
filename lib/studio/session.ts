import {
  StudioProblem,
  type Composition,
  type DecorLevel,
  type Look,
  type QrStyle,
  type Rendered,
  type StyleAdapter,
} from '../qr-art/types.ts';
import type { ScanResult } from '../qr-art/scan.ts';
import type { ThemeId } from '../qr-art/themes/names.ts';

// The one place that decides which picture is on show and whether it may be saved. It knows
// nothing of React or the DOM: what it needs is passed in, which also makes races testable.

export interface StudioInput {
  /** The exact text to encode; empty while there is nothing valid to encode. */
  readonly payload: string;
  readonly style: QrStyle;
  readonly caption: string;
  readonly theme: ThemeId;
  readonly look: Look;
  /** Something the picture needs is still on its way, such as the center icon. */
  readonly waiting: boolean;
}

export type Phase =
  /** Nothing to encode. */
  | 'empty'
  /** Input is still settling, or something is being fetched. */
  | 'waiting'
  | 'searching'
  | 'checking'
  | 'ready'
  | 'problem';

export interface Snapshot {
  readonly phase: Phase;
  /** The picture on show. Only current, and only for export, while `exportable`. */
  readonly result: Rendered | null;
  /** The picture belongs to earlier input. */
  readonly stale: boolean;
  readonly exportable: boolean;
  /** 'unverified' occurs with Classic only: art that does not scan is never offered. */
  readonly scan: 'pending' | 'verified' | 'unverified';
  readonly problem: StudioProblem | null;
  readonly canShuffle: boolean;
  readonly canBack: boolean;
}

export interface SessionTools {
  loadAdapter(style: QrStyle): Promise<StyleAdapter>;
  verify(rendered: Rendered): Promise<ScanResult>;
  /** A fresh 32-bit seed for every composition. */
  nextSeed(): number;
  /** Overridden by tests. */
  readonly timing?: Partial<typeof TIMING>;
}

const TIMING = {
  /** Pause in typing before Classic is drawn, which is quick. */
  typing: 250,
  /** Pause in typing before a search, which keeps every core busy. */
  composing: 350,
  /** A changed look is shown almost at once; the pause only gathers slider drags. */
  looking: 40,
  /** All rounds of one search together. */
  patience: 40_000,
};
const ROUNDS = 3; // searches before giving up on a page that fits
const SCAN_ROUNDS = 5; // the same when pages fit but fail the scan check: in a triangle up to a third do
const KEPT = 8; // compositions to go back through, per style

const EMPTY: Snapshot = {
  phase: 'empty',
  result: null,
  stale: false,
  exportable: false,
  scan: 'pending',
  problem: null,
  canShuffle: false,
  canBack: false,
};

const composeKey = ({
  payload,
  style,
  caption,
  theme,
}: Pick<StudioInput, 'payload' | 'style' | 'caption' | 'theme'>) =>
  JSON.stringify([
    payload,
    style,
    style === 'classic' ? '' : caption,
    style === 'doodle' ? theme : '',
  ]);
/** Only what the style uses, so that a hidden setting never causes work. */
const lookKey = ({ style, look }: StudioInput) => {
  const { shape, ink, paper, transparent, spacing } = look;
  const common = [shape, ink, transparent && style === 'classic' ? '' : paper];
  return JSON.stringify([
    ...common,
    transparent,
    shape === 'square' ? '' : spacing,
    ...(style === 'classic'
      ? [look.dotStyle, look.eyeStyle, look.iconData]
      : style === 'icons'
        ? [look.accent]
        : []),
  ]);
};
const inputKey = (input: StudioInput) =>
  `${composeKey(input)}${lookKey(input)}${input.waiting}`;

export class StudioSession {
  private readonly tools: SessionTools;
  private readonly timing: typeof TIMING;
  private readonly listeners = new Set<() => void>();
  private snapshot = EMPTY;
  private input: StudioInput | null = null;
  /** Compositions for the current payload, newest last. Memory only, gone with the payload. */
  private readonly past = new Map<QrStyle, Composition[]>();
  /** What else the last search found, best first: the next Shuffle needs no search. */
  private spare: Composition[] = [];
  /** Someone who used up the spares is likely to ask again, so more are looked for in advance. */
  private coming: {
    readonly key: string;
    readonly work: AbortController;
    readonly pages: Promise<readonly Composition[]>;
  } | null = null;
  /** Pictures that already passed, so that Back and a changed mind are instant. */
  private passed = new Map<string, Rendered>();
  private request = 0;
  /** The work in progress, or the last of it, was asked for a new composition. */
  private fresh = false;
  private work: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(tools: SessionTools) {
    this.tools = tools;
    this.timing = { ...TIMING, ...tools.timing };
  }

  readonly getSnapshot = () => this.snapshot;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Takes the current input. Unchanged input costs nothing; anything else drops the work in progress. */
  update(input: StudioInput) {
    const before = this.input;
    if (before && inputKey(before) === inputKey(input)) return;
    this.input = input;
    // A new color or shape does not restart a search; it is applied to whatever turns up.
    if (
      before &&
      this.snapshot.phase === 'searching' &&
      composeKey(before) === composeKey(input)
    )
      return;
    if (before && before.payload !== input.payload) {
      // A code for earlier content must not become available again.
      this.past.clear();
      this.passed.clear();
      this.forgetSpares();
    }
    this.drop();
    if (!input.payload) {
      this.publish(EMPTY);
      return;
    }
    const typed =
      !before ||
      before.payload !== input.payload ||
      before.caption !== input.caption;
    this.pending('waiting');
    if (input.waiting) return;
    this.timer = setTimeout(
      () => void this.run(false),
      !typed
        ? this.timing.looking
        : input.style === 'classic'
          ? this.timing.typing
          : this.timing.composing,
    );
  }

  /** A new composition for the same input. The one on show stays one step back. */
  shuffle() {
    if (this.snapshot.canShuffle) void this.run(true);
  }

  /** The composition before this one, exactly as it was. Returns it, because its caption and theme may differ. */
  back(): Composition | null {
    if (!this.input || !this.snapshot.canBack) return null;
    const list = this.list(this.input.style);
    // After a failed shuffle the last good composition is still the newest.
    if (this.snapshot.phase !== 'problem' || !this.fresh) list.pop();
    const composition = list[list.length - 1];
    if (!composition) return null;
    const { caption, theme } = composition;
    this.input = { ...this.input, caption, theme };
    void this.run(false);
    return composition;
  }

  retry() {
    if (!this.input?.payload || this.input.waiting) return;
    // A drawing that does not scan will not scan the second time either.
    void this.run(this.fresh || this.snapshot.problem?.code === 'no-scan');
  }

  /** Stops a search. The last composition for this input, if any, comes back. */
  cancel() {
    if (this.snapshot.phase !== 'searching') return;
    this.forgetSpares();
    if (this.current()) void this.run(false);
    else {
      this.drop();
      this.fail(
        new StudioProblem('cancelled', 'Stopped. Nothing was changed.', [
          'retry',
          'classic',
        ]),
      );
    }
  }

  dispose() {
    this.drop();
    this.past.clear();
    this.passed.clear();
    this.forgetSpares();
    this.input = null;
    this.snapshot = EMPTY;
  }

  private list(style: QrStyle) {
    let list = this.past.get(style);
    if (!list) this.past.set(style, (list = []));
    return list;
  }
  /** The newest composition, if it was made for the current input. */
  private current() {
    if (!this.input) return null;
    const list = this.list(this.input.style);
    const last = list[list.length - 1];
    return last && composeKey(last) === composeKey(this.input) ? last : null;
  }

  private publish(next: Snapshot) {
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
  /** Work is under way: whatever is on show stays visible, but belongs to the past. */
  private pending(phase: 'waiting' | 'searching') {
    this.publish({
      ...EMPTY,
      phase,
      result: this.snapshot.result,
      stale: !!this.snapshot.result,
    });
  }
  private fail(problem: StudioProblem) {
    this.publish({
      ...EMPTY,
      phase: 'problem',
      problem,
      result: this.snapshot.result,
      stale: !!this.snapshot.result,
      canBack:
        problem.code === 'no-scan' || this.fresh
          ? this.fresh
            ? !!this.current()
            : !!this.input && this.list(this.input.style).length > 1
          : false,
    });
  }
  private forgetSpares() {
    this.spare = [];
    this.coming?.work.abort();
    this.coming = null;
  }
  private search(
    adapter: StyleAdapter,
    input: StudioInput,
    signal: AbortSignal,
  ) {
    const { style, payload, caption, theme } = input;
    const seed = this.tools.nextSeed();
    return adapter.compose({ style, payload, caption, theme, seed }, signal);
  }
  /** Makes everything in progress irrelevant. */
  private drop() {
    this.request++;
    clearTimeout(this.timer);
    this.work?.abort();
    this.work = null;
  }

  private async run(fresh: boolean) {
    this.drop();
    this.fresh = fresh;
    const { input, request } = this;
    if (!input) return;
    const work = (this.work = new AbortController());
    const live = () => request === this.request;
    let patience: ReturnType<typeof setTimeout> | undefined;
    try {
      const adapter = await this.tools.loadAdapter(input.style);
      if (!live()) return;
      adapter.check(input, input.look);
      const known = fresh ? null : this.current();
      if (known) {
        await this.dress(adapter, known, input, live);
        return;
      }
      this.pending('searching');
      const late = new Promise<never>((_, reject) => {
        patience = setTimeout(
          () =>
            reject(
              new StudioProblem(
                'timeout',
                'This is taking too long. Try again, choose a simpler shape, or use Classic.',
                ['retry', 'square', 'classic'],
              ),
            ),
          this.timing.patience,
        );
      });
      await Promise.race([late, this.find(adapter, live, work.signal)]);
    } catch (error) {
      if (!live()) return;
      work.abort();
      this.request++;
      this.fail(
        error instanceof StudioProblem
          ? error
          : new StudioProblem(
              'failed',
              'Unable to create this QR code. Try again, or edit the content.',
              input.style === 'classic' ? ['retry'] : ['retry', 'classic'],
            ),
      );
    } finally {
      clearTimeout(patience);
    }
  }

  /** Searches until a composition scans in the current look. */
  private async find(
    adapter: StyleAdapter,
    live: () => boolean,
    signal: AbortSignal,
  ) {
    let input = this.input;
    if (!input) return;
    let found = 0;
    const wanted = composeKey(input);
    if (this.coming && this.coming.key !== wanted) {
      this.coming.work.abort();
      this.coming = null;
    }
    let candidates: readonly Composition[] = this.spare.filter(
      (one) => composeKey(one) === wanted,
    );
    this.spare = [];
    if (!candidates.length && this.coming?.key === wanted) {
      candidates = await this.coming.pages;
      if (!live()) return;
      this.coming = null;
    }
    for (
      let round = candidates.length ? -1 : 0;
      round < (found ? SCAN_ROUNDS : ROUNDS);
      round++
    ) {
      if (round >= 0) candidates = await this.search(adapter, input, signal);
      for (const [i, candidate] of candidates.entries()) {
        if (!live()) return;
        found++;
        let rendered: Rendered | null;
        let dressed: StudioInput;
        do {
          // The look may have changed since the search began, or during the check.
          dressed = input = this.input ?? input;
          adapter.check(input, input.look);
          rendered = await this.settle(adapter, candidate, input, live);
          if (!live()) return;
        } while (this.input && lookKey(this.input) !== lookKey(dressed));
        if (!rendered) continue;
        const list = this.list(input.style);
        list.push(candidate);
        if (list.length > KEPT) list.shift();
        this.spare = candidates.slice(i + 1);
        if (round < 0 && !this.spare.length) {
          const ahead = new AbortController();
          this.coming = {
            key: wanted,
            work: ahead,
            pages: this.search(adapter, input, ahead.signal).catch(() => []),
          };
        }
        this.finish(rendered);
        if (input.style === 'classic') await this.confirm(rendered, live);
        return;
      }
      if (!live()) return;
    }
    throw found
      ? new StudioProblem(
          'no-scan',
          `No drawing passed the scan check${input.look.shape === 'square' ? '' : ' in this shape'}. Try again${input.look.shape === 'square' ? '' : ', use Square'} or switch to Classic.`,
          input.look.shape === 'square'
            ? ['retry', 'classic']
            : ['retry', 'square', 'classic'],
        )
      : new StudioProblem(
          'capacity',
          input.caption
            ? 'The caption and the content do not fit together. Shorten the caption or use Classic.'
            : 'No layout fits this content. Try again or use Classic.',
          input.caption
            ? ['caption', 'retry', 'classic']
            : ['retry', 'classic'],
        );
  }

  /** Shows a known composition in the current look at once and checks it again. */
  private async dress(
    adapter: StyleAdapter,
    composition: Composition,
    input: StudioInput,
    live: () => boolean,
  ) {
    const key = `${composition.id}${lookKey(input)}`;
    if (!this.passed.has(key)) {
      const first = await adapter.render(composition, input.look, 'full');
      if (!live()) return;
      if (composition.style !== 'classic')
        this.publish({ ...EMPTY, phase: 'checking', result: first });
    }
    const rendered = await this.settle(adapter, composition, input, live);
    if (!live()) return;
    if (!rendered)
      throw new StudioProblem(
        'no-scan',
        'This drawing does not pass the scan check with these settings. Shuffle for another one, change the colors, or use Square.',
        input.look.shape === 'square'
          ? ['retry', 'classic']
          : ['retry', 'square', 'classic'],
      );
    this.finish(rendered);
    if (input.style === 'classic') await this.confirm(rendered, live);
  }

  /** The richest decoration with which the composition still scans, or null. */
  private async settle(
    adapter: StyleAdapter,
    composition: Composition,
    input: StudioInput,
    live: () => boolean,
  ): Promise<Rendered | null> {
    const key = `${composition.id}${lookKey(input)}`;
    const known = this.passed.get(key);
    if (known) return known;
    const { look } = input;
    if (composition.style === 'classic')
      return adapter.render(composition, look, 'full');
    const levels: DecorLevel[] =
      look.shape === 'square' ? ['none'] : ['full', 'light', 'none'];
    for (const level of levels) {
      const rendered = await adapter.render(composition, look, level);
      if (!live()) return null;
      const { ok } = await this.tools.verify(rendered);
      if (!live()) return null;
      if (ok) {
        this.passed.set(key, rendered);
        if (this.passed.size > 24)
          this.passed.delete(this.passed.keys().next().value ?? '');
        return rendered;
      }
    }
    return null;
  }

  private finish(result: Rendered) {
    const art = result.composition.style !== 'classic';
    this.publish({
      phase: 'ready',
      result,
      stale: false,
      exportable: true,
      scan: art ? 'verified' : 'pending',
      problem: null,
      canShuffle: art,
      canBack: art && this.list(result.composition.style).length > 1,
    });
  }

  /** Classic codes can be saved right away, as before; the check only adds its verdict. */
  private async confirm(rendered: Rendered, live: () => boolean) {
    const { ok } = await this.tools
      .verify(rendered)
      .catch((): ScanResult => ({ ok: false }));
    if (live())
      this.publish({ ...this.snapshot, scan: ok ? 'verified' : 'unverified' });
  }
}
