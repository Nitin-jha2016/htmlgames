/**
 * Ludo 3D - Main Application Controller
 * Features:
 * - 3-second animated splash screen
 * - Pass & Play (2-4 local humans or mix of Humans + PCs)
 * - 15s Circular Countdown Turn Timer (auto-rolls / auto-moves on timeout)
 * - Popping up-and-down "ROLL 3D DICE" button on human turn
 * - Auto-Save & Resume Last Match via localStorage
 * - 4 Board Themes & 3 PC AI Difficulty Levels
 */

function initLudoApp() {
    const SAVE_KEY = 'ludo3d_saved_match_v1';
    const TURN_DURATION = 15.0; // seconds
    const TIMER_CIRCUMFERENCE = 2 * Math.PI * 18; // ~113.097

    // 3-second animated splash screen before revealing the game
    const splashEl = document.getElementById('splash-screen');
    if (splashEl) {
        setTimeout(() => {
            splashEl.classList.add('fade-out');
            setTimeout(() => {
                if (splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
            }, 480);
        }, 3000);
    }

    const viewport = document.getElementById('ludo-viewport');
    const logic = new LudoGameLogic();
    const audio = window.ludoAudio;
    const renderer3d = new Ludo3DRenderer(viewport, logic);

    // UI Elements
    const screenSetup = document.getElementById('screen-setup');
    const screenWin = document.getElementById('screen-win');
    const rotateOverlay = document.getElementById('rotate-phone-overlay');
    const hudTop = document.getElementById('hud-top');
    const hudTopRoll = document.getElementById('hud-top-roll');
    const hudBottom = document.getElementById('hud-bottom');
    const playersBar = document.getElementById('players-bar');
    const diffBadge = document.getElementById('hud-diff-badge');
    const turnBanner = document.getElementById('turn-banner');
    const turnBannerTop = document.getElementById('turn-banner-top');
    const statusToast = document.getElementById('status-toast');
    const btnRoll = document.getElementById('btn-roll-dice');
    const btnRollTop = document.getElementById('btn-roll-dice-top');
    const diceResultBadge = document.getElementById('dice-result-badge');
    const diceResultBadgeTop = document.getElementById('dice-result-badge-top');
    const winTitle = document.getElementById('win-title');
    const winSubtitle = document.getElementById('win-subtitle');

    // Timer Elements (Bottom + Opposite-Side Top)
    const timerWrap = document.getElementById('turn-timer-ring');
    const timerCircle = document.getElementById('timer-progress-circle');
    const timerText = document.getElementById('timer-seconds-text');
    const timerWrapTop = document.getElementById('turn-timer-ring-top');
    const timerCircleTop = document.getElementById('timer-progress-circle-top');
    const timerTextTop = document.getElementById('timer-seconds-text-top');

    // Resume Elements
    const resumeBox = document.getElementById('resume-box');
    const resumeMeta = document.getElementById('resume-meta');
    const btnResume = document.getElementById('btn-resume-match');
    const btnClearSave = document.getElementById('btn-clear-save');

    // Friends / Options Elements
    const friendsModeCard = document.getElementById('friends-mode-card');
    const friendsCardHeader = document.getElementById('friends-card-header');
    const sectionFriendNames = document.getElementById('section-friend-names');
    const friendNamesGrid = document.getElementById('friend-names-grid');
    const sectionPcDiff = document.getElementById('section-pc-diff');

    // Setup State
    let slotConfig = { red: 'human', green: 'off', yellow: 'pc', blue: 'off' };
    let playerNames = { red: '', green: '', yellow: '', blue: '' };
    let lastFriendPreset = 'pass2';
    let selectedDiff = 'medium';
    let selectedTheme = 'wood';
    let aiTimer = null;

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // 15s Turn Timer State
    let turnTimeLeft = TURN_DURATION;
    let lastTickSec = 15;
    let timerRunning = false;

    const SOUND_ON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    const SOUND_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

    let toastTimer = null;
    function showToast(msg) {
        if (!statusToast) return;
        statusToast.textContent = msg;
        statusToast.classList.add('visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => statusToast.classList.remove('visible'), 2100);
    }

    // =========================================================
    // Auto-Save & Resume Helpers
    // =========================================================
    function saveCurrentMatch() {
        if (logic.phase === 'IDLE' || logic.phase === 'GAME_OVER') return;
        try {
            const payload = logic.serialize(selectedTheme);
            localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
        } catch (e) {}
    }

    function loadSavedMatch() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return null;
            const data = JSON.parse(raw);
            if (data && Array.isArray(data.activeColors) && data.activeColors.length >= 2) {
                return data;
            }
        } catch (e) {}
        return null;
    }

    function clearSavedMatch() {
        try {
            localStorage.removeItem(SAVE_KEY);
        } catch (e) {}
        refreshResumeBanner();
    }

    function refreshResumeBanner() {
        const saved = loadSavedMatch();
        if (!resumeBox) return;
        if (!saved) {
            resumeBox.style.display = 'none';
            return;
        }
        const names = saved.activeColors.map(c => {
            const customName = saved.playerNames && saved.playerNames[c] ? saved.playerNames[c].trim() : '';
            const label = customName || PLAYER_META[c].name;
            const role = saved.playerTypes[c] === 'human' ? 'H' : 'PC';
            return `${label}(${role})`;
        }).join(' vs ');
        const thName = (BOARD_THEMES[saved.themeId] || BOARD_THEMES.wood).name;
        const hasPC = saved.activeColors.some(c => saved.playerTypes[c] === 'pc');
        const modeLabel = hasPC
            ? (saved.difficulty === 'hard' ? 'Difficult' : (saved.difficulty || 'Medium'))
            : `Friends ${saved.activeColors.length}P`;
        if (resumeMeta) {
            resumeMeta.textContent = `${names} • ${thName} • ${modeLabel}`;
        }
        resumeBox.style.display = 'flex';
    }

    // =========================================================
    // 15-Second Circular Turn Timer
    // =========================================================
    function resetTurnTimer() {
        turnTimeLeft = TURN_DURATION;
        lastTickSec = Math.ceil(TURN_DURATION);
        timerRunning = true;
        renderTimerUI();
    }

    function stopTurnTimer() {
        timerRunning = false;
    }

    function renderTimerUI() {
        const clamped = Math.max(0, Math.min(TURN_DURATION, turnTimeLeft));
        const frac = clamped / TURN_DURATION;
        const dashOffset = (TIMER_CIRCUMFERENCE * (1 - frac)).toFixed(2);
        const secLabel = `${Math.ceil(clamped)}`;

        const pairs = [
            [timerWrap, timerCircle, timerText],
            [timerWrapTop, timerCircleTop, timerTextTop]
        ];
        for (const [wrap, circle, text] of pairs) {
            if (!wrap || !circle || !text) continue;
            circle.style.strokeDashoffset = dashOffset;
            text.textContent = secLabel;
            wrap.classList.remove('timer-warn', 'timer-danger');
            if (clamped <= 3.5) wrap.classList.add('timer-danger');
            else if (clamped <= 6.5) wrap.classList.add('timer-warn');
        }
    }

    function updateTurnTimer(delta) {
        if (!timerRunning) return;
        if (screenSetup && screenSetup.style.display !== 'none') return;
        if (screenWin && screenWin.style.display !== 'none') return;
        if (rotateOverlay && window.getComputedStyle(rotateOverlay).display !== 'none') return;
        if (logic.phase !== 'WAIT_ROLL' && logic.phase !== 'WAIT_MOVE') return;

        turnTimeLeft -= delta;
        const sec = Math.ceil(Math.max(0, turnTimeLeft));
        if (sec !== lastTickSec) {
            lastTickSec = sec;
            if (sec <= 3 && sec > 0 && logic.isHumanTurn()) {
                audio.playWoodTap(580, 0.14, 0.04, 0);
            }
        }
        renderTimerUI();

        if (turnTimeLeft <= 0) {
            timerRunning = false;
            const currColor = logic.getCurrentColor();
            const currName = logic.getDisplayName(currColor);
            if (logic.phase === 'WAIT_ROLL') {
                showToast(`⏱ Time's up! Auto-rolling for ${currName}...`);
                triggerDiceRoll();
            } else if (logic.phase === 'WAIT_MOVE') {
                const autoPawn = logic.chooseAIMove(currColor, logic.diceValue);
                if (autoPawn) {
                    showToast(`⏱ Time's up! Auto-moving ${currName}...`);
                    performPawnMove(autoPawn);
                } else {
                    logic.advanceTurn();
                    saveCurrentMatch();
                    updatePlayersHUD();
                    scheduleNextTurn();
                }
            }
        }
    }

    // =========================================================
    // HUD Updater
    // =========================================================
    function createGittiIconHTML(color) {
        const meta = PLAYER_META[color];
        const gradId = `hudGitti_${color}`;
        return `
            <span class="player-gitti-wrap" aria-hidden="true">
                <svg viewBox="0 0 28 34" class="player-gitti-svg">
                    <defs>
                        <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stop-color="${meta.light}"/>
                            <stop offset="50%" stop-color="${meta.css}"/>
                            <stop offset="100%" stop-color="${meta.dark}"/>
                        </linearGradient>
                    </defs>
                    <path d="M5,30 L10,14 C6,11.5 6,5 11.5,3 C14,2 17,2.5 19,4.5 C21.5,7 21,11.8 18,14 L23,30 Q14,33.5 5,30 Z"
                          fill="url(#${gradId})" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
                    <circle cx="12" cy="7.5" r="2.1" fill="#ffffff" opacity="0.82"/>
                </svg>
                <span class="player-gitti-shadow"></span>
            </span>
        `;
    }

    function isTopSideColor(color) {
        return color === 'green' || color === 'yellow';
    }

    function hasOppositeSideHuman() {
        const humans = logic.activeColors.filter(c => logic.isColorHuman(c));
        return humans.length >= 2 && humans.some(c => isTopSideColor(c));
    }

    function setDiceBadges(val, animate = false) {
        for (const badge of [diceResultBadge, diceResultBadgeTop]) {
            if (!badge) continue;
            badge.textContent = `${val}`;
            if (animate) {
                badge.classList.remove('pop');
                void badge.offsetWidth;
                badge.classList.add('pop');
            }
        }
    }

    function updatePlayersHUD() {
        if (!playersBar) return;
        playersBar.innerHTML = '';
        const currentColor = logic.getCurrentColor();
        const humanCount = logic.activeColors.filter(c => logic.isColorHuman(c)).length;

        for (const color of logic.activeColors) {
            const meta = PLAYER_META[color];
            const displayName = escapeHtml(logic.getDisplayName(color));
            const homeCount = logic.getPawnsByColor(color).filter(p => p.progress === 56).length;
            const isHuman = logic.isColorHuman(color);
            const isActive = color === currentColor && logic.phase !== 'GAME_OVER';

            const roleLabel = isHuman ? (humanCount > 1 ? '' : '(You)') : '(PC)';
            const pill = document.createElement('div');
            pill.className = 'player-pill' + (isActive ? ' active-turn' : '');
            pill.style.setProperty('--p-color', meta.css);
            pill.innerHTML = `
                ${createGittiIconHTML(color)}
                <span class="player-label">${displayName}${roleLabel ? ' ' + roleLabel : ''}</span>
                <span class="player-home-score">${homeCount}/4</span>
            `;
            playersBar.appendChild(pill);
        }

        if (diffBadge) {
            const hasPC = logic.activeColors.some(c => !logic.isColorHuman(c));
            if (!hasPC) {
                diffBadge.textContent = `FRIENDS • ${logic.activeColors.length}P`;
                diffBadge.className = 'diff-badge diff-easy';
            } else {
                const label = logic.difficulty === 'hard' ? 'DIFFICULT' : logic.difficulty.toUpperCase();
                diffBadge.textContent = label;
                diffBadge.className = `diff-badge diff-${logic.difficulty}`;
            }
        }

        const showTopRoll = hasOppositeSideHuman() && hudBottom && hudBottom.style.display !== 'none';
        const isTopTurn = isTopSideColor(currentColor);
        const isHuman = logic.isHumanTurn();
        const canHumanRoll = logic.phase === 'WAIT_ROLL' && isHuman;

        if (hudTopRoll) {
            hudTopRoll.style.display = showTopRoll ? 'flex' : 'none';
            hudTopRoll.classList.toggle('hud-bar-active', showTopRoll && isTopTurn && isHuman);
            hudTopRoll.classList.toggle('hud-bar-standby', showTopRoll && !(isTopTurn && isHuman));
        }
        if (hudBottom) {
            hudBottom.classList.toggle('hud-bar-active', !showTopRoll || (!isTopTurn && isHuman));
            hudBottom.classList.toggle('hud-bar-standby', showTopRoll && isTopTurn && isHuman);
        }
        if (statusToast) {
            statusToast.classList.toggle('has-top-roll', showTopRoll);
        }

        const meta = PLAYER_META[currentColor];
        const displayName = escapeHtml(logic.getDisplayName(currentColor).toUpperCase());
        const bannerHTML = isHuman
            ? (humanCount > 1
                ? `<span class="turn-dot" style="background:${meta.css}"></span> ${displayName}'S TURN`
                : `<span class="turn-dot" style="background:${meta.css}"></span> YOUR TURN (${displayName})`)
            : `<span class="turn-dot" style="background:${meta.css}"></span> PC (${displayName})...`;

        for (const banner of [turnBanner, turnBannerTop]) {
            if (!banner) continue;
            banner.style.borderColor = meta.css;
            banner.innerHTML = bannerHTML;
        }

        const rollLabel = logic.phase === 'ROLLING'
            ? 'ROLLING...'
            : (canHumanRoll ? 'ROLL 3D DICE' : (logic.phase === 'WAIT_MOVE' && isHuman ? 'TAP GLOWING GITTI' : 'PC TURN...'));

        if (btnRoll) {
            btnRoll.disabled = !canHumanRoll;
            btnRoll.classList.toggle('turn-ready', canHumanRoll && (!showTopRoll || !isTopTurn));
            btnRoll.textContent = rollLabel;
        }

        if (btnRollTop) {
            const topCanRoll = canHumanRoll && isTopTurn;
            btnRollTop.disabled = !topCanRoll;
            btnRollTop.classList.toggle('turn-ready', topCanRoll);
            btnRollTop.textContent = isTopTurn
                ? rollLabel
                : (isHuman ? 'WAIT TURN...' : 'PC TURN...');
        }
    }

    // =========================================================
    // Dice Roll & Pawn Move Flow
    // =========================================================
    function triggerDiceRoll() {
        if (logic.phase !== 'WAIT_ROLL') return;
        audio.unlock();
        stopTurnTimer();
        logic.phase = 'ROLLING';
        renderer3d.setHighlights([]);
        updatePlayersHUD();

        const rolled = 1 + Math.floor(Math.random() * 6);
        logic.diceValue = rolled;
        audio.playDiceRoll();

        renderer3d.animateDiceRoll(rolled, () => {
            setDiceBadges(rolled, true);

            const currColor = logic.getCurrentColor();
            const currName = logic.getDisplayName(currColor);
            const isHuman = logic.isHumanTurn();

            if (rolled === 6) {
                logic.consecutiveSixes++;
                if (logic.consecutiveSixes >= 3) {
                    showToast(`${currName} rolled three 6s! Turn forfeited.`);
                    logic.advanceTurn();
                    saveCurrentMatch();
                    updatePlayersHUD();
                    scheduleNextTurn();
                    return;
                }
            } else {
                logic.consecutiveSixes = 0;
            }

            const legal = logic.getLegalMoves(currColor, rolled);
            if (legal.length === 0) {
                showToast(isHuman
                    ? `${currName} rolled ${rolled} — No legal moves!`
                    : `PC (${currName}) rolled ${rolled} — No moves.`);
                setTimeout(() => {
                    logic.advanceTurn();
                    saveCurrentMatch();
                    updatePlayersHUD();
                    scheduleNextTurn();
                }, 700);
                return;
            }

            if (isHuman) {
                if (rolled === 6) audio.playChime(false);
                const allInBase = legal.every(p => p.progress === -1);
                if (legal.length === 1 || allInBase) {
                    performPawnMove(legal[0]);
                } else {
                    logic.phase = 'WAIT_MOVE';
                    renderer3d.setHighlights(legal);
                    saveCurrentMatch();
                    updatePlayersHUD();
                    resetTurnTimer();
                    showToast(`${currName} rolled ${rolled}! Tap a glowing gitti.`);
                }
            } else {
                logic.phase = 'WAIT_MOVE';
                updatePlayersHUD();
                aiTimer = setTimeout(() => {
                    const chosen = logic.chooseAIMove(currColor, rolled);
                    if (chosen) performPawnMove(chosen);
                }, 460);
            }
        });
    }

    function performPawnMove(pawn) {
        stopTurnTimer();
        logic.phase = 'ANIMATING';
        renderer3d.setHighlights([]);
        updatePlayersHUD();

        const res = logic.executeMove(pawn, logic.diceValue);

        renderer3d.animatePawnMove(res.pawn, res.waypoints, () => {
            const moverName = logic.getDisplayName(pawn.color);
            if (res.capturedPawns.length > 0) {
                audio.playCapture();
                const victimName = logic.getDisplayName(res.capturedPawns[0].color);
                showToast(`💥 ${moverName} captured ${victimName}! Bonus roll!`);
            } else if (res.reachedHome) {
                audio.playChime(true);
                showToast(`🏠 ${moverName} gitti reached Home! Bonus roll!`);
            }

            if (res.allHome) {
                audio.playWin();
                clearSavedMatch();
                updatePlayersHUD();
                showWinModal(pawn.color);
                return;
            }

            if (res.bonusTurn) {
                logic.phase = 'WAIT_ROLL';
                if (logic.diceValue === 6 && res.capturedPawns.length === 0 && !res.reachedHome) {
                    showToast(`🎉 ${moverName} rolled 6! Roll again!`);
                }
                saveCurrentMatch();
                updatePlayersHUD();
                scheduleNextTurn();
            } else {
                logic.advanceTurn();
                saveCurrentMatch();
                updatePlayersHUD();
                scheduleNextTurn();
            }
        });
    }

    function scheduleNextTurn() {
        if (logic.phase === 'GAME_OVER') return;
        resetTurnTimer();
        if (!logic.isHumanTurn() && logic.phase === 'WAIT_ROLL') {
            aiTimer = setTimeout(() => triggerDiceRoll(), 620);
        }
    }

    function showWinModal(winnerColor) {
        stopTurnTimer();
        const isHuman = logic.isColorHuman(winnerColor);
        const meta = PLAYER_META[winnerColor];
        const winnerName = logic.getDisplayName(winnerColor);
        if (winTitle) {
            winTitle.textContent = isHuman ? `🏆 ${winnerName.toUpperCase()} WINS!` : `🤖 ${winnerName.toUpperCase()} PC WINS!`;
            winTitle.style.color = meta.light;
        }
        if (winSubtitle) {
            winSubtitle.textContent = isHuman
                ? `All 4 of ${winnerName}'s gittis safely reached Home on ${BOARD_THEMES[selectedTheme].name}!`
                : `PC (${logic.difficulty.toUpperCase()}) won this round — ready for a rematch?`;
        }
        if (screenWin) screenWin.style.display = 'flex';
    }

    function enterActiveBoardUI() {
        if (screenSetup) screenSetup.style.display = 'none';
        if (screenWin) screenWin.style.display = 'none';
        if (hudTop) hudTop.style.display = 'flex';
        if (hudBottom) hudBottom.style.display = 'flex';
        if (hudTopRoll) hudTopRoll.style.display = hasOppositeSideHuman() ? 'flex' : 'none';
        if (statusToast) statusToast.classList.toggle('has-top-roll', hasOppositeSideHuman());
    }

    function startNewMatch() {
        const activeCount = LUDO_COLORS.filter(c => slotConfig[c] !== 'off').length;
        if (activeCount < 2) {
            showToast('Select at least 2 players (Human or PC) to start!');
            return;
        }

        if (aiTimer) clearTimeout(aiTimer);
        audio.unlock();
        logic.setupMatch(slotConfig, 'custom', selectedDiff, playerNames);
        if (renderer3d.setTheme) renderer3d.setTheme(selectedTheme);
        renderer3d.syncAllPawns();
        renderer3d.focusPlayerColor(logic.humanColor);

        enterActiveBoardUI();
        setDiceBadges('-', false);
        saveCurrentMatch();
        updatePlayersHUD();
        scheduleNextTurn();
        showToast(`${BOARD_THEMES[selectedTheme].name} — Roll the 3D dice!`);
    }

    function resumeSavedMatch() {
        const saved = loadSavedMatch();
        if (!saved) return;
        if (aiTimer) clearTimeout(aiTimer);
        audio.unlock();

        if (!logic.deserialize(saved)) {
            clearSavedMatch();
            return;
        }

        selectedTheme = saved.themeId || 'wood';
        selectedDiff = logic.difficulty;
        slotConfig = { ...logic.playerTypes };
        playerNames = { red: '', green: '', yellow: '', blue: '', ...logic.playerNames };
        syncSetupUI();

        if (renderer3d.setTheme) renderer3d.setTheme(selectedTheme);
        renderer3d.syncAllPawns();
        renderer3d.focusPlayerColor(logic.humanColor);

        enterActiveBoardUI();
        setDiceBadges(logic.phase === 'WAIT_MOVE' ? `${logic.diceValue}` : '-', false);

        if (logic.phase === 'WAIT_MOVE' && logic.isHumanTurn()) {
            const legal = logic.getLegalMoves(logic.getCurrentColor(), logic.diceValue);
            renderer3d.setHighlights(legal);
        }

        updatePlayersHUD();
        scheduleNextTurn();
        showToast('Resumed your last match!');
    }

    // =========================================================
    // Setup Configurator UI (Pass & Play Slots + Presets + Themes)
    // =========================================================
    const PRESETS = {
        '1v1':   { red: 'human', green: 'off',   yellow: 'pc',    blue: 'off' },
        '1v3':   { red: 'human', green: 'pc',    yellow: 'pc',    blue: 'pc' },
        'pass2': { red: 'human', green: 'off',   yellow: 'human', blue: 'off' },
        'pass3': { red: 'human', green: 'human', yellow: 'human', blue: 'off' },
        'pass4': { red: 'human', green: 'human', yellow: 'human', blue: 'human' }
    };

    function detectMatchingPreset() {
        for (const [key, cfg] of Object.entries(PRESETS)) {
            if (LUDO_COLORS.every(c => slotConfig[c] === cfg[c])) {
                return key;
            }
        }
        return null;
    }

    function renderFriendNameInputs() {
        if (!sectionFriendNames || !friendNamesGrid) return;
        const humanColors = LUDO_COLORS.filter(c => slotConfig[c] === 'human');
        const hasPC = LUDO_COLORS.some(c => slotConfig[c] === 'pc');

        if (sectionPcDiff) {
            sectionPcDiff.style.display = hasPC ? 'block' : 'none';
        }

        if (humanColors.length >= 2) {
            sectionFriendNames.style.display = 'block';
            sectionFriendNames.style.marginBottom = hasPC ? '11px' : '0';
            friendNamesGrid.innerHTML = '';
            humanColors.forEach((color, idx) => {
                const meta = PLAYER_META[color];
                const wrap = document.createElement('label');
                wrap.className = 'friend-name-item';
                wrap.innerHTML = `<span class="friend-name-dot" style="background:${meta.css}"></span>`;
                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'friend-name-input';
                input.maxLength = 14;
                input.placeholder = `Friend ${idx + 1} (${meta.name})`;
                input.value = playerNames[color] || '';
                input.setAttribute('aria-label', `${meta.name} player name`);
                input.addEventListener('input', (e) => {
                    playerNames[color] = e.target.value;
                });
                wrap.appendChild(input);
                friendNamesGrid.appendChild(wrap);
            });
        } else {
            sectionFriendNames.style.display = 'none';
        }
    }

    function syncSetupUI() {
        document.querySelectorAll('.slot-pick-btn').forEach(btn => {
            const c = btn.dataset.slot;
            const role = slotConfig[c] || 'off';
            const tag = btn.querySelector('.slot-role-tag');
            btn.classList.toggle('slot-active', role !== 'off');
            btn.classList.toggle('slot-off', role === 'off');
            if (tag) {
                tag.textContent = role.toUpperCase();
                tag.className = `slot-role-tag role-${role}`;
            }
        });

        const matchedPreset = detectMatchingPreset();
        const humanCount = LUDO_COLORS.filter(c => slotConfig[c] === 'human').length;
        const pcCount = LUDO_COLORS.filter(c => slotConfig[c] === 'pc').length;
        const isPureFriends = humanCount >= 2 && pcCount === 0;

        document.querySelectorAll('.preset-btn').forEach(b => {
            b.classList.toggle('selected', b.dataset.preset === matchedPreset);
        });
        if (friendsModeCard) {
            friendsModeCard.classList.toggle('selected', isPureFriends);
        }
        if (matchedPreset && matchedPreset.startsWith('pass')) {
            lastFriendPreset = matchedPreset;
        }

        document.querySelectorAll('.board-pick-btn').forEach(b => {
            b.classList.toggle('selected', b.dataset.theme === selectedTheme);
        });
        document.querySelectorAll('.diff-pick-btn').forEach(b => {
            b.classList.toggle('selected', b.dataset.diff === selectedDiff);
        });

        renderFriendNameInputs();
    }

    function applyPreset(presetKey) {
        const p = PRESETS[presetKey];
        if (!p) return;
        slotConfig = { ...p };
        if (presetKey.startsWith('pass')) {
            lastFriendPreset = presetKey;
        }
        syncSetupUI();
    }

    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            applyPreset(btn.dataset.preset);
        });
    });

    if (friendsCardHeader) {
        friendsCardHeader.addEventListener('click', () => {
            applyPreset(lastFriendPreset || 'pass2');
        });
        friendsCardHeader.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                applyPreset(lastFriendPreset || 'pass2');
            }
        });
    }

    // Cycle individual slot: human -> pc -> off -> human
    document.querySelectorAll('.slot-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const c = btn.dataset.slot;
            const order = ['human', 'pc', 'off'];
            const next = order[(order.indexOf(slotConfig[c] || 'off') + 1) % order.length];
            slotConfig[c] = next;
            syncSetupUI();
        });
    });

    // Board Theme Picker
    document.querySelectorAll('.board-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedTheme = btn.dataset.theme;
            syncSetupUI();
            if (renderer3d.setTheme) renderer3d.setTheme(selectedTheme);
        });
    });

    // Difficulty Picker
    document.querySelectorAll('.diff-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedDiff = btn.dataset.diff;
            syncSetupUI();
        });
    });

    // Resume / Discard Save buttons
    if (btnResume) btnResume.addEventListener('click', resumeSavedMatch);
    if (btnClearSave) btnClearSave.addEventListener('click', clearSavedMatch);

    // Match & Nav buttons
    document.getElementById('btn-start-match').addEventListener('click', startNewMatch);
    document.getElementById('btn-win-rematch').addEventListener('click', startNewMatch);
    document.getElementById('btn-win-menu').addEventListener('click', () => {
        stopTurnTimer();
        screenWin.style.display = 'none';
        hudTop.style.display = 'none';
        if (hudTopRoll) hudTopRoll.style.display = 'none';
        hudBottom.style.display = 'none';
        refreshResumeBanner();
        screenSetup.style.display = 'flex';
    });

    document.getElementById('btn-new-game').addEventListener('click', () => {
        if (aiTimer) clearTimeout(aiTimer);
        stopTurnTimer();
        saveCurrentMatch();
        hudTop.style.display = 'none';
        if (hudTopRoll) hudTopRoll.style.display = 'none';
        hudBottom.style.display = 'none';
        refreshResumeBanner();
        screenSetup.style.display = 'flex';
    });

    if (btnRoll) {
        btnRoll.addEventListener('click', () => {
            if (logic.phase === 'WAIT_ROLL' && logic.isHumanTurn()) triggerDiceRoll();
        });
    }

    if (btnRollTop) {
        btnRollTop.addEventListener('click', () => {
            if (logic.phase === 'WAIT_ROLL' && logic.isHumanTurn() && isTopSideColor(logic.getCurrentColor())) {
                triggerDiceRoll();
            }
        });
    }

    // Raycast hooks
    renderer3d.onPawnClicked = (pawnId) => {
        if (logic.phase !== 'WAIT_MOVE' || !logic.isHumanTurn()) return;
        const pawn = logic.pawns.find(p => p.id === pawnId);
        if (pawn) performPawnMove(pawn);
    };

    renderer3d.onDiceClicked = () => {
        if (logic.phase === 'WAIT_ROLL' && logic.isHumanTurn()) triggerDiceRoll();
    };

    // Camera Presets
    const camModes = ['top', 'isometric', 'low'];
    let camIdx = 0;
    document.getElementById('btn-cam-cycle').addEventListener('click', () => {
        camIdx = (camIdx + 1) % camModes.length;
        renderer3d.setCameraMode(camModes[camIdx]);
        showToast(`Camera: ${camModes[camIdx].toUpperCase()}`);
    });

    // Audio Toggle
    const btnSound = document.getElementById('btn-sound-toggle');
    btnSound.addEventListener('click', () => {
        const nextMuted = !audio.muted;
        audio.setMuted(nextMuted);
        btnSound.innerHTML = nextMuted ? SOUND_OFF_SVG : SOUND_ON_SVG;
        btnSound.classList.toggle('muted', nextMuted);
        showToast(nextMuted ? 'Sound Muted' : 'Sound On');
    });

    window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        if (e.code === 'Space') {
            e.preventDefault();
            if (logic.phase === 'WAIT_ROLL' && logic.isHumanTurn()) triggerDiceRoll();
        }
    });

    // Initial Setup Preview & Resume Banner Check
    syncSetupUI();
    refreshResumeBanner();
    logic.setupMatch({ red: 'human', green: 'pc', yellow: 'pc', blue: 'pc' }, 'custom', 'medium');
    if (renderer3d.setTheme) renderer3d.setTheme(selectedTheme);
    renderer3d.syncAllPawns();
    renderer3d.focusPlayerColor('red');

    // Main 60fps loop (updates 3D scene + 15s countdown timer)
    let lastTime = performance.now();
    function loop(now) {
        requestAnimationFrame(loop);
        const delta = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;
        updateTurnTimer(delta);
        renderer3d.update(delta);
        renderer3d.render();
    }
    requestAnimationFrame(loop);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLudoApp);
} else {
    initLudoApp();
}
