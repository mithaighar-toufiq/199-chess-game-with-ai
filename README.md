# #199 Chess Game with AI — Advanced

Part of the TOUSI 280 plan (Advanced 48, #153-200).

Built by MITHAIGHAR TOUFIQ

## What it does
- Full-rules chess, offline from `file://`, zero external assets. Pieces are
  hand-drawn inline SVG silhouettes (no unicode chess glyphs).
- Legal move generation with all rules: castling (including not through
  check), en passant (including pin legality), promotion with a choice dialog,
  check / checkmate / stalemate detection, fifty-move rule, insufficient
  material and threefold repetition draws.
- Modes: play vs AI as White or Black, or 2 players on the same device.
- AI: minimax search with alpha-beta pruning, material + piece-square-table
  evaluation, capture-first move ordering. Difficulty = search depth 1/2/3.
  The panel reports the move played, positions searched and time taken.
- Algebraic notation move list (with disambiguation, check/mate marks),
  captured-pieces trays with material difference, legal-move dots,
  last-move and check highlighting, board flip, undo (takes back a full
  round vs the AI).
- Load any position from FEN (validated, errors explained) and copy the
  current position as FEN.

## Honest limits
- Depth-3 search is a club-beginner-level opponent: it has no opening book,
  no endgame tablebase and no quiescence search, so it can miss tactics
  beyond its horizon. It always plays legal moves.
- No clock, no online play, no saved-game persistence between page loads.

## Files
- `index.html` — layout and controls
- `style.css` — wooden board theme, responsive
- `script.js` — engine (move generation, search, FEN) + UI, exposes `window.Chess`
