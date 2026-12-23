# Project file format

A project is one UTF-8 JSON file, by convention `name.reel.json`. The exact rules are in
[`src/core/model.ts`](../src/core/model.ts); unknown fields are refused.

```json
{
  "format": "release-reel-project",
  "version": 1,
  "name": "Fernway 1.0",
  "aspect": "16:9",
  "brand": { "background": "#163528", "surface": "#21493a", "text": "#f6f3e8", "accent": "#f2a950" },
  "assets": [
    { "id": "trail-list", "name": "trail-list.png", "type": "image/png", "width": 1440, "height": 900, "data": "<base64>" }
  ],
  "scenes": [
    {
      "id": "list",
      "type": "screenshot",
      "duration": 4,
      "transition": { "type": "slide", "duration": 0.7 },
      "assetId": "trail-list",
      "caption": "See which trails are open before you leave home.",
      "captionPosition": "bottom",
      "frame": "window",
      "motion": "zoom-in"
    }
  ]
}
```

- `duration` is in seconds. A transition plays at the start of its scene, on top of the end of the
  previous scene, and takes at most half of its scene. The first scene has no transition.
- `assets` hold the original image bytes, including any metadata they had.
- `motion` values: `none`, `zoom-in`, `zoom-out`, `pan` (called "Drift sideways" in the editor).

## Compatibility

- `version` is a whole number that changes only when older versions of Release Reel could not read
  the file correctly.
- Release Reel opens every version up to its own, upgrading step by step in
  [`src/core/project-file.ts`](../src/core/project-file.ts).
- `tests/fixtures/project-v1.reel.json` is a file saved in format 1. It is never regenerated, and a
  test checks that it still opens. Each new format version adds a fixture of its own.
