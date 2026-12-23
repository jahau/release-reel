#!/bin/sh
# Pack the built editor and its server. They need Node.js and FFmpeg, but no npm install.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version')
name="release-reel-$version"
rm -rf release
mkdir -p "release/$name/src"
cp -R dist server examples package.json LICENSE README.md SECURITY.md THIRD-PARTY-NOTICES.txt "release/$name/"
cp -R src/core "release/$name/src/"
# The server uses Zod to check requests.
mkdir -p "release/$name/node_modules"
cp -R node_modules/zod "release/$name/node_modules/"
cd release
zip -qr "$name.zip" "$name"
rm -rf "$name"
sha256sum "$name.zip" > SHA256SUMS
