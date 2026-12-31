<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/favicon.svg">
    <img src="public/logo.svg" width="64" height="64" alt="">
  </picture>
  <h1>Round QR Studio</h1>
  <p>Makes QR codes in the shape of a circle, heart, flower and five more, drawn as dots, doodles or icons.</p>
  <p><a href="https://round-qr-studio-hlib.vercel.app"><strong>Open the app</strong></a></p>
  <p>
    <img src="docs/images/desktop.png" width="76%" alt="The editor in a wide window">
    <img src="docs/images/mobile.png" width="21.9%" alt="The editor in a phone-sized window">
  </p>
</div>

- Encodes links, text, email, phone, SMS, Wi-Fi, contacts and calendar events.
- Every style works in all eight shapes, and switching keeps what you typed.
- Spacing brings the pattern around the code closer or moves it away.
- Doodle has eight themes, from Crypto and School to Travel.
- Doodle and Icons can carry a caption. Shuffle makes a new drawing, Back returns the one before, Replay shows it being drawn.
- Downloads PNG and SVG, and MP4 for Doodle and Icons.

## Styles

|                  |                                          Classic                                          |                                          Doodle                                           |                                          Icons                                           |
| ---------------- | :---------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------: |
|                  | <img src="public/styles/classic.svg" width="150" alt="A Classic code made of round dots"> | <img src="public/styles/doodle.svg" width="150" alt="A Doodle code made of pen drawings"> | <img src="public/styles/icons.svg" width="150" alt="An Icons code made of yellow icons"> |
| Longest content  |                                        1,273 bytes                                        |                                         106 bytes                                         |                                        263 bytes                                         |
| Error correction |                                      H, the highest                                       |                                       L, the lowest                                       |                                      L, the lowest                                       |

In Doodle and Icons the drawing [is the code](docs/how-it-works.md#the-drawing-is-the-code), not a picture laid over it. Finding one takes a few seconds, and long content leaves no room to draw.

## Before you print

"Scan verified" means that the app read the finished picture back and got your exact content. It says nothing about your printer, paper, light or phone, so **test a print first**. Print Doodle and Icons larger than a plain code: their lines are thinner. The full light margin of the QR standard is there in Square and with Spacing at its widest; otherwise the pattern [stands closer to the code](docs/how-it-works.md#shapes-and-the-light-margin).

## Privacy

Nothing you type or make leaves the page: no server, no storage, no analytics.
The one exception is the optional center icon in Classic, which asks Iconify (`api.iconify.design`) for the icon you pick or the words you search.

## Run it

Needs Node.js 22, version 22.13 or newer.

```bash
git clone https://github.com/hlibsuslov/round-qr-studio.git
cd round-qr-studio
npm ci
npm run dev
```

## Documents

- [How it works](docs/how-it-works.md): styles, shapes, the scan check, video and code structure
- [Doodle themes](docs/doodle-themes.md): how the drawings are made and tested
- [Development](docs/development.md): commands, tests, updating the drawing engine
- [Contributing](CONTRIBUTING.md) and [security](SECURITY.md)

## License

[MIT](LICENSE). Doodle and Icons are drawn by [Doodle QR](https://github.com/iarmankhan/doodle-qr), Copyright (c) 2026 Arman Khan, also [MIT](vendor/doodle-qr/LICENSE). Everything else borrowed is in the [third-party notices](THIRD_PARTY_NOTICES.md).
