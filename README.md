# Chess Companion Engine

Static hosting repository for the Chess Companion browser userscript.

## Engine files

Place the official **Stockfish.js single-threaded Lite** browser distribution in the repository root:

- `stockfish.js`
- `stockfish.wasm`

Use the official Stockfish.js package release and preserve its accompanying license/copyright notices. Do not rename files unless you also update the worker loader in the userscript.

## GitHub Pages

After adding the files, enable GitHub Pages:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose `main` and `/(root)`.
4. Save.

The engine worker URLs will then be:

```
https://daemmerwolken.github.io/chess-companion-engine/stockfish.js
https://daemmerwolken.github.io/chess-companion-engine/stockfish.wasm
```

## Important

Do not upload an engine binary unless it comes from the official Stockfish.js distribution. Include the exact license files from that distribution.

This repository currently contains hosting instructions only; the engine binaries must still be added and GitHub Pages enabled before these URLs work.
