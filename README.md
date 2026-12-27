# Chess Companion Engine

This public repository hosts the browser engine assets used by the Chess Companion Tampermonkey userscript.

## Included engine

The `engine/` directory contains the unmodified single-threaded Stockfish.js Lite browser distribution from npm package `stockfish@19.0.2`, plus its GPL license text:

- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`
- `Copying.txt`

The source distribution is published by the Stockfish.js project: https://github.com/nmrugg/stockfish.js

## Enable hosting with GitHub Pages

One-time repository setup:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open the **Actions** tab.
4. Choose **Deploy Stockfish Engine to GitHub Pages**, then choose **Run workflow**.

After the Pages deployment succeeds, these public URLs should be available:

- https://daemmerwolken.github.io/chess-companion-engine/stockfish-19-lite-single.js
- https://daemmerwolken.github.io/chess-companion-engine/stockfish-19-lite-single.wasm

The deploy workflow uploads the contents of `engine/` to the root of the Pages site.

## Install the userscript

The complete userscript is stored at:

https://raw.githubusercontent.com/daemmerwolken/chess-companion-engine/main/userscript/chess-companion-v1.0.user.js

Import that file into Tampermonkey after Pages is successfully deployed.

The userscript downloads both engine assets with Tampermonkey's cross-origin request permission, creates local Blob URLs, then starts the Stockfish JavaScript itself as a Worker and passes the WASM Blob URL in the Worker URL fragment. This avoids the earlier nested `importScripts()` loader.

## Scope

The engine tab analyses manually supplied FEN study positions. It is intended for study, completed-game review, and bot-game analysis—not live assistance during games against human opponents.
