Release Reel makes short videos for software releases and GitHub projects from your screenshots. It
runs on your own computer, without an account, an API key or an upload.

**In this first version**

- Title, screenshot, feature card and closing scenes, with captions, transitions and brand colors
- Three templates: project launch, release update and quick teaser
- Preview with a timeline, in wide, square and tall formats
- MP4 and GIF export
- Projects saved as one JSON file that later versions will keep opening
- A complete demo of a fictional project: choose **Open demo**

**To run it** you need Node.js 22.18 or newer and FFmpeg. Unpack `release-reel-0.1.0.zip`, run
`node server/main.ts` in the folder and open <http://127.0.0.1:4173>.

**Not included yet:** sound, video clips as input, other fonts and autosave.
