/**
 * Wooden 3D Ludo - Procedural Web Audio Sound Engine
 * Synthesizes authentic wooden dice rattles, pawn wood-taps, captures, and win fanfare.
 */

class LudoAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.unlocked = false;
        this.silentAudioEl = null;

        // Automatically unlock iOS WebKit AudioContext on the very first touch/click gesture
        const gestureUnlock = () => {
            this.unlock();
            if (this.unlocked) {
                window.removeEventListener('touchstart', gestureUnlock, true);
                window.removeEventListener('touchend', gestureUnlock, true);
                window.removeEventListener('pointerdown', gestureUnlock, true);
                window.removeEventListener('click', gestureUnlock, true);
            }
        };
        window.addEventListener('touchstart', gestureUnlock, true);
        window.addEventListener('touchend', gestureUnlock, true);
        window.addEventListener('pointerdown', gestureUnlock, true);
        window.addEventListener('click', gestureUnlock, true);
    }

    unlock() {
        // Tell iOS 17+ WebKit to use the 'playback' audio session so game SFX play even if Silent switch is on
        try {
            if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
                navigator.audioSession.type = 'playback';
            }
        } catch (e) {}

        // Play a tiny silent HTML5 <audio> clip once on user gesture to switch iOS audio session to playback
        if (!this.silentAudioEl) {
            try {
                const a = document.createElement('audio');
                a.setAttribute('playsinline', '');
                a.setAttribute('webkit-playsinline', '');
                a.preload = 'auto';
                // Minimal 1-sample silent PCM WAV
                a.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
                this.silentAudioEl = a;
                const playPromise = a.play();
                if (playPromise && playPromise.catch) playPromise.catch(() => {});
            } catch (e) {}
        }

        if (!this.ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) this.ctx = new Ctx();
        }
        if (this.ctx) {
            if (this.ctx.state !== 'running') {
                try {
                    const p = this.ctx.resume();
                    if (p && p.catch) p.catch(() => {});
                } catch (e) {}
            }
            if (!this.unlocked) {
                try {
                    // Play a 1-sample silent buffer synchronously to unlock iOS WebAudio hardware
                    const buf = this.ctx.createBuffer(1, 1, 22050);
                    const src = this.ctx.createBufferSource();
                    src.buffer = buf;
                    src.connect(this.ctx.destination);
                    src.start(0);
                    if (this.ctx.state === 'running') {
                        this.unlocked = true;
                    }
                } catch (e) {}
            }
        }
    }

    setMuted(m) {
        this.muted = m;
    }

    // Wooden click/clatter helper
    playWoodTap(freq = 320, volume = 0.36, duration = 0.06, delay = 0) {
        if (this.muted) return;
        this.unlock();
        if (!this.ctx) return;

        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + duration);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq * 1.4, now);
        filter.Q.setValueAtTime(2.6, now);

        const boostedVol = Math.min(0.85, volume * 1.45);
        gain.gain.setValueAtTime(boostedVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + duration + 0.01);
    }

    // Wooden dice rolling clatter sequence
    playDiceRoll() {
        if (this.muted) return;
        const hits = [0, 0.06, 0.13, 0.21, 0.30, 0.40, 0.51];
        hits.forEach((d, idx) => {
            const f = 260 + Math.random() * 180;
            const v = Math.max(0.08, 0.28 - idx * 0.025);
            this.playWoodTap(f, v, 0.055, d);
        });
    }

    // Pawn hop on wooden board
    playPawnHop(stepIdx = 0) {
        this.playWoodTap(360 + (stepIdx % 6) * 28, 0.22, 0.05, 0);
    }

    // Capture opponent pawn
    playCapture() {
        if (this.muted) return;
        this.playWoodTap(220, 0.35, 0.09, 0);
        this.playWoodTap(140, 0.32, 0.14, 0.06);
    }

    // Bonus 6 or Pawn reaching home chime
    playChime(high = false) {
        if (this.muted) return;
        this.unlock();
        if (!this.ctx) return;

        const notes = high ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
        const now = this.ctx.currentTime;
        notes.forEach((freq, i) => {
            const t = now + i * 0.065;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.18, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.24);
        });
    }

    // Victory fanfare
    playWin() {
        if (this.muted) return;
        this.unlock();
        if (!this.ctx) return;

        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        const now = this.ctx.currentTime;
        notes.forEach((freq, i) => {
            const t = now + i * 0.1;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.24, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.48);
        });
    }
}

window.ludoAudio = new LudoAudio();
