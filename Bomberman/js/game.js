/**
 * Bomberman '90s - Classic 15x13 Grid Engine, Chain-Reaction Bombs, Smart Enemies & 16-Bit Retro Renderer
 */

const GRID_COLS = 15;
const GRID_ROWS = 13;
const TILE = 48; // 720 x 624 internal crisp canvas

// Grid Cell Codes
const CELL_EMPTY = 0;
const CELL_SOLID = 1;
const CELL_BRICK = 2;

class BombermanEngine {
    constructor(canvas, callbacks = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.cols = GRID_COLS;
        this.rows = GRID_ROWS;
        this.updateViewportSize();
        window.addEventListener('resize', () => this.updateViewportSize());
        this.cb = callbacks;

        this.running = false;
        this.paused = false;
        this.lastTime = 0;
        this.elapsed = 0;
        this.shakeTimer = 0;

        // Input state
        this.keys = { up: false, down: false, left: false, right: false };

        // Campaign state
        this.stageNum = 1;
        this.score = 0;
        this.highScore = parseInt(localStorage.getItem('bomber90s_hi') || '0', 10) || 0;
        this.lives = 3;

        // Player upgrades (persist across stages like classic Bomberman!)
        this.upgrades = this.defaultUpgrades();

        // Active stage entities
        this.grid = [];
        this.hiddenItems = new Map(); // "c,r" -> powerup id
        this.revealedItems = [];      // { c, r, id, bob }
        this.door = { c: 13, r: 11, revealed: false, unlocked: false, penaltyCooldown: 0 };
        this.bombs = [];              // { c, r, fuse, range, owner, passPlayers }
        this.flames = [];             // { c, r, timer, maxTimer, type }
        this.shockwaves = [];         // { x, y, r, maxR, life, maxLife }
        this.enemies = [];
        this.particles = [];
        this.popups = [];             // { x, y, text, color, timer }

        this.timeLeft = 200;
        this.suddenDeathTriggered = false;
        this.stageBannerTimer = 0;
        this.stageBannerText = '';
        this.lastHudSig = '';
        this.player = null;
        this.state = 'MENU'; // MENU | PLAYING | DYING | STAGE_CLEAR | GAME_OVER | VICTORY

        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    updateViewportSize() {
        const isPortraitMobile = (typeof window !== 'undefined') &&
            window.innerWidth <= 680 &&
            window.innerHeight > window.innerWidth * 1.15;
        // Portrait mobile: full 11x15 arena (ALL 4 steel walls visible, zero cropped right side!)
        // Desktop / Landscape: classic wide 15x13 arena
        const newCols = isPortraitMobile ? 11 : 15;
        const newRows = isPortraitMobile ? 15 : 13;
        const dimsChanged = (this.cols !== newCols || this.rows !== newRows);
        this.cols = newCols;
        this.rows = newRows;

        const targetW = this.cols * TILE;
        const targetH = this.rows * TILE;
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        if (this.canvas.parentElement && this.canvas.parentElement.style) {
            this.canvas.parentElement.style.aspectRatio = `${this.cols} / ${this.rows}`;
        }
        // Rebuild grid if orientation switched while actively in a stage
        if (dimsChanged && this.grid && this.grid.length > 0 && this.state === 'PLAYING') {
            this.loadStage(this.stageNum);
        }
    }

    defaultUpgrades() {
        return {
            maxBombs: 1,
            fireRange: 1,
            speedLevel: 0,
            detonator: false,
            bombPass: false,
            wallPass: false,
            superBombs: 0
        };
    }

    startNewCampaign(startStage = 1) {
        this.stageNum = startStage;
        this.score = 0;
        this.lives = 3;
        this.upgrades = this.defaultUpgrades();
        this.loadStage(this.stageNum);
        this.state = 'PLAYING';
        this.paused = false;
        this.running = true;
        this.notifyHUD();
    }

    resumeCampaign(saved) {
        this.stageNum = Math.max(1, Math.min(BOMBER_STAGES.length, saved.stageNum || 1));
        this.score = saved.score || 0;
        this.lives = Math.max(1, saved.lives || 3);
        this.upgrades = { ...this.defaultUpgrades(), ...(saved.upgrades || {}) };
        this.loadStage(this.stageNum);
        this.state = 'PLAYING';
        this.paused = false;
        this.running = true;
        this.notifyHUD();
    }

    exportSave() {
        return {
            stageNum: this.stageNum,
            score: this.score,
            lives: this.lives,
            upgrades: { ...this.upgrades },
            savedAt: Date.now()
        };
    }

    loadStage(stageNum) {
        const cfg = BOMBER_STAGES[stageNum - 1] || BOMBER_STAGES[0];
        this.stageCfg = cfg;
        this.world = BOMBER_WORLDS[cfg.world] || BOMBER_WORLDS.meadow;

        this.bombs = [];
        this.flames = [];
        this.shockwaves = [];
        this.revealedItems = [];
        this.hiddenItems.clear();
        this.particles = [];
        this.popups = [];
        this.enemies = [];
        this.timeLeft = cfg.timeLimit || 200;
        this.suddenDeathTriggered = false;
        this.superBeeSpawnTimer = 5.0; // Spawns glowing Super Free Bee 5s after stage start for testing!
        this.superBeeSpawned = false;
        this.stageBannerText = cfg.title;
        this.stageBannerTimer = 2.4;

        // 1. Build classic symmetrical pillar + brick grid (11x15 on mobile portrait, 15x13 on desktop)
        this.grid = [];
        const brickCandidates = [];
        const midC = Math.floor(this.cols / 2);
        const midR = Math.floor(this.rows / 2);
        for (let r = 0; r < this.rows; r++) {
            const row = [];
            for (let c = 0; c < this.cols; c++) {
                if (r === 0 || r === this.rows - 1 || c === 0 || c === this.cols - 1 || (r % 2 === 0 && c % 2 === 0)) {
                    row.push(CELL_SOLID);
                } else {
                    const isSpawnSafe = (c <= 2 && r <= 2);
                    const isBossCenter = cfg.isBossStage && (Math.abs(c - midC) <= 2 && Math.abs(r - midR) <= 2);
                    if (!isSpawnSafe && !isBossCenter && Math.random() < cfg.brickDensity) {
                        row.push(CELL_BRICK);
                        brickCandidates.push({ c, r });
                    } else {
                        row.push(CELL_EMPTY);
                    }
                }
            }
            this.grid.push(row);
        }

        // Ensure at least 6 bricks exist for door + powerups
        while (brickCandidates.length < 6) {
            const c = 3 + Math.floor(Math.random() * Math.max(1, this.cols - 4));
            const r = 3 + Math.floor(Math.random() * Math.max(1, this.rows - 4));
            if (this.grid[r][c] === CELL_EMPTY) {
                this.grid[r][c] = CELL_BRICK;
                brickCandidates.push({ c, r });
            }
        }

        // Shuffle brick candidates
        for (let i = brickCandidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [brickCandidates[i], brickCandidates[j]] = [brickCandidates[j], brickCandidates[i]];
        }

        // 2. Hide Exit Door under a soft brick (prefer far from player)
        brickCandidates.sort((a, b) => (b.c + b.r) - (a.c + a.r));
        const doorPos = brickCandidates.shift();
        this.door = { c: doorPos.c, r: doorPos.r, revealed: false, unlocked: false, penaltyCooldown: 0 };

        // 3. Hide stage power-ups under remaining soft bricks
        for (const pId of (cfg.powerups || [])) {
            if (brickCandidates.length === 0) break;
            const pickIdx = Math.floor(Math.random() * brickCandidates.length);
            const pos = brickCandidates.splice(pickIdx, 1)[0];
            this.hiddenItems.set(`${pos.c},${pos.r}`, pId);
        }

        // 4. Spawn Player at (1, 1)
        this.spawnPlayer();

        // 5. Spawn Stage Enemies (safely away from player)
        const openTiles = [];
        for (let r = 1; r < this.rows - 1; r++) {
            for (let c = 1; c < this.cols - 1; c++) {
                if (this.grid[r][c] === CELL_EMPTY && (c + r) >= 6) {
                    openTiles.push({ c, r });
                }
            }
        }
        for (const eTypeId of cfg.enemies) {
            const def = ENEMY_TYPES[eTypeId] || ENEMY_TYPES.ballom;
            let spot = { c: this.cols - 2, r: this.rows - 2 };
            if (def.isBoss) {
                spot = { c: midC, r: midR };
                this.grid[midR][midC] = CELL_EMPTY;
            } else if (openTiles.length > 0) {
                const idx = Math.floor(Math.random() * openTiles.length);
                spot = openTiles.splice(idx, 1)[0];
            }
            this.spawnEnemy(eTypeId, spot.c, spot.r);
        }

        if (this.cb.onSave) this.cb.onSave(this.exportSave());
        this.notifyHUD();
    }

    spawnPlayer() {
        this.player = {
            x: 1.5 * TILE,
            y: 1.5 * TILE,
            dir: 'down',
            anim: 0,
            moving: false,
            stepTimer: 0,
            stepAlt: false,
            alive: true,
            invulnTimer: 2.2,
            flameVestTimer: 0,
            freeBeeTimer: 0
        };
    }

    spawnEnemy(typeId, c, r) {
        const def = ENEMY_TYPES[typeId] || ENEMY_TYPES.ballom;
        const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        this.enemies.push({
            typeId,
            def,
            x: (c + 0.5) * TILE,
            y: (r + 0.5) * TILE,
            dx: d[0],
            dy: d[1],
            lastDecisionTile: '',
            hp: def.hp,
            maxHp: def.hp,
            hurtTimer: 0,
            bombCooldown: def.dropBombs ? 3.5 : 999,
            anim: Math.random() * 6
        });
    }

    placeBomb() {
        if (this.state !== 'PLAYING' || this.paused || !this.player || !this.player.alive) return;
        const playerBombs = this.bombs.filter(b => b.owner === 'player').length;
        if (playerBombs >= this.upgrades.maxBombs) return;

        const c = Math.floor(this.player.x / TILE);
        const r = Math.floor(this.player.y / TILE);
        if (this.bombs.some(b => b.c === c && b.r === r)) return;
        if (this.grid[r][c] === CELL_SOLID) return;

        const useSuper = this.upgrades.superBombs > 0;
        if (useSuper) {
            this.upgrades.superBombs -= 1;
        }

        this.bombs.push({
            c, r,
            fuse: this.upgrades.detonator ? 99 : 2.75,
            maxFuse: 2.75,
            range: this.upgrades.fireRange,
            owner: 'player',
            isSuper: useSuper,
            passThrough: true // player can walk off the tile they just placed it on
        });
        window.bomberAudio.playBombPlace();
        if (useSuper) {
            this.addPopup((c + 0.5) * TILE, r * TILE, '⚡ MEGA BOMB!', '#fde047');
        }
        this.notifyHUD();
    }

    detonateOldestBomb() {
        if (this.state !== 'PLAYING' || this.paused || !this.upgrades.detonator) return;
        const target = this.bombs.find(b => b.owner === 'player');
        if (target) {
            target.fuse = 0.01;
        }
    }

    explodeBomb(bomb) {
        const idx = this.bombs.indexOf(bomb);
        if (idx !== -1) this.bombs.splice(idx, 1);

        window.bomberAudio.playExplosion(bomb.isSuper || bomb.range >= 3);
        this.shakeTimer = Math.max(this.shakeTimer, bomb.isSuper ? 0.55 : (bomb.range >= 3 ? 0.28 : 0.18));

        // Expanding fiery shockwave ring + fire sparks & smoke burst!
        const ex = (bomb.c + 0.5) * TILE;
        const ey = (bomb.r + 0.5) * TILE;
        this.shockwaves.push({
            x: ex, y: ey, r: 10, maxR: bomb.isSuper ? TILE * 5.2 : TILE * (1.2 + bomb.range * 0.45),
            life: bomb.isSuper ? 0.5 : 0.34, maxLife: bomb.isSuper ? 0.5 : 0.34
        });
        const sparkCount = bomb.isSuper ? 26 : 12;
        for (let s = 0; s < sparkCount && this.particles.length < 40; s++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = (bomb.isSuper ? 120 : 70) + Math.random() * 210;
            const isSmoke = s % 4 === 0;
            this.particles.push({
                x: ex + (Math.random() - 0.5) * 14,
                y: ey + (Math.random() - 0.5) * 14,
                vx: Math.cos(ang) * spd * (isSmoke ? 0.45 : 1),
                vy: Math.sin(ang) * spd * (isSmoke ? 0.45 : 1) - (isSmoke ? 45 : 15),
                size: isSmoke ? (9 + Math.random() * 7) : (3.5 + Math.random() * 5),
                color: isSmoke ? 'rgba(30, 27, 24, 0.55)' : (s % 2 === 0 ? '#fef08a' : '#fb923c'),
                life: isSmoke ? 0.56 : (0.3 + Math.random() * 0.25),
                isSmoke
            });
        }

        this.addFlame(bomb.c, bomb.r, 'center');
        const dirs = [
            { dc: 1, dr: 0, mid: 'horiz', end: 'right' },
            { dc: -1, dr: 0, mid: 'horiz', end: 'left' },
            { dc: 0, dr: 1, mid: 'vert', end: 'down' },
            { dc: 0, dr: -1, mid: 'vert', end: 'up' }
        ];

        const maxSteps = bomb.isSuper ? Math.max(this.cols, this.rows) : bomb.range;
        for (const d of dirs) {
            for (let step = 1; step <= maxSteps; step++) {
                const nc = bomb.c + d.dc * step;
                const nr = bomb.r + d.dr * step;
                // Outer boundary walls always contain the arena
                if (nc <= 0 || nc >= this.cols - 1 || nr <= 0 || nr >= this.rows - 1) break;

                const cell = this.grid[nr][nc];
                // Normal bombs stop at steel pillars; SUPER MEGA-BOMB pierces EVERY wall & pillar across the entire row & column!
                if (cell === CELL_SOLID) {
                    if (!bomb.isSuper) break;
                    // Super bomb breaks interior pillars too OR blasts right through them!
                    this.grid[nr][nc] = CELL_EMPTY;
                    this.spawnBrickDebris(nc, nr);
                }

                // Chain-reaction on another bomb!
                const otherBomb = this.bombs.find(b => b.c === nc && b.r === nr);
                if (otherBomb) {
                    otherBomb.fuse = Math.min(otherBomb.fuse, 0.04);
                }

                // Destroy soft brick (normal bomb stops here; SUPER MEGA-BOMB keeps slicing through ALL bricks!)
                if (cell === CELL_BRICK) {
                    this.grid[nr][nc] = CELL_EMPTY;
                    this.spawnBrickDebris(nc, nr);
                    this.addFlame(nc, nr, bomb.isSuper ? d.mid : d.end);

                    // Reveal Exit Door or Hidden Power-Up
                    if (this.door.c === nc && this.door.r === nr) {
                        this.door.revealed = true;
                        this.door.penaltyCooldown = 1.5;
                    } else if (this.hiddenItems.has(`${nc},${nr}`)) {
                        const pId = this.hiddenItems.get(`${nc},${nr}`);
                        this.hiddenItems.delete(`${nc},${nr}`);
                        this.revealedItems.push({ c: nc, r: nr, id: pId, bob: 0, shieldTimer: 0.9 });
                    }
                    if (!bomb.isSuper) break;
                    continue;
                }

                // Burn uncollected revealed power-ups (after brief reveal grace)
                const itemIdx = this.revealedItems.findIndex(it => it.c === nc && it.r === nr && it.shieldTimer <= 0);
                if (itemIdx !== -1) {
                    this.revealedItems.splice(itemIdx, 1);
                }

                // Classic 90s Door Blast Penalty: blasting an open door spawns 3 angry enemies!
                if (this.door.revealed && this.door.c === nc && this.door.r === nr && this.door.penaltyCooldown <= 0) {
                    this.door.penaltyCooldown = 4.0;
                    window.bomberAudio.playDoorPenalty();
                    this.addPopup((nc + 0.5) * TILE, nr * TILE, 'DOOR PENALTY!', '#ff4d6d');
                    for (let k = 0; k < 3; k++) {
                        this.spawnEnemy(this.stageNum >= 4 ? 'minvo' : 'onil', nc, nr);
                    }
                }

                const isLast = (step === maxSteps) || (nc + d.dc <= 0 || nc + d.dc >= this.cols - 1 || nr + d.dr <= 0 || nr + d.dr >= this.rows - 1);
                this.addFlame(nc, nr, isLast ? d.end : d.mid);
            }
        }
        this.notifyHUD();
    }

    addFlame(c, r, type) {
        this.flames.push({ c, r, timer: 0.42, maxTimer: 0.42, type });
    }

    spawnBrickDebris(c, r) {
        const cx = (c + 0.5) * TILE;
        const cy = (r + 0.5) * TILE;
        for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * 110;
            this.particles.push({
                x: cx, y: cy,
                vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 30,
                size: 4 + Math.random() * 5,
                color: i % 2 === 0 ? this.world.brickMain : this.world.brickLight,
                life: 0.45 + Math.random() * 0.2
            });
        }
    }

    addPopup(x, y, text, color = '#fde047') {
        this.popups.push({ x, y, text, color, timer: 1.1 });
    }

    addScore(pts, x, y) {
        this.score += pts;
        if (this.score > this.highScore) {
            this.highScore = this.score;
            try { localStorage.setItem('bomber90s_hi', String(this.highScore)); } catch (e) {}
        }
        if (x !== undefined) this.addPopup(x, y, '+' + pts, '#fef08a');
        this.notifyHUD();
    }

    isTileBlockedForPlayer(c, r) {
        if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return true;
        if (this.grid[r][c] === CELL_SOLID) return true;
        if (this.grid[r][c] === CELL_BRICK && !this.upgrades.wallPass) return true;
        if (!this.upgrades.bombPass) {
            const b = this.bombs.find(b => b.c === c && b.r === r);
            if (b && !b.passThrough) return true;
        }
        return false;
    }

    isTileBlockedForEnemy(c, r, wallPass) {
        if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return true;
        if (this.grid[r][c] === CELL_SOLID) return true;
        if (this.grid[r][c] === CELL_BRICK && !wallPass) return true;
        if (this.bombs.some(b => b.c === c && b.r === r)) return true;
        return false;
    }

    // Check if tile (c, r) is currently inside a ticking bomb's blast cross
    isTileInBombDanger(c, r) {
        for (const b of this.bombs) {
            if (b.c === c && b.r === r) return true;
            if (b.c === c && Math.abs(b.r - r) <= b.range) {
                let clear = true;
                const step = Math.sign(r - b.r);
                for (let rr = b.r + step; rr !== r; rr += step) {
                    if (this.grid[rr][c] !== CELL_EMPTY) { clear = false; break; }
                }
                if (clear) return true;
            }
            if (b.r === r && Math.abs(b.c - c) <= b.range) {
                let clear = true;
                const step = Math.sign(c - b.c);
                for (let cc = b.c + step; cc !== c; cc += step) {
                    if (this.grid[r][cc] !== CELL_EMPTY) { clear = false; break; }
                }
                if (clear) return true;
            }
        }
        return false;
    }

    // True BFS Shortest-Path Maze Finder: returns first [dx, dy] along open route to player, or null if walled off
    findNextStepBFS(startC, startR, goalC, goalR, wallPass) {
        if (startC === goalC && startR === goalR) return null;
        const visited = new Uint8Array(this.cols * this.rows);
        const queue = [];
        const dirs = [[1,0],[-1,0],[0,1],[0,-1]];

        visited[startR * this.cols + startC] = 1;
        for (const [dx, dy] of dirs) {
            const nc = startC + dx;
            const nr = startR + dy;
            if (!this.isTileBlockedForEnemy(nc, nr, wallPass)) {
                if (nc === goalC && nr === goalR) return [dx, dy];
                visited[nr * this.cols + nc] = 1;
                queue.push({ c: nc, r: nr, firstDir: [dx, dy] });
            }
        }

        let head = 0;
        while (head < queue.length) {
            const cur = queue[head++];
            for (const [dx, dy] of dirs) {
                const nc = cur.c + dx;
                const nr = cur.r + dy;
                if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
                const idx = nr * this.cols + nc;
                if (visited[idx]) continue;
                if (this.isTileBlockedForEnemy(nc, nr, wallPass)) continue;
                if (nc === goalC && nr === goalR) return cur.firstDir;
                visited[idx] = 1;
                queue.push({ c: nc, r: nr, firstDir: cur.firstDir });
            }
        }
        return null; // No open route exists yet (walls still in between)
    }

    update(dt) {
        this.elapsed += dt;
        if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        if (this.stageBannerTimer > 0) this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);

        if (this.state !== 'PLAYING' || this.paused) return;

        // 1. Stage Countdown Timer (200s -> Sudden Death Pontan Swarm!)
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0 && !this.suddenDeathTriggered) {
            this.suddenDeathTriggered = true;
            window.bomberAudio.playDoorPenalty();
            this.stageBannerText = 'HURRY! PONTAN SWARM!';
            this.stageBannerTimer = 2.4;
            [[this.cols - 2, 1], [this.cols - 2, this.rows - 2], [1, this.rows - 2], [Math.floor(this.cols / 2), Math.floor(this.rows / 2)]].forEach(([c, r]) => this.spawnEnemy('pontan', c, r));
        }

        // 1b. Test Drop: Spawn glowing SUPER FREE BEE 5 seconds after stage start!
        if (!this.superBeeSpawned) {
            this.superBeeSpawnTimer -= dt;
            if (this.superBeeSpawnTimer <= 0) {
                this.superBeeSpawned = true;
                this.spawnSuperFreeBeeNearPlayer();
            }
        }

        // 2. Player Movement with Classic Corner-Assist
        this.updatePlayer(dt);

        // 3. Bombs Fuse & Pass-Through Release
        const pc = Math.floor(this.player.x / TILE);
        const pr = Math.floor(this.player.y / TILE);
        for (let i = this.bombs.length - 1; i >= 0; i--) {
            const b = this.bombs[i];
            if (b.passThrough && (b.c !== pc || b.r !== pr)) {
                b.passThrough = false;
            }
            b.fuse -= dt;
            if (b.fuse <= 0) {
                this.explodeBomb(b);
            }
        }

        // 4. Flames & Damage Checks
        for (let i = this.flames.length - 1; i >= 0; i--) {
            const f = this.flames[i];
            f.timer -= dt;
            if (f.timer <= 0) this.flames.splice(i, 1);
        }

        // 5. Stage Clear as soon as ALL enemies are defeated!
        if (this.door.penaltyCooldown > 0) this.door.penaltyCooldown -= dt;
        if (this.player.alive && this.enemies.length === 0) {
            this.stageBannerText = `STAGE ${this.stageNum} CLEAR!`;
            this.stageBannerTimer = 1.4;
            this.completeStage();
            return;
        }

        // 6. Power-Up Collection
        for (let i = this.revealedItems.length - 1; i >= 0; i--) {
            const it = this.revealedItems[i];
            it.bob += dt * 4;
            if (it.shieldTimer > 0) it.shieldTimer -= dt;
            if (it.c === pc && it.r === pr) {
                this.collectPowerUp(it);
                this.revealedItems.splice(i, 1);
            }
        }

        // 7. Enemies AI & Flame/Player Collisions
        this.updateEnemies(dt);

        // 8. Check Player Hit by Flame (immune during Flame Vest or Free Bee!)
        if (this.player.alive && this.player.invulnTimer <= 0 && this.player.flameVestTimer <= 0 && this.player.freeBeeTimer <= 0) {
            if (this.flames.some(f => f.c === pc && f.r === pr)) {
                this.killPlayer();
            }
        }

        // 9. Check Stage Clear (Player steps onto Unlocked Exit Door)
        if (this.player.alive && this.door.revealed && this.door.unlocked && pc === this.door.c && pr === this.door.r) {
            this.completeStage();
        }

        // 10. Shockwaves, Particles & Popups
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.life -= dt;
            const prog = 1 - Math.max(0, sw.life / sw.maxLife);
            sw.r = 10 + (sw.maxR - 10) * prog;
            if (sw.life <= 0) this.shockwaves.splice(i, 1);
        }
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.isSmoke) {
                p.vy -= 30 * dt;
                p.size += 10 * dt;
            } else {
                p.vy += 260 * dt;
            }
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.popups.length - 1; i >= 0; i--) {
            const pop = this.popups[i];
            pop.y -= 28 * dt;
            pop.timer -= dt;
            if (pop.timer <= 0) this.popups.splice(i, 1);
        }

        this.notifyHUD();
    }

    updatePlayer(dt) {
        const p = this.player;
        if (!p || !p.alive) return;
        if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
        if (p.flameVestTimer > 0) p.flameVestTimer = Math.max(0, p.flameVestTimer - dt);
        if (p.freeBeeTimer > 0) p.freeBeeTimer = Math.max(0, p.freeBeeTimer - dt);

        let mx = 0, my = 0;
        if (this.keys.left) { mx = -1; p.dir = 'left'; }
        else if (this.keys.right) { mx = 1; p.dir = 'right'; }
        if (this.keys.up) { my = -1; p.dir = 'up'; }
        else if (this.keys.down) { my = 1; p.dir = 'down'; }

        if (mx === 0 && my === 0) {
            p.moving = false;
            p.stepTimer = 0;
            return;
        }

        const prevX = p.x;
        const prevY = p.y;
        const speed = (2.85 + this.upgrades.speedLevel * 0.45) * TILE;
        const step = speed * dt;
        const radius = TILE * 0.34;
        p.anim += dt * 13;

        // Horizontal movement with vertical corner-assist
        if (mx !== 0) {
            const nx = p.x + mx * step;
            const checkCol = Math.floor((nx + mx * radius) / TILE);
            const curRow = Math.floor(p.y / TILE);
            const topRow = Math.floor((p.y - radius) / TILE);
            const botRow = Math.floor((p.y + radius) / TILE);

            if (!this.isTileBlockedForPlayer(checkCol, topRow) && !this.isTileBlockedForPlayer(checkCol, botRow)) {
                p.x = nx;
            } else if (!this.isTileBlockedForPlayer(checkCol, curRow)) {
                const centerY = (curRow + 0.5) * TILE;
                const diff = centerY - p.y;
                p.y += Math.sign(diff) * Math.min(Math.abs(diff), step * 0.9);
            }
        }

        // Vertical movement with horizontal corner-assist
        if (my !== 0) {
            const ny = p.y + my * step;
            const checkRow = Math.floor((ny + my * radius) / TILE);
            const curCol = Math.floor(p.x / TILE);
            const leftCol = Math.floor((p.x - radius) / TILE);
            const rightCol = Math.floor((p.x + radius) / TILE);

            if (!this.isTileBlockedForPlayer(leftCol, checkRow) && !this.isTileBlockedForPlayer(rightCol, checkRow)) {
                p.y = ny;
            } else if (!this.isTileBlockedForPlayer(curCol, checkRow)) {
                const centerX = (curCol + 0.5) * TILE;
                const diff = centerX - p.x;
                p.x += Math.sign(diff) * Math.min(Math.abs(diff), step * 0.9);
            }
        }

        // Authentic 90s rapid "drrr" footstep sound + subtle running dust puff when actually moving
        const movedDist = Math.hypot(p.x - prevX, p.y - prevY);
        p.moving = movedDist > 0.25;
        if (p.moving) {
            p.stepTimer -= dt;
            if (p.stepTimer <= 0) {
                p.stepTimer = Math.max(0.068, 0.095 - this.upgrades.speedLevel * 0.008);
                p.stepAlt = !p.stepAlt;
                window.bomberAudio.playStep(p.stepAlt);
                if (Math.random() < 0.45) {
                    this.particles.push({
                        x: p.x + (Math.random() - 0.5) * 8,
                        y: p.y + 15,
                        vx: (Math.random() - 0.5) * 18,
                        vy: -12 - Math.random() * 14,
                        size: 3.5,
                        color: 'rgba(255, 255, 255, 0.45)',
                        life: 0.22
                    });
                }
            }
        }
    }

    updateEnemies(dt) {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            e.anim += dt * 6;
            if (e.hurtTimer > 0) e.hurtTimer -= dt;

            const ec = Math.floor(e.x / TILE);
            const er = Math.floor(e.y / TILE);

            // Boss drops hazard bombs periodically
            if (e.def.dropBombs) {
                e.bombCooldown -= dt;
                if (e.bombCooldown <= 0) {
                    e.bombCooldown = this.stageNum >= 10 ? 3.2 : 4.2;
                    if (!this.bombs.some(b => b.c === ec && b.r === er)) {
                        this.bombs.push({
                            c: ec, r: er, fuse: 2.3, maxFuse: 2.3,
                            range: 2, owner: 'boss', passThrough: true
                        });
                        window.bomberAudio.playBombPlace();
                    }
                }
            }

            // Grid-aligned smart BFS pathfinding & anti-loop steering
            const spd = e.def.speed * TILE;
            const centerX = (ec + 0.5) * TILE;
            const centerY = (er + 0.5) * TILE;
            const nearCenter = Math.hypot(e.x - centerX, e.y - centerY) < Math.max(3.5, spd * dt * 1.25);
            const tileKey = `${ec},${er}`;
            const aheadBlocked = this.isTileBlockedForEnemy(ec + e.dx, er + e.dy, e.def.wallPass);

            if (nearCenter && (e.lastDecisionTile !== tileKey || aheadBlocked || (e.dx === 0 && e.dy === 0))) {
                e.lastDecisionTile = tileKey;
                const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
                const valid = dirs.filter(([dx, dy]) => !this.isTileBlockedForEnemy(ec + dx, er + dy, e.def.wallPass));

                if (valid.length === 0) {
                    e.x = centerX;
                    e.y = centerY;
                    e.dx = 0;
                    e.dy = 0;
                } else {
                    const fleeingBee = this.player && this.player.freeBeeTimer > 0;
                    let chosen = null;

                    if (fleeingBee) {
                        // FREE BEE ACTIVE: Run away from Bomberman!
                        const sorted = valid.slice().sort((a, b) => {
                            const da = Math.hypot((ec + a[0] + 0.5) * TILE - this.player.x, (er + a[1] + 0.5) * TILE - this.player.y);
                            const db = Math.hypot((ec + b[0] + 0.5) * TILE - this.player.x, (er + b[1] + 0.5) * TILE - this.player.y);
                            return db - da;
                        });
                        chosen = sorted[0];
                    } else if (this.player && this.player.alive) {
                        // True BFS route check: follow shortest open route to player (does NOT hide from bombs!)
                        const pc = Math.floor(this.player.x / TILE);
                        const pr = Math.floor(this.player.y / TILE);
                        const bfsStep = this.findNextStepBFS(ec, er, pc, pr, e.def.wallPass);
                        if (bfsStep) {
                            chosen = bfsStep;
                        }
                    }

                    // Fallback when walled off (no open route yet): patrol smoothly without useless back-and-forth loops
                    if (!chosen) {
                        const nonRev = valid.filter(([dx, dy]) => !(dx === -e.dx && dy === -e.dy));
                        const patrolPool = nonRev.length > 0 ? nonRev : valid;
                        const canContinue = patrolPool.find(([dx, dy]) => dx === e.dx && dy === e.dy);
                        if (canContinue && patrolPool.length === 1) {
                            chosen = canContinue;
                        } else {
                            chosen = patrolPool[Math.floor(Math.random() * patrolPool.length)];
                        }
                    }

                    if (chosen && (chosen[0] !== e.dx || chosen[1] !== e.dy)) {
                        e.x = centerX;
                        e.y = centerY;
                        e.dx = chosen[0];
                        e.dy = chosen[1];
                    }
                }
            }

            // Hard repel forcefield if an enemy drifts too close while Free Bee is active
            if (this.player && this.player.freeBeeTimer > 0) {
                const distToP = Math.hypot(e.x - this.player.x, e.y - this.player.y);
                if (distToP < TILE * 1.45 && distToP > 0.1) {
                    const ux = (e.x - this.player.x) / distToP;
                    const uy = (e.y - this.player.y) / distToP;
                    const pushX = e.x + ux * spd * dt * 1.4;
                    const pushY = e.y + uy * spd * dt * 1.4;
                    if (!this.isTileBlockedForEnemy(Math.floor(pushX / TILE), Math.floor(pushY / TILE), e.def.wallPass)) {
                        e.x = pushX;
                        e.y = pushY;
                    }
                }
            }

            e.x += e.dx * spd * dt;
            e.y += e.dy * spd * dt;

            // Clamp inside outer walls
            e.x = Math.max(1.5 * TILE, Math.min((this.cols - 1.5) * TILE, e.x));
            e.y = Math.max(1.5 * TILE, Math.min((this.rows - 1.5) * TILE, e.y));

            // Check flame hit on enemy
            const nec = Math.floor(e.x / TILE);
            const ner = Math.floor(e.y / TILE);
            if (e.hurtTimer <= 0 && this.flames.some(f => f.c === nec && f.r === ner)) {
                e.hp -= 1;
                e.hurtTimer = 0.75;
                if (e.hp <= 0) {
                    window.bomberAudio.playEnemyDie();
                    this.addScore(e.def.score, e.x, e.y - 10);
                    this.spawnBrickDebris(nec, ner);
                    this.enemies.splice(i, 1);
                    continue;
                } else {
                    window.bomberAudio.playBossHit();
                    this.addPopup(e.x, e.y - 18, `HP ${e.hp}/${e.maxHp}`, '#fb7185');
                }
            }

            // Check collision with player (FREE BEE makes you 100% untouchable!)
            if (this.player && this.player.alive && this.player.invulnTimer <= 0 && this.player.freeBeeTimer <= 0) {
                const hitDist = e.def.isBoss ? TILE * 0.76 : TILE * 0.58;
                if (Math.hypot(e.x - this.player.x, e.y - this.player.y) < hitDist) {
                    this.killPlayer();
                }
            }
        }
    }

    spawnSuperFreeBeeNearPlayer() {
        const pc = Math.floor(this.player.x / TILE);
        const pr = Math.floor(this.player.y / TILE);
        // Find nearest open tile (prefer 1-2 tiles away from player so player sees & collects it!)
        let best = { c: pc, r: pr, dist: 999 };
        for (let r = 1; r < this.rows - 1; r++) {
            for (let c = 1; c < this.cols - 1; c++) {
                if (this.grid[r][c] !== CELL_EMPTY) continue;
                const d = Math.abs(c - pc) + Math.abs(r - pr);
                if (d >= 1 && d <= 3 && d < best.dist) {
                    best = { c, r, dist: d };
                }
            }
        }
        this.revealedItems.push({ c: best.c, r: best.r, id: 'superbee', bob: 0, shieldTimer: 1.5 });
        this.shockwaves.push({
            x: (best.c + 0.5) * TILE, y: (best.r + 0.5) * TILE,
            r: 6, maxR: TILE * 1.9, life: 0.45, maxLife: 0.45
        });
        window.bomberAudio.playDoorUnlock();
        this.addPopup((best.c + 0.5) * TILE, best.r * TILE, '⚡🐝 SUPER FREE BEE!', '#fde047');
        if (this.cb.onSuperBeeAlert) this.cb.onSuperBeeAlert('spawned');
    }

    collectPowerUp(it) {
        const def = POWERUP_TYPES[it.id];
        if (!def) return;
        window.bomberAudio.playPowerUp();

        if (it.id === 'bomb') this.upgrades.maxBombs = Math.min(7, this.upgrades.maxBombs + 1);
        else if (it.id === 'fire') this.upgrades.fireRange = Math.min(6, this.upgrades.fireRange + 1);
        else if (it.id === 'speed') this.upgrades.speedLevel = Math.min(4, this.upgrades.speedLevel + 1);
        else if (it.id === 'detonator') this.upgrades.detonator = true;
        else if (it.id === 'bombpass') this.upgrades.bombPass = true;
        else if (it.id === 'wallpass') this.upgrades.wallPass = true;
        else if (it.id === 'vest') this.player.flameVestTimer = 18;
        else if (it.id === 'freebee') this.player.freeBeeTimer = 15;
        else if (it.id === 'superbee') {
            this.upgrades.superBombs = (this.upgrades.superBombs || 0) + 1;
            this.player.freeBeeTimer = Math.max(this.player.freeBeeTimer, 15);
            if (this.cb.onSuperBeeAlert) this.cb.onSuperBeeAlert('ready');
        }

        this.addScore(500, (it.c + 0.5) * TILE, it.r * TILE);
        this.addPopup((it.c + 0.5) * TILE, (it.r + 0.3) * TILE, def.label + '!', '#4ade80');
        if (this.cb.onToast) this.cb.onToast(`${def.label}: ${def.desc}`);
        this.notifyHUD();
    }

    killPlayer() {
        if (!this.player.alive) return;
        this.player.alive = false;
        this.state = 'DYING';
        window.bomberAudio.playPlayerDie();
        this.lives -= 1;
        this.notifyHUD();

        setTimeout(() => {
            if (this.lives <= 0) {
                this.state = 'GAME_OVER';
                window.bomberAudio.playGameOver();
                if (this.cb.onGameOver) this.cb.onGameOver(this.score, this.stageNum);
            } else {
                // Classic rule: lose special pass/detonator on death, keep bomb/fire!
                this.upgrades.detonator = false;
                this.upgrades.wallPass = false;
                this.loadStage(this.stageNum);
                this.state = 'PLAYING';
            }
        }, 1250);
    }

    completeStage() {
        this.state = 'STAGE_CLEAR';
        window.bomberAudio.playStageClear();
        const timeBonus = Math.floor(this.timeLeft) * 10;
        this.addScore(1000 + timeBonus, this.player.x, this.player.y - 16);

        if (this.stageNum >= BOMBER_STAGES.length) {
            if (this.cb.onUnlockStage) this.cb.onUnlockStage(BOMBER_STAGES.length);
            setTimeout(() => {
                this.state = 'VICTORY';
                if (this.cb.onVictory) this.cb.onVictory(this.score);
            }, 1300);
        } else {
            this.stageNum += 1;
            if (this.cb.onUnlockStage) this.cb.onUnlockStage(this.stageNum);
            if (this.cb.onSave) this.cb.onSave(this.exportSave());
            setTimeout(() => {
                this.loadStage(this.stageNum);
                this.state = 'PLAYING';
            }, 1450);
        }
    }

    notifyHUD(force = false) {
        if (!this.cb.onHUD) return;
        const tLeft = Math.ceil(this.timeLeft);
        const vTime = this.player ? Math.ceil(this.player.flameVestTimer) : 0;
        const bTime = this.player ? Math.ceil(this.player.freeBeeTimer) : 0;
        const u = this.upgrades;
        const sig = `${this.stageNum}|${this.score}|${this.lives}|${tLeft}|${this.enemies.length}|${u.maxBombs}|${u.fireRange}|${u.speedLevel}|${u.detonator}|${u.bombPass}|${u.wallPass}|${u.superBombs}|${vTime}|${bTime}`;
        if (!force && sig === this.lastHudSig) return;
        this.lastHudSig = sig;
        this.cb.onHUD({
            stage: this.stageNum,
            totalStages: BOMBER_STAGES.length,
            score: this.score,
            highScore: this.highScore,
            lives: this.lives,
            timeLeft: tLeft,
            enemiesLeft: this.enemies.length,
            upgrades: this.upgrades,
            vestTime: vTime,
            beeTime: bTime
        });
    }

    // =========================================================
    // 16-Bit Retro Arcade Canvas Renderer
    // =========================================================

    render() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const world = this.world || BOMBER_WORLDS.meadow;

        ctx.save();
        if (this.shakeTimer > 0) {
            ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
        }

        // 1. Floor Tiles & Grid Blocks (full arena, all 4 steel borders visible!)
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const x = c * TILE;
                const y = r * TILE;
                ctx.fillStyle = (r + c) % 2 === 0 ? world.floorA : world.floorB;
                ctx.fillRect(x, y, TILE, TILE);

                const cell = this.grid[r]?.[c];
                if (cell === CELL_SOLID) {
                    this.drawSolidPillar(ctx, x, y, world);
                } else if (cell === CELL_BRICK) {
                    this.drawSoftBrick(ctx, x, y, world);
                }
            }
        }

        // 2. Revealed Exit Door
        if (this.door && this.door.revealed) {
            this.drawExitDoor(ctx, this.door.c * TILE, this.door.r * TILE, this.door.unlocked);
        }

        // 3. Revealed Power-Ups
        for (const it of this.revealedItems) {
            this.drawPowerUp(ctx, it);
        }

        // 4. Placed Bombs (with pulsing sphere & animated spark)
        for (const b of this.bombs) {
            this.drawBomb(ctx, b);
        }

        // 5. Cross Explosions (multi-layered fiery blasts + shockwave rings)
        for (const f of this.flames) {
            this.drawFlame(ctx, f);
        }
        for (const sw of this.shockwaves) {
            const alpha = Math.max(0, sw.life / sw.maxLife);
            ctx.save();
            ctx.strokeStyle = `rgba(254, 240, 138, ${alpha * 0.85})`;
            ctx.lineWidth = 4 * alpha + 1;
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 6. Enemies & Multi-Hit Bosses
        for (const e of this.enemies) {
            this.drawEnemy(ctx, e);
        }

        // 7. Classic Bomberman Hero
        if (this.player && this.player.alive) {
            this.drawPlayer(ctx, this.player);
        }

        // 8. Debris, Smoke & Fire Spark Particles + Floating Score Popups
        for (const p of this.particles) {
            ctx.fillStyle = p.color;
            if (p.isSmoke) {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            }
        }

        ctx.font = '900 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        for (const pop of this.popups) {
            ctx.globalAlpha = Math.min(1, pop.timer * 1.4);
            ctx.fillStyle = '#000';
            ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;

        ctx.restore();

        // 9. Stage Intro / Clear Banner Overlay (centered in screen viewport space)
        if (this.stageBannerTimer > 0 && (this.state === 'PLAYING' || this.state === 'STAGE_CLEAR')) {
            ctx.save();
            ctx.fillStyle = 'rgba(8, 14, 32, 0.84)';
            ctx.fillRect(0, h * 0.41, w, 66);
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, h * 0.41); ctx.lineTo(w, h * 0.41);
            ctx.moveTo(0, h * 0.41 + 66); ctx.lineTo(w, h * 0.41 + 66);
            ctx.stroke();

            ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fde047';
            ctx.fillText(this.stageBannerText, w / 2, h * 0.41 + 41);
            ctx.restore();
        }
    }

    drawSolidPillar(ctx, x, y, world) {
        // 16-bit Super Bomberman beveled riveted steel block
        ctx.fillStyle = world.pillarDark;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = world.pillarTop;
        ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = world.pillarBody;
        ctx.fillRect(x + 5, y + 5, TILE - 10, TILE - 10);
        // Subtle diagonal sheen
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x + 5, y + 5, TILE - 10, 6);
        // 4 corner metallic rivets
        const rivets = [[9, 9], [TILE - 12, 9], [9, TILE - 12], [TILE - 12, TILE - 12]];
        for (const [rx, ry] of rivets) {
            ctx.fillStyle = world.pillarDark;
            ctx.fillRect(x + rx, y + ry, 4, 4);
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.fillRect(x + rx, y + ry, 2, 2);
        }
    }

    drawSoftBrick(ctx, x, y, world) {
        ctx.fillStyle = world.brickMortar;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = world.brickMain;
        ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        // Top highlight bevel
        ctx.fillStyle = world.brickLight;
        ctx.fillRect(x + 2, y + 2, TILE - 4, 5);
        // Classic brick mortar lines
        ctx.fillStyle = world.brickMortar;
        ctx.fillRect(x + 2, y + 16, TILE - 4, 3);
        ctx.fillRect(x + 2, y + 32, TILE - 4, 3);
        ctx.fillRect(x + 22, y + 2, 3, 14);
        ctx.fillRect(x + 11, y + 19, 3, 13);
        ctx.fillRect(x + 34, y + 19, 3, 13);
        ctx.fillRect(x + 22, y + 35, 3, 11);
    }

    drawExitDoor(ctx, x, y, unlocked) {
        const pulse = 0.65 + Math.sin(this.elapsed * 7) * 0.35;
        ctx.fillStyle = unlocked ? '#15803d' : '#475569';
        ctx.fillRect(x + 5, y + 4, TILE - 10, TILE - 8);
        ctx.strokeStyle = unlocked ? `rgba(134, 239, 172, ${pulse})` : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 5, y + 4, TILE - 10, TILE - 8);

        ctx.fillStyle = unlocked ? '#4ade80' : '#1e293b';
        ctx.fillRect(x + 11, y + 10, TILE - 22, TILE - 16);
        ctx.font = '900 10px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(unlocked ? 'EXIT' : 'LOCK', x + TILE / 2, y + TILE / 2 + 4);
    }

    drawPowerUp(ctx, it) {
        const def = POWERUP_TYPES[it.id];
        if (!def) return;
        const x = it.c * TILE + 6;
        const y = it.r * TILE + 6 + Math.sin(it.bob) * 2.5;
        const s = TILE - 12;

        ctx.fillStyle = '#facc15';
        ctx.fillRect(x - 2, y - 2, s + 4, s + 4);
        ctx.fillStyle = def.bg;
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, y, s, s * 0.38);

        ctx.font = '900 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = def.fg;
        ctx.textAlign = 'center';
        ctx.fillText(def.short, x + s / 2, y + s / 2 + 4.5);
    }

    drawBomb(ctx, b) {
        const cx = (b.c + 0.5) * TILE;
        const cy = (b.r + 0.54) * TILE;
        const pulse = 1 + Math.sin(this.elapsed * 14) * 0.08;
        const r = TILE * 0.34 * pulse;

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.85, r * 0.85, r * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fuse + spark
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.quadraticCurveTo(cx + 6, cy - r - 8, cx + 10, cy - r - 6);
        ctx.stroke();

        const sparkR = 4 + Math.sin(this.elapsed * 28) * 2;
        ctx.fillStyle = b.owner === 'boss' ? '#38bdf8' : '#fef08a';
        ctx.beginPath();
        ctx.arc(cx + 10, cy - r - 6, sparkR, 0, Math.PI * 2);
        ctx.fill();

        // Bomb body (gleaming golden plasma sphere when it's a SUPER MEGA-BOMB!)
        const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 2, cx, cy, r);
        if (b.isSuper) {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.38, '#fde047');
            grad.addColorStop(0.75, '#f59e0b');
            grad.addColorStop(1, '#9a3412');
        } else {
            grad.addColorStop(0, b.owner === 'boss' ? '#7f1d1d' : '#4b5563');
            grad.addColorStop(0.55, b.owner === 'boss' ? '#450a0a' : '#111827');
            grad.addColorStop(1, '#030712');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.isSuper ? '#fef08a' : '#000';
        ctx.lineWidth = b.isSuper ? 2.6 : 2;
        ctx.stroke();

        if (b.isSuper) {
            ctx.font = '900 13px sans-serif';
            ctx.fillStyle = '#111827';
            ctx.textAlign = 'center';
            ctx.fillText('⚡', cx, cy + 5);
        }

        // Gloss dot
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(cx - r * 0.32, cy - r * 0.32, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
    }

    drawFlame(ctx, f) {
        const cx = (f.c + 0.5) * TILE;
        const cy = (f.r + 0.5) * TILE;
        const ratio = Math.max(0, f.timer / f.maxTimer);
        const flicker = 0.92 + Math.sin(this.elapsed * 42 + f.c * 3 + f.r * 5) * 0.1;
        const scale = Math.sin(Math.min(1, ratio * 1.35) * (Math.PI / 2)) * flicker;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = Math.min(1, ratio * 1.65);

        if (f.type === 'center') {
            // Blazing 8-point starburst fireball at explosion epicenter
            const outerR = TILE * 0.62 * scale;
            const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, outerR);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.32, '#fef08a');
            grad.addColorStop(0.68, '#f97316');
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, outerR, 0, Math.PI * 2);
            ctx.fill();

            // Jagged fiery star core
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 2 + this.elapsed * 6;
                const rad = (i % 2 === 0 ? TILE * 0.48 : TILE * 0.24) * scale;
                if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
                else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
            }
            ctx.closePath();
            ctx.fillStyle = '#fde047';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(0, 0, TILE * 0.22 * scale, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
        } else {
            // Rotate so beam always draws horizontally (or pointing right for tips)
            let rot = 0;
            const isTip = (f.type === 'right' || f.type === 'left' || f.type === 'up' || f.type === 'down');
            if (f.type === 'vert' || f.type === 'down') rot = Math.PI / 2;
            else if (f.type === 'left') rot = Math.PI;
            else if (f.type === 'up') rot = -Math.PI / 2;
            ctx.rotate(rot);

            const half = TILE * 0.52;
            const drawLayer = (thickness, color) => {
                const th = thickness * scale;
                ctx.fillStyle = color;
                ctx.beginPath();
                if (isTip) {
                    ctx.moveTo(-half, -th);
                    ctx.quadraticCurveTo(half * 0.35, -th * 0.92, half * 0.92, 0);
                    ctx.quadraticCurveTo(half * 0.35, th * 0.92, -half, th);
                    ctx.closePath();
                } else {
                    ctx.roundRect(-half, -th, half * 2, th * 2, th * 0.45);
                }
                ctx.fill();
            };

            // Outer fiery red-orange aura -> golden plasma -> white-hot inner flame core (zero shadowBlur for silky 60fps!)
            drawLayer(TILE * 0.42, 'rgba(239, 68, 68, 0.92)');
            drawLayer(TILE * 0.31, '#f97316');
            drawLayer(TILE * 0.21, '#fde047');
            drawLayer(TILE * 0.10, '#ffffff');
        }
        ctx.restore();
    }

    drawPlayer(ctx, p) {
        if (p.invulnTimer > 0 && Math.floor(this.elapsed * 16) % 2 === 0) return;

        const cx = p.x;
        const cy = p.y;
        const stride = p.moving ? Math.sin(p.anim) : 0;
        const bob = p.moving ? Math.abs(Math.cos(p.anim)) * -2.6 : Math.sin(this.elapsed * 3.2) * 0.9;

        // Show golden glowing circle + orbiting bee ONLY while Super Bomb Free Bee is available!
        if (this.upgrades.superBombs > 0) {
            const pulseR = TILE * 0.56 + Math.sin(this.elapsed * 14) * 2.5;
            const shieldGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, pulseR);
            shieldGrad.addColorStop(0, 'rgba(254, 240, 138, 0.08)');
            shieldGrad.addColorStop(0.75, 'rgba(250, 204, 21, 0.28)');
            shieldGrad.addColorStop(1, 'rgba(250, 204, 21, 0.72)');
            ctx.fillStyle = shieldGrad;
            ctx.beginPath();
            ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            // Orbiting mini golden bee
            const ang = this.elapsed * 6.5;
            const bx = cx + Math.cos(ang) * (pulseR + 2);
            const by = cy + Math.sin(ang) * (pulseR + 2);
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(bx, by, 5.5, 4, 0, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(bx - 1.5, by - 3.5, 2, 7);
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.beginPath();
            ctx.ellipse(bx - 1, by - 4.5, 3, 2, -0.4, 0, Math.PI * 2);
            ctx.fill();
        }

        // Crisp Ground Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 17.5, 14, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Animated Stepping Pink Boots
        const leftFootY = cy + 13.5 + stride * 2.8;
        const rightFootY = cy + 13.5 - stride * 2.8;
        ctx.fillStyle = '#e11d74';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx - 6, leftFootY, 5.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx + 6, rightFootY, 5.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        // Animated Swinging Arms + Pink Gloves
        const armSwing = stride * 3.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(cx - 14.5, cy + 1 + bob - armSwing * 0.4, 5, 9, 2.5);
        ctx.roundRect(cx + 9.5, cy + 1 + bob + armSwing * 0.4, 5, 9, 2.5);
        ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.arc(cx - 12.5, cy + 9.5 + bob - armSwing * 0.4, 3.6, 0, Math.PI * 2);
        ctx.arc(cx + 12.5, cy + 9.5 + bob + armSwing * 0.4, 3.6, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        // Royal Blue Hero Tunic with 3D Shading
        const suitGrad = ctx.createLinearGradient(cx - 10, cy, cx + 10, cy + 14);
        suitGrad.addColorStop(0, '#3b82f6');
        suitGrad.addColorStop(0.6, '#1d4ed8');
        suitGrad.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = suitGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 10, cy + 1 + bob, 20, 13.5, 6);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dark Belt + Shining Gold Buckle
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 9.5, cy + 8.5 + bob, 19, 3.2);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 3.5, cy + 8 + bob, 7, 4.2);

        // Bouncing Pink Antenna Bobble on Top of Helmet
        const antSway = stride * 2.2;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 17 + bob);
        ctx.lineTo(cx + antSway, cy - 22 + bob);
        ctx.stroke();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(cx + antSway, cy - 23 + bob, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(cx + antSway - 1.3, cy - 24.3 + bob, 1.4, 0, Math.PI * 2);
        ctx.fill();

        // Glossy 3D White Bomberman Helmet
        const helmGrad = ctx.createRadialGradient(cx - 5, cy - 12 + bob, 2, cx, cy - 6 + bob, 15);
        helmGrad.addColorStop(0, '#ffffff');
        helmGrad.addColorStop(0.72, '#f1f5f9');
        helmGrad.addColorStop(1, '#cbd5e1');
        ctx.fillStyle = helmGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 6.5 + bob, 14.5, 12.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Expressive Face Visor (hidden cleanly when facing UP)
        if (p.dir !== 'up') {
            const lookX = p.dir === 'left' ? -2.8 : (p.dir === 'right' ? 2.8 : 0);
            // Crimson-pink inner visor rim (iconic Super Bomberman look!)
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.roundRect(cx - 10.5 + lookX * 0.4, cy - 11.8 + bob, 21, 10.8, 5);
            ctx.fill();

            // Warm golden-peach face plate
            const faceGrad = ctx.createLinearGradient(cx, cy - 11 + bob, cx, cy - 1 + bob);
            faceGrad.addColorStop(0, '#fde68a');
            faceGrad.addColorStop(1, '#f59e0b');
            ctx.fillStyle = faceGrad;
            ctx.beginPath();
            ctx.roundRect(cx - 9 + lookX * 0.4, cy - 10.4 + bob, 18, 8.2, 4);
            ctx.fill();

            // Blinking Expressive Vertical Hero Eyes with White Sparkle
            const isBlinking = (this.elapsed % 3.6) > 3.46;
            ctx.fillStyle = '#0f172a';
            if (isBlinking) {
                ctx.fillRect(cx - 5.5 + lookX, cy - 6.5 + bob, 3.6, 1.8);
                ctx.fillRect(cx + 2 + lookX, cy - 6.5 + bob, 3.6, 1.8);
            } else {
                ctx.beginPath();
                ctx.roundRect(cx - 5.6 + lookX, cy - 9.4 + bob, 3.4, 6.4, 1.5);
                ctx.roundRect(cx + 2.2 + lookX, cy - 9.4 + bob, 3.4, 6.4, 1.5);
                ctx.fill();
                // Crisp white eye catchlights
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(cx - 5 + lookX, cy - 8.7 + bob, 1.4, 1.9);
                ctx.fillRect(cx + 2.8 + lookX, cy - 8.7 + bob, 1.4, 1.9);
            }
        }
    }

    drawEnemy(ctx, e) {
        if (e.hurtTimer > 0 && Math.floor(this.elapsed * 20) % 2 === 0) return;

        const cx = e.x;
        const cy = e.y + Math.sin(e.anim) * 2.5;
        const r = e.def.isBoss ? TILE * 0.56 : TILE * 0.36;

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(cx, e.y + r * 0.85, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Body
        ctx.fillStyle = e.def.color;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Inner highlight
        ctx.fillStyle = e.def.accent;
        ctx.beginPath();
        ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Angry retro eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - r * 0.3, cy - r * 0.05, r * 0.24, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.3, cy - r * 0.05, r * 0.24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx - r * 0.28, cy - r * 0.03, r * 0.11, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.28, cy - r * 0.03, r * 0.11, 0, Math.PI * 2);
        ctx.fill();

        // Boss Crown + HP Bar
        if (e.def.isBoss) {
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.moveTo(cx - 12, cy - r + 2);
            ctx.lineTo(cx - 15, cy - r - 10);
            ctx.lineTo(cx - 5, cy - r - 4);
            ctx.lineTo(cx, cy - r - 13);
            ctx.lineTo(cx + 5, cy - r - 4);
            ctx.lineTo(cx + 15, cy - r - 10);
            ctx.lineTo(cx + 12, cy - r + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // HP bar
            const bw = 46;
            ctx.fillStyle = '#111827';
            ctx.fillRect(cx - bw / 2, cy + r + 4, bw, 7);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(cx - bw / 2 + 1, cy + r + 5, (bw - 2) * (e.hp / e.maxHp), 5);
        }
    }

    loop(ts) {
        if (!this.lastTime) this.lastTime = ts;
        const dt = Math.min(0.05, (ts - this.lastTime) / 1000);
        this.lastTime = ts;

        if (this.running) {
            this.update(dt);
        }
        this.render();
        requestAnimationFrame(this.loop);
    }
}

window.BombermanEngine = BombermanEngine;
