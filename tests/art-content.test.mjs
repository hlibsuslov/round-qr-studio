import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_FIELDS, prepareContent } from '../lib/qr-content.ts';
import { compose, LOOK, settle } from './helpers/art.mjs';
import { decodeAll, rasterize } from './helpers/decode.mjs';

const LONG = `https://example.com/${'aB3/'.repeat(70)}`;
const text = (value) => ['text', { text: value }];
const contact = [
  'contact',
  {
    firstName: 'Їжак',
    lastName: "O'Neil; Jr",
    contactPhone: '+1 (555) 123-4567 ext. 89',
    contactEmail: 'a+b@example.com',
    address: 'Street 1, Kyiv',
  },
];

for (const [style, content] of Object.entries({
  doodle: [
    text(LONG.slice(0, 106)), // the last byte that fits
    text('Привіт, Ґанок! 🎉 a\\b;c"'),
    ['wifi', { ssid: 'Кафе;1', password: 'p"a,s:s\\1' }],
    ['email', { email: 'a@example.com', subject: 'Hi & bye' }],
  ],
  icons: [
    text(LONG.slice(0, 263)),
    ['url', { url: 'HTTPS://Example.com:8080/Path/%D0%AF?q=A+b&X=1#Frag' }],
    contact,
    ['event', { eventTitle: 'Demo, day 1', eventStart: '2027-01-02T10:00' }],
    ['sms', { smsPhone: '+15551234567', smsBody: 'Йду 🙂' }],
  ],
}))
  for (const [type, fields] of content)
    test(`${style} returns ${type} content byte for byte`, async () => {
      const { payload, error, bytes } = prepareContent(type, {
        ...INITIAL_FIELDS,
        ...fields,
      });
      assert.equal(error, '');
      // Not every page passes the strict check; the app looks further in that case, and so does this.
      let rendered = null;
      for (let seed = 1; seed < 9 && !rendered; seed++)
        for (const page of await compose(style, seed, { payload }))
          rendered ??= settle(page, LOOK);
      assert.ok(rendered, `${bytes} bytes`);
      const { png } = rasterize(rendered.svg, 1520, '#ffffff');
      assert.deepEqual(await decodeAll(png), [payload]);
    });
