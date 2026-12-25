# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.1] - 2026-12-25

### Fixed

- "Cancel export" works at once, also while the browser is still drawing a frame or the export is
  starting. Before, the dialog could stay on "0 % of frames drawn" for seconds.

## [0.1.0] - 2026-12-25

First version.

- Scene editor with title, screenshot, feature card and closing scenes, undo and redo
- Import of PNG, JPEG and WebP screenshots, several at a time
- Captions, brand colors, five transitions and three kinds of motion
- Templates for a project launch, a release update and a quick teaser
- Preview with a timeline, in 16:9, 1:1 and 9:16
- MP4 and GIF export with the FFmpeg on your computer
- Projects saved as one JSON file with a format version
- A complete demo of a fictional project
