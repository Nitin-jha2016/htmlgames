/**
 * Bomberman '90s - Input Controller (Keyboard + Mobile Touch), HUD, Splash & Auto-Save Resume
 */

const BOMBER_SAVE_KEY = 'bomber90s_campaign_v1';
const BOMBER_UNLOCK_KEY = 'bomber90s_unlocked_v1';

class BombermanApp {
    constructor() {
        this.selectedStage = 1;
        this.maxUnlockedStage = this.loadUnlockedStage();
        this.toastTimer = null;

        this.cacheDOM();
        this.engine = new BombermanEngine(this.canvas, {
            onHUD: (data) => this.updateHUD(data),
            onToast: (msg) => this.showToast(msg),
            onSuperBeeAlert: (phase) => this.showSuperBeePopup(phase),
            onSave: (snap) => this.saveCampaign(snap),
            onUnlockStage: (stageNum) => this.unlockUpTo(stageNum),
            onGameOver: (score, stage) => this.showEndScreen(false, score, stage),
            onVictory: (score) => this.showEndScreen(true, score, BOMBER_STAGES.length)
        });

        this.renderStageGrid();
        this.bindUI();
        this.bindKeyboard();
        this.bindTouch();
        this.refreshResumeBanner();
        this.runSplash();
    }

    cacheDOM() {
        this.splashEl = document.getElementById('splash-screen');
        this.canvas = document.getElementById('bomber-canvas');
        this.menuModal = document.getElementById('screen-menu');
        this.endModal = document.getElementById('screen-end');
        this.toastEl = document.getElementById('game-toast');

        this.hudStage = document.getElementById('hud-stage');
        this.hudTime = document.getElementById('hud-time');
        this.hudScore = document.getElementById('hud-score');
        this.hudEnemies = document.getElementById('hud-enemies');
        this.hudLives = document.getElementById('hud-lives');

        this.puBombs = document.getElementById('pu-bombs');
        this.puFire = document.getElementById('pu-fire');
        this.puSpeed = document.getElementById('pu-speed');
        this.puDet = document.getElementById('pu-det');
        this.puBp = document.getElementById('pu-bp');
        this.puWp = document.getElementById('pu-wp');
        this.puVest = document.getElementById('pu-vest');
        this.puBee = document.getElementById('pu-bee');
        this.puSuper = document.getElementById('pu-super');
        this.btnBomb = document.getElementById('btn-bomb');
        this.superBeePopup = document.getElementById('super-bee-popup');
        this.sbTitle = document.getElementById('sb-title');
        this.sbDesc = document.getElementById('sb-desc');
        this.sbTimerFill = document.getElementById('sb-timer-fill');

        this.btnDet = document.getElementById('btn-detonate');
        this.btnPause = document.getElementById('btn-pause');
        this.btnSound = document.getElementById('btn-sound');

        this.resumeBox = document.getElementById('resume-box');
        this.resumeMeta = document.getElementById('resume-meta');
        this.stageGridEl = document.getElementById('stage-grid');
        this.btnStart = document.getElementById('btn-start');
        this.menuHiScore = document.getElementById('menu-hi-score');
        this.endTitle = document.getElementById('end-title');
        this.endSub = document.getElementById('end-sub');
    }

    loadUnlockedStage() {
        try {
            const v = parseInt(localStorage.getItem(BOMBER_UNLOCK_KEY) || '1', 10);
            return Math.max(1, Math.min(BOMBER_STAGES.length, isNaN(v) ? 1 : v));
        } catch (e) {
            return 1;
        }
    }

    unlockUpTo(stageNum) {
        if (stageNum > this.maxUnlockedStage) {
            this.maxUnlockedStage = Math.min(BOMBER_STAGES.length, stageNum);
            try { localStorage.setItem(BOMBER_UNLOCK_KEY, String(this.maxUnlockedStage)); } catch (e) {}
            this.renderStageGrid();
        }
    }

    renderStageGrid() {
        if (!this.stageGridEl) return;
        this.stageGridEl.innerHTML = '';
        if (this.selectedStage > this.maxUnlockedStage) {
            this.selectedStage = this.maxUnlockedStage;
        }

        BOMBER_STAGES.forEach((st) => {
            const unlocked = st.stage <= this.maxUnlockedStage;
            const cleared = st.stage < this.maxUnlockedStage;
            const btn = document.createElement('button');
            btn.className = 'stage-pick' +
                (st.stage === this.selectedStage ? ' selected' : '') +
                (cleared ? ' cleared' : '') +
                (!unlocked ? ' locked' : '');
            btn.dataset.stage = st.stage;
            btn.disabled = !unlocked;

            const sub = !unlocked
                ? '🔒 Locked'
                : (st.isBossStage ? '👑 BOSS' : st.world.toUpperCase());

            btn.innerHTML = `<span>${unlocked ? 'S' + st.stage : '🔒 ' + st.stage}</span><small>${sub}</small>`;
            if (unlocked) {
                btn.addEventListener('click', () => {
                    this.selectedStage = st.stage;
                    this.renderStageGrid();
                });
            }
            this.stageGridEl.appendChild(btn);
        });

        if (this.btnStart) {
            this.btnStart.textContent = `▶ PLAY STAGE ${this.selectedStage}`;
        }
    }

    runSplash() {
        setTimeout(() => {
            if (this.splashEl) {
                this.splashEl.classList.add('fade-out');
                setTimeout(() => { this.splashEl.style.display = 'none'; }, 500);
            }
        }, 3000);
    }

    bindUI() {
        this.btnStart.addEventListener('click', () => {
            window.bomberAudio.init();
            this.menuModal.style.display = 'none';
            this.engine.startNewCampaign(this.selectedStage);
        });

        document.getElementById('btn-restart-fresh').addEventListener('click', () => {
            window.bomberAudio.init();
            this.clearCampaign();
            this.selectedStage = 1;
            this.renderStageGrid();
            this.menuModal.style.display = 'none';
            this.engine.startNewCampaign(1);
        });

        document.getElementById('btn-resume').addEventListener('click', () => {
            const saved = this.loadCampaign();
            if (!saved) return;
            window.bomberAudio.init();
            this.menuModal.style.display = 'none';
            this.engine.resumeCampaign(saved);
        });

        document.getElementById('btn-clear-save').addEventListener('click', () => {
            this.clearCampaign();
            this.refreshResumeBanner();
        });

        this.btnPause.addEventListener('click', () => this.togglePause());

        this.btnSound.addEventListener('click', () => {
            const muted = window.bomberAudio.toggleMute();
            this.btnSound.textContent = muted ? '🔇' : '🔊';
        });

        document.getElementById('btn-menu').addEventListener('click', () => {
            this.engine.paused = true;
            this.renderStageGrid();
            this.refreshResumeBanner();
            this.menuModal.style.display = 'flex';
        });

        document.getElementById('btn-end-retry').addEventListener('click', () => {
            this.endModal.style.display = 'none';
            this.engine.startNewCampaign(1);
        });

        document.getElementById('btn-end-menu').addEventListener('click', () => {
            this.endModal.style.display = 'none';
            this.renderStageGrid();
            this.refreshResumeBanner();
            this.menuModal.style.display = 'flex';
        });
    }

    togglePause() {
        if (this.engine.state !== 'PLAYING') return;
        this.engine.paused = !this.engine.paused;
        this.btnPause.textContent = this.engine.paused ? '▶' : '⏸';
        this.showToast(this.engine.paused ? 'GAME PAUSED' : 'RESUMED');
    }

    bindKeyboard() {
        const mapDir = (key) => {
            if (key === 'ArrowUp' || key === 'w' || key === 'W') return 'up';
            if (key === 'ArrowDown' || key === 's' || key === 'S') return 'down';
            if (key === 'ArrowLeft' || key === 'a' || key === 'A') return 'left';
            if (key === 'ArrowRight' || key === 'd' || key === 'D') return 'right';
            return null;
        };

        window.addEventListener('keydown', (e) => {
            const dir = mapDir(e.key);
            if (dir) {
                e.preventDefault();
                this.engine.keys[dir] = true;
            } else if (e.code === 'Space' || e.key === 'z' || e.key === 'Z') {
                if (this.menuModal.style.display === 'none' && this.endModal.style.display === 'none') {
                    e.preventDefault();
                    this.engine.placeBomb();
                }
            } else if (e.key === 'x' || e.key === 'X' || e.key === 'e' || e.key === 'E') {
                e.preventDefault();
                this.engine.detonateOldestBomb();
            } else if (e.key === 'p' || e.key === 'P') {
                this.togglePause();
            }
        });

        window.addEventListener('keyup', (e) => {
            const dir = mapDir(e.key);
            if (dir) this.engine.keys[dir] = false;
        });
    }

    bindTouch() {
        document.querySelectorAll('.dpad-btn').forEach(btn => {
            const dir = btn.dataset.dir;
            const press = (e) => {
                e.preventDefault();
                this.engine.keys[dir] = true;
                btn.classList.add('active');
            };
            const release = (e) => {
                e.preventDefault();
                this.engine.keys[dir] = false;
                btn.classList.remove('active');
            };
            btn.addEventListener('pointerdown', press);
            btn.addEventListener('pointerup', release);
            btn.addEventListener('pointerleave', release);
            btn.addEventListener('pointercancel', release);
        });

        document.getElementById('btn-bomb').addEventListener('pointerdown', (e) => {
            e.preventDefault();
            window.bomberAudio.init();
            this.engine.placeBomb();
        });

        this.btnDet.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            this.engine.detonateOldestBomb();
        });
    }

    updateHUD(d) {
        this.hudStage.textContent = `${d.stage}/${d.totalStages}`;
        this.hudTime.textContent = d.timeLeft;
        this.hudScore.textContent = d.score;
        this.hudEnemies.textContent = d.enemiesLeft;
        this.hudLives.textContent = '♥'.repeat(Math.max(0, d.lives));
        this.menuHiScore.textContent = d.highScore;

        this.puBombs.textContent = `💣 ${d.upgrades.maxBombs}`;
        this.puFire.textContent = `🔥 ${d.upgrades.fireRange}`;
        this.puSpeed.textContent = `⚡ ${d.upgrades.speedLevel + 1}`;
        this.puDet.classList.toggle('dim', !d.upgrades.detonator);
        this.puBp.classList.toggle('dim', !d.upgrades.bombPass);
        this.puWp.classList.toggle('dim', !d.upgrades.wallPass);
        this.puVest.classList.toggle('dim', d.vestTime <= 0);
        this.puVest.textContent = d.vestTime > 0 ? `VEST ${d.vestTime}s` : 'VEST';
        if (this.puBee) {
            this.puBee.classList.toggle('dim', d.beeTime <= 0);
            this.puBee.textContent = d.beeTime > 0 ? `🐝 BEE ${d.beeTime}s` : '🐝 BEE';
        }
        const sbCount = d.upgrades.superBombs || 0;
        if (this.puSuper) {
            this.puSuper.classList.toggle('dim', sbCount <= 0);
            this.puSuper.textContent = `⚡ MEGA ${sbCount}`;
        }
        if (this.btnBomb) {
            this.btnBomb.classList.toggle('super-ready', sbCount > 0);
            this.btnBomb.textContent = sbCount > 0 ? '⚡ MEGA BOMB' : '💣 BOMB';
        }
        this.btnDet.disabled = !d.upgrades.detonator;
    }

    showSuperBeePopup(phase) {
        if (!this.superBeePopup) return;
        if (phase === 'ready') {
            this.sbTitle.textContent = '⚡👑 SUPER MEGA-BOMB LOADED!';
            this.sbDesc.innerHTML = 'Place your next bomb in a smart spot — it blasts the <strong>ENTIRE ROW &amp; COLUMN</strong> and breaks <strong>ALL walls</strong>!';
        } else {
            this.sbTitle.textContent = '⚡🐝 SUPER FREE BEE DROPPED!';
            this.sbDesc.innerHTML = 'Collect the glowing <strong>⚡🐝</strong>! Next bomb blasts the <strong>ENTIRE ROW &amp; COLUMN</strong> &amp; enemies flee!';
        }

        // Restart 5-second countdown bar animation cleanly
        this.sbTimerFill.classList.remove('running');
        void this.sbTimerFill.offsetWidth;
        this.sbTimerFill.classList.add('running');
        this.superBeePopup.classList.add('visible');

        if (this.sbPopupTimer) clearTimeout(this.sbPopupTimer);
        this.sbPopupTimer = setTimeout(() => {
            this.superBeePopup.classList.remove('visible');
        }, 5000);
    }

    showToast(msg) {
        this.toastEl.textContent = msg;
        this.toastEl.classList.add('visible');
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            this.toastEl.classList.remove('visible');
        }, 2300);
    }

    showEndScreen(victory, score, stage) {
        this.clearCampaign();
        this.endTitle.textContent = victory ? '🏆 WORLD CHAMPION!' : '💥 GAME OVER';
        this.endSub.textContent = victory
            ? `You cleared all 10 Stages! Final Score: ${score}`
            : `Reached Stage ${stage}/10 • Final Score: ${score}`;
        this.endModal.style.display = 'flex';
    }

    saveCampaign(snap) {
        try { localStorage.setItem(BOMBER_SAVE_KEY, JSON.stringify(snap)); } catch (e) {}
    }

    loadCampaign() {
        try {
            const raw = localStorage.getItem(BOMBER_SAVE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    clearCampaign() {
        try { localStorage.removeItem(BOMBER_SAVE_KEY); } catch (e) {}
    }

    refreshResumeBanner() {
        this.menuHiScore.textContent = this.engine.highScore;
        const saved = this.loadCampaign();
        if (!saved) {
            this.resumeBox.style.display = 'none';
            return;
        }
        this.resumeMeta.textContent = `Stage ${saved.stageNum}/10 • Score ${saved.score} • ${saved.lives} Lives`;
        this.resumeBox.style.display = 'flex';
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.bombermanApp = new BombermanApp();
});
