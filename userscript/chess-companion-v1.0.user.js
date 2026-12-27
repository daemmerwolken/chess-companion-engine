// ==UserScript==
// @name         Chess Companion - Stockfish
// @namespace    chess-companion
// @version      1.0.0
// @description  Chess.com study companion with Stockfish analysis
// @match        https://www.chess.com/*
// @grant        GM_xmlhttpRequest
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
'#cc-engine .cc-row {display:flex;gap:7px;} #cc-engine .cc-row button {flex:1;}'
].join('\n');
document.head.appendChild(style);

var panel = document.createElement('section');
panel.id = 'chess-companion';
panel.innerHTML = [
'<h2>♟ Chess Companion</h2>',
'<div id="cc-tabs">',
'<button data-tab="analysis" class="active">Analysis</button>',
'<button data-tab="engine">Engine</button>',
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
}

function engineButtons() {
  var start = document.getElementById('cc-start');
  var stop = document.getElementById('cc-stop');
  if (start) start.disabled = !ready || searching;
  if (stop) stop.disabled = !searching;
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

function startAnalysis() {
  if (!ready || searching || !worker) return;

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
  if (!worker || !searching) return;
  worker.postMessage('stop');
  searching = false;
  clearTimeout(searchTimer);
  engineStatus('Analysis stopped.');
  engineButtons();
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
var boardTimer = setInterval(updateBoard, 1500);

window.addEventListener('pagehide', function () {
  clearInterval(boardTimer);
  cleanupWorker();
}, { once: true });

})();
