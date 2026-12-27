// ==UserScript==
// @name         Chess Companion - Stockfish
// @namespace    chess-companion
// @version      1.4.1
// @require      https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js
// @downloadURL  https://raw.githubusercontent.com/daemmerwolken/chess-companion-engine/main/userscript/chess-companion-v1.0.user.js
// @updateURL    https://raw.githubusercontent.com/daemmerwolken/chess-companion-engine/main/userscript/chess-companion-v1.0.user.js
// @description  Post-game move-by-move Stockfish review for Chess.com
// @match        https://www.chess.com/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      daemmerwolken.github.io
// @run-at       document-idle
// ==/UserScript==

(function () {
'use strict';

if (document.getElementById('chess-companion')) return;

var ENGINE_BASE = 'https://daemmerwolken.github.io/chess-companion-engine/';
var ENGINE_JS = ENGINE_BASE + 'stockfish-19-lite-single.js';
var ENGINE_WASM = ENGINE_BASE + 'stockfish-19-lite-single.wasm';

var symbols = {
  wp:'♙', wn:'♘', wb:'♗', wr:'♖', wq:'♕', wk:'♔',
  bp:'♟', bn:'♞', bb:'♝', br:'♜', bq:'♛', bk:'♚'
};

var style = document.createElement('style');
style.textContent = [
'#chess-companion {position:fixed;right:18px;top:100px;width:300px;max-height:85vh;overflow-y:auto;z-index:999999;box-sizing:border-box;padding:14px;border:1px solid #444b5a;border-radius:12px;background:#20232b;color:white;font-family:Arial,sans-serif;box-shadow:0 8px 28px #0008;}',
'#chess-companion h2 {font-size:17px;margin:0 0 12px;}',
'#chess-companion button {background:#343a48;color:white;border:0;border-radius:6px;padding:8px 10px;cursor:pointer;font-size:12px;}',
'#chess-companion button:disabled {opacity:.4;cursor:not-allowed;}',
'#chess-companion button:hover:not(:disabled) {background:#4b5568;}',
'#cc-tabs {display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px;}',
'#cc-tabs button.active {background:#526b91;}',
'#chess-companion #cc-board {display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));width:100%;aspect-ratio:1/1;box-sizing:border-box;overflow:hidden;border:2px solid #555;}',
'#chess-companion .cc-square {width:100%;height:100%;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;font-size:clamp(17px,5vw,29px);line-height:1;}',
'.cc-light {background:#eeeed2;} .cc-dark {background:#769656;}',
'.cc-white-piece {color:white;text-shadow:-1px -1px 1px #333,1px 1px 1px #333;}',
'.cc-black-piece {color:#242424;text-shadow:0 1px 1px #fff8;}',
'#cc-status {font-size:12px;color:#c5cad5;margin-top:10px;}',
'#cc-engine textarea,#cc-engine input {width:100%;box-sizing:border-box;padding:8px;margin:5px 0 10px;border-radius:6px;border:1px solid #555d6d;background:#171a21;color:white;font-family:monospace;}',
'#cc-engine label {display:block;font-size:12px;color:#c5cad5;}',
'#cc-engine .cc-result {background:#292f3b;padding:10px;border-radius:8px;margin-top:10px;font-size:13px;line-height:1.8;}',
'#cc-engine .cc-row {display:flex;gap:7px;} #cc-engine .cc-row button, #cc-review .cc-row button, #cc-live .cc-row button {flex:1;}',
'#chess-companion #cc-live-board {display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));width:100%;aspect-ratio:1/1;box-sizing:border-box;overflow:hidden;border:2px solid #555;margin-top:10px;}',
'#chess-companion .cc-best-from {outline:3px solid #facc15;outline-offset:-3px;}',
'#chess-companion .cc-best-to {outline:3px solid #22c55e;outline-offset:-3px;}',
'#cc-live label {display:block;font-size:12px;color:#c5cad5;}',
'#cc-live select {width:100%;box-sizing:border-box;padding:8px;margin:5px 0 10px;border-radius:6px;border:1px solid #555d6d;background:#171a21;color:white;}',
'#cc-live select {width:100%;box-sizing:border-box;padding:8px;margin:5px 0 10px;border-radius:6px;border:1px solid #555d6d;background:#171a21;color:white;}',
'#cc-live input {width:100%;box-sizing:border-box;padding:8px;margin:5px 0 10px;border-radius:6px;border:1px solid #555d6d;background:#171a21;color:white;}',
'#cc-live .cc-result {background:#292f3b;padding:10px;border-radius:8px;margin-top:10px;font-size:13px;line-height:1.8;}',
'#cc-live-status {font-size:12px;color:#c5cad5;margin-top:10px;}' ,
'#cc-review-status {font-size:12px;color:#c5cad5;margin-top:10px;}',
'#cc-review-results {overflow-x:auto;max-height:360px;margin-top:10px;}',
'#cc-review-results table {border-collapse:collapse;width:100%;font-size:10px;white-space:nowrap;}',
'#cc-review-results th,#cc-review-results td {padding:5px 4px;border-bottom:1px solid #444b5a;text-align:left;}',
'#cc-review-summary {font-size:11px;color:#d9dfeb;margin-top:8px;line-height:1.5;}'
].join('\n');
document.head.appendChild(style);

var panel = document.createElement('section');
panel.id = 'chess-companion';
panel.innerHTML = [
'<h2>♟ Chess Companion</h2>',
'<div id="cc-tabs">',
'<button data-tab="analysis" class="active">Analysis</button>',
'<button data-tab="engine">Engine</button>',
'<button data-tab="live">Live</button>',
'<button data-tab="review">Review</button>',
'<button data-tab="history">History</button>',
'<button data-tab="appearance">Style</button>',
'</div>',
'<div id="cc-content"><div id="cc-board"></div></div>',
'<div id="cc-status">Searching for Chess.com board...</div>',
'<br><button id="cc-hide">Hide panel</button>'
].join('');
document.body.appendChild(panel);

var content = panel.querySelector('#cc-content');
var status = panel.querySelector('#cc-status');
var board = panel.querySelector('#cc-board');
var tabs = panel.querySelectorAll('[data-tab]');

var currentTab = 'analysis';
var lastPosition = '';
var worker = null;
var workerBlobURL = null;
var wasmBlobURL = null;
var ready = false;
var loading = false;
var searching = false;
var reviewing = false;
var reviewStopRequested = false;
var reviewSearchWaiter = null;
var liveEnabled = false;
var liveLastFen = '';
var liveDepth = 12;
var liveMySide = 'w';
var autoPlayEnabled = false;
var autoMoveBusy = false;
var liveSearchWaiter = null;
var liveBestMove = '';
var liveLastScore = null;
var liveLastSan = '';
var startupTimer = null;
var searchTimer = null;

// BOARD MIRROR

function findBoard() {
  return document.querySelector('wc-chess-board') ||
         document.querySelector('chess-board');
}

function readPieces(chessBoard) {
  var pieces = {};
  chessBoard.querySelectorAll('.piece').forEach(function (element) {
    var classes = Array.from(element.classList);
    var piece = classes.find(function (c) { return /^[wb][pnbrqk]$/.test(c); });
    var square = classes.find(function (c) { return /^square-[1-8][1-8]$/.test(c); });
    if (piece && square) pieces[square.slice(7)] = piece;
  });
  return pieces;
}

function drawBoard(pieces) {
  var fragment = document.createDocumentFragment();
  for (var rank = 8; rank >= 1; rank--) {
    for (var file = 1; file <= 8; file++) {
      var square = document.createElement('div');
      square.className = 'cc-square ' +
        ((rank + file) % 2 ? 'cc-dark' : 'cc-light');
      var piece = pieces[String(file) + String(rank)];
      if (piece) {
        square.textContent = symbols[piece] || '';
        square.classList.add(piece.charAt(0) === 'w' ? 'cc-white-piece' : 'cc-black-piece');
      }
      fragment.appendChild(square);
    }
  }
  board.replaceChildren(fragment);
}

function updateBoard() {
  if (currentTab !== 'analysis') return;
  var chessBoard = findBoard();
  if (!chessBoard) {
    status.textContent = 'Chess.com board not detected.';
    return;
  }
  var pieces = readPieces(chessBoard);
  var signature = JSON.stringify(pieces);
  if (signature !== lastPosition) {
    lastPosition = signature;
    drawBoard(pieces);
  }
  status.textContent = Object.keys(pieces).length
    ? 'Board detected and synchronized.'
    : 'Waiting for pieces.';
}

// ENGINE UI

function engineHTML() {
  return [
    '<div id="cc-engine">',
    '<strong>♟ Stockfish Engine</strong>',
    '<div class="cc-result" id="cc-engine-status">Engine not loaded.</div>',
    '<br>',
    '<label for="cc-fen">Study position (FEN)</label>',
    '<textarea id="cc-fen" rows="4">rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1</textarea>',
    '<label for="cc-elo">Approximate playing strength</label>',
    '<input id="cc-elo" type="number" min="1320" max="3190" value="1800">',
    '<label for="cc-depth">Analysis depth (1–20)</label>',
    '<input id="cc-depth" type="number" min="1" max="20" value="12">',
    '<div class="cc-row"><button id="cc-start" disabled>Start analysis</button><button id="cc-stop" disabled>Stop</button></div>',
    '<div class="cc-result">',
    '<div>Evaluation: <strong id="cc-evaluation">—</strong></div>',
    '<div>Best move: <strong id="cc-bestmove">—</strong></div>',
    '<div>Depth: <strong id="cc-depth-result">—</strong></div>',
    '<div>Nodes: <strong id="cc-nodes">—</strong></div>',
    '</div>',
    '<p style="font-size:11px;color:#aeb6c5;line-height:1.5">Study and completed-game positions only. Enter a complete FEN. Evaluation is shown from the side-to-move perspective.</p>',
    '</div>'
  ].join('');
}

function engineStatus(message) {
  var el = document.getElementById('cc-engine-status');
  if (el) el.textContent = message;
  var reviewEl = document.getElementById('cc-review-status');
  if (reviewEl && !reviewing) reviewEl.textContent = message;
}

function engineButtons() {
  var start = document.getElementById('cc-start');
  var stop = document.getElementById('cc-stop');
  var reviewStart = document.getElementById('cc-review-start');
  var reviewStop = document.getElementById('cc-review-stop');
  var liveStart = document.getElementById('cc-live-start');
  var liveAuto = document.getElementById('cc-live-auto');
  var liveStop = document.getElementById('cc-live-stop');
  if (start) start.disabled = !ready || searching || reviewing || liveEnabled;
  if (stop) stop.disabled = !searching || reviewing || liveEnabled;
  if (reviewStart) reviewStart.disabled = !ready || searching || reviewing || liveEnabled;
  if (reviewStop) reviewStop.disabled = !reviewing;
  var botPage = isConfirmedBotPage();
  if (liveStart) liveStart.disabled = !ready || searching || reviewing || liveEnabled || !botPage;
  if (liveAuto) liveAuto.disabled = !ready || searching || reviewing || autoPlayEnabled || !botPage;
  if (liveStop) liveStop.disabled = !liveEnabled;
}

// PRIVILEGED DOWNLOAD

function gmRequest(url, responseType) {
  responseType = responseType || 'text';
  return new Promise(function (resolve, reject) {
    GM_xmlhttpRequest({
      method: 'GET',
      url: url,
      responseType: responseType,
      timeout: 60000,
      onload: function (response) {
        if (response.status < 200 || response.status >= 300) {
          reject(new Error('HTTP ' + response.status + ' downloading ' + url));
          return;
        }
        resolve(response.response);
      },
      onerror: function () { reject(new Error('Network request failed: ' + url)); },
      ontimeout: function () { reject(new Error('Download timed out: ' + url)); }
    });
  });
}

function cleanupWorker() {
  clearTimeout(startupTimer);
  if (reviewSearchWaiter) {
    clearTimeout(reviewSearchWaiter.timeout);
    var pendingReviewSearch = reviewSearchWaiter;
    reviewSearchWaiter = null;
    pendingReviewSearch.reject(new Error('Stockfish worker stopped.'));
  }
  if (liveSearchWaiter) {
    clearTimeout(liveSearchWaiter.timeout);
    var pendingLiveSearch = liveSearchWaiter;
    liveSearchWaiter = null;
    pendingLiveSearch.reject(new Error('Stockfish worker stopped.'));
  }
  liveEnabled = false;
  autoPlayEnabled = false;
  autoMoveBusy = false;
  reviewing = false;
  reviewStopRequested = true;
  clearTimeout(searchTimer);
  if (worker) {
    worker.terminate();
    worker = null;
  }
  if (workerBlobURL) {
    URL.revokeObjectURL(workerBlobURL);
    workerBlobURL = null;
  }
  if (wasmBlobURL) {
    URL.revokeObjectURL(wasmBlobURL);
    wasmBlobURL = null;
  }
  ready = false;
  loading = false;
  searching = false;
}

function failEngine(message) {
  cleanupWorker();
  engineStatus(message);
  engineButtons();
}

// KEY LOADER FIX:
// Stockfish.js reads the WASM URL from the Worker URL hash.
// The engine JavaScript itself is the Worker script; no wrapper or
// importScripts() layer is used.

async function loadEngine() {
  if (worker || loading) return;
  loading = true;
  engineStatus('Downloading Stockfish JavaScript...');

  try {
    var jsSource = await gmRequest(ENGINE_JS, 'text');
    if (typeof jsSource !== 'string' || jsSource.length < 1000 ||
        /<html[\s>]/i.test(jsSource.slice(0, 1000))) {
      throw new Error('Invalid engine JavaScript download.');
    }

    engineStatus('Downloading Stockfish WASM...');
    var wasmData = await gmRequest(ENGINE_WASM, 'arraybuffer');

    if (wasmData instanceof Uint8Array) {
      wasmData = wasmData.buffer.slice(
        wasmData.byteOffset,
        wasmData.byteOffset + wasmData.byteLength
      );
    }
    if (!(wasmData instanceof ArrayBuffer) || wasmData.byteLength < 100000) {
      throw new Error('Invalid engine WASM download.');
    }

    wasmBlobURL = URL.createObjectURL(
      new Blob([wasmData], { type: 'application/wasm' })
    );

    workerBlobURL = URL.createObjectURL(
      new Blob([jsSource], { type: 'text/javascript' })
    );

    var workerURLWithWasm =
      workerBlobURL + '#' + encodeURIComponent(wasmBlobURL);

    engineStatus('Starting Stockfish worker...');
    worker = new Worker(workerURLWithWasm);

    worker.onmessage = function (event) {
      var message = event.data;
      if (typeof message === 'string') handleEngineMessage(message);
      else if (message && typeof message.data === 'string') handleEngineMessage(message.data);
    };

    worker.onerror = function (event) {
      console.error('Stockfish worker error:', event.message || event);
      failEngine('Worker failed: ' + (event.message || 'unknown error'));
    };

    worker.postMessage('uci');

    startupTimer = setTimeout(function () {
      if (!ready) failEngine('Stockfish startup timed out.');
    }, 60000);

  } catch (error) {
    console.error('Stockfish loading error:', error);
    failEngine('Loading failed: ' + error.message);
  }
}

// UCI PROTOCOL

function handleEngineMessage(message) {
  var text = String(message).trim();

  if (text === 'uciok') {
    worker.postMessage('isready');
    return;
  }

  if (text === 'readyok') {
    clearTimeout(startupTimer);
    ready = true;
    loading = false;
    engineStatus('Stockfish ready.');
    engineButtons();
    return;
  }

  if (text.indexOf('info ') === 0) {
    var depth = text.match(/\bdepth (\d+)/);
    var score = text.match(/\bscore (cp|mate) (-?\d+)/);
    if (score && reviewSearchWaiter) {
      reviewSearchWaiter.score = { type: score[1], value: Number(score[2]) };
    }
    if (score && liveSearchWaiter) {
      liveSearchWaiter.score = { type: score[1], value: Number(score[2]) };
    }
    var nodes = text.match(/\bnodes (\d+)/);
    var pv = text.match(/\bpv ((?:[a-h][1-8]){2}[qrbn]?)/);

    if (depth) {
      var depthEl = document.getElementById('cc-depth-result');
      if (depthEl) depthEl.textContent = depth[1];
    }

    if (score) {
      var value = score[1] === 'mate'
        ? 'Mate in ' + score[2]
        : (Number(score[2]) / 100).toFixed(2);
      var scoreEl = document.getElementById('cc-evaluation');
      if (scoreEl) scoreEl.textContent = value;
    }

    if (nodes) {
      var nodesEl = document.getElementById('cc-nodes');
      if (nodesEl) nodesEl.textContent = Number(nodes[1]).toLocaleString();
    }

    if (pv) {
      var bestEl = document.getElementById('cc-bestmove');
      if (bestEl) bestEl.textContent = pv[1];
    }
    return;
  }

  if (text.indexOf('bestmove ') === 0) {
    var move = text.split(/\s+/)[1];
    if (reviewSearchWaiter) {
      var completedSearch = reviewSearchWaiter;
      reviewSearchWaiter = null;
      clearTimeout(completedSearch.timeout);
      searching = false;
      completedSearch.resolve({ score: completedSearch.score, bestmove: move });
      engineButtons();
      return;
    }
    if (liveSearchWaiter) {
      var completedLiveSearch = liveSearchWaiter;
      liveSearchWaiter = null;
      clearTimeout(completedLiveSearch.timeout);
      searching = false;
      completedLiveSearch.resolve({ score: completedLiveSearch.score, bestmove: move });
      engineButtons();
      return;
    }
    var moveEl = document.getElementById('cc-bestmove');
    if (moveEl) moveEl.textContent = move === '(none)' ? 'No legal move' : move;
    searching = false;
    clearTimeout(searchTimer);
    engineStatus('Analysis complete.');
    engineButtons();
  }
}

// BASIC FEN VALIDATION

function validFen(fen) {
  var fields = fen.trim().split(/\s+/);
  if (fields.length !== 6) return false;

  var rows = fields[0].split('/');
  if (rows.length !== 8) return false;

  for (var row of rows) {
    var count = 0;
    for (var char of row) {
      if (/^[1-8]$/.test(char)) count += Number(char);
      else if (/^[prnbqkPRNBQK]$/.test(char)) count++;
      else return false;
    }
    if (count !== 8) return false;
  }

  return /^[wb]$/.test(fields[1]) &&
    /^(?:-|K?Q?k?q?)$/.test(fields[2]) &&
    /^(?:-|[a-h][36])$/.test(fields[3]) &&
    /^\d+$/.test(fields[4]) &&
    /^\d+$/.test(fields[5]) &&
    (fields[0].match(/K/g) || []).length === 1 &&
    (fields[0].match(/k/g) || []).length === 1;
}

// ANALYSIS CONTROLS

function isConfirmedBotPage() {
  var path = window.location.pathname;
  return path === '/play/computer' ||
    path.indexOf('/play/computer/') === 0 ||
    path === '/play/bots' ||
    path.indexOf('/play/bots/') === 0 ||
    /^\/game\/computer(?:\/|$)/.test(path);
}

function startAnalysis() {
  if (!ready || searching || reviewing || liveEnabled || !worker) return;

  var fen = document.getElementById('cc-fen').value.trim();
  if (!validFen(fen)) {
    engineStatus('Invalid FEN. Check the position fields.');
    return;
  }

  var depth = Math.max(1, Math.min(
    20, Number(document.getElementById('cc-depth').value) || 12
  ));
  var elo = Math.max(1320, Math.min(
    3190, Number(document.getElementById('cc-elo').value) || 1800
  ));

  worker.postMessage('setoption name UCI_LimitStrength value true');
  worker.postMessage('setoption name UCI_Elo value ' + elo);
  worker.postMessage('ucinewgame');
  worker.postMessage('position fen ' + fen);

  document.getElementById('cc-evaluation').textContent = 'Thinking...';
  document.getElementById('cc-bestmove').textContent = 'Calculating...';
  document.getElementById('cc-depth-result').textContent = '0';
  document.getElementById('cc-nodes').textContent = '0';

  searching = true;
  engineStatus('Stockfish is analysing...');
  engineButtons();

  clearTimeout(searchTimer);
  searchTimer = setTimeout(function () {
    if (searching && worker) {
      worker.postMessage('stop');
      searching = false;
      engineStatus('Analysis timed out.');
      engineButtons();
    }
  }, 120000);

  worker.postMessage('go depth ' + depth);
}

function stopAnalysis() {
  if (liveEnabled) {
    stopLiveAnalysis();
    return;
  }
  if (reviewing) {
    stopGameReview();
    return;
  }
  if (!worker || !searching) return;
  worker.postMessage('stop');
  searching = false;
  clearTimeout(searchTimer);
  engineStatus('Analysis stopped.');
  engineButtons();
}


// COMPLETED-GAME REVIEW
// PGN is parsed locally; Stockfish evaluates the position before and after each played move.
// This feature is intended for games that have already finished.

function reviewHTML() {
  return [
    '<div id="cc-review">',
    '<strong>♟ Completed-game review</strong>',
    '<p style="font-size:11px;color:#aeb6c5;line-height:1.5">Paste the PGN of a finished game from Chess.com. Stockfish will examine both the position before and after every move.</p>',
    '<label for="cc-pgn" style="display:block;font-size:12px;color:#c5cad5">Game PGN</label>',
    '<textarea id="cc-pgn" rows="7" placeholder="[Event ...]&#10;1. e4 e5 2. Nf3 Nc6 ..."></textarea>',
    '<label for="cc-review-depth" style="display:block;font-size:12px;color:#c5cad5">Review depth (6–16)</label>',
    '<input id="cc-review-depth" type="number" min="6" max="16" value="10" style="width:100%;box-sizing:border-box;padding:8px;margin:5px 0 10px;border-radius:6px;border:1px solid #555d6d;background:#171a21;color:white;">',
    '<div class="cc-row"><button id="cc-review-start" disabled>Review all moves</button><button id="cc-review-stop" disabled>Stop</button></div>',
    '<div id="cc-review-status">Preparing Stockfish...</div>',
    '<div id="cc-review-summary"></div>',
    '<div id="cc-review-results"><table><thead><tr><th>Move</th><th>Played</th><th>Best</th><th>Loss</th><th>Grade</th></tr></thead><tbody id="cc-review-body"></tbody></table></div>',
    '<p style="font-size:10px;color:#9099a9;line-height:1.4">Move grades are approximate and depend on analysis depth. Review finished games only, not live games.</p>',
    '</div>'
  ].join('');
}

function reviewStatus(message) {
  var el = document.getElementById('cc-review-status');
  if (el) el.textContent = message;
}

function scoreAsCentipawns(score) {
  if (!score) return null;
  if (score.type === 'cp') return score.value;
  var sign = score.value >= 0 ? 1 : -1;
  return sign * (100000 - Math.abs(score.value) * 100);
}

function reviewFen(fen, depth) {
  return new Promise(function (resolve, reject) {
    if (!worker || !ready) {
      reject(new Error('Stockfish is not ready.'));
      return;
    }

    var request = { score: null, resolve: resolve, reject: reject, timeout: null };
    reviewSearchWaiter = request;
    searching = true;
    engineButtons();

    worker.postMessage('position fen ' + fen);
    worker.postMessage('go depth ' + depth);

    request.timeout = setTimeout(function () {
      if (reviewSearchWaiter !== request) return;
      reviewSearchWaiter = null;
      searching = false;
      worker.postMessage('stop');
      engineButtons();
      reject(new Error('Stockfish search timed out. Try a lower review depth.'));
    }, 120000);
  });
}

function parseCompletedPgn(pgn) {
  if (typeof Chess !== 'function') {
    throw new Error('The PGN parser did not load. Reinstall the updated script.');
  }

  var resultTag = pgn.match(/^\s*\[Result\s+"(1-0|0-1|1\/2-1\/2)"\]/mi);
  var endingResult = /(?:1-0|0-1|1\/2-1\/2)\s*$/.test(pgn.trim());
  if (!resultTag && !endingResult) {
    throw new Error('This does not look like a finished game PGN. Export the PGN after the game ends.');
  }

  var parser = new Chess();
  var parsed = parser.load_pgn(pgn, { sloppy: true });
  if (!parsed) throw new Error('Chess.com PGN could not be parsed. Paste the complete PGN export.');

  var history = parser.history({ verbose: true });
  if (!history || !history.length) throw new Error('No moves were found in this PGN.');
  if (history.length > 300) throw new Error('This PGN has more than 300 plies; please use a single standard game.');

  var fenTag = pgn.match(/^\s*\[FEN\s+"([^"]+)"\]/mi);
  var replay = fenTag ? new Chess(fenTag[1]) : new Chess();
  var moves = [];

  history.forEach(function (move) {
    var before = replay.fen();
    var applied = replay.move(move.san, { sloppy: true });
    if (!applied) throw new Error('Could not replay move ' + move.san + '.');
    var after = replay.fen();
    var fields = before.split(/\s+/);
    var moveNumber = Number(fields[5]) || 1;
    moves.push({
      number: moveNumber + (fields[1] === 'b' ? '...' : '.'),
      san: move.san,
      uci: move.from + move.to + (move.promotion || ''),
      before: before,
      after: after
    });
  });

  return moves;
}

function uciToSan(fen, uci) {
  if (!uci || uci === '(none)' || uci.length < 4 || typeof Chess !== 'function') return uci || '—';
  try {
    var position = new Chess(fen);
    var result = position.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4, 5) : undefined
    });
    return result ? result.san : uci;
  } catch (error) {
    return uci;
  }
}

function gradeMove(loss, sameAsBest) {
  if (sameAsBest) return 'Best';
  if (loss === null || !Number.isFinite(loss)) return 'Unrated';
  if (loss <= 20) return 'Excellent';
  if (loss <= 50) return 'Good';
  if (loss <= 100) return 'Inaccuracy';
  if (loss <= 200) return 'Mistake';
  return 'Blunder';
}

function appendReviewRow(move, best, loss, grade) {
  var body = document.getElementById('cc-review-body');
  if (!body) return;

  var row = document.createElement('tr');
  [move.number, move.san, best, loss === null ? '—' : Math.round(loss) + ' cp', grade]
    .forEach(function (value) {
      var cell = document.createElement('td');
      cell.textContent = value;
      row.appendChild(cell);
    });
  body.appendChild(row);
}

function setReviewTabLock(locked) {
  tabs.forEach(function (button) {
    button.disabled = locked && button.dataset.tab !== 'review';
  });
}

async function runGameReview() {
  if (reviewing || liveEnabled || !ready || !worker) return;

  var pgnField = document.getElementById('cc-pgn');
  var depthField = document.getElementById('cc-review-depth');
  var pgn = pgnField ? pgnField.value.trim() : '';

  if (!pgn) {
    reviewStatus('Paste the PGN of a completed game first.');
    return;
  }

  var moves;
  try {
    moves = parseCompletedPgn(pgn);
  } catch (error) {
    reviewStatus(error.message);
    return;
  }

  var depth = Math.max(6, Math.min(16, Number(depthField && depthField.value) || 10));
  var tbody = document.getElementById('cc-review-body');
  var summary = document.getElementById('cc-review-summary');
  if (tbody) tbody.replaceChildren();
  if (summary) summary.textContent = '';

  reviewing = true;
  reviewStopRequested = false;
  setReviewTabLock(true);
  engineButtons();

  worker.postMessage('setoption name UCI_LimitStrength value false');
  worker.postMessage('ucinewgame');

  var reviewed = 0;
  var counts = { Best: 0, Excellent: 0, Good: 0, Inaccuracy: 0, Mistake: 0, Blunder: 0, Unrated: 0 };

  try {
    for (var i = 0; i < moves.length; i++) {
      if (reviewStopRequested) break;

      var move = moves[i];
      reviewStatus('Analysing ' + (i + 1) + ' / ' + moves.length +
        ' plies at depth ' + depth + ' — ' + move.number + ' ' + move.san);

      var before = await reviewFen(move.before, depth);
      if (reviewStopRequested) break;

      var after = await reviewFen(move.after, depth);
      if (reviewStopRequested) break;

      var bestSan = uciToSan(move.before, before.bestmove);
      var beforeScore = scoreAsCentipawns(before.score);
      var afterScore = scoreAsCentipawns(after.score);

      // UCI scores are from the side-to-move perspective. After the played
      // move, the opponent is to move, so add the signed scores to estimate
      // the loss for the player who just moved.
      var loss = beforeScore === null || afterScore === null
        ? null
        : Math.max(0, beforeScore + afterScore);

      var grade = gradeMove(loss, before.bestmove === move.uci);
      counts[grade] = (counts[grade] || 0) + 1;
      appendReviewRow(move, bestSan, loss, grade);
      reviewed++;
    }

    if (reviewStopRequested) {
      reviewStatus('Review stopped. ' + reviewed + ' of ' + moves.length + ' plies analysed.');
    } else {
      reviewStatus('Review complete — all ' + reviewed + ' plies analysed.');
    }
    if (summary) {
      summary.textContent = 'Best: ' + counts.Best +
        ' · Excellent: ' + counts.Excellent +
        ' · Good: ' + counts.Good +
        ' · Inaccuracies: ' + counts.Inaccuracy +
        ' · Mistakes: ' + counts.Mistake +
        ' · Blunders: ' + counts.Blunder;
    }
  } catch (error) {
    reviewStatus('Review interrupted: ' + error.message);
  } finally {
    reviewing = false;
    reviewStopRequested = false;
    setReviewTabLock(false);
    engineButtons();
  }
}

function stopGameReview() {
  if (!reviewing) return;
  reviewStopRequested = true;
  reviewStatus('Stopping after the current Stockfish search...');
  if (reviewSearchWaiter && worker) worker.postMessage('stop');
  engineButtons();
}


// LIVE POSITION ANALYSIS
// Read-only: this mode displays a best-move suggestion and never plays a move.

function liveHTML() {
  return [
    '<div id="cc-live">',
    '<strong>♟ Live Stockfish</strong>',
    '<p style="font-size:11px;color:#aeb6c5;line-height:1.5">Live suggestions and optional auto-play are restricted to recognised Chess.com computer-bot game URLs. Auto-play never runs on human-game pages.</p>',
    '<label for="cc-live-side">I am playing as</label>',
    '<select id="cc-live-side"><option value="w">White</option><option value="b">Black</option></select>',
    '<label for="cc-live-depth">Analysis depth (6–20)</label>',
    '<input id="cc-live-depth" type="number" min="6" max="20" value="12">',
    '<div class="cc-row"><button id="cc-live-start" disabled>Start analysis</button><button id="cc-live-auto" disabled>Auto-play bot game</button></div>',
    '<div class="cc-row"><button id="cc-live-stop" disabled>Stop</button></div>',
    '<div class="cc-result">',
    '<div>Best move: <strong id="cc-live-bestmove">—</strong></div>',
    '<div>Evaluation: <strong id="cc-live-evaluation">—</strong></div>',
    '<div>Engine depth: <strong id="cc-live-depth-result">—</strong></div>',
    '</div>',
    '<div id="cc-live-board"></div>',
    '<div id="cc-live-status">Stockfish is starting...</div>',
    '</div>'
  ].join('');
}

function liveStatus(message) {
  var el = document.getElementById('cc-live-status');
  if (el) el.textContent = message;
}

function readCurrentFen() {
  var raw = null;
  try {
    var pageDoc = typeof unsafeWindow !== 'undefined' && unsafeWindow.document
      ? unsafeWindow.document : document;
    var pageBoard = pageDoc.querySelector('wc-chess-board') ||
      pageDoc.querySelector('chess-board');
    if (pageBoard && pageBoard.game && typeof pageBoard.game.getFEN === 'function') {
      raw = pageBoard.game.getFEN();
    }
  } catch (error) {
    console.debug('Chess Companion: page FEN read unavailable.', error);
  }

  if (!raw) {
    var boardEl = findBoard();
    if (boardEl) {
      raw = boardEl.getAttribute('game-fen') ||
        boardEl.getAttribute('fen') ||
        boardEl.getAttribute('data-fen');
    }
  }

  if (typeof raw !== 'string') return null;
  raw = raw.trim().replace(/\s+/g, ' ');
  return validFen(raw) ? raw : null;
}

function drawLiveMiniBoard(bestmove) {
  var liveBoard = document.getElementById('cc-live-board');
  if (!liveBoard) return;
  var chessBoard = findBoard();
  if (!chessBoard) return;

  var pieces = readPieces(chessBoard);
  var from = bestmove && bestmove.length >= 4 ? bestmove.slice(0, 2) : '';
  var to = bestmove && bestmove.length >= 4 ? bestmove.slice(2, 4) : '';
  function squareKey(coord) {
    if (!coord || !/^[a-h][1-8]$/.test(coord)) return '';
    return String('abcdefgh'.indexOf(coord[0]) + 1) + coord[1];
  }
  var fromKey = squareKey(from);
  var toKey = squareKey(to);
  var fragment = document.createDocumentFragment();

  for (var rank = 8; rank >= 1; rank--) {
    for (var file = 1; file <= 8; file++) {
      var key = String(file) + String(rank);
      var square = document.createElement('div');
      square.className = 'cc-square ' +
        ((rank + file) % 2 ? 'cc-dark' : 'cc-light');
      if (key === fromKey) square.classList.add('cc-best-from');
      if (key === toKey) square.classList.add('cc-best-to');
      var piece = pieces[key];
      if (piece) {
        square.textContent = symbols[piece] || '';
        square.classList.add(piece.charAt(0) === 'w' ? 'cc-white-piece' : 'cc-black-piece');
      }
      fragment.appendChild(square);
    }
  }
  liveBoard.replaceChildren(fragment);
}

function formatLiveScore(score) {
  if (!score) return 'Unavailable';
  if (score.type === 'mate') return 'Mate in ' + score.value + ' (side to move)';
  return (score.value >= 0 ? '+' : '') + (score.value / 100).toFixed(2) + ' (side to move)';
}

function searchLiveFen(fen) {
  return new Promise(function (resolve, reject) {
    if (!worker || !ready || searching) {
      reject(new Error('Stockfish is busy or not ready.'));
      return;
    }
    var request = { score: null, resolve: resolve, reject: reject, timeout: null };
    liveSearchWaiter = request;
    searching = true;
    engineButtons();

    worker.postMessage('position fen ' + fen);
    worker.postMessage('go depth ' + liveDepth);

    request.timeout = setTimeout(function () {
      if (liveSearchWaiter !== request) return;
      liveSearchWaiter = null;
      searching = false;
      worker.postMessage('stop');
      engineButtons();
      reject(new Error('Live analysis timed out. Try a lower depth.'));
    }, 120000);
  });
}

async function analyseLivePosition(fen) {
  try {
    if (!isConfirmedBotPage()) throw new Error('Bot-game page not confirmed.');
    liveStatus('Stockfish is analysing the current position...');
    var result = await searchLiveFen(fen);
    if (!liveEnabled || !isConfirmedBotPage()) return;

    var latestFen = readCurrentFen();
    if (latestFen !== fen) {
      liveStatus('The board changed during analysis. Checking the new position...');
      liveLastFen = '';
      liveLastScore = null;
      liveLastSan = '';
      return;
    }
    if (latestFen.split(/\s+/)[1] !== liveMySide) {
      liveBestMove = '';
      liveLastScore = null;
      liveLastSan = '';
      var hiddenMove = document.getElementById('cc-live-bestmove');
      var hiddenEval = document.getElementById('cc-live-evaluation');
      var hiddenDepth = document.getElementById('cc-live-depth-result');
      if (hiddenMove) hiddenMove.textContent = '—';
      if (hiddenEval) hiddenEval.textContent = '—';
      if (hiddenDepth) hiddenDepth.textContent = '—';
      drawLiveMiniBoard('');
      liveStatus('Opponent’s turn — waiting for your turn. No opponent moves are shown.');
      return;
    }

    liveBestMove = result.bestmove === '(none)' ? '' : result.bestmove;
    liveLastScore = result.score;
    var san = uciToSan(fen, liveBestMove);
    liveLastSan = san;
    var moveEl = document.getElementById('cc-live-bestmove');
    var evalEl = document.getElementById('cc-live-evaluation');
    var depthEl = document.getElementById('cc-live-depth-result');
    if (moveEl) moveEl.textContent = san || 'No legal move';
    if (evalEl) evalEl.textContent = formatLiveScore(result.score);
    if (depthEl) depthEl.textContent = liveDepth;
    drawLiveMiniBoard(liveBestMove);
    liveStatus(liveBestMove
      ? 'Best move is highlighted: yellow = from, green = to.'
      : 'No legal move in this position.');
    if (autoPlayEnabled && liveBestMove) await executeBotMove(fen, liveBestMove);
  } catch (error) {
    if (liveEnabled) liveStatus('Live analysis error: ' + error.message);
  }
}

function updateLivePosition() {
  if (!liveEnabled || !ready || !worker || reviewing || autoMoveBusy) return;
  if (!isConfirmedBotPage()) {
    stopLiveAnalysis();
    liveStatus('Live mode is locked: this URL is not a confirmed Chess.com bot game.');
    return;
  }
  var fen = readCurrentFen();
  if (!fen) {
    liveStatus('Could not read a complete Chess.com position. Make sure a game board is open.');
    return;
  }
  var turn = fen.split(/\s+/)[1];
  if (turn !== liveMySide) {
    liveLastFen = fen;
    liveBestMove = '';
    liveLastScore = null;
    liveLastSan = '';
    var waitingMove = document.getElementById('cc-live-bestmove');
    var waitingEval = document.getElementById('cc-live-evaluation');
    var waitingDepth = document.getElementById('cc-live-depth-result');
    if (waitingMove) waitingMove.textContent = '—';
    if (waitingEval) waitingEval.textContent = '—';
    if (waitingDepth) waitingDepth.textContent = '—';
    drawLiveMiniBoard('');
    liveStatus('Opponent’s turn — waiting for your turn. No opponent moves are shown.');
    return;
  }
  if (fen === liveLastFen || searching) return;
  liveLastFen = fen;
  var moveEl = document.getElementById('cc-live-bestmove');
  var evalEl = document.getElementById('cc-live-evaluation');
  if (moveEl) moveEl.textContent = 'Analysing...';
  if (evalEl) evalEl.textContent = '—';
  drawLiveMiniBoard('');
  analyseLivePosition(fen);
}

function startLiveAnalysis() {
  if (!isConfirmedBotPage()) {
    liveStatus('Live analysis is available only on confirmed Chess.com bot-game pages.');
    return;
  }
  if (!ready || searching || reviewing || liveEnabled || !worker) return;
  var depthField = document.getElementById('cc-live-depth');
  var sideField = document.getElementById('cc-live-side');
  liveMySide = sideField && sideField.value === 'b' ? 'b' : 'w';
  liveDepth = Math.max(6, Math.min(20, Number(depthField && depthField.value) || 12));
  liveEnabled = true;
  liveLastFen = '';
  liveBestMove = '';
  liveLastScore = null;
  liveLastSan = '';
  worker.postMessage('setoption name UCI_LimitStrength value false');
  worker.postMessage('ucinewgame');
  engineButtons();
  updateLivePosition();
}

function stopLiveAnalysis() {
  liveEnabled = false;
  autoPlayEnabled = false;
  autoMoveBusy = false;
  liveLastFen = '';
  liveStatus('Live analysis and auto-play stopped.');
  engineButtons();
}

function autoPlayStart() {
  if (!isConfirmedBotPage()) {
    liveStatus('Auto-play blocked: this is not a confirmed Chess.com computer-bot game URL.');
    return;
  }
  if (!ready || searching || reviewing || autoPlayEnabled || !worker) return;

  var sideField = document.getElementById('cc-live-side');
  var depthField = document.getElementById('cc-live-depth');
  liveMySide = sideField && sideField.value === 'b' ? 'b' : 'w';
  liveDepth = Math.max(6, Math.min(20, Number(depthField && depthField.value) || 12));

  autoPlayEnabled = true;
  liveEnabled = true;
  liveLastFen = '';
  liveBestMove = '';
  liveLastScore = null;
  liveLastSan = '';
  worker.postMessage('setoption name UCI_LimitStrength value false');
  worker.postMessage('ucinewgame');
  engineButtons();

  liveStatus('Auto-play enabled for this confirmed bot game. Waiting for your turn.');
  updateLivePosition();
}

function autoDelay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function squareCenter(square, rect, flipped) {
  if (!/^[a-h][1-8]$/.test(square)) throw new Error('Invalid square: ' + square);
  var file = square.charCodeAt(0) - 97;
  var rank = Number(square[1]) - 1;
  var col = flipped ? 7 - file : file;
  var row = flipped ? rank : 7 - rank;
  return {
    x: rect.left + (col + 0.5) * rect.width / 8,
    y: rect.top + (row + 0.5) * rect.height / 8
  };
}

function dispatchBoardInput(type, point, buttons) {
  if (!autoPlayEnabled || !isConfirmedBotPage()) {
    throw new Error('Bot-only auto-play guard blocked board input.');
  }
  var target = document.elementFromPoint(point.x, point.y) || findBoard();
  if (!target) throw new Error('Chessboard target not found.');

  var init = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: point.x,
    clientY: point.y,
    screenX: point.x + window.screenX,
    screenY: point.y + window.screenY,
    button: 0,
    buttons: buttons,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    width: 1,
    height: 1,
    pressure: buttons ? 0.5 : 0
  };

  var event = type.indexOf('pointer') === 0
    ? new PointerEvent(type, init)
    : new MouseEvent(type, init);
  target.dispatchEvent(event);
}

async function dragBoardMove(fromPoint, toPoint) {
  dispatchBoardInput('pointerdown', fromPoint, 1);
  dispatchBoardInput('mousedown', fromPoint, 1);
  await autoDelay(35);

  for (var step = 1; step <= 6; step++) {
    var point = {
      x: fromPoint.x + (toPoint.x - fromPoint.x) * step / 6,
      y: fromPoint.y + (toPoint.y - fromPoint.y) * step / 6
    };
    dispatchBoardInput('pointermove', point, 1);
    dispatchBoardInput('mousemove', point, 1);
    await autoDelay(15);
  }

  dispatchBoardInput('pointerup', toPoint, 0);
  dispatchBoardInput('mouseup', toPoint, 0);
}

async function chooseBotPromotion(promotion) {
  var until = Date.now() + 2200;
  var picker = null;
  while (Date.now() < until) {
    picker = document.querySelector('.promotion-window, .promotion-menu, wc-promotion-window');
    if (picker) break;
    await autoDelay(50);
  }
  if (!picker) throw new Error('Promotion picker did not appear; auto-play stopped.');

  var wanted = liveMySide + promotion.toLowerCase();
  var choice = Array.from(picker.querySelectorAll('*')).find(function (el) {
    return el.classList && el.classList.contains(wanted);
  });
  if (!choice) throw new Error('Could not identify the promotion piece; auto-play stopped.');

  var rect = choice.getBoundingClientRect();
  var point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  dispatchBoardInput('pointerdown', point, 1);
  dispatchBoardInput('mousedown', point, 1);
  await autoDelay(25);
  dispatchBoardInput('pointerup', point, 0);
  dispatchBoardInput('mouseup', point, 0);
  dispatchBoardInput('click', point, 0);
}

async function executeBotMove(fen, uci) {
  if (!autoPlayEnabled || !isConfirmedBotPage() || autoMoveBusy) return;

  var currentFen = readCurrentFen();
  if (currentFen !== fen || currentFen.split(/\s+/)[1] !== liveMySide) return;

  var boardEl = findBoard();
  if (!boardEl) {
    stopLiveAnalysis();
    liveStatus('Auto-play stopped: Chess.com board was not found.');
    return;
  }

  if (typeof Chess !== 'function') {
    stopLiveAnalysis();
    liveStatus('Auto-play stopped: chess move validator is unavailable.');
    return;
  }

  var chess;
  var legalMove;
  try {
    chess = new Chess(fen);
    legalMove = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4, 5) : undefined
    });
  } catch (error) {
    legalMove = null;
  }
  if (!legalMove) {
    stopLiveAnalysis();
    liveStatus('Auto-play stopped: Stockfish returned a move that did not pass legal-move validation.');
    return;
  }

  var rect = boardEl.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    stopLiveAnalysis();
    liveStatus('Auto-play stopped: board geometry is unavailable.');
    return;
  }

  autoMoveBusy = true;
  engineButtons();
  liveStatus('Playing Stockfish’s legal move on the confirmed bot board...');

  try {
    if (!isConfirmedBotPage() || readCurrentFen() !== fen) {
      throw new Error('The board or game page changed before the move could be sent.');
    }

    var flipped = boardEl.classList.contains('flipped');
    var fromPoint = squareCenter(uci.slice(0, 2), rect, flipped);
    var toPoint = squareCenter(uci.slice(2, 4), rect, flipped);
    await dragBoardMove(fromPoint, toPoint);

    if (uci.length > 4) await chooseBotPromotion(uci.slice(4, 5));

    var changed = false;
    var deadline = Date.now() + 3500;
    while (Date.now() < deadline) {
      if (!autoPlayEnabled || !isConfirmedBotPage()) throw new Error('Bot-game guard no longer allows auto-play.');
      var observedFen = readCurrentFen();
      if (observedFen && observedFen !== fen) {
        changed = true;
        break;
      }
      await autoDelay(100);
    }

    if (!changed) throw new Error('Chess.com did not confirm the move. Auto-play has been stopped.');
    liveLastFen = '';
    liveStatus('Move sent. Waiting for the bot response...');
  } catch (error) {
    stopLiveAnalysis();
    liveStatus('Auto-play stopped safely: ' + error.message);
  } finally {
    autoMoveBusy = false;
    engineButtons();
  }
}

// TABS

function showTab(tab) {
  currentTab = tab;
  tabs.forEach(function (button) {
    button.classList.toggle('active', button.dataset.tab === tab);
  });

  if (tab === 'analysis') {
    content.replaceChildren(board);
    updateBoard();
  }

  if (tab === 'engine') {
    content.innerHTML = engineHTML();
    document.getElementById('cc-start').addEventListener('click', startAnalysis);
    document.getElementById('cc-stop').addEventListener('click', stopAnalysis);
    engineButtons();
    if (ready) engineStatus('Stockfish ready.');
    else loadEngine();
  }

  if (tab === 'live') {
    content.innerHTML = liveHTML();
    document.getElementById('cc-live-start').addEventListener('click', startLiveAnalysis);
    document.getElementById('cc-live-auto').addEventListener('click', autoPlayStart);
    document.getElementById('cc-live-stop').addEventListener('click', stopLiveAnalysis);
    var liveSideField = document.getElementById('cc-live-side');
    if (liveSideField) {
      liveSideField.value = liveMySide;
      liveSideField.addEventListener('change', function () {
        liveMySide = liveSideField.value === 'b' ? 'b' : 'w';
        liveLastFen = '';
        liveBestMove = '';
        liveLastScore = null;
        liveLastSan = '';
        if (liveEnabled) updateLivePosition();
      });
    }
    engineButtons();
    if (!isConfirmedBotPage()) liveStatus('Live analysis and auto-play are locked to recognised Chess.com bot-game URLs.');
    else if (ready) liveStatus(autoPlayEnabled ? 'Auto-play is enabled for this bot game.' : liveEnabled ? 'Live analysis is running.' : 'Stockfish ready. Start analysis or bot auto-play.');
    else loadEngine();
    if (liveEnabled) {
      var cachedFen = readCurrentFen();
      if (cachedFen && cachedFen === liveLastFen && liveLastScore) {
        var cachedMoveEl = document.getElementById('cc-live-bestmove');
        var cachedEvalEl = document.getElementById('cc-live-evaluation');
        var cachedDepthEl = document.getElementById('cc-live-depth-result');
        if (cachedMoveEl) cachedMoveEl.textContent = liveLastSan || 'No legal move';
        if (cachedEvalEl) cachedEvalEl.textContent = formatLiveScore(liveLastScore);
        if (cachedDepthEl) cachedDepthEl.textContent = liveDepth;
        drawLiveMiniBoard(liveBestMove);
        liveStatus(liveBestMove ? 'Best move is highlighted: yellow = from, green = to.' : 'No legal move in this position.');
      } else {
        updateLivePosition();
      }
    }
  }

  if (tab === 'review') {
    content.innerHTML = reviewHTML();
    document.getElementById('cc-review-start').addEventListener('click', runGameReview);
    document.getElementById('cc-review-stop').addEventListener('click', stopGameReview);
    engineButtons();
    if (ready) reviewStatus('Stockfish ready. Paste a completed-game PGN to begin.');
    else loadEngine();
  }

  if (tab === 'history') {
    content.textContent = 'Move history coming in a future version.';
  }

  if (tab === 'appearance') {
    content.textContent = 'Themes and customization coming soon.';
  }
}

tabs.forEach(function (button) {
  button.addEventListener('click', function () {
    showTab(button.dataset.tab);
  });
});

// HIDE / SHOW

panel.querySelector('#cc-hide').addEventListener('click', function () {
  panel.style.display = 'none';
  var reopen = document.createElement('button');
  reopen.textContent = '♟ Chess Companion';
  reopen.style.cssText =
    'position:fixed;right:18px;top:100px;z-index:999999;padding:10px;';

  reopen.addEventListener('click', function () {
    panel.style.display = 'block';
    reopen.remove();
    if (currentTab === 'analysis') updateBoard();
  });

  document.body.appendChild(reopen);
});

// START

drawBoard({});
updateBoard();
var boardTimer = setInterval(function () {
  updateBoard();
  updateLivePosition();
}, 1200);

window.addEventListener('pagehide', function () {
  clearInterval(boardTimer);
  cleanupWorker();
}, { once: true });

})();
