# Release Reel

[![CI](https://github.com/jahau/release-reel/actions/workflows/ci.yml/badge.svg)](https://github.com/jahau/release-reel/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/jahau/release-reel)](https://github.com/jahau/release-reel/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Make a short video for a software release or a GitHub project from your screenshots. You arrange
scenes, write captions, pick colors and export an MP4 or a GIF. Everything runs on your own
computer: no account, no API key, no AI service, no upload.

![A reel made with Release Reel for Fernway, a fictional project](docs/media/fernway.gif)

This is the included demo, exported with the "README size" GIF setting. Fernway is a fictional
project. [The same reel as MP4](docs/media/fernway.mp4) ·
[30-second walkthrough of the editor](docs/media/walkthrough.mp4)

## Install

You need:

- [Node.js](https://nodejs.org) 22.18 or newer
- [FFmpeg](https://ffmpeg.org/download.html) with an H.264 encoder, on your `PATH`
  (Debian/Ubuntu `sudo apt install ffmpeg`, macOS `brew install ffmpeg`, Windows
  `winget install ffmpeg`)
- a current version of Chrome, Edge, Firefox or Safari (the automated tests use Chromium)

```bash
git clone https://github.com/jahau/release-reel.git
cd release-reel
npm ci
npm run build
npm start
```

Open <http://127.0.0.1:4173>. Use `PORT=5000 npm start` for another port and
`RELEASE_REEL_FFMPEG=/path/to/ffmpeg` for an FFmpeg that is not on the `PATH`.

The archive on the [releases page](https://github.com/jahau/release-reel/releases) is already
built: unpack it and run `node server/main.ts`.

## Make a reel

1. Choose a template: **Project launch**, **Release update** or **Quick teaser**.
2. Click **Import screenshots** and select your images, or drop them on the preview. They fill the
   empty screenshot scenes in order; extra images get scenes of their own.
3. Click a scene in the timeline and edit its text, length, transition and motion on the right.
4. Pick the shape (16:9, 1:1 or 9:16) and the brand colors.
5. Press **Export**, choose MP4 or GIF, then **Download**.

![The editor with the demo project](docs/media/editor.png)

| Scene | What it shows |
| --- | --- |
| Title | Small text, a headline and one paragraph |
| Screenshot | An image with a caption, an optional window frame, and zoom or drift |
| Feature cards | A headline and one to six cards |
| Closing | A headline, a command and a link |

Transitions: cut, fade, slide, wipe and zoom. Long text shrinks to fit its box.

## Export

| Setting | 16:9 size | Frames per second |
| --- | --- | --- |
| MP4, full size | 1920×1080 | 30 |
| MP4, two thirds | 1280×720 | 30 |
| MP4, half size | 960×540 | 15 |
| GIF, README size | 768×432 | 12 |
| GIF, small | 480×270 | 10 |

The preview and the export use the same drawing code, so the video matches what you see. On a
four-core laptop the 22-second demo took about 80 seconds in full size and 17 seconds as a GIF.
Keep the tab visible while exporting: browsers slow down hidden tabs.

![The export dialog with a finished video](docs/media/export.png)

GitHub shows GIFs inside a README. To show an MP4 as a player, drag it into the README editor or an
issue on github.com.

## Projects

**Save project** downloads one `.reel.json` file with the scenes, colors and screenshots.
**Open project** restores it. The file has a format version: newer versions of Release Reel will
keep opening older files, and a file from a newer version is refused with an explanation instead of
being read wrongly. See [docs/project-format.md](docs/project-format.md).

There is no autosave. The browser warns you if you close the tab with unsaved changes.

## Limits

| | |
| --- | --- |
| Screenshots | PNG, JPEG or WebP; 15 MB, 8192 pixels per side and 40 megapixels each; 30 per reel |
| Reel | 40 scenes, 180 seconds; GIF exports 30 seconds |
| Project file | 150 MB |

No sound, no video clips as input, and one font (Inter). Text in scripts that Inter does not cover,
such as Chinese or Arabic, uses a font from your system.

## Privacy and security

The editor talks only to its own server, which listens on `127.0.0.1` and runs FFmpeg. Screenshots
stay in the browser tab until you save or export. Export frames go to a temporary folder that is
deleted when the export ends. Details: [SECURITY.md](SECURITY.md).

## Development

`npm run dev` starts the editor with live reload. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The built editor contains React, Zod and the Inter font (SIL Open Font License); see
[THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). FFmpeg is a separate program that you install
yourself.
