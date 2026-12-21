'use strict';
/* #199 Chess Game with AI — full-rules engine + minimax/alpha-beta.
   Board: array of 64, index 0 = a8 ... 63 = h1. Pieces: 'PNBRQK' white, lowercase black, null empty. */
(function () {
  var FILES = 'abcdefgh';
  var VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var PST = {
    p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5,
        0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30,
        -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30,
        -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10,
        -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10,
        -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
        -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10,
        -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10,
        -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
        -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10,
        20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
  };

  function colorOf(piece) { return piece === piece.toUpperCase() ? 'w' : 'b'; }
  function opp(color) { return color === 'w' ? 'b' : 'w'; }
  function fileOf(i) { return i % 8; }
  function rowOf(i) { return Math.floor(i / 8); }
  function squareName(i) { return FILES[fileOf(i)] + (8 - rowOf(i)); }
  function parseSquare(s) {
    if (!/^[a-h][1-8]$/.test(s || '')) return -1;
    return (8 - parseInt(s[1], 10)) * 8 + FILES.indexOf(s[0]);
  }

  function initialState() {
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    var board = new Array(64).fill(null);
    for (var f = 0; f < 8; f++) {
      board[f] = back[f];
      board[8 + f] = 'p';
      board[48 + f] = 'P';
      board[56 + f] = back[f].toUpperCase();
    }
    return { board: board, turn: 'w', castling: { K: true, Q: true, k: true, q: true },
             ep: -1, half: 0, full: 1 };
  }
  function cloneState(s) {
    return { board: s.board.slice(), turn: s.turn,
             castling: { K: s.castling.K, Q: s.castling.Q, k: s.castling.k, q: s.castling.q },
             ep: s.ep, half: s.half, full: s.full };
  }

  function kingSquare(board, color) {
    var k = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (board[i] === k) return i;
    return -1;
  }

  function isAttacked(board, sq, by) {
    var f = fileOf(sq), r = rowOf(sq), i, nf, nr, p;
    // pawns: a white pawn attacks from one row below the square (higher row index)
    var pawnRow = by === 'w' ? r + 1 : r - 1;
    var pawn = by === 'w' ? 'P' : 'p';
    [-1, 1].forEach(function (df) {
      nf = f + df;
      if (nf >= 0 && nf < 8 && pawnRow >= 0 && pawnRow < 8 && board[pawnRow * 8 + nf] === pawn) i = 1;
    });
    if (i) return true;
    var knight = by === 'w' ? 'N' : 'n';
    var kd = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
    for (var a = 0; a < kd.length; a++) {
      nf = f + kd[a][0]; nr = r + kd[a][1];
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === knight) return true;
    }
    var king = by === 'w' ? 'K' : 'k';
    for (var df = -1; df <= 1; df++) for (var dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      nf = f + df; nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === king) return true;
    }
    var sliders = [
      { dirs: [[1,0],[-1,0],[0,1],[0,-1]], pieces: by === 'w' ? 'RQ' : 'rq' },
      { dirs: [[1,1],[1,-1],[-1,1],[-1,-1]], pieces: by === 'w' ? 'BQ' : 'bq' }
    ];
    for (var s = 0; s < sliders.length; s++) {
      for (var d = 0; d < sliders[s].dirs.length; d++) {
        nf = f; nr = r;
        while (true) {
          nf += sliders[s].dirs[d][0]; nr += sliders[s].dirs[d][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
          p = board[nr * 8 + nf];
          if (p) { if (sliders[s].pieces.indexOf(p) >= 0) return true; break; }
        }
      }
    }
    return false;
  }
  function inCheck(state, color) {
    var ks = kingSquare(state.board, color);
    return ks >= 0 && isAttacked(state.board, ks, opp(color));
  }

  function pseudoMoves(state, color) {
    var board = state.board, moves = [];
    function add(from, to, extra) {
      var m = { from: from, to: to, piece: board[from], captured: board[to] || null,
                promotion: null, castle: null, epCapture: false, doublePush: false };
      if (extra) for (var k in extra) m[k] = extra[k];
      moves.push(m);
    }
    for (var i = 0; i < 64; i++) {
      var piece = board[i];
      if (!piece || colorOf(piece) !== color) continue;
      var type = piece.toLowerCase(), f = fileOf(i), r = rowOf(i), nf, nr, to, target;
      if (type === 'p') {
        var dir = color === 'w' ? -1 : 1;
        var startRow = color === 'w' ? 6 : 1;
        var promoRow = color === 'w' ? 0 : 7;
        nr = r + dir;
        if (nr >= 0 && nr < 8 && !board[nr * 8 + f]) {
          to = nr * 8 + f;
          if (nr === promoRow) ['q', 'r', 'b', 'n'].forEach(function (pr) {
            add(i, to, { promotion: color === 'w' ? pr.toUpperCase() : pr });
          });
          else {
            add(i, to);
            if (r === startRow && !board[(r + 2 * dir) * 8 + f]) {
              add(i, (r + 2 * dir) * 8 + f, { doublePush: true });
            }
          }
        }
        [-1, 1].forEach(function (df) {
          nf = f + df; nr = r + dir;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) return;
          to = nr * 8 + nf; target = board[to];
          if (target && colorOf(target) !== color) {
            if (nr === promoRow) ['q', 'r', 'b', 'n'].forEach(function (pr) {
              add(i, to, { promotion: color === 'w' ? pr.toUpperCase() : pr });
            });
            else add(i, to);
          } else if (!target && to === state.ep) {
            add(i, to, { epCapture: true, captured: color === 'w' ? 'p' : 'P' });
          }
        });
      } else if (type === 'n' || type === 'k') {
        var deltas = type === 'n'
          ? [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        deltas.forEach(function (d) {
          nf = f + d[0]; nr = r + d[1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) return;
          to = nr * 8 + nf; target = board[to];
          if (!target || colorOf(target) !== color) add(i, to);
        });
        if (type === 'k') {
          var enemy = opp(color);
          var home = color === 'w' ? 60 : 4;
          if (i === home && !isAttacked(board, home, enemy)) {
            var kSide = color === 'w' ? 'K' : 'k', qSide = color === 'w' ? 'Q' : 'q';
            if (state.castling[kSide] && !board[home + 1] && !board[home + 2] &&
                board[home + 3] === (color === 'w' ? 'R' : 'r') &&
                !isAttacked(board, home + 1, enemy) && !isAttacked(board, home + 2, enemy)) {
              add(i, home + 2, { castle: kSide });
            }
            if (state.castling[qSide] && !board[home - 1] && !board[home - 2] && !board[home - 3] &&
                board[home - 4] === (color === 'w' ? 'R' : 'r') &&
                !isAttacked(board, home - 1, enemy) && !isAttacked(board, home - 2, enemy)) {
              add(i, home - 2, { castle: qSide });
            }
          }
        }
      } else {
        var dirs = type === 'r' ? [[1,0],[-1,0],[0,1],[0,-1]]
          : type === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        dirs.forEach(function (d) {
          nf = f; nr = r;
          while (true) {
            nf += d[0]; nr += d[1];
            if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
            to = nr * 8 + nf; target = board[to];
            if (!target) add(i, to);
            else { if (colorOf(target) !== color) add(i, to); break; }
          }
        });
      }
    }
    return moves;
  }

  function applyMove(state, move) {
    var s = cloneState(state);
    var piece = s.board[move.from];
    var color = colorOf(piece);
    s.board[move.from] = null;
    if (move.epCapture) s.board[move.to + (color === 'w' ? 8 : -8)] = null;
    s.board[move.to] = move.promotion || piece;
    if (move.castle) {
      var home = color === 'w' ? 60 : 4;
      if (move.to === home + 2) { s.board[home + 1] = s.board[home + 3]; s.board[home + 3] = null; }
      else { s.board[home - 1] = s.board[home - 4]; s.board[home - 4] = null; }
    }
    if (piece === 'K') { s.castling.K = false; s.castling.Q = false; }
    if (piece === 'k') { s.castling.k = false; s.castling.q = false; }
    if (move.from === 63 || move.to === 63) s.castling.K = false;
    if (move.from === 56 || move.to === 56) s.castling.Q = false;
    if (move.from === 7 || move.to === 7) s.castling.k = false;
    if (move.from === 0 || move.to === 0) s.castling.q = false;
    s.ep = move.doublePush ? (move.from + move.to) / 2 : -1;
    s.half = (piece.toLowerCase() === 'p' || move.captured) ? 0 : s.half + 1;
    if (color === 'b') s.full += 1;
    s.turn = opp(color);
    return s;
  }

  function legalMoves(state, color) {
    color = color || state.turn;
    return pseudoMoves(state, color).filter(function (m) {
      var next = applyMove(state, m);
      return !inCheck(next, color);
    });
  }
  function findMove(state, from, to, promotion) {
    var moves = legalMoves(state);
    for (var i = 0; i < moves.length; i++) {
      if (moves[i].from === from && moves[i].to === to) {
        if (moves[i].promotion) {
          if (promotion && moves[i].promotion.toLowerCase() === promotion.toLowerCase()) return moves[i];
          if (!promotion && moves[i].promotion.toLowerCase() === 'q') return moves[i];
        } else return moves[i];
      }
    }
    return null;
  }

  function insufficientMaterial(board) {
    var minors = [];
    for (var i = 0; i < 64; i++) {
      var p = board[i]; if (!p) continue;
      var t = p.toLowerCase();
      if (t === 'p' || t === 'r' || t === 'q') return false;
      if (t === 'b' || t === 'n') minors.push({ t: t, c: colorOf(p), sqColor: (fileOf(i) + rowOf(i)) % 2 });
    }
    if (minors.length <= 1) return true;
    if (minors.length === 2 && minors[0].t === 'b' && minors[1].t === 'b' &&
        minors[0].c !== minors[1].c && minors[0].sqColor === minors[1].sqColor) return true;
    return false;
  }

  function gameStatus(state) {
    var moves = legalMoves(state);
    var check = inCheck(state, state.turn);
    if (!moves.length) {
      if (check) return { over: true, result: state.turn === 'w' ? '0-1' : '1-0',
                          reason: 'checkmate', winner: opp(state.turn), inCheck: true };
      return { over: true, result: '1/2-1/2', reason: 'stalemate', winner: null, inCheck: false };
    }
    if (state.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty-move rule', winner: null, inCheck: check };
    if (insufficientMaterial(state.board)) return { over: true, result: '1/2-1/2', reason: 'insufficient material', winner: null, inCheck: check };
    return { over: false, result: null, reason: null, winner: null, inCheck: check };
  }

  function notation(stateBefore, move) {
    var text;
    if (move.castle) text = (move.castle === 'K' || move.castle === 'k') ? 'O-O' : 'O-O-O';
    else {
      var type = move.piece.toLowerCase();
      var dest = squareName(move.to);
      if (type === 'p') {
        text = move.captured ? FILES[fileOf(move.from)] + 'x' + dest : dest;
        if (move.promotion) text += '=' + move.promotion.toUpperCase();
      } else {
        var others = legalMoves(stateBefore, colorOf(move.piece)).filter(function (m) {
          return m.to === move.to && m.from !== move.from && m.piece === move.piece;
        });
        var dis = '';
        if (others.length) {
          var sameFile = others.some(function (m) { return fileOf(m.from) === fileOf(move.from); });
          dis = sameFile ? String(8 - rowOf(move.from)) : FILES[fileOf(move.from)];
        }
        text = type.toUpperCase() + dis + (move.captured ? 'x' : '') + dest;
      }
    }
    var after = applyMove(stateBefore, move);
    var st = gameStatus(after);
    if (st.over && st.reason === 'checkmate') text += '#';
    else if (st.inCheck) text += '+';
    return text;
  }

  function evaluate(state) {
    var score = 0;
    for (var i = 0; i < 64; i++) {
      var p = state.board[i]; if (!p) continue;
      var t = p.toLowerCase();
      if (colorOf(p) === 'w') score += VALUES[t] + PST[t][i];
      else score -= VALUES[t] + PST[t][(7 - rowOf(i)) * 8 + fileOf(i)];
    }
    return score;
  }
  function orderMoves(moves) {
    moves.forEach(function (m) {
      m._score = (m.captured ? 10 * VALUES[m.captured.toLowerCase()] - VALUES[m.piece.toLowerCase()] / 10 : 0) +
                 (m.promotion ? 900 : 0);
    });
    moves.sort(function (a, b) { return b._score - a._score; });
    return moves;
  }
  var nodes = 0;
  function search(state, depth, alpha, beta, ply) {
    nodes += 1;
    if (depth === 0) return (state.turn === 'w' ? 1 : -1) * evaluate(state);
    var moves = orderMoves(legalMoves(state));
    if (!moves.length) {
      if (inCheck(state, state.turn)) return -100000 + ply;
      return 0;
    }
    if (state.half >= 100 || insufficientMaterial(state.board)) return 0;
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var score = -search(applyMove(state, moves[i]), depth - 1, -beta, -alpha, ply + 1);
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  function findBestMove(state, depth) {
    depth = Math.max(1, Math.min(4, depth || 2));
    nodes = 0;
    var moves = orderMoves(legalMoves(state));
    if (!moves.length) return null;
    var best = -Infinity, bestMoves = [], alpha = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var score = -search(applyMove(state, moves[i]), depth - 1, -Infinity, -alpha, 1);
      if (score > best + 0.001) { best = score; bestMoves = [moves[i]]; }
      else if (Math.abs(score - best) <= 0.001) bestMoves.push(moves[i]);
      if (score > alpha) alpha = score;
    }
    var chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)];
    return { move: chosen, score: best, nodes: nodes, depth: depth };
  }

  function toFen(state) {
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var row = '', empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = state.board[r * 8 + f];
        if (!p) empty += 1;
        else { if (empty) { row += empty; empty = 0; } row += p; }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    var cast = (state.castling.K ? 'K' : '') + (state.castling.Q ? 'Q' : '') +
               (state.castling.k ? 'k' : '') + (state.castling.q ? 'q' : '');
    return rows.join('/') + ' ' + state.turn + ' ' + (cast || '-') + ' ' +
           (state.ep >= 0 ? squareName(state.ep) : '-') + ' ' + state.half + ' ' + state.full;
  }
  function fromFen(fen) {
    var parts = String(fen || '').trim().split(/\s+/);
    if (parts.length < 2) throw new Error('FEN needs at least board and side to move.');
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('FEN board must have 8 ranks.');
    var board = new Array(64).fill(null);
    rows.forEach(function (row, r) {
      var f = 0;
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        if (/[1-8]/.test(ch)) f += parseInt(ch, 10);
        else if ('pnbrqkPNBRQK'.indexOf(ch) >= 0) { if (f > 7) throw new Error('Rank too wide.'); board[r * 8 + f] = ch; f += 1; }
        else throw new Error('Bad character in FEN: ' + ch);
      }
      if (f !== 8) throw new Error('Each FEN rank must total 8 squares.');
    });
    if (board.indexOf('K') < 0 || board.indexOf('k') < 0) throw new Error('FEN must contain both kings.');
    if (parts[1] !== 'w' && parts[1] !== 'b') throw new Error('Side to move must be w or b.');
    var castStr = parts[2] || '-';
    var state = {
      board: board, turn: parts[1],
      castling: { K: castStr.indexOf('K') >= 0, Q: castStr.indexOf('Q') >= 0,
                  k: castStr.indexOf('k') >= 0, q: castStr.indexOf('q') >= 0 },
      ep: parts[3] && parts[3] !== '-' ? parseSquare(parts[3]) : -1,
      half: parseInt(parts[4], 10) || 0,
      full: parseInt(parts[5], 10) || 1
    };
    if (parts[3] && parts[3] !== '-' && state.ep < 0) throw new Error('Bad en passant square.');
    return state;
  }
  function positionKey(state) { return toFen(state).split(' ').slice(0, 4).join(' '); }

  /* ---------- SVG pieces (hand-drawn silhouettes, no unicode glyphs) ---------- */
  var SHAPES = {
    p: '<circle cx="22.5" cy="13" r="6"/><path d="M16.5 24 L19 19.5 h7 L28.5 24 Z"/><path d="M14.5 38 L17 27 h11 L30.5 38 Z"/>',
    r: '<path d="M13 38 V11 h6 v6 h7 v-6 h6 v27 Z"/><path class="detail" d="M13 29 h19 M13 33.5 h19"/>',
    n: '<path d="M15 38 V29 L11.5 23.5 L17.5 10 L23.5 5.5 L26.5 11.5 L33.5 18 L30 24.5 L25.5 22 V38 Z"/><circle class="detail-dot" cx="21" cy="14" r="1.7"/><path class="detail" d="M17.5 10 L21 20"/>',
    b: '<circle cx="22.5" cy="7" r="2.8"/><path d="M22.5 10 C29.5 17 31.5 22 29.5 28 L15.5 28 C13.5 22 15.5 17 22.5 10 Z"/><path d="M14 38 L16.5 31 h12 L31 38 Z"/><path class="detail" d="M19 17 L26 24"/>',
    q: '<circle cx="8.5" cy="12" r="2.8"/><circle cx="22.5" cy="8" r="2.8"/><circle cx="36.5" cy="12" r="2.8"/><path d="M10.5 33 L8.5 15 L17 23 L22.5 11 L28 23 L36.5 15 L34.5 33 Z"/><path d="M13 38 L15 34.5 h15 L32 38 Z"/>',
    k: '<path d="M21 3.5 h3 V8 h4.5 v3 H24 v4.5 h-3 V11 h-4.5 V8 H21 Z"/><path d="M13 34 L11 17 L18 24 L22.5 15.5 L27 24 L34 17 L32 34 Z"/><path d="M13 38 L15 35 h15 L32 38 Z"/>'
  };
  var NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  function pieceSVG(piece) {
    var white = colorOf(piece) === 'w';
    var fill = white ? '#f8f5ee' : '#26221e';
    var stroke = white ? '#26221e' : '#0c0a08';
    var detail = white ? '#26221e' : '#e8e0cf';
    return '<svg class="piece" viewBox="0 0 45 45" role="img" aria-label="' +
      (white ? 'White ' : 'Black ') + NAMES[piece.toLowerCase()] + '">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.7" stroke-linejoin="round">' +
      SHAPES[piece.toLowerCase()] + '</g>' +
      '<style>.detail{fill:none;stroke:' + detail + ';stroke-width:1.8;stroke-linecap:round}' +
      '.detail-dot{fill:' + detail + ';stroke:none}</style></svg>';
  }

  /* ---------- UI ---------- */
  var els = {};
  ['board', 'statusBox', 'modeSel', 'diffSel', 'newBtn', 'undoBtn', 'flipBtn', 'moveList',
   'moveEmpty', 'capturedTop', 'capturedBottom', 'capTopLabel', 'capBottomLabel',
   'materialTop', 'materialBottom', 'aiInfo', 'fenInput', 'fenLoadBtn', 'fenCopyBtn',
   'fenMsg', 'promoModal', 'promoRow'].forEach(function (id) { els[id] = document.getElementById(id); });

  var game = null;
  function newGame(fromState) {
    game = {
      state: fromState || initialState(),
      history: [],          // {stateBefore, move, notation}
      selected: -1,
      legalForSelected: [],
      flipped: els.modeSel.value === 'ai-black',
      thinking: false,
      token: (game ? game.token + 1 : 1),
      positionCounts: {}
    };
    game.positionCounts[positionKey(game.state)] = 1;
    render();
    maybeAiMove();
  }
  function humanColor() {
    if (els.modeSel.value === 'ai-white') return 'w';
    if (els.modeSel.value === 'ai-black') return 'b';
    return null; // 2 players
  }
  function isHumanTurn() {
    var hc = humanColor();
    return hc === null || game.state.turn === hc;
  }
  function statusInfo() {
    var st = gameStatus(game.state);
    if (!st.over && (game.positionCounts[positionKey(game.state)] || 0) >= 3) {
      return { over: true, result: '1/2-1/2', reason: 'threefold repetition', winner: null, inCheck: st.inCheck };
    }
    return st;
  }
  function doMove(move) {
    var note = notation(game.state, move);
    game.history.push({ stateBefore: game.state, move: move, notation: note });
    game.state = applyMove(game.state, move);
    var key = positionKey(game.state);
    game.positionCounts[key] = (game.positionCounts[key] || 0) + 1;
    game.selected = -1; game.legalForSelected = [];
    render();
    maybeAiMove();
  }
  function maybeAiMove() {
    var st = statusInfo();
    if (st.over || isHumanTurn() || game.thinking) return;
    game.thinking = true;
    var token = game.token;
    var depth = parseInt(els.diffSel.value, 10) || 2;
    els.aiInfo.textContent = 'AI is thinking (depth ' + depth + ')...';
    renderStatus();
    setTimeout(function () {
      if (!game || game.token !== token) return;
      var started = Date.now();
      var result = findBestMove(game.state, depth);
      game.thinking = false;
      if (result) {
        els.aiInfo.textContent = 'AI played ' + notation(game.state, result.move) +
          ' — searched ' + result.nodes.toLocaleString() + ' positions at depth ' + depth +
          ' in ' + Math.max(1, Date.now() - started) + ' ms.';
        doMove(result.move);
      } else render();
    }, 60);
  }

  function capturedPieces() {
    var start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    var onBoard = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
    game.state.board.forEach(function (p) {
      if (!p) return;
      var t = p.toLowerCase();
      if (t !== 'k') onBoard[colorOf(p)][t] += 1;
    });
    function missing(color) {
      var list = [];
      ['q', 'r', 'b', 'n', 'p'].forEach(function (t) {
        var n = Math.max(0, start[t] - onBoard[color][t]);
        for (var i = 0; i < n; i++) list.push(color === 'w' ? t.toUpperCase() : t);
      });
      return list;
    }
    function material(color) {
      var sum = 0;
      ['q', 'r', 'b', 'n', 'p'].forEach(function (t) { sum += onBoard[color][t] * VALUES[t]; });
      return sum;
    }
    return { byWhite: missing('b'), byBlack: missing('w'),
             diff: Math.round((material('w') - material('b')) / 100) };
  }

  function renderStatus() {
    var st = statusInfo();
    var text;
    if (st.over) {
      text = st.winner
        ? 'Checkmate — ' + (st.winner === 'w' ? 'White' : 'Black') + ' wins (' + st.result + ')'
        : 'Draw — ' + st.reason + ' (' + st.result + ')';
    } else if (game.thinking) text = 'AI is thinking...';
    else text = (game.state.turn === 'w' ? 'White' : 'Black') + ' to move' + (st.inCheck ? ' — check!' : '');
    els.statusBox.textContent = text;
    els.statusBox.classList.toggle('over', st.over);
    els.undoBtn.disabled = !game.history.length || game.thinking;
  }

  function render() {
    renderStatus();
    var st = statusInfo();
    var last = game.history.length ? game.history[game.history.length - 1].move : null;
    var checkSq = st.inCheck ? kingSquare(game.state.board, game.state.turn) : -1;
    var targets = {};
    game.legalForSelected.forEach(function (m) { targets[m.to] = m; });
    var html = '';
    for (var displayRow = 0; displayRow < 8; displayRow++) {
      for (var displayCol = 0; displayCol < 8; displayCol++) {
        var r = game.flipped ? 7 - displayRow : displayRow;
        var f = game.flipped ? 7 - displayCol : displayCol;
        var i = r * 8 + f;
        var piece = game.state.board[i];
        var classes = 'sq ' + ((r + f) % 2 === 0 ? 'light' : 'dark');
        if (i === game.selected) classes += ' selected';
        if (last && (i === last.from || i === last.to)) classes += ' lastmove';
        if (i === checkSq) classes += ' check';
        html += '<button type="button" class="' + classes + '" data-sq="' + i +
          '" aria-label="' + squareName(i) + (piece ? ' ' + (colorOf(piece) === 'w' ? 'white ' : 'black ') + NAMES[piece.toLowerCase()] : '') + '">';
        if (displayCol === 0) html += '<span class="coord rank">' + (8 - r) + '</span>';
        if (displayRow === 7) html += '<span class="coord file">' + FILES[f] + '</span>';
        if (targets[i]) html += piece ? '<span class="ring"></span>' : '<span class="dot"></span>';
        if (piece) html += pieceSVG(piece);
        html += '</button>';
      }
    }
    els.board.innerHTML = html;

    var cap = capturedPieces();
    var topIsWhite = game.flipped;
    els.capTopLabel.textContent = 'Captured by ' + (topIsWhite ? 'White' : 'Black');
    els.capBottomLabel.textContent = 'Captured by ' + (topIsWhite ? 'Black' : 'White');
    els.capturedTop.innerHTML = (topIsWhite ? cap.byWhite : cap.byBlack).map(pieceSVG).join('');
    els.capturedBottom.innerHTML = (topIsWhite ? cap.byBlack : cap.byWhite).map(pieceSVG).join('');
    var topDiff = topIsWhite ? cap.diff : -cap.diff;
    els.materialTop.textContent = topDiff > 0 ? '+' + topDiff : '';
    els.materialBottom.textContent = topDiff < 0 ? '+' + (-topDiff) : '';

    var pairs = [];
    for (var h = 0; h < game.history.length; h += 2) {
      var wNote = game.history[h].notation;
      var bNote = game.history[h + 1] ? game.history[h + 1].notation : '';
      pairs.push('<li><span class="w">' + wNote + '</span><span class="b">' + bNote + '</span></li>');
    }
    els.moveList.innerHTML = pairs.join('');
    els.moveEmpty.style.display = game.history.length ? 'none' : 'block';
    els.moveList.scrollTop = els.moveList.scrollHeight;
  }

  function askPromotion(moves, callback) {
    var color = game.state.turn;
    els.promoRow.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = pieceSVG(color === 'w' ? t.toUpperCase() : t);
      btn.setAttribute('aria-label', 'Promote to ' + NAMES[t]);
      btn.addEventListener('click', function () {
        els.promoModal.hidden = true;
        var chosen = moves.filter(function (m) { return m.promotion && m.promotion.toLowerCase() === t; })[0];
        if (chosen) callback(chosen);
      });
      els.promoRow.appendChild(btn);
    });
    els.promoModal.hidden = false;
  }

  els.board.addEventListener('click', function (evt) {
    var btn = evt.target.closest ? evt.target.closest('button[data-sq]') : null;
    if (!btn || game.thinking || statusInfo().over || !isHumanTurn()) return;
    var sq = parseInt(btn.getAttribute('data-sq'), 10);
    if (game.selected >= 0) {
      var candidates = game.legalForSelected.filter(function (m) { return m.to === sq; });
      if (candidates.length) {
        if (candidates[0].promotion) { askPromotion(candidates, doMove); return; }
        doMove(candidates[0]);
        return;
      }
    }
    var piece = game.state.board[sq];
    if (piece && colorOf(piece) === game.state.turn) {
      game.selected = sq;
      game.legalForSelected = legalMoves(game.state).filter(function (m) { return m.from === sq; });
    } else {
      game.selected = -1; game.legalForSelected = [];
    }
    render();
  });

  els.newBtn.addEventListener('click', function () { newGame(); });
  els.modeSel.addEventListener('change', function () { newGame(); });
  els.flipBtn.addEventListener('click', function () { game.flipped = !game.flipped; render(); });
  els.undoBtn.addEventListener('click', function () {
    if (!game.history.length || game.thinking) return;
    var plies = (humanColor() !== null && game.history.length >= 2) ? 2 : 1;
    for (var i = 0; i < plies; i++) {
      var key = positionKey(game.state);
      if (game.positionCounts[key]) game.positionCounts[key] -= 1;
      var lastEntry = game.history.pop();
      game.state = lastEntry.stateBefore;
    }
    game.token += 1;
    game.selected = -1; game.legalForSelected = [];
    render();
    maybeAiMove();
  });
  els.fenLoadBtn.addEventListener('click', function () {
    try {
      var state = fromFen(els.fenInput.value);
      els.fenMsg.textContent = 'Position loaded.';
      newGame(state);
    } catch (e) {
      els.fenMsg.textContent = 'Could not load FEN: ' + e.message;
    }
  });
  els.fenCopyBtn.addEventListener('click', function () {
    var fen = toFen(game.state);
    els.fenInput.value = fen;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fen).then(function () {
        els.fenMsg.textContent = 'Current FEN copied to clipboard.';
      }, function () { els.fenMsg.textContent = 'Current FEN is in the box above.'; });
    } else els.fenMsg.textContent = 'Current FEN is in the box above.';
  });

  newGame();

  window.Chess = {
    initialState: initialState, legalMoves: legalMoves, applyMove: applyMove,
    findMove: findMove, gameStatus: gameStatus, notation: notation,
    findBestMove: findBestMove, evaluate: evaluate, fromFen: fromFen, toFen: toFen,
    parseSquare: parseSquare, squareName: squareName, inCheck: inCheck,
    pieceSVG: pieceSVG, getGame: function () { return game; }, newGame: newGame
  };
})();
