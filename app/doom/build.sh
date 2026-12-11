#!/bin/sh
# Builds dist/ from the sources here: the engine with Emscripten, in a container, and the page
# beside it. The compiler's version is fixed so the same sources give the same program.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e EM_CACHE=/tmp/emcache -v "$here":/src -w /src/sonora \
  emscripten/emsdk:4.0.10 make -j4 OUT=../dist
cp "$here"/web/index.html "$here"/web/player.js "$here"/dist/
