// Drives the production build in Chromium and decodes what it downloads.
//
//   npm run build && npm start -- --port 4200
//   npm run test:browser -- http://localhost:4200 [scenario …]
//
// Playwright is not a dependency of the project: install it once with `npm i --no-save playwright`.
// Files and screenshots go to BROWSER_OUT, or to a new temporary directory.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decodeAll, rasterize } from '../helpers/decode.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [base = 'http://localhost:4200', ...wanted] = process.argv.slice(2);
const out =
  process.env.BROWSER_OUT ?? mkdtempSync(path.join(tmpdir(), 'round-qr-'));
mkdirSync(out, { recursive: true });

const LINK = 'https://example.com/AbC?x=Y#Top';
const SLOW = { timeout: 45_000 };

/** One page with the few gestures the scenarios are made of. */
async function openStudio(browser, options = {}, prepare = async () => {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    ...options,
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) =>
    requests.push(`${request.url()} ${request.postData() ?? ''}`),
  );
  await prepare(page);
  await page.goto(base, { waitUntil: 'networkidle' });
  page.setDefaultTimeout(20_000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const studio = {
    page,
    context,
    errors,
    requests,
    button,
    link: page.getByPlaceholder('example.com').first(),
    download: page.locator('.download-button'),
    /** Narrow screens show one group of settings at a time. */
    async section(name) {
      const tab = page.locator('.editor-tabs button', { hasText: name });
      if (await tab.isVisible()) await tab.click();
    },
    async style(name) {
      await studio.section('Style');
      await page.locator('.style-choice', { hasText: name }).click();
    },
    async shape(name) {
      await studio.section('Shape');
      await page.locator('.shape-choice', { hasText: name }).click();
    },
    type: (name) =>
      page.locator('.content-choice', { hasText: name }).first().click(),
    field: (name, value) => page.locator(`[name="${name}"]`).fill(value),
    verified: () => page.getByText('Scan verified').waitFor(SLOW),
    /** Verified, or honestly refused in the new look: then nothing can be saved, and a click finds
     * another drawing. Returns whether the drawing was kept. */
    async verifiedOrRedrawn() {
      const refused = page.getByText('does not pass the scan check');
      await page.getByText('Scan verified').or(refused).first().waitFor(SLOW);
      if (!(await refused.isVisible())) return true;
      assert.ok(await studio.download.isDisabled(), 'a refused drawing stays');
      await button('Try again').click();
      await studio.verified();
      return false;
    },
    status: () => page.locator('.preview-status').innerText(),
    /** Does something and waits for the verified picture that comes of it. */
    async change(action) {
      const before = await studio.picture();
      await action();
      await page.waitForFunction(
        (old) =>
          document.querySelector('.qr-shape img').getAttribute('src') !== old,
        `data:image/svg+xml,${encodeURIComponent(before)}`,
        SLOW,
      );
      await studio.verified();
      return studio.picture();
    },
    /** The picture on show, as SVG; during a search that is the last one. */
    picture: async () =>
      decodeURIComponent(
        (await page.locator('.qr-shape img').getAttribute('src')).slice(
          'data:image/svg+xml,'.length,
        ),
      ),
    async save(format, name) {
      await button(format).click();
      const [file] = await Promise.all([
        Promise.race([
          page.waitForEvent('download', { timeout: 60_000 }),
          page
            .locator('.export-note.text-destructive', { hasText: /\S/ })
            .waitFor({ timeout: 60_000 })
            .then(async () => {
              throw new Error(await page.locator('.export-note').innerText());
            }),
        ]),
        studio.download.click(),
      ]);
      const to = path.join(out, `${name}-${file.suggestedFilename()}`);
      await file.saveAs(to);
      return { path: to, name: file.suggestedFilename() };
    },
    shot: (name) => page.screenshot({ path: path.join(out, `${name}.png`) }),
  };
  return studio;
}

async function decodeSaved({ path: file }) {
  const bytes = readFileSync(file);
  return decodeAll(
    file.endsWith('.svg') ? rasterize(bytes.toString('utf8')).png : bytes,
  );
}
const digest = (text) =>
  createHash('sha256').update(text).digest('hex').slice(0, 12);
/** Everything but the colors: two pictures with the same drawing share it. */
const drawing = (svg) => digest(svg.replace(/#[\da-f]{6}/gi, '#'));

async function control(browser, name, prepare) {
  const studio = await openStudio(browser, {}, prepare);
  const { page, button } = studio;
  await studio.link.fill(LINK);
  await studio.style('Doodle');
  await page.getByPlaceholder('Caption').fill('hello');
  await studio.shape('Circle');
  await studio.verified();
  const pictures = [await studio.picture()];
  for (let i = 0; i < 2; i++) {
    await button('Shuffle').click();
    await button('Stop').waitFor();
    assert.ok(await studio.download.isDisabled(), 'no download mid-search');
    await studio.verified();
    pictures.push(await studio.picture());
  }
  assert.equal(new Set(pictures).size, 3, 'every shuffle is a new drawing');
  assert.equal(
    digest(await studio.change(() => button('Back').click())),
    digest(pictures[1]),
    'Back is exact',
  );

  await setInk(studio, '#153e75');
  await page.waitForTimeout(100);
  const kept = await studio.verifiedOrRedrawn();
  const recoloured = await studio.picture();
  assert.ok(recoloured.includes('#153e75'));
  assert.equal(
    drawing(recoloured) === drawing(pictures[1]),
    kept,
    'a color keeps the drawing as long as it scans',
  );

  const png = await studio.save('PNG', name);
  const svg = await studio.save('SVG', name);
  assert.equal(png.name, 'circle-doodle-url-qr.png');
  assert.equal(svg.name, 'circle-doodle-url-qr.svg');
  assert.equal(
    digest(readFileSync(svg.path, 'utf8')),
    digest(recoloured),
    'SVG is the preview',
  );
  assert.deepEqual(await decodeSaved(png), [LINK]);
  assert.deepEqual(await decodeSaved(svg), [LINK]);
  await studio.shot(`${name}-doodle`);

  await studio.change(() => studio.style('Icons'));
  for (const format of ['PNG', 'SVG'])
    assert.deepEqual(
      await decodeSaved(await studio.save(format, `${name}-icons`)),
      [LINK],
    );
  await studio.shot(`${name}-icons`);
  await studio.change(() => studio.style('Classic'));
  assert.deepEqual(await decodeSaved(await studio.save('PNG', name)), [LINK]);
  assert.equal(await studio.link.inputValue(), LINK, 'nothing typed again');
  assert.deepEqual(studio.errors, []);
  return studio;
}

const setInk = async (studio, color) => {
  await studio.section('Color');
  await studio.button(`Ink: ${color}`).click();
};

/** Takes video support away, as in a browser without the codecs. */
const withoutVideo = (page) =>
  page.addInitScript(() => {
    delete globalThis.VideoEncoder;
    delete globalThis.MediaRecorder;
  });

/** A stand-in for Iconify: the tests must not depend on its servers. */
const withIconify = (page) =>
  page.route('https://api.iconify.design/**', (route) =>
    route.fulfill(
      new URL(route.request().url()).pathname.endsWith('.svg')
        ? {
            contentType: 'image/svg+xml',
            headers: { 'access-control-allow-origin': '*' },
            body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#11130f"/></svg>',
          }
        : {
            json: { icons: [] },
            headers: { 'access-control-allow-origin': '*' },
          },
    ),
  );

/** Saves the video and reads its last frame. */
async function saveFilm(studio, name) {
  const video = studio.page.locator('.format-choice button').nth(2);
  const file = await studio.save((await video.innerText()).trim(), name);
  const frame = path.join(out, `${name}-last-frame.png`);
  const lastFrame = '-y -loglevel error -sseof -0.2 -i'.split(' ');
  const once = '-frames:v 1 -update 1'.split(' ');
  execFileSync('ffmpeg', [...lastFrame, file.path, ...once, frame]);
  assert.deepEqual(await decodeAll(readFileSync(frame)), [LINK]);
  console.log(`     ${file.name}, ${readFileSync(file.path).length} bytes`);
}

/** Every content type, with the exact text a scanner must return. */
const CONTENT = [
  ['Link', { url: LINK }, LINK],
  [
    'Text',
    { text: 'Привіт, Ґанок! Ёж 🎉 a\\b;c' },
    'Привіт, Ґанок! Ёж 🎉 a\\b;c',
  ],
  [
    'Email',
    { email: 'a@example.com', subject: 'Hi & bye', body: 'Two words' },
    'mailto:a@example.com?subject=Hi%20%26%20bye&body=Two%20words',
  ],
  ['Phone', { phone: '+1 555 123 4567' }, 'tel:+15551234567'],
  [
    'SMS',
    { smsPhone: '+15551234567', smsBody: 'Йду' },
    'SMSTO:+15551234567:Йду',
  ],
  [
    'Wi-Fi',
    { ssid: 'Cafe;1', password: 'p"a,s:s\\1' },
    'WIFI:T:WPA;S:Cafe\\;1;P:p\\"a\\,s\\:s\\\\1;H:false;;',
  ],
  [
    'Contact',
    { firstName: 'Їжак', lastName: 'O;Neil', address: 'Street 1, Kyiv' },
    'BEGIN:VCARD\r\nVERSION:3.0\r\nN:O\\;Neil;Їжак;;;\r\nFN:Їжак O\\;Neil\r\nADR;TYPE=WORK:;;Street 1\\, Kyiv;;;;\r\nEND:VCARD',
  ],
  [
    'Event',
    { eventTitle: 'Demo', eventStart: '2027-01-02T10:00' },
    'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nSUMMARY:Demo\r\nDTSTART:20270102T100000\r\nEND:VEVENT\r\nEND:VCALENDAR',
  ],
];
const fill = async (studio, fields) => {
  for (const [name, value] of Object.entries(fields))
    await (name === 'text'
      ? studio.page.locator('#plain-text').fill(value)
      : studio.field(name, value));
};

const SCENARIOS = {
  /** The whole journey of one link through all three styles. */
  control: (browser) => control(browser, 'control'),

  /** The same journey in a browser that cannot make videos. */
  async 'control-no-video'(browser) {
    const studio = await control(browser, 'no-video', withoutVideo);
    await studio.style('Doodle');
    await studio.verified();
    await studio.button('MP4').click();
    await studio.page.getByText('This browser cannot save video').waitFor();
    assert.ok(await studio.download.isDisabled());
    await studio.button('PNG').click();
    assert.ok(await studio.download.isEnabled());
  },

  /** Classic encodes all eight content types, and says why when there is nothing to encode. */
  async content(browser) {
    const studio = await openStudio(browser);
    assert.match(await studio.status(), /Enter your content/);
    assert.ok(await studio.download.isDisabled());
    for (const [type, fields, expected] of CONTENT) {
      await studio.type(type);
      await fill(studio, fields);
      await studio.verified();
      for (const format of ['PNG', 'SVG'])
        assert.deepEqual(
          await decodeSaved(await studio.save(format, `classic-${type}`)),
          [expected],
          type,
        );
    }
    assert.deepEqual(studio.errors, []);
  },

  /** Every pair of style and shape, as saved by the browser. */
  async matrix(browser) {
    const studio = await openStudio(browser);
    await studio.link.fill(LINK);
    await studio.shape('Square');
    for (const style of ['Classic', 'Doodle', 'Icons']) {
      await studio.style(style);
      for (const shape of await studio.page
        .locator('.shape-choice')
        .allTextContents()) {
        await studio.shape(shape);
        await studio.page.waitForTimeout(100);
        await studio.verifiedOrRedrawn();
        for (const format of ['PNG', 'SVG'])
          assert.deepEqual(
            await decodeSaved(await studio.save(format, 'matrix')),
            [LINK],
            `${style} ${shape} ${format}`,
          );
      }
    }
    assert.deepEqual(studio.errors, []);
  },

  /** Spacing moves the pattern, never the code, and is offered only where there is a pattern. */
  async spacing(browser) {
    const studio = await openStudio(browser);
    const { page } = studio;
    const slider = page.getByRole('slider', { name: 'Spacing' });
    const code = (svg) => svg.match(/<g data-code[\s\S]*?<\/g>/)?.[0];
    await studio.link.fill(LINK);
    await studio.shape('Heart');
    for (const style of ['Classic', 'Doodle', 'Icons']) {
      await studio.style(style);
      await page.waitForTimeout(100);
      await studio.verified();
      const usual = await slider.inputValue();
      assert.equal(usual, style === 'Classic' ? '0' : '1');
      const before = await studio.picture();
      await slider.focus();
      const wide = await studio.change(() => page.keyboard.press('End'));
      assert.equal(await slider.inputValue(), '4');
      if (style !== 'Classic') assert.ok(code(wide));
      assert.equal(code(wide), code(before), 'the code stays as it is');
      assert.deepEqual(
        await decodeSaved(await studio.save('PNG', `spacing-${style}`)),
        [LINK],
      );
      const back = await studio.change(async () => {
        await slider.focus();
        for (let i = 0; i < (style === 'Classic' ? 8 : 6); i++)
          await page.keyboard.press('ArrowLeft');
        assert.equal(await slider.inputValue(), usual);
        await page.waitForTimeout(300);
      });
      // Classic numbers its clip paths anew every time.
      const plain = (svg) => svg.replace(/-\d+(?=["')])/g, '');
      assert.equal(
        digest(plain(back)),
        digest(plain(before)),
        `${style}: as it was`,
      );
      await page.reload({ waitUntil: 'networkidle' });
      await studio.link.fill(LINK);
      await studio.shape('Heart');
    }
    await studio.shape('Square');
    assert.equal(await slider.count(), 0);
    assert.deepEqual(studio.errors, []);
  },

  /** Every theme draws something new that decodes, and Back returns the drawing with its theme. */
  async themes(browser) {
    const studio = await openStudio(browser);
    const { page } = studio;
    const theme = (name) =>
      page.locator('.theme-choices').getByRole('button', { name, exact: true });
    await studio.link.fill(LINK);
    await studio.shape('Circle');
    await studio.style('Doodle');
    await studio.verified();
    const seen = [];
    const names = await page.locator('.theme-choices button').allInnerTexts();
    assert.equal(names.length, 8);
    for (const [i, name] of names.entries()) {
      if (i) await studio.change(() => theme(name).click());
      assert.equal(await theme(name).getAttribute('aria-pressed'), 'true');
      const saved = await studio.save(i % 2 ? 'SVG' : 'PNG', `theme-${i}`);
      assert.deepEqual(await decodeSaved(saved), [LINK], name);
      seen.push(digest(await studio.picture()));
    }
    assert.equal(new Set(seen).size, names.length);
    const back = await studio.change(() => studio.button('Back').click());
    assert.equal(digest(back), seen.at(-2));
    assert.equal(
      await theme(names.at(-2)).getAttribute('aria-pressed'),
      'true',
    );
    assert.deepEqual(studio.errors, []);
  },

  /** Doodle takes what fits, explains what does not, and loses nothing. */
  async capacity(browser) {
    const studio = await openStudio(browser);
    await studio.shape('Square');
    await studio.style('Doodle');
    for (const [type, fields, expected] of CONTENT.filter(([type]) =>
      ['Text', 'Phone', 'Wi-Fi'].includes(type),
    )) {
      await studio.type(type);
      await fill(studio, fields);
      await studio.verified();
      assert.deepEqual(
        await decodeSaved(await studio.save('PNG', `doodle-${type}`)),
        [expected],
        type,
      );
    }
    const [, fields, expected] = CONTENT.find(([type]) => type === 'Contact');
    await studio.type('Contact');
    await fill(studio, {
      ...fields,
      company: 'A long company name '.repeat(9),
    });
    await studio.page
      .getByText(/leaves Doodle no room/)
      .first()
      .waitFor();
    assert.ok(await studio.download.isDisabled());
    await studio.shot('capacity');
    await studio.button('Use Classic').click();
    await studio.verified();
    assert.equal(
      await studio.page.locator('[name=firstName]').inputValue(),
      fields.firstName,
    );
    const [text] = await decodeSaved(await studio.save('PNG', 'long-contact'));
    assert.ok(text.startsWith(expected.slice(0, 40)), text);
    assert.deepEqual(studio.errors, []);
  },

  /** Typing, stopping and saving in the middle of a search never mix up two pictures. */
  async races(browser) {
    const studio = await openStudio(browser);
    const { page, button } = studio;
    await studio.shape('Square');
    await studio.style('Doodle');
    await studio.link.pressSequentially('https://example.com/first', {
      delay: 15,
    });
    await button('Stop').waitFor();
    await studio.link.fill('https://example.com/second');
    assert.ok(await studio.download.isDisabled());
    await button('Stop').waitFor();
    await button('Stop').click();
    await page.getByText('Stopped.').waitFor();
    assert.ok(await studio.download.isDisabled());
    await button('Try again').click();
    await studio.verified();
    // The first ones come from the last search; after them it takes a new one.
    for (let i = 0; i < 4 && !(await button('Stop').isVisible()); i++) {
      await studio.verified();
      await button('Shuffle').click();
      await page.waitForTimeout(1000);
    }
    const before = await studio.picture();
    await page.getByText('Previous result').waitFor();
    // A click on the disabled button must not save the old picture.
    let saved = 0;
    page.on('download', () => saved++);
    await studio.download.dispatchEvent('click');
    await button('Stop').click();
    await studio.verified();
    assert.equal(
      await studio.picture(),
      before,
      'Stop brings the last one back',
    );
    assert.equal(saved, 0);
    assert.deepEqual(await decodeSaved(await studio.save('SVG', 'races')), [
      'https://example.com/second',
    ]);
    await studio.link.fill('https://example.com/third');
    assert.ok(await studio.download.isDisabled());
    await studio.verified();
    assert.ok(await button('Back').isDisabled(), 'history went with the link');
    assert.deepEqual(studio.errors, []);
  },

  /** Replay never searches; the video ends with the finished code. */
  async film(browser) {
    const studio = await openStudio(browser);
    const { page, button } = studio;
    await studio.link.fill(LINK);
    await studio.style('Doodle');
    await studio.verified();
    const before = await studio.picture();
    await button('Replay').click();
    await button('Skip').waitFor();
    await page.waitForTimeout(1500);
    await studio.shot('replay');
    await button('Replay').waitFor({ timeout: 15_000 });
    assert.equal(await studio.picture(), before);
    await saveFilm(studio, 'film');
    assert.deepEqual(studio.errors, []);
  },

  /** Without WebCodecs the video is recorded in real time. */
  async 'film-recorder'(browser) {
    const studio = await openStudio(browser, {}, (page) =>
      page.addInitScript(() => {
        delete globalThis.VideoEncoder;
      }),
    );
    await studio.link.fill(LINK);
    await studio.style('Icons');
    await studio.verified();
    await saveFilm(studio, 'recorder');
    assert.deepEqual(studio.errors, []);
  },

  /** With reduced motion the drawing appears in still stages. */
  async calm(browser) {
    const studio = await openStudio(browser, { reducedMotion: 'reduce' });
    await studio.link.fill(LINK);
    await studio.shape('Square');
    await studio.style('Icons');
    await studio.verified();
    await studio.page.evaluate(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      globalThis.shown = 0;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (this.canvas.classList.contains('replay-canvas')) globalThis.shown++;
        return draw.apply(this, args);
      };
    });
    await studio.button('Replay').click();
    await studio.button('Replay').waitFor({ timeout: 15_000 });
    const draws = await studio.page.evaluate(() => globalThis.shown);
    assert.ok(draws > 0 && draws <= 14, `${draws} draws`);
  },

  /** Object URLs are given back, and workers are few and go home when idle. */
  async resources(browser) {
    const studio = await openStudio(browser, {}, (page) =>
      page.addInitScript(() => {
        const count = (globalThis.count = { urls: 0, workers: 0, most: 0 });
        const { createObjectURL, revokeObjectURL } = URL;
        URL.createObjectURL = (blob) => {
          count.urls++;
          return createObjectURL.call(URL, blob);
        };
        URL.revokeObjectURL = (url) => {
          count.urls--;
          revokeObjectURL.call(URL, url);
        };
        globalThis.Worker = class extends Worker {
          constructor(...args) {
            super(...args);
            count.workers++;
            count.most = Math.max(count.most, count.workers);
          }
          terminate() {
            count.workers--;
            super.terminate();
          }
        };
        // A minute without work passes in two seconds.
        const later = globalThis.setTimeout;
        globalThis.setTimeout = (run, ms, ...rest) =>
          later(run, ms === 60_000 ? 2000 : ms, ...rest);
      }),
    );
    await studio.link.fill(LINK);
    await studio.style('Doodle');
    await studio.verified();
    await studio.change(() => studio.button('Shuffle').click());
    await studio.save('PNG', 'resources');
    await studio.save('SVG', 'resources');
    await studio.page.waitForTimeout(3500);
    const count = await studio.page.evaluate(() => globalThis.count);
    assert.equal(count.urls, 0);
    assert.equal(count.workers, 0);
    assert.ok(count.most > 0 && count.most <= 5, `${count.most} workers`);
    // And they come back.
    await studio.change(() => studio.button('Shuffle').click());
  },

  /** Without workers the page does the work itself. */
  async 'no-workers'(browser) {
    for (const [name, prepare] of [
      [
        'throws',
        (page) =>
          page.addInitScript(() => {
            globalThis.Worker = class {
              constructor() {
                throw new Error('no workers here');
              }
            };
          }),
      ],
      ['404', (page) => page.route('**/workers/**', (route) => route.abort())],
    ]) {
      const studio = await openStudio(browser, {}, prepare);
      await studio.link.fill(LINK);
      await studio.style('Doodle');
      await studio.verified();
      assert.deepEqual(
        await decodeSaved(await studio.save('PNG', `worker-${name}`)),
        [LINK],
      );
    }
  },

  /** Nothing a person types leaves the page or stays behind in it. */
  async privacy(browser) {
    const studio = await openStudio(browser, {}, withIconify);
    const { page, requests, context } = studio;
    const marks = [];
    const mark = (name) => {
      marks.push(`leak${name}`);
      return `leak${name}`;
    };
    await studio.link.fill(`https://example.com/${mark('Url')}`);
    await studio.verified();
    // The center icon is the one feature that asks another server for something.
    await page.locator('.icon-picker-trigger').click();
    await studio.button('mdi:heart').click();
    await studio.verified();
    await studio.save('PNG', 'center-icon');
    await studio.shape('Square');
    await studio.style('Doodle');
    await page.getByPlaceholder('Caption').fill(mark('Cap'));
    await studio.verified();
    await studio.save('PNG', 'privacy');
    await studio.type('Wi-Fi');
    await fill(studio, { ssid: mark('Net'), password: mark('Pass') });
    await studio.verified();
    await studio.save('SVG', 'privacy');
    await studio.type('Contact');
    await fill(studio, {
      firstName: mark('Name'),
      contactEmail: `${mark('Mail')}@example.com`,
    });
    await studio.style('Icons');
    await page.waitForTimeout(4000);
    const kept = await page.evaluate(async () =>
      JSON.stringify([
        Object.entries(localStorage),
        Object.entries(sessionStorage),
        document.cookie,
        location.href,
        document.title,
        await indexedDB.databases(),
        await caches.keys(),
        history.state,
      ]),
    );
    const log = [...requests, kept, ...studio.errors].join('\n');
    for (const one of marks)
      assert.ok(!log.toLowerCase().includes(one.toLowerCase()), one);
    const foreign = requests
      .map((line) => line.split(' ')[0])
      .filter((url) => !url.startsWith(base) && !/^(data|blob):/.test(url));
    assert.ok(foreign.length > 0, 'the icon was asked for');
    for (const url of foreign)
      assert.match(url, /^https:\/\/api\.iconify\.design\/mdi[/.]/);
    console.log(`     foreign requests: ${[...new Set(foreign)].join(' ')}`);
    await context.close();
  },

  /** Phone, tablet and desktop: nothing overflows and everything can be hit with a thumb. */
  async layout(browser) {
    for (const [width, height] of [
      [360, 740],
      [390, 844],
      [768, 1024],
      [1440, 900],
    ]) {
      const studio = await openStudio(browser, {
        viewport: { width, height },
        deviceScaleFactor: 2,
        hasTouch: width < 1000,
        isMobile: width < 1000,
      });
      const { page } = studio;
      const measure = (when) =>
        page.evaluate((label) => {
          const problems = [];
          const wide = document.documentElement.scrollWidth - innerWidth;
          if (wide > 0) problems.push(`${label}: ${wide}px too wide`);
          for (const el of document.querySelectorAll(
            'main button, main input:not([type=checkbox]):not([type=color]), main select, main textarea, main a',
          )) {
            // A slider can be touched anywhere along its strip.
            const target =
              el.type === 'range'
                ? el.closest('[data-slot=slider]').firstElementChild
                : el;
            const { width: w, height: h } = target.getBoundingClientRect();
            if (!w || !el.checkVisibility()) continue;
            if (
              matchMedia('(pointer: coarse)').matches &&
              (h < 43.5 || w < 39.5)
            )
              problems.push(
                `${label}: ${(el.ariaLabel || el.textContent || el.name).slice(0, 30)} is ${Math.round(w)}x${Math.round(h)}`,
              );
          }
          return problems;
        }, when);
      const problems = [];
      await studio.shot(`empty-${width}`);
      problems.push(...(await measure('empty')));
      await studio.link.fill(`${LINK}&long=${'a'.repeat(300)}`);
      await studio.verified();
      problems.push(...(await measure('long link')));
      await studio.link.fill(LINK);
      await studio.style('Doodle');
      await studio.verified();
      problems.push(...(await measure('style')));
      await page.evaluate(() => scrollTo(0, 0));
      await studio.shot(`doodle-${width}`);
      const save = await studio.download.boundingBox();
      if (save.y + save.height > height)
        problems.push(`Download ends at ${save.y + save.height} of ${height}`);
      await studio.shape('Hexagon');
      await studio.verified();
      problems.push(...(await measure('shape')));
      await studio.section('Color');
      problems.push(...(await measure('appearance')));
      await studio.shot(`appearance-${width}`);
      if (width < 1000) {
        // An on-screen keyboard takes about half of the height.
        await studio.section('Content');
        await page.setViewportSize({ width, height: 420 });
        await studio.link.focus();
        await studio.link.scrollIntoViewIfNeeded();
        const box = await studio.link.boundingBox();
        if (box.y < 0 || box.y + box.height > 420)
          problems.push('keyboard hides the field');
        await studio.shot(`keyboard-${width}`);
      }
      assert.deepEqual(problems, [], `${width}px`);
      assert.deepEqual(studio.errors, []);
      await studio.context.close();
    }
  },

  /** The keyboard alone is enough, and the focus can be seen. */
  async keyboard(browser) {
    const studio = await openStudio(browser);
    const { page } = studio;
    await studio.link.fill(LINK);
    const reached = [];
    for (let i = 0; i < 70; i++) {
      await page.keyboard.press('Tab');
      const { name, ring } = await page.evaluate(() => {
        const el = document.activeElement;
        const box = el.type === 'color' ? el.parentElement : el;
        const { outlineStyle, boxShadow, borderColor } = getComputedStyle(box);
        return {
          name: el.ariaLabel || el.textContent || el.name,
          ring: outlineStyle !== 'none' || boxShadow !== 'none' || borderColor,
        };
      });
      reached.push(name.trim());
      assert.ok(ring, `${name} shows no focus`);
      if (name.trim().startsWith('Doodle'))
        await studio.change(() => page.keyboard.press('Enter'));
      if (name.startsWith('Download')) break;
    }
    for (const name of [/^Doodle/, /^Circle/, /^Ink: /, /^Download/])
      assert.ok(
        reached.some((one) => name.test(one)),
        `${name} not in ${reached.join(' | ')}`,
      );
    await studio.verified();
    assert.equal(
      await page.locator('.preview-status output').getAttribute('aria-live'),
      'polite',
    );
  },
};

const browser = await chromium.launch();
let failed = 0;
for (const name of wanted.length ? wanted : Object.keys(SCENARIOS)) {
  const start = performance.now();
  try {
    await SCENARIOS[name](browser);
    console.log(`ok   ${name} (${Math.round(performance.now() - start)} ms)`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}\n${error.stack}`);
  }
}
await browser.close();
console.log(`Files: ${out}`);
process.exitCode = failed ? 1 : 0;
