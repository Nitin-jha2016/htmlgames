/**
 * Royal Wooden Chess - Game Controller, Coach Hints, Visual Guide, Auto-Save & Resume
 */

const CHESS_SAVE_KEY = 'royal_chess_saved_v1';

class RoyalChessApp {
    constructor() {
        this.logic = new ChessGameLogic();
        this.mode = 'pc';          // 'pc' | 'pvp'
        this.humanSide = 'w';      // 'w' | 'b'
        this.difficulty = 'easy';  // 'easy' | 'medium' | 'hard'
        this.boardTheme = 'walnut';
        this.p1Name = 'Player 1';
        this.p2Name = 'Player 2';
        this.pvpView = 'fixed';    // 'fixed' (standard) | 'autoflip'
        this.manualFlip = false;

        this.selectedSq = null;    // { r, c }
        this.legalMoves = [];      // legal moves for selectedSq
        this.pendingPromo = null;  // move waiting for promotion choice
        this.activeHint = null;    // { move, tip }
        this.aiTimer = null;
        this.isThinking = false;

        this.cacheDOM();
        this.populateGuide();
        this.bindUI();
        this.refreshResumeBanner();
        this.renderBoard();
        this.runSplashScreen();
    }

    cacheDOM() {
        this.splashEl = document.getElementById('splash-screen');
        this.boardEl = document.getElementById('chess-board');
        this.hintSvg = document.getElementById('hint-arrow-svg');

        this.setupModal = document.getElementById('screen-setup');
        this.guideModal = document.getElementById('screen-guide');
        this.promoModal = document.getElementById('screen-promote');
        this.winModal = document.getElementById('screen-win');

        this.resumeBox = document.getElementById('resume-box');
        this.resumeMeta = document.getElementById('resume-meta');
        this.pcOptionsWrap = document.getElementById('pc-options-wrap');
        this.pvpOptionsWrap = document.getElementById('pvp-options-wrap');
        this.inputP1 = document.getElementById('input-p1-name');
        this.inputP2 = document.getElementById('input-p2-name');

        this.topPlayerCard = document.getElementById('top-player-card');
        this.bottomPlayerCard = document.getElementById('bottom-player-card');
        this.topPlayerDot = document.getElementById('top-player-dot');
        this.bottomPlayerDot = document.getElementById('bottom-player-dot');
        this.topPlayerName = document.getElementById('top-player-name');
        this.bottomPlayerName = document.getElementById('bottom-player-name');
        this.topDiffTag = document.getElementById('top-diff-tag');
        this.turnPill = document.getElementById('turn-pill');
        this.topCaptured = document.getElementById('top-captured');
        this.bottomCaptured = document.getElementById('bottom-captured');

        this.coachText = document.getElementById('coach-text');
        this.btnHint = document.getElementById('btn-hint');
        this.btnUndo = document.getElementById('btn-undo');
        this.btnSound = document.getElementById('btn-sound');
        this.promoChoices = document.getElementById('promo-choices');
        this.winTitle = document.getElementById('win-title');
        this.winSubtitle = document.getElementById('win-subtitle');
    }

    runSplashScreen() {
        setTimeout(() => {
            if (this.splashEl) {
                this.splashEl.classList.add('fade-out');
                setTimeout(() => { this.splashEl.style.display = 'none'; }, 500);
            }
        }, 3000);
    }

    populateGuide() {
        const grid = document.getElementById('guide-pieces-grid');
        if (!grid) return;
        const items = [
            { code: 'wK', title: 'King (Most Important)', desc: 'Moves 1 square in any direction. Protect it — if trapped, you lose!' },
            { code: 'wQ', title: 'Queen (Strongest)', desc: 'Slides any number of squares straight or diagonally.' },
            { code: 'wR', title: 'Rook (Castle)', desc: 'Slides any number of squares up, down, left, or right.' },
            { code: 'wB', title: 'Bishop', desc: 'Slides diagonally any distance on its own square color.' },
            { code: 'wN', title: 'Knight (Horse)', desc: 'Moves in an "L" shape (2 + 1) and can jump over other pieces!' },
            { code: 'wP', title: 'Pawn', desc: 'Moves forward 1 square (or 2 on first move) and captures 1 square diagonally.' }
        ];
        grid.innerHTML = items.map(it => `
            <div class="guide-item">
                <div class="guide-piece-icon">${window.getWoodenPieceSVG(it.code)}</div>
                <div>
                    <div class="guide-item-title">${it.title}</div>
                    <div class="guide-item-desc">${it.desc}</div>
                </div>
            </div>
        `).join('');
    }

    bindUI() {
        // Mode selection
        document.querySelectorAll('[data-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.mode = btn.dataset.mode;
                this.pcOptionsWrap.style.display = this.mode === 'pc' ? 'block' : 'none';
                if (this.pvpOptionsWrap) {
                    this.pvpOptionsWrap.style.display = this.mode === 'pvp' ? 'block' : 'none';
                }
                window.chessAudio.playSelect();
            });
        });

        // 2P Offline Board View selection
        document.querySelectorAll('[data-pvpview]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-pvpview]').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.pvpView = btn.dataset.pvpview;
                window.chessAudio.playSelect();
            });
        });

        // Side selection
        document.querySelectorAll('[data-side]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-side]').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.humanSide = btn.dataset.side;
                window.chessAudio.playSelect();
            });
        });

        // Difficulty selection
        document.querySelectorAll('[data-diff]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-diff]').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.difficulty = btn.dataset.diff;
                window.chessAudio.playSelect();
            });
        });

        // Board theme selection (live preview!)
        document.querySelectorAll('[data-theme]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-theme]').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.applyTheme(btn.dataset.theme);
                window.chessAudio.playSelect();
            });
        });

        // Start New Match
        document.getElementById('btn-start-match').addEventListener('click', () => {
            window.chessAudio.init();
            window.chessAudio.playMove();
            this.startNewMatch();
        });

        // Resume Last Game
        document.getElementById('btn-resume-match').addEventListener('click', () => {
            window.chessAudio.init();
            window.chessAudio.playMove();
            this.resumeSavedMatch();
        });

        document.getElementById('btn-clear-save').addEventListener('click', () => {
            this.clearSavedMatch();
            this.refreshResumeBanner();
        });

        // Guide modal
        document.getElementById('btn-guide').addEventListener('click', () => {
            this.guideModal.style.display = 'flex';
        });
        document.getElementById('btn-menu-guide').addEventListener('click', () => {
            this.guideModal.style.display = 'flex';
        });
        document.getElementById('btn-close-guide').addEventListener('click', () => {
            this.guideModal.style.display = 'none';
        });

        // Top HUD actions
        document.getElementById('btn-flip').addEventListener('click', () => {
            this.manualFlip = !this.manualFlip;
            window.chessAudio.playSelect();
            this.updateHUD();
            this.renderBoard();
        });

        this.btnSound.addEventListener('click', () => {
            const muted = window.chessAudio.toggleMute();
            this.btnSound.classList.toggle('muted', muted);
        });

        document.getElementById('btn-menu').addEventListener('click', () => {
            this.cancelAI();
            this.refreshResumeBanner();
            this.setupModal.style.display = 'flex';
        });

        // Hint & Undo
        this.btnHint.addEventListener('click', () => this.showHint());
        this.btnUndo.addEventListener('click', () => this.handleUndo());

        // Win modal actions
        document.getElementById('btn-win-rematch').addEventListener('click', () => {
            this.winModal.style.display = 'none';
            this.startNewMatch();
        });
        document.getElementById('btn-win-menu').addEventListener('click', () => {
            this.winModal.style.display = 'none';
            this.refreshResumeBanner();
            this.setupModal.style.display = 'flex';
        });
    }

    applyTheme(themeId) {
        this.boardTheme = themeId || 'walnut';
        document.body.className = 'theme-' + this.boardTheme;
    }

    isFlipped() {
        let baseFlip = false;
        if (this.mode === 'pc') {
            baseFlip = this.humanSide === 'b';
        } else if (this.pvpView === 'autoflip') {
            baseFlip = this.logic.turn === 'b';
        }
        return this.manualFlip ? !baseFlip : baseFlip;
    }

    isHumanTurn() {
        if (this.logic.status === 'CHECKMATE' || this.logic.status === 'STALEMATE' || this.logic.status === 'DRAW') {
            return false;
        }
        if (this.mode === 'pvp') return true;
        return this.logic.turn === this.humanSide;
    }

    cancelAI() {
        if (this.aiTimer) {
            clearTimeout(this.aiTimer);
            this.aiTimer = null;
        }
        this.isThinking = false;
    }

    startNewMatch() {
        this.cancelAI();
        this.logic.reset();
        this.p1Name = (this.inputP1 && this.inputP1.value.trim()) || 'Player 1';
        this.p2Name = (this.inputP2 && this.inputP2.value.trim()) || 'Player 2';
        this.manualFlip = false;
        this.selectedSq = null;
        this.legalMoves = [];
        this.activeHint = null;
        this.pendingPromo = null;
        this.setupModal.style.display = 'none';
        this.winModal.style.display = 'none';
        this.applyTheme(this.boardTheme);
        this.updateHUD();
        this.renderBoard();
        this.saveMatchState();

        if (this.mode === 'pc' && this.humanSide === 'b') {
            this.setCoachTip('PC plays White and moves first. Watch carefully!');
            this.scheduleAIMove();
        } else if (this.mode === 'pvp') {
            this.setCoachTip(`${this.p1Name} (White) goes first! Tap any piece to move — or tap HINT for a tip.`);
        } else {
            this.setCoachTip('White moves first! Tap any of your wooden pieces — or tap HINT for a recommended move.');
        }
    }

    setCoachTip(msg) {
        if (this.coachText) this.coachText.textContent = msg;
    }

    updateHUD() {
        const flipped = this.isFlipped();
        const bottomColor = flipped ? 'b' : 'w';
        const topColor = flipped ? 'w' : 'b';

        this.bottomPlayerDot.className = 'player-wood-dot ' + (bottomColor === 'w' ? 'dot-white' : 'dot-black');
        this.topPlayerDot.className = 'player-wood-dot ' + (topColor === 'w' ? 'dot-white' : 'dot-black');

        if (this.mode === 'pc') {
            this.bottomPlayerName.textContent = `You (${bottomColor === 'w' ? 'White' : 'Black'})`;
            this.topPlayerName.textContent = `PC (${topColor === 'w' ? 'White' : 'Black'})`;
            const diffLabels = { easy: 'BEGINNER', medium: 'CLUB', hard: 'MASTER' };
            this.topDiffTag.textContent = diffLabels[this.difficulty] || 'BEGINNER';
            this.topDiffTag.style.display = 'inline-block';
        } else {
            const nameOf = (c) => c === 'w' ? `${this.p1Name} (White)` : `${this.p2Name} (Black)`;
            this.bottomPlayerName.textContent = nameOf(bottomColor);
            this.topPlayerName.textContent = nameOf(topColor);
            this.topDiffTag.textContent = '2P OFFLINE';
            this.topDiffTag.style.display = 'inline-block';
        }

        const isBottomTurn = this.logic.turn === bottomColor;
        this.bottomPlayerCard.classList.toggle('active-turn', isBottomTurn);
        this.topPlayerCard.classList.toggle('active-turn', !isBottomTurn);

        if (this.logic.status === 'CHECKMATE') {
            this.turnPill.textContent = 'CHECKMATE';
            this.turnPill.className = 'turn-pill waiting';
        } else if (this.logic.status === 'STALEMATE' || this.logic.status === 'DRAW') {
            this.turnPill.textContent = 'DRAW';
            this.turnPill.className = 'turn-pill waiting';
        } else if (this.mode === 'pc') {
            if (this.isHumanTurn()) {
                this.turnPill.textContent = this.logic.status === 'CHECK' ? 'IN CHECK!' : 'YOUR TURN';
                this.turnPill.className = 'turn-pill';
            } else {
                this.turnPill.textContent = 'PC THINKING...';
                this.turnPill.className = 'turn-pill waiting';
            }
        } else {
            const who = this.logic.turn === 'w' ? 'WHITE TURN' : 'BLACK TURN';
            this.turnPill.textContent = this.logic.status === 'CHECK' ? `${who} (CHECK)` : who;
            this.turnPill.className = 'turn-pill';
        }

        // Captured wooden pieces strip
        const renderCaps = (pieces) => pieces.map(p => `<span class="captured-mini">${window.getWoodenPieceSVG(p)}</span>`).join('');
        // Bottom player captured opponent's pieces (topColor pieces)
        this.bottomCaptured.innerHTML = renderCaps(this.logic.captured[topColor] || []);
        this.topCaptured.innerHTML = renderCaps(this.logic.captured[bottomColor] || []);

        // Enable / disable Hint & Undo
        const canAct = this.isHumanTurn() && !this.isThinking;
        this.btnHint.disabled = !canAct;
        this.btnUndo.disabled = this.isThinking || this.logic.history.length === 0;
    }

    renderBoard() {
        const flipped = this.isFlipped();
        const kingInCheckPos = (this.logic.status === 'CHECK' || this.logic.status === 'CHECKMATE')
            ? this.logic.findKing(this.logic.turn)
            : null;

        this.boardEl.innerHTML = '';

        for (let vr = 0; vr < 8; vr++) {
            for (let vc = 0; vc < 8; vc++) {
                const r = flipped ? 7 - vr : vr;
                const c = flipped ? 7 - vc : vc;

                const sq = document.createElement('div');
                const isLight = (r + c) % 2 === 0;
                sq.className = 'square ' + (isLight ? 'light' : 'dark');
                sq.dataset.r = r;
                sq.dataset.c = c;

                // Last move highlight
                if (this.logic.lastMove &&
                    ((this.logic.lastMove.fr === r && this.logic.lastMove.fc === c) ||
                     (this.logic.lastMove.tr === r && this.logic.lastMove.tc === c))) {
                    sq.classList.add('last-move');
                }

                // Selected highlight
                if (this.selectedSq && this.selectedSq.r === r && this.selectedSq.c === c) {
                    sq.classList.add('selected');
                }

                // King in check highlight
                if (kingInCheckPos && kingInCheckPos.r === r && kingInCheckPos.c === c) {
                    sq.classList.add('in-check');
                }

                // Coordinates on left edge & bottom edge
                if (vc === 0) {
                    const rk = document.createElement('span');
                    rk.className = 'coord-rank';
                    rk.textContent = 8 - r;
                    sq.appendChild(rk);
                }
                if (vr === 7) {
                    const fl = document.createElement('span');
                    fl.className = 'coord-file';
                    fl.textContent = ['a','b','c','d','e','f','g','h'][c];
                    sq.appendChild(fl);
                }

                // Piece SVG (always upright in standard chess format)
                const piece = this.logic.board[r][c];
                if (piece) {
                    const wrap = document.createElement('div');
                    wrap.className = 'piece-wrap';
                    wrap.innerHTML = window.getWoodenPieceSVG(piece);
                    sq.appendChild(wrap);
                }

                // Legal move markers (green dot or red capture ring)
                const matchMove = this.legalMoves.find(m => m.tr === r && m.tc === c);
                if (matchMove) {
                    const marker = document.createElement('div');
                    marker.className = (piece || matchMove.isEnPassant) ? 'capture-ring' : 'move-dot';
                    sq.appendChild(marker);
                }

                sq.addEventListener('click', () => this.onSquareClick(r, c));
                this.boardEl.appendChild(sq);
            }
        }

        this.renderHintArrow();
    }

    renderHintArrow() {
        if (!this.hintSvg) return;
        if (!this.activeHint || !this.activeHint.move) {
            this.hintSvg.innerHTML = '';
            return;
        }
        const m = this.activeHint.move;
        const flipped = this.isFlipped();
        const x1 = ((flipped ? 7 - m.fc : m.fc) + 0.5) * 100;
        const y1 = ((flipped ? 7 - m.fr : m.fr) + 0.5) * 100;
        const x2 = ((flipped ? 7 - m.tc : m.tc) + 0.5) * 100;
        const y2 = ((flipped ? 7 - m.tr : m.tr) + 0.5) * 100;

        // Shorten end slightly so arrowhead sits cleanly at center of target square
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const endX = x2 - (dx / dist) * 24;
        const endY = y2 - (dy / dist) * 24;

        this.hintSvg.innerHTML = `
            <defs>
                <marker id="hintHead" markerWidth="6" markerHeight="6" refX="2.5" refY="3" orient="auto">
                    <polygon points="0 0, 6 3, 0 6" fill="#fde047" stroke="#78350f" stroke-width="0.6"/>
                </marker>
            </defs>
            <circle cx="${x1}" cy="${y1}" r="18" fill="rgba(253, 224, 71, 0.35)" stroke="#fde047" stroke-width="5"/>
            <line x1="${x1}" y1="${y1}" x2="${endX}" y2="${endY}"
                  stroke="#fde047" stroke-width="14" stroke-linecap="round"
                  marker-end="url(#hintHead)" opacity="0.92"
                  filter="drop-shadow(0 4px 6px rgba(0,0,0,0.65))"/>
        `;
    }

    onSquareClick(r, c) {
        if (!this.isHumanTurn() || this.isThinking) return;
        window.chessAudio.init();

        // 1. Check if clicking a valid destination for currently selected piece
        const chosenMove = this.legalMoves.find(m => m.tr === r && m.tc === c);
        if (chosenMove) {
            if (chosenMove.isPromotion) {
                this.openPromotionPicker(chosenMove);
                return;
            }
            this.executeMove(chosenMove, 'Q');
            return;
        }

        // 2. Otherwise select own piece
        const piece = this.logic.board[r][c];
        if (piece && piece[0] === this.logic.turn) {
            this.selectedSq = { r, c };
            this.legalMoves = this.logic.getLegalMovesFor(r, c);
            window.chessAudio.playSelect();

            const pName = window.PIECE_NAMES[piece[1]];
            if (this.legalMoves.length === 0) {
                this.setCoachTip(`That ${pName} has no safe moves right now. Try selecting another piece!`);
            } else {
                const capCount = this.legalMoves.filter(m => m.captured).length;
                this.setCoachTip(
                    capCount > 0
                        ? `${pName} selected — tap a green dot to move or a red ring to capture!`
                        : `${pName} selected — tap any green dot to move it there.`
                );
            }
            this.renderBoard();
        } else {
            this.selectedSq = null;
            this.legalMoves = [];
            this.renderBoard();
        }
    }

    openPromotionPicker(move) {
        this.pendingPromo = move;
        const color = this.logic.turn;
        const choices = [
            { code: 'Q', label: 'Queen' },
            { code: 'R', label: 'Rook' },
            { code: 'B', label: 'Bishop' },
            { code: 'N', label: 'Knight' }
        ];
        this.promoChoices.innerHTML = '';
        choices.forEach(ch => {
            const btn = document.createElement('button');
            btn.className = 'promo-btn';
            btn.innerHTML = `${window.getWoodenPieceSVG(color + ch.code)}<span>${ch.label}</span>`;
            btn.addEventListener('click', () => {
                this.promoModal.style.display = 'none';
                const mv = this.pendingPromo;
                this.pendingPromo = null;
                this.executeMove(mv, ch.code);
            });
            this.promoChoices.appendChild(btn);
        });
        this.promoModal.style.display = 'flex';
    }

    executeMove(move, promoChoice = 'Q') {
        const res = this.logic.makeMove(move, promoChoice);
        this.selectedSq = null;
        this.legalMoves = [];
        this.activeHint = null;

        // Play appropriate handcrafted wooden chess sound
        if (this.logic.status === 'CHECKMATE') {
            window.chessAudio.playWin();
        } else if (this.logic.status === 'STALEMATE' || this.logic.status === 'DRAW') {
            window.chessAudio.playDraw();
        } else if (this.logic.status === 'CHECK') {
            window.chessAudio.playCheck();
        } else if (res.isPromotion) {
            window.chessAudio.playPromote();
        } else if (res.isCastle) {
            window.chessAudio.playCastle();
        } else if (res.captured) {
            window.chessAudio.playCapture();
        } else {
            window.chessAudio.playMove();
        }

        this.updateHUD();
        this.renderBoard();
        this.saveMatchState();

        // Check end of match
        if (this.logic.status === 'CHECKMATE' || this.logic.status === 'STALEMATE' || this.logic.status === 'DRAW') {
            this.clearSavedMatch();
            this.showEndModal();
            return;
        }

        // Coach message
        if (this.logic.status === 'CHECK') {
            this.setCoachTip(`CHECK! ${this.logic.turn === 'w' ? 'White' : 'Black'} must move the King to safety, block, or capture the attacker.`);
        } else if (this.mode === 'pc' && !this.isHumanTurn()) {
            this.setCoachTip(`Nice move (${res.notation})! PC is thinking...`);
            this.scheduleAIMove();
        } else if (this.mode === 'pc') {
            this.setCoachTip(`PC played ${res.notation}. Your turn — tap a piece or press HINT!`);
        } else {
            const nextPlayer = this.logic.turn === 'w' ? `${this.p1Name} (White)` : `${this.p2Name} (Black)`;
            this.setCoachTip(`Played ${res.notation}. Now it's ${nextPlayer}'s turn!`);
        }
    }

    scheduleAIMove() {
        this.cancelAI();
        this.isThinking = true;
        this.updateHUD();

        this.aiTimer = setTimeout(() => {
            this.aiTimer = null;
            const aiMove = this.logic.chooseAIMove(this.difficulty);
            this.isThinking = false;
            if (aiMove) {
                this.executeMove(aiMove, 'Q');
            } else {
                this.updateHUD();
            }
        }, 520);
    }

    showHint() {
        if (!this.isHumanTurn() || this.isThinking) return;
        const hint = this.logic.getBestHint();
        if (!hint) return;
        this.activeHint = hint;
        this.selectedSq = { r: hint.move.fr, c: hint.move.fc };
        this.legalMoves = this.logic.getLegalMovesFor(hint.move.fr, hint.move.fc);
        window.chessAudio.playHint();
        this.setCoachTip('💡 ' + hint.tip);
        this.renderBoard();
    }

    handleUndo() {
        if (this.isThinking || this.logic.history.length === 0) return;
        this.cancelAI();
        this.activeHint = null;
        this.selectedSq = null;
        this.legalMoves = [];

        if (this.mode === 'pc') {
            // Undo PC's reply + player's last move so it's the player's turn again
            this.logic.undo();
            if (this.logic.turn !== this.humanSide && this.logic.history.length > 0) {
                this.logic.undo();
            }
        } else {
            this.logic.undo();
        }

        window.chessAudio.playSelect();
        this.setCoachTip('Move undone! Try a different move or tap HINT.');
        this.updateHUD();
        this.renderBoard();
        this.saveMatchState();
    }

    showEndModal() {
        if (this.logic.status === 'CHECKMATE') {
            const winnerName = this.logic.winner === 'w' ? 'White' : 'Black';
            if (this.mode === 'pc') {
                const playerWon = this.logic.winner === this.humanSide;
                this.winTitle.textContent = playerWon ? 'YOU WIN!' : 'PC WINS';
                this.winSubtitle.textContent = playerWon
                    ? `Brilliant Checkmate! You defeated the PC (${winnerName} wins).`
                    : `Checkmate! ${winnerName} (PC) trapped your King. Try a rematch!`;
            } else {
                const winPlayer = this.logic.winner === 'w' ? this.p1Name : this.p2Name;
                this.winTitle.textContent = `${winPlayer.toUpperCase()} WINS!`;
                this.winSubtitle.textContent = `Checkmate! ${winPlayer} (${winnerName}) wins the offline match.`;
            }
        } else if (this.logic.status === 'STALEMATE') {
            this.winTitle.textContent = 'STALEMATE!';
            this.winSubtitle.textContent = 'No legal moves left — the match ends in a Draw.';
        } else {
            this.winTitle.textContent = 'DRAW!';
            this.winSubtitle.textContent = 'Insufficient pieces left for Checkmate.';
        }
        setTimeout(() => {
            this.winModal.style.display = 'flex';
        }, 420);
    }

    // =========================================================
    // Auto-Save & Resume Last Game (localStorage)
    // =========================================================

    saveMatchState() {
        try {
            if (this.logic.status === 'CHECKMATE' || this.logic.status === 'STALEMATE' || this.logic.status === 'DRAW') {
                this.clearSavedMatch();
                return;
            }
            const payload = {
                version: 1,
                savedAt: Date.now(),
                mode: this.mode,
                humanSide: this.humanSide,
                difficulty: this.difficulty,
                boardTheme: this.boardTheme,
                p1Name: this.p1Name,
                p2Name: this.p2Name,
                pvpView: this.pvpView,
                state: this.logic.serialize()
            };
            localStorage.setItem(CHESS_SAVE_KEY, JSON.stringify(payload));
        } catch (e) {
            // Ignore storage quota / private mode issues
        }
    }

    loadSavedMatchRaw() {
        try {
            const raw = localStorage.getItem(CHESS_SAVE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.state || !Array.isArray(parsed.state.board)) return null;
            return parsed;
        } catch (e) {
            return null;
        }
    }

    clearSavedMatch() {
        try { localStorage.removeItem(CHESS_SAVE_KEY); } catch (e) {}
    }

    refreshResumeBanner() {
        const saved = this.loadSavedMatchRaw();
        if (!saved) {
            this.resumeBox.style.display = 'none';
            return;
        }
        const diffLabel = { easy: 'Beginner', medium: 'Club', hard: 'Master' }[saved.difficulty] || 'Beginner';
        const modeLabel = saved.mode === 'pvp'
            ? `2P Offline (${saved.p1Name || 'P1'} vs ${saved.p2Name || 'P2'})`
            : `vs PC (${diffLabel})`;
        const turnLabel = saved.state.turn === 'w' ? 'White to move' : 'Black to move';
        this.resumeMeta.textContent = `${modeLabel} • ${turnLabel}`;
        this.resumeBox.style.display = 'flex';
    }

    resumeSavedMatch() {
        const saved = this.loadSavedMatchRaw();
        if (!saved) return;

        this.cancelAI();
        this.mode = saved.mode || 'pc';
        this.humanSide = saved.humanSide || 'w';
        this.difficulty = saved.difficulty || 'easy';
        this.p1Name = saved.p1Name || 'Player 1';
        this.p2Name = saved.p2Name || 'Player 2';
        this.pvpView = saved.pvpView === 'autoflip' ? 'autoflip' : 'fixed';
        this.manualFlip = false;
        this.applyTheme(saved.boardTheme || 'walnut');

        this.logic.deserialize(saved.state);
        this.selectedSq = null;
        this.legalMoves = [];
        this.activeHint = null;
        this.setupModal.style.display = 'none';
        this.winModal.style.display = 'none';

        this.updateHUD();
        this.renderBoard();

        if (this.mode === 'pc' && !this.isHumanTurn()) {
            this.setCoachTip('Match resumed! PC is taking its turn...');
            this.scheduleAIMove();
        } else {
            this.setCoachTip('Welcome back! Match resumed — tap any piece or press HINT.');
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.royalChess = new RoyalChessApp();
});
