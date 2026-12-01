/**
 * CyberBreak 3D - Main Application Controller
 * UI bindings, event handling, input mapping, modal dialogs, and game loop
 */

function initCyberBreak() {
    console.log('[CyberBreak] Initializing game application...');
    
    const container = document.getElementById('canvas-container');
    const audio = window.soundEngine;
    const leaderboard = window.leaderboardManager;

    // Global mobile/iOS audio unlock on the very first touch or tap anywhere
    const handleGlobalUnlock = () => {
        if (audio && audio.unlock) audio.unlock();
    };
    ['touchstart', 'touchend', 'pointerdown', 'click'].forEach((evt) => {
        document.addEventListener(evt, handleGlobalUnlock, { passive: true, capture: true });
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && audio) {
            audio.ensureContext();
        }
    });

    let game = null;
    try {
        if (typeof THREE === 'undefined') {
            console.warn('[CyberBreak] THREE is not yet ready, retrying in 50ms...');
            setTimeout(initCyberBreak, 50);
            return;
        }
        const EngineClass = window.GameEngine || (typeof GameEngine !== 'undefined' ? GameEngine : null);
        if (!EngineClass) {
            console.warn('[CyberBreak] GameEngine is not yet defined, retrying in 50ms...');
            setTimeout(initCyberBreak, 50);
            return;
        }
        game = new EngineClass(container);
        window.cyberGame = game;
        console.log('[CyberBreak] 3D GameEngine initialized successfully.');
    } catch (e) {
        console.error('[CyberBreak] Error initializing GameEngine:', e);
        return;
    }

    // UI Elements
    const hud = document.getElementById('hud');
    const scoreVal = document.getElementById('hud-score');
    const levelVal = document.getElementById('hud-level');
    const speedVal = document.getElementById('hud-speed');
    const comboVal = document.getElementById('hud-combo');
    const comboContainer = document.getElementById('combo-container');
    const heartsContainer = document.getElementById('hud-hearts');
    const buffsContainer = document.getElementById('hud-buffs');

    // Modals
    const screenTitle = document.getElementById('screen-title');
    const screenPause = document.getElementById('screen-pause');
    const screenLevelClear = document.getElementById('screen-level-clear');
    const screenGameOver = document.getElementById('screen-game-over');
    const modalLeaderboard = document.getElementById('modal-leaderboard');
    const modalSettings = document.getElementById('modal-settings');

    // Floating text container
    const floatingTextContainer = document.getElementById('floating-text-container');

    // Stats on Game Over
    const goScore = document.getElementById('go-score');
    const goLevel = document.getElementById('go-level');
    const goCombo = document.getElementById('go-combo');
    const goBricks = document.getElementById('go-bricks');
    const goNameInput = document.getElementById('go-player-name');
    const goRankBadge = document.getElementById('go-rank-badge');

    // Level Clear Stats
    const lcLevel = document.getElementById('lc-level');
    const lcScore = document.getElementById('lc-score');
    const lcCombo = document.getElementById('lc-combo');

    // Settings elements
    const sfxSlider = document.getElementById('setting-sfx');
    const musicSlider = document.getElementById('setting-music');
    const sensSlider = document.getElementById('setting-sens');
    const camSelect = document.getElementById('setting-cam');
    const btnMuteHud = document.getElementById('btn-hud-mute');
    const btnCamHud = document.getElementById('btn-hud-cam');

    let lastTime = performance.now();
    let currentGameOverData = null;

    // Set initial profile name
    if (goNameInput && leaderboard && leaderboard.profile) {
        goNameInput.value = leaderboard.profile.name || 'CYBER_ACE';
    }

    // Spawn floating score / notification popup
    function spawnFloatingText(text, color = '#00f0ff') {
        if (!floatingTextContainer) return;
        const el = document.createElement('div');
        el.className = 'floating-score';
        el.innerText = text;
        el.style.color = color;
        el.style.left = `${50 + (Math.random() - 0.5) * 20}%`;
        el.style.top = `${45 + (Math.random() - 0.5) * 15}%`;
        floatingTextContainer.appendChild(el);

        setTimeout(() => {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 1100);
    }

    // Render Crisp Neon SVG Shield Hearts
    const HEART_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    function renderLives(lives) {
        if (!heartsContainer) return;
        heartsContainer.innerHTML = '';
        for (let i = 0; i < 5; i++) {
            const heart = document.createElement('span');
            heart.className = 'heart-icon' + (i < lives ? ' active' : ' lost');
            heart.innerHTML = HEART_SVG;
            heartsContainer.appendChild(heart);
        }
    }

    // Render Active Buffs in HUD
    function updateBuffsHUD() {
        if (!buffsContainer || !game || !game.powerUpManager || !game.powerUpManager.activeBuffs) return;
        buffsContainer.innerHTML = '';
        for (const [key, buff] of game.powerUpManager.activeBuffs.entries()) {
            const item = document.createElement('div');
            item.className = 'buff-badge';
            const pct = Math.max(0, (buff.remainingTime / buff.totalDuration) * 100);
            item.innerHTML = `
                <span class="buff-icon">${buff.type.icon}</span>
                <span class="buff-name">${buff.type.name}</span>
                <div class="buff-bar"><div class="buff-progress" style="width: ${pct}%;"></div></div>
            `;
            buffsContainer.appendChild(item);
        }
    }

    // Hook game events
    game.onScoreUpdate = (score, earned, combo) => {
        if (scoreVal) scoreVal.innerText = score.toLocaleString();
        
        if (comboContainer) {
            if (combo > 1) {
                comboContainer.style.display = 'flex';
                if (comboVal) comboVal.innerText = `x${combo}`;
                comboContainer.classList.remove('pulse');
                void comboContainer.offsetWidth; // re-trigger animation
                comboContainer.classList.add('pulse');
            } else {
                comboContainer.style.display = 'none';
            }
        }

        if (earned > 200) {
            spawnFloatingText(`+${earned}${combo > 2 ? ' COMBO x' + combo : ''}`, '#00ff88');
        }
    };

    game.onLivesUpdate = (lives) => {
        renderLives(lives);
    };

    const mobileFrameGlow = document.getElementById('mobile-frame-glow');
    game.onSpeedTierChange = (info, isEscalation) => {
        if (speedVal) {
            speedVal.innerText = info.label;
            speedVal.className = `hud-value speed-tier-${info.tier}`;
        }
        if (mobileFrameGlow) {
            mobileFrameGlow.className = `frame-tier-${info.tier}`;
        }
        if (isEscalation && info.title) {
            spawnFloatingText(info.title, info.color);
        }
    };

    game.onLevelCleared = (clearedLevelNumber) => {
        if (screenLevelClear) screenLevelClear.style.display = 'flex';
        if (lcLevel) lcLevel.innerText = clearedLevelNumber;
        if (lcScore) lcScore.innerText = game.score.toLocaleString();
        if (lcCombo) lcCombo.innerText = `x${game.maxComboThisRun}`;
        
        // Launch victory celebratory confetti if available
        if (typeof confetti === 'function') {
            try {
                confetti({
                    particleCount: 80,
                    spread: 70,
                    origin: { y: 0.6 }
                });
            } catch (e) {}
        }
    };

    game.onGameOver = (data) => {
        currentGameOverData = data;
        if (screenGameOver) screenGameOver.style.display = 'flex';
        if (hud) hud.style.display = 'none';
        if (buffsContainer) buffsContainer.innerHTML = '';

        if (goScore) goScore.innerText = data.score.toLocaleString();
        if (goLevel) goLevel.innerText = data.level;
        if (goCombo) goCombo.innerText = `x${data.maxCombo}`;
        if (goBricks) goBricks.innerText = data.bricksDestroyed;

        const rank = leaderboard.getRank(data.score);
        if (goRankBadge) {
            goRankBadge.innerText = `Projected Rank: #${rank}`;

            if (leaderboard.isHighScore(data.score)) {
                goRankBadge.innerText += ' 🏆 NEW HIGH SCORE!';
                if (typeof confetti === 'function') {
                    try {
                        confetti({
                            particleCount: 120,
                            spread: 90,
                            origin: { y: 0.5 }
                        });
                    } catch (e) {}
                }
            }
        }
    };

    // Main Game Loop
    const launchHint = document.getElementById('launch-hint');
    const landscapeControls = document.getElementById('landscape-controls');
    function gameLoop(time) {
        requestAnimationFrame(gameLoop);

        const delta = Math.min((time - lastTime) / 1000, 0.1); // clamp delta
        lastTime = time;

        // Skip heavy 3D rendering while Leaderboard modal is open so scrolling is 100% instant
        const lbOpen = modalLeaderboard && modalLeaderboard.style.display === 'flex';
        if (game && !lbOpen) {
            game.update(delta);
            game.render();

            if (game.isPlaying && !game.isPaused) {
                updateBuffsHUD();
                if (launchHint) {
                    launchHint.style.display = (game.hasStickyBall && game.hasStickyBall()) ? 'block' : 'none';
                }
                if (landscapeControls) {
                    landscapeControls.classList.add('active');
                }
            } else {
                if (launchHint) launchHint.style.display = 'none';
                if (landscapeControls) landscapeControls.classList.remove('active');
                game.joystickAxis = 0;
            }
        }
    }
    requestAnimationFrame(gameLoop);

    // Mouse / Pointer Controls
    if (container) {
        container.addEventListener('mousemove', (e) => {
            if (!game || !game.isPlaying || game.isPaused) return;
            game.inputMode = 'mouse';

            if (typeof game.screenXToArenaX === 'function') {
                game.paddleTargetX = game.screenXToArenaX(e.clientX);
            } else {
                const rect = container.getBoundingClientRect();
                const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                game.paddleTargetX = normX * (game.arenaWidth / 2) * game.mouseSensitivity;
            }
        });

        container.addEventListener('pointerdown', (e) => {
            if (audio) audio.ensureContext();
            if (e.button === 0 && game) { // Left click
                game.onPrimaryAction();
            }
        });

        container.addEventListener('touchmove', (e) => {
            if (e.cancelable) e.preventDefault();
            if (!game || !game.isPlaying || game.isPaused) return;
            game.inputMode = 'mouse';
            if (e.touches.length > 0) {
                const touch = e.touches[0];
                if (typeof game.screenXToArenaX === 'function') {
                    game.paddleTargetX = game.screenXToArenaX(touch.clientX);
                } else {
                    const rect = container.getBoundingClientRect();
                    const normX = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
                    game.paddleTargetX = normX * (game.arenaWidth / 2) * game.mouseSensitivity;
                }
            }
        }, { passive: false });

        container.addEventListener('touchstart', (e) => {
            if (e.cancelable) e.preventDefault();
            if (audio) {
                if (audio.unlock) audio.unlock();
                else audio.ensureContext();
            }
            if (game && game.isPlaying && !game.isPaused) {
                if (e.touches.length > 0 && typeof game.screenXToArenaX === 'function') {
                    game.inputMode = 'mouse';
                    game.paddleTargetX = game.screenXToArenaX(e.touches[0].clientX);
                }
                game.onPrimaryAction();
            }
        }, { passive: false });
    }

    // Keyboard Controls
    window.addEventListener('keydown', (e) => {
        if (audio) audio.ensureContext();

        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            if (game) {
                game.inputMode = 'keyboard';
                game.keyLeft = true;
            }
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            if (game) {
                game.inputMode = 'keyboard';
                game.keyRight = true;
            }
        }
        if (e.code === 'Space') {
            e.preventDefault();
            if (game) game.onPrimaryAction();
        }
        if (e.code === 'Escape' || e.code === 'KeyP') {
            if (game && game.isPlaying) {
                togglePauseModal();
            }
        }
        if (e.code === 'KeyC') {
            cycleCamera();
        }
        if (e.code === 'KeyM') {
            toggleMute();
        }
    });

    window.addEventListener('keyup', (e) => {
        if (game) {
            if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.keyLeft = false;
            if (e.code === 'ArrowRight' || e.code === 'KeyD') game.keyRight = false;
        }
    });

    function cycleCamera() {
        if (!game) return;
        const modes = ['arcade', 'action', 'topdown'];
        const nextIdx = (modes.indexOf(game.cameraMode) + 1) % modes.length;
        game.setCameraMode(modes[nextIdx]);
        if (camSelect) camSelect.value = modes[nextIdx];
        spawnFloatingText(`CAM: ${modes[nextIdx].toUpperCase()}`, '#ff00aa');
    }

    const SOUND_ON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    const SOUND_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

    function toggleMute() {
        if (!audio) return;
        const newMute = !audio.isMuted;
        audio.setMuted(newMute);
        if (!newMute && game && game.isPlaying) {
            if (audio.unlock) audio.unlock();
            audio.startMusic();
        }
        if (btnMuteHud) {
            btnMuteHud.innerHTML = newMute ? SOUND_OFF_SVG : SOUND_ON_SVG;
            btnMuteHud.classList.toggle('muted', newMute);
        }
        spawnFloatingText(newMute ? 'MUTED' : 'AUDIO ON', '#ffff00');
    }

    function togglePauseModal() {
        if (!game) return;
        const paused = game.togglePause();
        if (screenPause) screenPause.style.display = paused ? 'flex' : 'none';
    }

    // Leaderboard UI Renderer
    function renderLeaderboardTable(tab = 'all') {
        const tbody = document.getElementById('leaderboard-tbody');
        if (!tbody || !leaderboard) return;
        tbody.innerHTML = '';
        const scores = leaderboard.getScores(tab);

        if (scores.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #8892b0; padding: 24px;">No records found in this category.</td></tr>`;
            return;
        }

        scores.forEach((entry, idx) => {
            const tr = document.createElement('tr');
            if (entry.isPlayer) tr.className = 'player-highlight';

            const rankStr = idx === 0 ? '🥇 1' : (idx === 1 ? '🥈 2' : (idx === 2 ? '🥉 3' : `${idx + 1}`));

            tr.innerHTML = `
                <td><span class="rank-badge">${rankStr}</span></td>
                <td><span class="player-name">${entry.name}</span></td>
                <td><strong class="player-score">${entry.score.toLocaleString()}</strong></td>
                <td>Sec ${entry.level}</td>
                <td>x${entry.maxCombo}</td>
                <td><span class="entry-badge">${entry.badge || '⭐'}</span></td>
            `;
            tbody.appendChild(tr);
        });
    }

    // Modal Events
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            renderLeaderboardTable(e.target.dataset.tab);
        });
    });

    // Start Game Function
    function onStartGame() {
        console.log('[CyberBreak] Starting new game...');
        if (audio) {
            if (audio.unlock) audio.unlock();
            else audio.ensureContext();
        }
        if (screenTitle) screenTitle.style.display = 'none';
        if (hud) hud.style.display = 'flex';
        if (levelVal) levelVal.innerText = '1';
        renderLives(3);
        if (game) game.startNewGame();
    }
    window.startGame = onStartGame;

    // Leaderboard Opener
    function onOpenLeaderboard() {
        if (audio) audio.ensureContext();
        if (modalLeaderboard) {
            modalLeaderboard.style.display = 'flex';
            renderLeaderboardTable('all');
        }
    }
    window.openLeaderboard = onOpenLeaderboard;

    // Settings Opener
    function onOpenSettings() {
        if (audio) audio.ensureContext();
        if (modalSettings) modalSettings.style.display = 'flex';
    }
    window.openSettings = onOpenSettings;

    // Attach Click Handlers with double assurance
    const btnStart = document.getElementById('btn-start-game');
    if (btnStart) btnStart.addEventListener('click', onStartGame);

    const btnTitleLb = document.getElementById('btn-title-leaderboard');
    if (btnTitleLb) btnTitleLb.addEventListener('click', onOpenLeaderboard);

    const btnTitleSt = document.getElementById('btn-title-settings');
    if (btnTitleSt) btnTitleSt.addEventListener('click', onOpenSettings);

    // Next Level
    const btnNext = document.getElementById('btn-next-level');
    if (btnNext) {
        btnNext.addEventListener('click', () => {
            if (screenLevelClear) screenLevelClear.style.display = 'none';
            if (levelVal && game) levelVal.innerText = `${game.levelIndex + 2}`;
            if (game) game.nextLevel();
        });
    }

    // Submit Game Over Score
    const btnSubmit = document.getElementById('btn-submit-score');
    if (btnSubmit) {
        btnSubmit.addEventListener('click', () => {
            if (!currentGameOverData || !leaderboard) return;
            const playerName = (goNameInput.value || 'CYBER_ACE').trim();
            leaderboard.addScore({
                name: playerName,
                score: currentGameOverData.score,
                level: currentGameOverData.level,
                maxCombo: currentGameOverData.maxCombo,
                bricksDestroyed: currentGameOverData.bricksDestroyed,
                timeSeconds: currentGameOverData.timeSeconds
            });

            if (screenGameOver) screenGameOver.style.display = 'none';
            if (modalLeaderboard) {
                modalLeaderboard.style.display = 'flex';
                renderLeaderboardTable('all');
            }
        });
    }

    // Play Again button on game over
    const btnPlayAgain = document.getElementById('btn-play-again');
    if (btnPlayAgain) {
        btnPlayAgain.addEventListener('click', () => {
            if (screenGameOver) screenGameOver.style.display = 'none';
            if (hud) hud.style.display = 'flex';
            if (levelVal) levelVal.innerText = '1';
            renderLives(3);
            if (game) game.startNewGame();
        });
    }

    // Pause menu buttons
    const btnResume = document.getElementById('btn-resume');
    if (btnResume) btnResume.addEventListener('click', () => togglePauseModal());

    const btnPauseRestart = document.getElementById('btn-pause-restart');
    if (btnPauseRestart) {
        btnPauseRestart.addEventListener('click', () => {
            if (screenPause) screenPause.style.display = 'none';
            if (hud) hud.style.display = 'flex';
            if (levelVal) levelVal.innerText = '1';
            renderLives(3);
            if (game) game.startNewGame();
        });
    }

    const btnPauseLb = document.getElementById('btn-pause-leaderboard');
    if (btnPauseLb) {
        btnPauseLb.addEventListener('click', () => {
            if (modalLeaderboard) {
                modalLeaderboard.style.display = 'flex';
                renderLeaderboardTable('all');
            }
        });
    }

    const btnPauseSt = document.getElementById('btn-pause-settings');
    if (btnPauseSt) {
        btnPauseSt.addEventListener('click', () => {
            if (modalSettings) modalSettings.style.display = 'flex';
        });
    }

    const btnPauseExit = document.getElementById('btn-pause-exit');
    if (btnPauseExit) {
        btnPauseExit.addEventListener('click', () => {
            if (screenPause) screenPause.style.display = 'none';
            if (hud) hud.style.display = 'none';
            if (screenTitle) screenTitle.style.display = 'flex';
            if (game) game.isPlaying = false;
            if (audio) audio.stopMusic();
        });
    }

    // Cleanly close leaderboard & never leave user stranded on a dead screen
    function onCloseLeaderboard() {
        if (modalLeaderboard) modalLeaderboard.style.display = 'none';
        if (game && !game.isPlaying) {
            const titleHidden = !screenTitle || screenTitle.style.display === 'none';
            const goHidden = !screenGameOver || screenGameOver.style.display === 'none';
            if (titleHidden && goHidden && screenTitle) {
                screenTitle.style.display = 'flex';
            }
        }
    }
    window.closeLeaderboard = onCloseLeaderboard;

    // Close buttons
    const btnCloseLb = document.getElementById('btn-close-leaderboard');
    if (btnCloseLb) btnCloseLb.addEventListener('click', onCloseLeaderboard);

    // Play Again directly from Leaderboard modal
    const btnLbPlayAgain = document.getElementById('btn-lb-play-again');
    if (btnLbPlayAgain) {
        btnLbPlayAgain.addEventListener('click', () => {
            if (modalLeaderboard) modalLeaderboard.style.display = 'none';
            if (screenPause) screenPause.style.display = 'none';
            if (screenGameOver) screenGameOver.style.display = 'none';
            if (screenTitle) screenTitle.style.display = 'none';
            if (buffsContainer) buffsContainer.innerHTML = '';
            if (hud) hud.style.display = 'flex';
            if (levelVal) levelVal.innerText = '1';
            renderLives(3);
            if (game) game.startNewGame();
        });
    }

    const btnCloseSt = document.getElementById('btn-close-settings');
    if (btnCloseSt) btnCloseSt.addEventListener('click', () => {
        if (modalSettings) modalSettings.style.display = 'none';
    });

    // Reset scores button
    const btnReset = document.getElementById('btn-reset-scores');
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            if (confirm('Are you sure you want to reset all high scores and player stats back to default?')) {
                if (leaderboard) leaderboard.resetAll();
                renderLeaderboardTable('all');
                spawnFloatingText('SCORES RESET', '#ff3366');
            }
        });
    }

    // Settings adjustments
    if (sfxSlider && audio) {
        sfxSlider.value = audio.sfxVolume * 100;
        sfxSlider.addEventListener('input', (e) => audio.setSfxVolume(e.target.value / 100));
    }

    if (musicSlider && audio) {
        musicSlider.value = audio.musicVolume * 100;
        musicSlider.addEventListener('input', (e) => audio.setMusicVolume(e.target.value / 100));
    }

    if (sensSlider && game) {
        sensSlider.addEventListener('input', (e) => {
            game.mouseSensitivity = parseFloat(e.target.value);
        });
    }

    if (camSelect && game) {
        camSelect.value = game.cameraMode;
        camSelect.addEventListener('change', (e) => {
            game.setCameraMode(e.target.value);
        });
    }

    // =========================================================
    // Mobile Landscape Analog Joystick & Left/Right Switcher
    // =========================================================
    const joySideSelect = document.getElementById('setting-joy-side');
    const btnJoySwap = document.getElementById('btn-joy-swap');
    const btnJoyFire = document.getElementById('btn-joy-fire');
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');

    let joystickSide = 'right';
    try {
        const savedSide = localStorage.getItem('cyberbreak_joystick_side');
        if (savedSide === 'left' || savedSide === 'right') joystickSide = savedSide;
    } catch (e) {}

    function applyJoystickSide(side) {
        joystickSide = side === 'left' ? 'left' : 'right';
        if (landscapeControls) {
            landscapeControls.classList.remove('joy-left', 'joy-right');
            landscapeControls.classList.add(`joy-${joystickSide}`);
        }
        if (joySideSelect) joySideSelect.value = joystickSide;
        try {
            localStorage.setItem('cyberbreak_joystick_side', joystickSide);
        } catch (e) {}
    }
    applyJoystickSide(joystickSide);

    if (joySideSelect) {
        joySideSelect.addEventListener('change', (e) => {
            applyJoystickSide(e.target.value);
        });
    }

    if (btnJoySwap) {
        const handleSwap = (e) => {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
            const nextSide = joystickSide === 'right' ? 'left' : 'right';
            applyJoystickSide(nextSide);
            spawnFloatingText(`JOYSTICK: ${nextSide.toUpperCase()}`, '#00f0ff');
        };
        btnJoySwap.addEventListener('click', handleSwap);
        btnJoySwap.addEventListener('touchend', handleSwap, { passive: false });
    }

    if (btnJoyFire) {
        const handleFire = (e) => {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
            if (audio && audio.unlock) audio.unlock();
            if (game && game.isPlaying && !game.isPaused) {
                game.onPrimaryAction();
            }
        };
        btnJoyFire.addEventListener('touchstart', handleFire, { passive: false });
        btnJoyFire.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'touch') handleFire(e);
        });
    }

    if (joyBase && joyKnob) {
        let activeTouchId = null;
        let activePointerId = null;
        let originX = 0;
        let originY = 0;
        let targetKnobX = 0;
        let targetKnobY = 0;
        let currKnobX = 0;
        let currKnobY = 0;
        let isDragging = false;
        const maxRadius = 40;

        // 60/120fps rAF-synced knob renderer (1:1 glued to thumb while dragging, silky spring return)
        function animateJoystickKnob() {
            const ease = isDragging ? 0.85 : 0.28;
            currKnobX += (targetKnobX - currKnobX) * ease;
            currKnobY += (targetKnobY - currKnobY) * ease;
            if (!isDragging && Math.abs(currKnobX) < 0.15 && Math.abs(currKnobY) < 0.15) {
                currKnobX = 0;
                currKnobY = 0;
            }
            joyKnob.style.transform = `translate3d(${currKnobX.toFixed(2)}px, ${currKnobY.toFixed(2)}px, 0)`;
            requestAnimationFrame(animateJoystickKnob);
        }
        requestAnimationFrame(animateJoystickKnob);

        function updateJoystickFromClient(clientX, clientY) {
            let dx = clientX - originX;
            let dy = clientY - originY;

            const dist = Math.hypot(dx, dy);
            if (dist > maxRadius) {
                dx = (dx / dist) * maxRadius;
                dy = (dy / dist) * maxRadius;
            }

            targetKnobX = dx;
            targetKnobY = dy * 0.4;

            // Smooth linear-progressive analog response with tiny 2% deadzone
            const rawX = dx / maxRadius;
            let axis = 0;
            if (Math.abs(rawX) > 0.02) {
                const mag = (Math.abs(rawX) - 0.02) / 0.98;
                axis = Math.sign(rawX) * (0.45 * mag + 0.55 * mag * mag);
            }
            if (game) {
                game.inputMode = 'joystick';
                game.joystickAxis = axis;
            }
        }

        function resetJoystick() {
            activeTouchId = null;
            activePointerId = null;
            isDragging = false;
            targetKnobX = 0;
            targetKnobY = 0;
            joyKnob.classList.remove('dragging');
            if (game) game.joystickAxis = 0;
        }

        // Anchor origin directly to where thumb touches down -> ZERO initial jerk!
        joyBase.addEventListener('touchstart', (e) => {
            if (e.cancelable) e.preventDefault();
            e.stopPropagation();
            if (audio && audio.unlock) audio.unlock();
            if (activeTouchId === null && e.changedTouches.length > 0) {
                const t = e.changedTouches[0];
                originX = t.clientX;
                originY = t.clientY;
                activeTouchId = t.identifier;
                isDragging = true;
                joyKnob.classList.add('dragging');
                if (navigator.vibrate) {
                    try { navigator.vibrate(8); } catch (err) {}
                }
                updateJoystickFromClient(t.clientX, t.clientY);
            }
        }, { passive: false });

        // Window-level tracking so thumb NEVER loses grip even when sliding outside the ring
        window.addEventListener('touchmove', (e) => {
            if (activeTouchId === null) return;
            for (let i = 0; i < e.touches.length; i++) {
                const t = e.touches[i];
                if (t.identifier === activeTouchId) {
                    if (e.cancelable) e.preventDefault();
                    updateJoystickFromClient(t.clientX, t.clientY);
                    break;
                }
            }
        }, { passive: false });

        const endTouch = (e) => {
            if (activeTouchId === null) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === activeTouchId) {
                    resetJoystick();
                    break;
                }
            }
        };
        window.addEventListener('touchend', endTouch, { passive: true });
        window.addEventListener('touchcancel', endTouch, { passive: true });

        // Mouse/Pointer fallback (for Chrome DevTools landscape testing)
        joyBase.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') return;
            e.preventDefault();
            e.stopPropagation();
            originX = e.clientX;
            originY = e.clientY;
            activePointerId = e.pointerId;
            isDragging = true;
            if (joyBase.setPointerCapture) joyBase.setPointerCapture(e.pointerId);
            joyKnob.classList.add('dragging');
            updateJoystickFromClient(e.clientX, e.clientY);
        });

        window.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch' || activePointerId !== e.pointerId) return;
            e.preventDefault();
            updateJoystickFromClient(e.clientX, e.clientY);
        });

        const endPointer = (e) => {
            if (e.pointerType === 'touch' || activePointerId !== e.pointerId) return;
            resetJoystick();
        };
        window.addEventListener('pointerup', endPointer);
        window.addEventListener('pointercancel', endPointer);
    }

    // HUD Quick Action Buttons
    if (btnMuteHud) btnMuteHud.addEventListener('click', () => toggleMute());
    if (btnCamHud) btnCamHud.addEventListener('click', () => cycleCamera());
    const btnHudPause = document.getElementById('btn-hud-pause');
    if (btnHudPause) {
        btnHudPause.addEventListener('click', () => {
            if (game && game.isPlaying) togglePauseModal();
        });
    }

    console.log('[CyberBreak] All UI event listeners and fallbacks successfully mounted.');
}

// Robust execution whether DOM is loading or already ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCyberBreak);
} else {
    initCyberBreak();
}
