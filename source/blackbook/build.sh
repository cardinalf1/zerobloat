#!/bin/sh
# Compiles the switched-off AI coach into source/assets/bb-coach.js. Needs esbuild 0.25 (npm i -g esbuild@0.25.0, or ESBUILD=path).
cd "$(dirname "$0")" && "${ESBUILD:-esbuild}" coach.ts --bundle --minify --format=iife --global-name=BBCoach --target=es2020 --charset=utf8 \
  --banner:js="/* AI coach from Blackbook (MIT, see licenses/MIT-Blackbook.txt). Switched off: nothing calls it. Source: source/blackbook/ */" --outfile=../assets/bb-coach.js
