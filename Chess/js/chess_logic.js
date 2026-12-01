/**
 * Royal Wooden Chess - Complete Rules Engine, 3-Tier Minimax AI & Beginner Coach Hints
 */

const PIECE_NAMES = {
    P: 'Pawn',
    N: 'Knight',
    B: 'Bishop',
    R: 'Rook',
    Q: 'Queen',
    K: 'King'
};

const PIECE_VALUES = {
    P: 100,
    N: 320,
    B: 330,
    R: 500,
    Q: 900,
    K: 20000
};

// Piece-Square Tables (from White's perspective, row 0 = rank 8, row 7 = rank 1)
const PST = {
    P: [
         0,  0,  0,  0,  0,  0,  0,  0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
         5,  5, 10, 27, 27, 10,  5,  5,
         0,  0,  0, 24, 24,  0,  0,  0,
         5, -5,-10,  0,  0,-10, -5,  5,
         5, 10, 10,-22,-22, 10, 10,  5,
         0,  0,  0,  0,  0,  0,  0,  0
    ],
    N: [
        -50,-40,-30,-30,-30,-30,-40,-50,
        -40,-20,  0,  0,  0,  0,-20,-40,
        -30,  0, 12, 16, 16, 12,  0,-30,
        -30,  5, 16, 22, 22, 16,  5,-30,
        -30,  0, 16, 22, 22, 16,  0,-30,
        -30,  5, 12, 16, 16, 12,  5,-30,
        -40,-20,  0,  5,  5,  0,-20,-40,
        -50,-40,-30,-30,-30,-30,-40,-50
    ],
    B: [
        -20,-10,-10,-10,-10,-10,-10,-20,
        -10,  0,  0,  0,  0,  0,  0,-10,
        -10,  0,  6, 10, 10,  6,  0,-10,
        -10,  6,  6, 12, 12,  6,  6,-10,
        -10,  0, 12, 12, 12, 12,  0,-10,
        -10, 10, 10, 10, 10, 10, 10,-10,
        -10,  6,  0,  0,  0,  0,  6,-10,
        -20,-10,-10,-10,-10,-10,-10,-20
    ],
    R: [
          0,  0,  0,  0,  0,  0,  0,  0,
          5, 10, 10, 10, 10, 10, 10,  5,
         -5,  0,  0,  0,  0,  0,  0, -5,
         -5,  0,  0,  0,  0,  0,  0, -5,
         -5,  0,  0,  0,  0,  0,  0, -5,
         -5,  0,  0,  0,  0,  0,  0, -5,
         -5,  0,  0,  0,  0,  0,  0, -5,
          0,  0,  0,  6,  6,  0,  0,  0
    ],
    Q: [
        -20,-10,-10, -5, -5,-10,-10,-20,
        -10,  0,  0,  0,  0,  0,  0,-10,
        -10,  0,  5,  5,  5,  5,  0,-10,
         -5,  0,  5,  5,  5,  5,  0, -5,
          0,  0,  5,  5,  5,  5,  0, -5,
        -10,  5,  5,  5,  5,  5,  0,-10,
        -10,  0,  5,  0,  0,  0,  0,-10,
        -20,-10,-10, -5, -5,-10,-10,-20
    ],
    K: [
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -20,-30,-30,-40,-40,-30,-30,-20,
        -10,-20,-20,-20,-20,-20,-20,-10,
         20, 20,  0,  0,  0,  0, 20, 20,
         20, 32, 12,  0,  0, 12, 32, 20
    ]
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function toAlgebraic(r, c) {
    return FILES[c] + (8 - r);
}

class ChessGameLogic {
    constructor() {
        this.reset();
    }

    reset() {
        this.board = [
            ['bR','bN','bB','bQ','bK','bB','bN','bR'],
            ['bP','bP','bP','bP','bP','bP','bP','bP'],
            [null,null,null,null,null,null,null,null],
            [null,null,null,null,null,null,null,null],
            [null,null,null,null,null,null,null,null],
            [null,null,null,null,null,null,null,null],
            ['wP','wP','wP','wP','wP','wP','wP','wP'],
            ['wR','wN','wB','wQ','wK','wB','wN','wR']
        ];
        this.turn = 'w'; // 'w' | 'b'
        this.castling = { wK: true, wQ: true, bK: true, bQ: true };
        this.enPassant = null; // { r, c } target square or null
        this.captured = { w: [], b: [] }; // w: white pieces captured by black, b: black pieces captured by white
        this.history = []; // stack of snapshots for undo & move notation
        this.lastMove = null; // { fr, fc, tr, tc, notation, piece, captured }
        this.status = 'ACTIVE'; // ACTIVE | CHECK | CHECKMATE | STALEMATE | DRAW
        this.winner = null; // 'w' | 'b' | 'draw' | null
    }

    inBounds(r, c) {
        return r >= 0 && r < 8 && c >= 0 && c < 8;
    }

    opponent(color) {
        return color === 'w' ? 'b' : 'w';
    }

    findKing(color, board = this.board) {
        const target = color + 'K';
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (board[r][c] === target) return { r, c };
            }
        }
        return null;
    }

    isSquareAttacked(tr, tc, byColor, board = this.board) {
        // 1. Pawn attacks
        const pawnRow = byColor === 'w' ? tr + 1 : tr - 1;
        if (this.inBounds(pawnRow, tc - 1) && board[pawnRow][tc - 1] === byColor + 'P') return true;
        if (this.inBounds(pawnRow, tc + 1) && board[pawnRow][tc + 1] === byColor + 'P') return true;

        // 2. Knight attacks
        const kOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for (const [dr, dc] of kOffsets) {
            const nr = tr + dr, nc = tc + dc;
            if (this.inBounds(nr, nc) && board[nr][nc] === byColor + 'N') return true;
        }

        // 3. King attacks
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nr = tr + dr, nc = tc + dc;
                if (this.inBounds(nr, nc) && board[nr][nc] === byColor + 'K') return true;
            }
        }

        // 4. Sliding: Rook / Queen (orthogonal)
        const orthDirs = [[-1,0],[1,0],[0,-1],[0,1]];
        for (const [dr, dc] of orthDirs) {
            let nr = tr + dr, nc = tc + dc;
            while (this.inBounds(nr, nc)) {
                const p = board[nr][nc];
                if (p) {
                    if (p[0] === byColor && (p[1] === 'R' || p[1] === 'Q')) return true;
                    break;
                }
                nr += dr; nc += dc;
            }
        }

        // 5. Sliding: Bishop / Queen (diagonal)
        const diagDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
        for (const [dr, dc] of diagDirs) {
            let nr = tr + dr, nc = tc + dc;
            while (this.inBounds(nr, nc)) {
                const p = board[nr][nc];
                if (p) {
                    if (p[0] === byColor && (p[1] === 'B' || p[1] === 'Q')) return true;
                    break;
                }
                nr += dr; nc += dc;
            }
        }

        return false;
    }

    isKingInCheck(color, board = this.board) {
        const king = this.findKing(color, board);
        if (!king) return false;
        return this.isSquareAttacked(king.r, king.c, this.opponent(color), board);
    }

    generatePseudoMovesFor(r, c) {
        const piece = this.board[r][c];
        if (!piece) return [];
        const color = piece[0];
        const type = piece[1];
        const opp = this.opponent(color);
        const moves = [];

        if (type === 'P') {
            const dir = color === 'w' ? -1 : 1;
            const startRow = color === 'w' ? 6 : 1;
            const promoRow = color === 'w' ? 0 : 7;

            // Forward 1
            const r1 = r + dir;
            if (this.inBounds(r1, c) && !this.board[r1][c]) {
                moves.push({ fr: r, fc: c, tr: r1, tc: c, isPromotion: r1 === promoRow });
                // Forward 2 from start
                const r2 = r + dir * 2;
                if (r === startRow && !this.board[r2][c]) {
                    moves.push({ fr: r, fc: c, tr: r2, tc: c, doublePawn: true });
                }
            }

            // Diagonal captures + En Passant
            for (const dc of [-1, 1]) {
                const nc = c + dc;
                if (!this.inBounds(r1, nc)) continue;
                const target = this.board[r1][nc];
                if (target && target[0] === opp) {
                    moves.push({ fr: r, fc: c, tr: r1, tc: nc, captured: target, isPromotion: r1 === promoRow });
                } else if (this.enPassant && this.enPassant.r === r1 && this.enPassant.c === nc) {
                    moves.push({ fr: r, fc: c, tr: r1, tc: nc, captured: opp + 'P', isEnPassant: true });
                }
            }
        } else if (type === 'N') {
            const offsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
            for (const [dr, dc] of offsets) {
                const nr = r + dr, nc = c + dc;
                if (!this.inBounds(nr, nc)) continue;
                const target = this.board[nr][nc];
                if (!target || target[0] === opp) {
                    moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target || null });
                }
            }
        } else if (type === 'B' || type === 'R' || type === 'Q') {
            const dirs = [];
            if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
            if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
            for (const [dr, dc] of dirs) {
                let nr = r + dr, nc = c + dc;
                while (this.inBounds(nr, nc)) {
                    const target = this.board[nr][nc];
                    if (!target) {
                        moves.push({ fr: r, fc: c, tr: nr, tc: nc });
                    } else {
                        if (target[0] === opp) {
                            moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target });
                        }
                        break;
                    }
                    nr += dr; nc += dc;
                }
            }
        } else if (type === 'K') {
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (dr === 0 && dc === 0) continue;
                    const nr = r + dr, nc = c + dc;
                    if (!this.inBounds(nr, nc)) continue;
                    const target = this.board[nr][nc];
                    if (!target || target[0] === opp) {
                        moves.push({ fr: r, fc: c, tr: nr, tc: nc, captured: target || null });
                    }
                }
            }

            // Castling
            const homeRow = color === 'w' ? 7 : 0;
            if (r === homeRow && c === 4 && !this.isSquareAttacked(homeRow, 4, opp)) {
                // Kingside
                if (this.castling[color + 'K'] &&
                    !this.board[homeRow][5] && !this.board[homeRow][6] &&
                    this.board[homeRow][7] === color + 'R' &&
                    !this.isSquareAttacked(homeRow, 5, opp) &&
                    !this.isSquareAttacked(homeRow, 6, opp)) {
                    moves.push({ fr: homeRow, fc: 4, tr: homeRow, tc: 6, isCastle: 'K' });
                }
                // Queenside
                if (this.castling[color + 'Q'] &&
                    !this.board[homeRow][3] && !this.board[homeRow][2] && !this.board[homeRow][1] &&
                    this.board[homeRow][0] === color + 'R' &&
                    !this.isSquareAttacked(homeRow, 3, opp) &&
                    !this.isSquareAttacked(homeRow, 2, opp)) {
                    moves.push({ fr: homeRow, fc: 4, tr: homeRow, tc: 2, isCastle: 'Q' });
                }
            }
        }

        return moves;
    }

    getLegalMovesFor(r, c) {
        const piece = this.board[r][c];
        if (!piece || piece[0] !== this.turn) return [];
        const color = piece[0];
        const pseudo = this.generatePseudoMovesFor(r, c);
        const legal = [];

        for (const m of pseudo) {
            const sim = this.board.map(row => row.slice());
            sim[m.tr][m.tc] = m.isPromotion ? (color + 'Q') : piece;
            sim[m.fr][m.fc] = null;
            if (m.isEnPassant) {
                sim[m.fr][m.tc] = null;
            }
            if (m.isCastle === 'K') {
                sim[m.tr][5] = color + 'R';
                sim[m.tr][7] = null;
            } else if (m.isCastle === 'Q') {
                sim[m.tr][3] = color + 'R';
                sim[m.tr][0] = null;
            }
            if (!this.isKingInCheck(color, sim)) {
                legal.push(m);
            }
        }
        return legal;
    }

    getAllLegalMoves(color = this.turn) {
        const savedTurn = this.turn;
        this.turn = color;
        const all = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (this.board[r][c] && this.board[r][c][0] === color) {
                    const ms = this.getLegalMovesFor(r, c);
                    for (const m of ms) all.push(m);
                }
            }
        }
        this.turn = savedTurn;
        return all;
    }

    makeMove(move, promoChoice = 'Q') {
        const piece = this.board[move.fr][move.fc];
        if (!piece) return null;
        const color = piece[0];
        const type = piece[1];

        // Save snapshot for Undo
        this.history.push({
            board: this.board.map(row => row.slice()),
            turn: this.turn,
            castling: { ...this.castling },
            enPassant: this.enPassant ? { ...this.enPassant } : null,
            captured: { w: this.captured.w.slice(), b: this.captured.b.slice() },
            lastMove: this.lastMove ? { ...this.lastMove } : null,
            status: this.status,
            winner: this.winner
        });

        let capturedPiece = this.board[move.tr][move.tc];
        if (move.isEnPassant) {
            capturedPiece = this.board[move.fr][move.tc];
            this.board[move.fr][move.tc] = null;
        }
        if (capturedPiece) {
            this.captured[capturedPiece[0]].push(capturedPiece);
        }

        // Move piece
        const placedPiece = move.isPromotion ? (color + promoChoice) : piece;
        this.board[move.tr][move.tc] = placedPiece;
        this.board[move.fr][move.fc] = null;

        // Castling rook move
        if (move.isCastle === 'K') {
            this.board[move.tr][5] = color + 'R';
            this.board[move.tr][7] = null;
        } else if (move.isCastle === 'Q') {
            this.board[move.tr][3] = color + 'R';
            this.board[move.tr][0] = null;
        }

        // Update castling rights
        if (type === 'K') {
            this.castling[color + 'K'] = false;
            this.castling[color + 'Q'] = false;
        }
        if (move.fr === 7 && move.fc === 0) this.castling.wQ = false;
        if (move.fr === 7 && move.fc === 7) this.castling.wK = false;
        if (move.fr === 0 && move.fc === 0) this.castling.bQ = false;
        if (move.fr === 0 && move.fc === 7) this.castling.bK = false;
        if (move.tr === 7 && move.tc === 0) this.castling.wQ = false;
        if (move.tr === 7 && move.tc === 7) this.castling.wK = false;
        if (move.tr === 0 && move.tc === 0) this.castling.bQ = false;
        if (move.tr === 0 && move.tc === 7) this.castling.bK = false;

        // En passant target
        if (move.doublePawn) {
            this.enPassant = { r: (move.fr + move.tr) / 2, c: move.fc };
        } else {
            this.enPassant = null;
        }

        // Switch turn
        this.turn = this.opponent(color);

        // Compute status
        const inCheck = this.isKingInCheck(this.turn);
        const oppMoves = this.getAllLegalMoves(this.turn);
        if (oppMoves.length === 0) {
            if (inCheck) {
                this.status = 'CHECKMATE';
                this.winner = color;
            } else {
                this.status = 'STALEMATE';
                this.winner = 'draw';
            }
        } else if (this.isInsufficientMaterial()) {
            this.status = 'DRAW';
            this.winner = 'draw';
        } else if (inCheck) {
            this.status = 'CHECK';
            this.winner = null;
        } else {
            this.status = 'ACTIVE';
            this.winner = null;
        }

        // Build simple algebraic notation
        let notation = '';
        if (move.isCastle === 'K') notation = 'O-O';
        else if (move.isCastle === 'Q') notation = 'O-O-O';
        else {
            const pPrefix = type === 'P' ? (capturedPiece ? FILES[move.fc] : '') : type;
            notation = pPrefix + (capturedPiece ? 'x' : '') + toAlgebraic(move.tr, move.tc);
            if (move.isPromotion) notation += '=' + promoChoice;
        }
        if (this.status === 'CHECKMATE') notation += '#';
        else if (this.status === 'CHECK') notation += '+';

        this.lastMove = {
            fr: move.fr, fc: move.fc, tr: move.tr, tc: move.tc,
            piece, placedPiece, captured: capturedPiece || null,
            isCastle: move.isCastle || null,
            isPromotion: !!move.isPromotion,
            notation
        };

        return this.lastMove;
    }

    undo() {
        if (this.history.length === 0) return false;
        const snap = this.history.pop();
        this.board = snap.board;
        this.turn = snap.turn;
        this.castling = snap.castling;
        this.enPassant = snap.enPassant;
        this.captured = snap.captured;
        this.lastMove = snap.lastMove;
        this.status = snap.status;
        this.winner = snap.winner;
        return true;
    }

    isInsufficientMaterial() {
        const pieces = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = this.board[r][c];
                if (p && p[1] !== 'K') pieces.push(p);
            }
        }
        if (pieces.length === 0) return true;
        if (pieces.length === 1 && (pieces[0][1] === 'N' || pieces[0][1] === 'B')) return true;
        return false;
    }

    // Evaluate board from White's perspective (+ favors White, - favors Black)
    evaluateBoard() {
        if (this.status === 'CHECKMATE') {
            return this.winner === 'w' ? 99999 : -99999;
        }
        if (this.status === 'STALEMATE' || this.status === 'DRAW') return 0;

        let score = 0;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = this.board[r][c];
                if (!p) continue;
                const color = p[0];
                const type = p[1];
                const base = PIECE_VALUES[type];
                const idx = color === 'w' ? (r * 8 + c) : ((7 - r) * 8 + c);
                const posBonus = PST[type][idx] || 0;
                score += color === 'w' ? (base + posBonus) : -(base + posBonus);
            }
        }
        return score;
    }

    orderMoves(moves) {
        return moves.sort((a, b) => {
            const sa = (a.captured ? PIECE_VALUES[a.captured[1]] * 10 : 0) + (a.isPromotion ? 800 : 0) + (a.isCastle ? 60 : 0);
            const sb = (b.captured ? PIECE_VALUES[b.captured[1]] * 10 : 0) + (b.isPromotion ? 800 : 0) + (b.isCastle ? 60 : 0);
            return sb - sa;
        });
    }

    minimax(depth, alpha, beta, maximizing) {
        if (depth === 0 || this.status === 'CHECKMATE' || this.status === 'STALEMATE' || this.status === 'DRAW') {
            return this.evaluateBoard();
        }
        const moves = this.orderMoves(this.getAllLegalMoves(this.turn));
        if (moves.length === 0) return this.evaluateBoard();

        if (maximizing) {
            let maxEval = -Infinity;
            for (const m of moves) {
                this.makeMove(m, 'Q');
                const ev = this.minimax(depth - 1, alpha, beta, false);
                this.undo();
                if (ev > maxEval) maxEval = ev;
                if (ev > alpha) alpha = ev;
                if (beta <= alpha) break;
            }
            return maxEval;
        } else {
            let minEval = Infinity;
            for (const m of moves) {
                this.makeMove(m, 'Q');
                const ev = this.minimax(depth - 1, alpha, beta, true);
                this.undo();
                if (ev < minEval) minEval = ev;
                if (ev < beta) beta = ev;
                if (beta <= alpha) break;
            }
            return minEval;
        }
    }

    chooseAIMove(difficulty = 'medium') {
        const moves = this.orderMoves(this.getAllLegalMoves(this.turn));
        if (moves.length === 0) return null;

        // Easy mode: gentle beginner AI (sometimes picks random safe move)
        if (difficulty === 'easy' && Math.random() < 0.42) {
            return moves[Math.floor(Math.random() * moves.length)];
        }

        const depth = difficulty === 'easy' ? 1 : (difficulty === 'hard' ? 3 : 2);
        const maximizing = this.turn === 'w';
        let bestMove = moves[0];
        let bestScore = maximizing ? -Infinity : Infinity;

        for (const m of moves) {
            this.makeMove(m, 'Q');
            const score = this.minimax(depth - 1, -Infinity, Infinity, !maximizing) + (Math.random() - 0.5) * (difficulty === 'easy' ? 40 : 6);
            this.undo();
            if ((maximizing && score > bestScore) || (!maximizing && score < bestScore)) {
                bestScore = score;
                bestMove = m;
            }
        }
        return bestMove;
    }

    // Smart Beginner Hint with Plain-English Coaching Tip
    getBestHint() {
        const moves = this.orderMoves(this.getAllLegalMoves(this.turn));
        if (moves.length === 0) return null;

        const maximizing = this.turn === 'w';
        let bestMove = moves[0];
        let bestScore = maximizing ? -Infinity : Infinity;

        for (const m of moves) {
            this.makeMove(m, 'Q');
            const score = this.minimax(1, -Infinity, Infinity, !maximizing);
            this.undo();
            if ((maximizing && score > bestScore) || (!maximizing && score < bestScore)) {
                bestScore = score;
                bestMove = m;
            }
        }

        const piece = this.board[bestMove.fr][bestMove.fc];
        const pName = PIECE_NAMES[piece[1]];
        const dest = toAlgebraic(bestMove.tr, bestMove.tc);
        let tip = `Move ${pName} to ${dest} for a strong position.`;

        // Check if this move delivers check or checkmate
        this.makeMove(bestMove, 'Q');
        const nextStatus = this.status;
        this.undo();

        if (nextStatus === 'CHECKMATE') {
            tip = `Checkmate! Move ${pName} to ${dest} to win the match!`;
        } else if (bestMove.isCastle) {
            tip = `Castle ${bestMove.isCastle === 'K' ? 'Kingside' : 'Queenside'} to tuck your King safely behind your pawns!`;
        } else if (bestMove.isPromotion) {
            tip = `Promote your Pawn on ${dest} into a powerful Queen!`;
        } else if (bestMove.captured) {
            const capName = PIECE_NAMES[bestMove.captured[1]];
            tip = `Capture their ${capName} on ${dest} with your ${pName}!`;
        } else if (nextStatus === 'CHECK') {
            tip = `Move ${pName} to ${dest} to put the opponent's King in Check!`;
        } else if (piece[1] === 'P' && (bestMove.tc === 3 || bestMove.tc === 4)) {
            tip = `Advance your Pawn to ${dest} to control the center of the board.`;
        } else if ((piece[1] === 'N' || piece[1] === 'B') && (bestMove.fr === 7 || bestMove.fr === 0)) {
            tip = `Develop your ${pName} to ${dest} to get your pieces active!`;
        }

        return { move: bestMove, tip };
    }

    serialize() {
        return {
            board: this.board.map(row => row.slice()),
            turn: this.turn,
            castling: { ...this.castling },
            enPassant: this.enPassant ? { ...this.enPassant } : null,
            captured: { w: this.captured.w.slice(), b: this.captured.b.slice() },
            lastMove: this.lastMove ? { ...this.lastMove } : null,
            status: this.status,
            winner: this.winner,
            moveCount: this.history.length
        };
    }

    deserialize(data) {
        if (!data || !Array.isArray(data.board) || data.board.length !== 8) return false;
        this.board = data.board.map(row => row.slice());
        this.turn = data.turn === 'b' ? 'b' : 'w';
        this.castling = { wK: !!data.castling?.wK, wQ: !!data.castling?.wQ, bK: !!data.castling?.bK, bQ: !!data.castling?.bQ };
        this.enPassant = data.enPassant ? { r: data.enPassant.r, c: data.enPassant.c } : null;
        this.captured = {
            w: Array.isArray(data.captured?.w) ? data.captured.w.slice() : [],
            b: Array.isArray(data.captured?.b) ? data.captured.b.slice() : []
        };
        this.lastMove = data.lastMove ? { ...data.lastMove } : null;
        this.status = data.status || 'ACTIVE';
        this.winner = data.winner || null;
        this.history = [];
        return true;
    }
}

window.ChessGameLogic = ChessGameLogic;
window.PIECE_NAMES = PIECE_NAMES;
window.toAlgebraic = toAlgebraic;
