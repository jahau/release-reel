This version fixes canceling an export.

**Fixed**

- "Cancel export" works at once, also while the browser is still drawing a frame or the export is
  starting. Before, the dialog could stay on "0 % of frames drawn" for seconds.

Projects saved with 0.1.0 open as before.

**To run it** you need Node.js 22.18 or newer and FFmpeg. Unpack `release-reel-0.1.1.zip`, run
`node server/main.ts` in the folder and open <http://127.0.0.1:4173>.
