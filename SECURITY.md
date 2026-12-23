# Security and privacy

## How it works

Release Reel is a web page plus a small server on your own computer. The server delivers the page
and passes finished frames to FFmpeg.

- **Local only.** The server listens on `127.0.0.1`. The page's Content-Security-Policy allows
  connections to that server only. There is no telemetry and no update check. A browser test fails
  if the editor requests anything from another address.
- **Other web sites cannot use the server.** Requests need a local `Host` name (against DNS
  rebinding) and, when present, a matching `Origin`. Everything except reading also needs a custom
  header that other sites cannot send.
- **Imported images are data.** The type is decided from the file's bytes, not from its name. Only
  PNG, JPEG and WebP are accepted; SVG is not, because it can contain scripts. The pixel size is read
  from the header and limited before the browser decodes the image.
- **Project files are data.** They are validated against a strict schema with limits for every
  value, and embedded images are checked again. Text is drawn on a canvas or shown as text, never as
  HTML.
- **FFmpeg gets fixed arguments.** It runs without a shell, reads only frames that the server has
  checked, and may read them only from a pipe. The user chooses format, size, frame rate and length
  within limits. File names from the user never reach it.
- **Limited and cleaned up.** At most two exports run at a time, and the number and size of frames
  are limited. Temporary files are in a private folder that is deleted after the download, on
  cancel, on failure and after two idle minutes.

## What to keep in mind

- **Screenshots can show secrets.** Release Reel does not look for them. Check your images first.
- **Project files contain your original images**, including metadata such as the time and place of a
  photo. Exported videos contain only the drawn pixels.
- Other programs that run under your user account can reach the local server.
- If the server is killed forcibly, a `release-reel-*` folder can remain in the system's temporary
  folder.

## Reporting a problem

Please use [private vulnerability reporting](https://github.com/jahau/release-reel/security/advisories/new)
instead of a public issue. If that page is not available, open an issue that asks for a contact and
leaves out the details.
