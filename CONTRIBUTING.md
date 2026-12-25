# Contributing

```bash
npm ci
npm run dev               # editor with live reload, http://127.0.0.1:5173
npm run lint
npm run typecheck
npm run test:unit         # core, state and component tests
npm run test:integration  # real exports; needs ffmpeg and ffprobe
npm run build && npm run test:e2e   # the built editor in a browser
```

The browser tests use installed Chrome. With `CI=1` they use Playwright's Chromium
(`npx playwright install chromium`).

| Folder | Contents |
| --- | --- |
| `src/core` | Project format, templates, timeline and drawing. No React and no network. |
| `src/ui` | The editor |
| `src/export` | Draws the frames and sends them to the server |
| `server` | Static files, the export API and FFmpeg. Node runs the TypeScript directly. |

## Rules

1. **Local first.** No requests to other addresses, no telemetry, no accounts.
2. **`renderFrame` depends only on its arguments.** No clock, no randomness. That keeps the preview
   and the export the same.
3. **Saved projects keep opening.** If you change the format, follow
   [docs/project-format.md](docs/project-format.md).
4. **Imported files are untrusted.** Validate before decoding, and keep the limits in
   `src/core/limits.ts`.
5. **Licences.** `npm run licenses` checks the dependencies and updates the notices.

`npm run demo:assets` recreates the fictional demo project and `npm run demo:media` the pictures and
videos in `docs/media`.
