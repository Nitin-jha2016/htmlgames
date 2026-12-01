/**
 * Ludo 3D - Core Rules Engine, 4 Board Themes & 3-Tier PC AI (Easy / Medium / Hard)
 */

const LUDO_COLORS = ['red', 'green', 'yellow', 'blue'];

const PLAYER_META = {
    red:    { name: 'Red',    hex: 0xd62828, css: '#e02d2d', light: '#ff7675', dark: '#8c1616', startIndex: 0 },
    green:  { name: 'Green',  hex: 0x16a34a, css: '#1ea84f', light: '#6ee7b7', dark: '#0e612d', startIndex: 13 },
    yellow: { name: 'Yellow', hex: 0xeab308, css: '#f2be16', light: '#fef08a', dark: '#9a7104', startIndex: 26 },
    blue:   { name: 'Blue',   hex: 0x1d63dc, css: '#2563eb', light: '#93c5fd', dark: '#143980', startIndex: 39 }
};

// 4 Handcrafted Royal Visual Board Themes
const BOARD_THEMES = {
    wood: {
        id: 'wood',
        name: 'Classic Wood',
        badge: 'Royal Walnut & Gold',
        tableBg: '#1c100a',
        tableRadial: ['#4d2817', '#29130b', '#120704'],
        boardTop: ['#f7e6c4', '#ecd09b', '#dfb874'],
        frameGrad: ['#fff2a8', '#d99a26', '#7c4c0a', '#f3c34d'],
        boardSide: 0xb88228,
        boardSideCols: ['#b88228', '#8c5e14', '#d4a03c', '#734b0d'],
        trackFill: '#fffaf0',
        safeFill: '#fce181',
        borderCol: '#c9932c',
        gridCol: '#b8945c',
        diceBg: ['#fffdf8', '#e5cfa0'],
        dicePip: '#261408',
        diceOnePip: '#c91c1c',
        cupColor: 0xd4a36a,
        previewGrad: 'linear-gradient(135deg, #f0d7ac, #b5854b)'
    },
    royal: {
        id: 'royal',
        name: 'Royal Marble',
        badge: 'Sapphire & Gold',
        tableBg: '#091842',
        tableRadial: ['#1c4ca8', '#0e2869', '#051133'],
        boardTop: ['#ffffff', '#f5efe4', '#e8dec9'],
        frameGrad: ['#fff6b8', '#e2ad2c', '#8a5b0c', '#f7cf54'],
        boardSide: 0xd4af37,
        boardSideCols: ['#d4af37', '#a88218', '#ecc954', '#85640e'],
        trackFill: '#ffffff',
        safeFill: '#ffe382',
        borderCol: '#d4af37',
        gridCol: '#c4ab72',
        diceBg: ['#ffffff', '#ece2cc'],
        dicePip: '#1e1b24',
        diceOnePip: '#c81e1e',
        cupColor: 0xd4af37,
        previewGrad: 'linear-gradient(135deg, #faf7f2, #d4af37)'
    },
    neon: {
        id: 'neon',
        name: 'Neon Cyber',
        badge: 'Obsidian & Glow',
        tableBg: '#050a18',
        tableRadial: ['#132857', '#08122b', '#03060f'],
        boardTop: ['#122142', '#0b152c', '#070e1f'],
        frameGrad: ['#7ef9ff', '#00b4d8', '#023e8a', '#00f0ff'],
        boardSide: 0x00d8ff,
        boardSideCols: ['#0e3859', '#0a2942', '#124a73', '#081f33'],
        trackFill: 'rgba(24, 44, 86, 0.86)',
        safeFill: '#3b2b7a',
        borderCol: '#00f0ff',
        gridCol: '#24588a',
        diceBg: ['#1e293b', '#0f172a'],
        dicePip: '#00f0ff',
        diceOnePip: '#ff2a85',
        cupColor: 0x162b4d,
        previewGrad: 'linear-gradient(135deg, #0f1a33, #00d8ff)'
    },
    emerald: {
        id: 'emerald',
        name: 'Emerald Club',
        badge: 'VIP Felt & Gold',
        tableBg: '#061f14',
        tableRadial: ['#145c3c', '#0a3321', '#04140d'],
        boardTop: ['#1b6b49', '#125036', '#0c3b27'],
        frameGrad: ['#fff1a8', '#d9a432', '#7a5410', '#f0c250'],
        boardSide: 0xb88834,
        boardSideCols: ['#b88834', '#8c6324', '#d4a348', '#704d18'],
        trackFill: '#faf6eb',
        safeFill: '#f7d574',
        borderCol: '#e0b652',
        gridCol: '#38634c',
        diceBg: ['#fffdf5', '#e4d6b5'],
        dicePip: '#1a2e22',
        diceOnePip: '#c92a2a',
        cupColor: 0x9e6f2c,
        previewGrad: 'linear-gradient(135deg, #185e40, #d9b15c)'
    }
};

// 52-cell clockwise outer loop in 15x15 grid coordinates [col, row]
const MAIN_PATH = [
    [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
    [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    [0, 7], [0, 6],
    [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
    [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
    [7, 0], [8, 0],
    [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
    [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
    [14, 7], [14, 8],
    [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
    [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
    [7, 14], [6, 14]
];

const HOME_PATHS = {
    red:    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 7.85]],
    green:  [[1, 7],  [2, 7],  [3, 7],  [4, 7],  [5, 7], [6.15, 7]],
    yellow: [[7, 1],  [7, 2],  [7, 3],  [7, 4],  [7, 5], [7, 6.15]],
    blue:   [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [7.85, 7]]
};

const BASE_CENTERS = {
    red:    [2.5, 11.5],
    green:  [2.5, 2.5],
    yellow: [11.5, 2.5],
    blue:   [11.5, 11.5]
};

const BASE_OFFSETS = [
    [-0.95, -0.95],
    [ 0.95, -0.95],
    [-0.95,  0.95],
    [ 0.95,  0.95]
];

const SAFE_PATH_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const STAR_PATH_INDICES = [8, 21, 34, 47];

class LudoGameLogic {
    constructor() {
        this.activeColors = ['red', 'yellow'];
        this.playerTypes = { red: 'human', green: 'off', yellow: 'pc', blue: 'off' };
        this.playerNames = { red: '', green: '', yellow: '', blue: '' };
        this.humanColor = 'red';
        this.difficulty = 'medium'; // 'easy' | 'medium' | 'hard'
        this.currentTurnIdx = 0;
        this.diceValue = 1;
        this.phase = 'IDLE';
        this.consecutiveSixes = 0;
        this.pawns = [];
        this.winner = null;
    }

    getDisplayName(color) {
        const custom = this.playerNames && this.playerNames[color] ? this.playerNames[color].trim() : '';
        return custom || PLAYER_META[color].name;
    }

    setupMatch(playerTypesOrColor = 'red', mode = '1v1', difficulty = 'medium', playerNames = null) {
        this.difficulty = difficulty || 'medium';
        if (playerNames && typeof playerNames === 'object') {
            this.playerNames = {
                red: (playerNames.red || '').trim().slice(0, 14),
                green: (playerNames.green || '').trim().slice(0, 14),
                yellow: (playerNames.yellow || '').trim().slice(0, 14),
                blue: (playerNames.blue || '').trim().slice(0, 14)
            };
        } else {
            this.playerNames = { red: '', green: '', yellow: '', blue: '' };
        }

        if (typeof playerTypesOrColor === 'object' && playerTypesOrColor !== null) {
            this.playerTypes = { ...playerTypesOrColor };
            this.activeColors = LUDO_COLORS.filter(c => this.playerTypes[c] === 'human' || this.playerTypes[c] === 'pc');
            if (this.activeColors.length < 2) {
                this.playerTypes = { red: 'human', green: 'off', yellow: 'pc', blue: 'off' };
                this.activeColors = ['red', 'yellow'];
            }
            const firstHuman = this.activeColors.find(c => this.playerTypes[c] === 'human');
            this.humanColor = firstHuman || this.activeColors[0];
        } else {
            // Backwards-compatible signature (color, mode, difficulty)
            const humanColor = playerTypesOrColor || 'red';
            this.humanColor = humanColor;
            this.playerTypes = { red: 'off', green: 'off', yellow: 'off', blue: 'off' };
            if (mode === '1v1') {
                const idx = LUDO_COLORS.indexOf(humanColor);
                const opp = LUDO_COLORS[(idx + 2) % 4];
                this.activeColors = [humanColor, opp];
                this.playerTypes[humanColor] = 'human';
                this.playerTypes[opp] = 'pc';
            } else {
                const startIdx = LUDO_COLORS.indexOf(humanColor);
                this.activeColors = [];
                for (let i = 0; i < 4; i++) {
                    const c = LUDO_COLORS[(startIdx + i) % 4];
                    this.activeColors.push(c);
                    this.playerTypes[c] = (i === 0) ? 'human' : 'pc';
                }
            }
        }

        this.currentTurnIdx = 0;
        this.diceValue = 1;
        this.consecutiveSixes = 0;
        this.winner = null;
        this.phase = 'WAIT_ROLL';

        this.pawns = [];
        for (const color of this.activeColors) {
            for (let slot = 0; slot < 4; slot++) {
                this.pawns.push({
                    id: `${color}_${slot}`,
                    color,
                    slot,
                    progress: -1
                });
            }
        }
    }

    getCurrentColor() {
        return this.activeColors[this.currentTurnIdx];
    }

    isColorHuman(color) {
        return this.playerTypes[color] === 'human';
    }

    isHumanTurn() {
        return this.isColorHuman(this.getCurrentColor());
    }

    serialize(themeId = 'wood') {
        return {
            version: 1,
            savedAt: Date.now(),
            themeId,
            difficulty: this.difficulty,
            activeColors: [...this.activeColors],
            playerTypes: { ...this.playerTypes },
            playerNames: { ...this.playerNames },
            humanColor: this.humanColor,
            currentTurnIdx: this.currentTurnIdx,
            diceValue: this.diceValue,
            phase: this.phase === 'WAIT_MOVE' ? 'WAIT_MOVE' : 'WAIT_ROLL',
            consecutiveSixes: this.consecutiveSixes,
            pawns: this.pawns.map(p => ({ id: p.id, color: p.color, slot: p.slot, progress: p.progress }))
        };
    }

    deserialize(data) {
        if (!data || !Array.isArray(data.activeColors) || !Array.isArray(data.pawns) || data.activeColors.length < 2) {
            return false;
        }
        this.difficulty = data.difficulty || 'medium';
        this.activeColors = [...data.activeColors];
        this.playerTypes = { ...data.playerTypes };
        this.playerNames = data.playerNames ? { red: '', green: '', yellow: '', blue: '', ...data.playerNames } : { red: '', green: '', yellow: '', blue: '' };
        this.humanColor = data.humanColor || this.activeColors[0];
        this.currentTurnIdx = data.currentTurnIdx % this.activeColors.length;
        this.diceValue = data.diceValue || 1;
        this.phase = data.phase === 'WAIT_MOVE' ? 'WAIT_MOVE' : 'WAIT_ROLL';
        this.consecutiveSixes = data.consecutiveSixes || 0;
        this.winner = null;
        this.pawns = data.pawns.map(p => ({ id: p.id, color: p.color, slot: p.slot, progress: p.progress }));
        return true;
    }

    getPawnsByColor(color) {
        return this.pawns.filter(p => p.color === color);
    }

    getPawnGridCoords(pawn, progressOverride = null) {
        const prog = progressOverride !== null ? progressOverride : pawn.progress;
        if (prog === -1) {
            const center = BASE_CENTERS[pawn.color];
            const off = BASE_OFFSETS[pawn.slot];
            return [center[0] + off[0], center[1] + off[1]];
        }
        if (prog >= 0 && prog <= 50) {
            const pathIdx = (PLAYER_META[pawn.color].startIndex + prog) % 52;
            return MAIN_PATH[pathIdx];
        }
        if (prog >= 51 && prog <= 56) {
            return HOME_PATHS[pawn.color][prog - 51];
        }
        return HOME_PATHS[pawn.color][5];
    }

    getGlobalPathIndex(color, progress) {
        if (progress < 0 || progress > 50) return -1;
        return (PLAYER_META[color].startIndex + progress) % 52;
    }

    getLegalMoves(color, diceVal) {
        const list = this.getPawnsByColor(color);
        const movable = [];
        for (const p of list) {
            if (p.progress === -1) {
                if (diceVal === 6) movable.push(p);
            } else if (p.progress < 56) {
                if (p.progress + diceVal <= 56) {
                    movable.push(p);
                }
            }
        }
        return movable;
    }

    executeMove(pawn, diceVal) {
        const startProg = pawn.progress;
        const waypoints = [];
        let targetProg = startProg;

        if (startProg === -1 && diceVal === 6) {
            targetProg = 0;
            waypoints.push(this.getPawnGridCoords(pawn, 0));
        } else {
            for (let step = 1; step <= diceVal; step++) {
                waypoints.push(this.getPawnGridCoords(pawn, startProg + step));
            }
            targetProg = startProg + diceVal;
        }

        pawn.progress = targetProg;

        const capturedPawns = [];
        if (targetProg >= 0 && targetProg <= 50) {
            const landedIdx = this.getGlobalPathIndex(pawn.color, targetProg);
            if (!SAFE_PATH_INDICES.has(landedIdx)) {
                for (const other of this.pawns) {
                    if (other.color !== pawn.color && other.progress >= 0 && other.progress <= 50) {
                        const otherIdx = this.getGlobalPathIndex(other.color, other.progress);
                        if (otherIdx === landedIdx) {
                            other.progress = -1;
                            capturedPawns.push(other);
                        }
                    }
                }
            }
        }

        const reachedHome = (targetProg === 56);
        const allHome = this.getPawnsByColor(pawn.color).every(p => p.progress === 56);
        if (allHome) {
            this.winner = pawn.color;
            this.phase = 'GAME_OVER';
        }

        const bonusTurn = !allHome && (diceVal === 6 || capturedPawns.length > 0 || reachedHome);

        return { pawn, waypoints, capturedPawns, reachedHome, allHome, bonusTurn };
    }

    advanceTurn() {
        this.consecutiveSixes = 0;
        this.currentTurnIdx = (this.currentTurnIdx + 1) % this.activeColors.length;
        this.phase = 'WAIT_ROLL';
    }

    // Count how many opponent pawns can capture a given outer-loop square within 1..6 steps
    countThreatsAt(color, pathIdx) {
        if (pathIdx < 0 || SAFE_PATH_INDICES.has(pathIdx)) return 0;
        let threats = 0;
        for (const o of this.pawns) {
            if (o.color === color || o.progress < 0 || o.progress > 50) continue;
            const oIdx = this.getGlobalPathIndex(o.color, o.progress);
            const dist = (pathIdx - oIdx + 52) % 52;
            if (dist >= 1 && dist <= 6 && o.progress + dist <= 50) {
                threats++;
            }
        }
        return threats;
    }

    // 3-Tier PC AI: Easy (Casual), Medium (Balanced), Hard (Grandmaster Tactical)
    chooseAIMove(color, diceVal) {
        const legal = this.getLegalMoves(color, diceVal);
        if (legal.length === 0) return null;
        if (legal.length === 1) return legal[0];

        // EASY: casual & forgiving (60% random pick, simple priority otherwise)
        if (this.difficulty === 'easy') {
            if (Math.random() < 0.62) {
                return legal[Math.floor(Math.random() * legal.length)];
            }
            const outOfBase = legal.find(p => p.progress === -1 && diceVal === 6);
            if (outOfBase) return outOfBase;
            return legal[Math.floor(Math.random() * legal.length)];
        }

        const isHard = this.difficulty === 'hard';
        const activeOut = this.getPawnsByColor(color).filter(p => p.progress >= 0 && p.progress < 56).length;

        let bestPawn = legal[0];
        let bestScore = -99999;

        for (const p of legal) {
            let score = 0;
            const nextProg = p.progress === -1 ? 0 : p.progress + diceVal;
            const currIdx = this.getGlobalPathIndex(color, p.progress);
            const nextIdx = this.getGlobalPathIndex(color, nextProg);

            // 1. Reaching Home (finishing a pawn)
            if (nextProg === 56) score += isHard ? 340 : 250;

            // 2. Entering colored home-stretch (100% immune to capture)
            if (p.progress <= 50 && nextProg >= 51) score += isHard ? 165 : 110;

            // 3. Capturing opponent pawns
            if (nextProg >= 0 && nextProg <= 50 && !SAFE_PATH_INDICES.has(nextIdx)) {
                const victims = this.pawns.filter(o =>
                    o.color !== color &&
                    o.progress >= 0 && o.progress <= 50 &&
                    this.getGlobalPathIndex(o.color, o.progress) === nextIdx
                );
                if (victims.length > 0) {
                    const maxVictimProg = Math.max(...victims.map(v => v.progress));
                    score += (isHard ? 260 : 185) + maxVictimProg * (isHard ? 3.0 : 1.2);
                }
            }

            // 4. Bringing a pawn out of base on a 6
            if (p.progress === -1 && diceVal === 6) {
                score += isHard ? (activeOut < 2 ? 210 : 135) : 130;
            }

            // 5. Safe square bonuses & leaving safe square penalty
            if (nextProg >= 0 && nextProg <= 50 && SAFE_PATH_INDICES.has(nextIdx)) {
                score += isHard ? 95 : 55;
            }
            if (p.progress >= 0 && p.progress <= 50 && SAFE_PATH_INDICES.has(currIdx)) {
                score -= isHard ? 45 : 20;
            }

            // 6. HARD AI Tactical Threat Analysis (escape danger + avoid walking into traps!)
            if (isHard) {
                const currThreats = this.countThreatsAt(color, currIdx);
                const nextThreats = this.countThreatsAt(color, nextIdx);

                // Huge bonus for escaping imminent capture (especially high-progress pawns)
                if (currThreats > 0 && nextThreats === 0) {
                    score += 120 + p.progress * 2.2;
                }
                // Heavy penalty for stepping into enemy capture range
                if (nextThreats > 0) {
                    score -= nextThreats * (55 + nextProg * 1.6);
                }
                // Bonus for stalking an enemy 1..6 steps ahead
                if (nextProg >= 0 && nextProg <= 50) {
                    for (const o of this.pawns) {
                        if (o.color === color || o.progress < 0 || o.progress > 50) continue;
                        const oIdx = this.getGlobalPathIndex(o.color, o.progress);
                        if (!SAFE_PATH_INDICES.has(oIdx)) {
                            const gap = (oIdx - nextIdx + 52) % 52;
                            if (gap >= 1 && gap <= 6) score += 28;
                        }
                    }
                }
            }

            // 7. General forward progress
            score += nextProg * (isHard ? 1.8 : 1.3) + Math.random() * (isHard ? 2 : 8);

            if (score > bestScore) {
                bestScore = score;
                bestPawn = p;
            }
        }

        return bestPawn;
    }
}

window.LUDO_COLORS = LUDO_COLORS;
window.PLAYER_META = PLAYER_META;
window.BOARD_THEMES = BOARD_THEMES;
window.MAIN_PATH = MAIN_PATH;
window.HOME_PATHS = HOME_PATHS;
window.BASE_CENTERS = BASE_CENTERS;
window.BASE_OFFSETS = BASE_OFFSETS;
window.SAFE_PATH_INDICES = SAFE_PATH_INDICES;
window.STAR_PATH_INDICES = STAR_PATH_INDICES;
window.LudoGameLogic = LudoGameLogic;
