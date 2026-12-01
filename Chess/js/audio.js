/**
 * Royal Wooden Chess - Professional Procedural Web Audio Engine
 * Warm resonant wooden piece thuds, double capture clacks, castling slides, check chimes & victory fanfare.
 */

class ChessAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        return this.muted;
    }

    // Core resonant handcrafted wooden knock synthesizer
    playWoodKnock(timeOffset = 0, baseFreq = 195, gainAmt = 0.34, crispness = 1400) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        const t = this.ctx.currentTime + timeOffset;

        // 1. Warm hollow mahogany body thump
        const osc = this.ctx.createOscillator();
        const bodyGain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseFreq * 1.45, t);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, t + 0.065);
        bodyGain.gain.setValueAtTime(gainAmt, t);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        osc.connect(bodyGain);
        bodyGain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);

        // 2. Short bandpass-filtered transient wooden click
        const bufSize = Math.floor(this.ctx.sampleRate * 0.035);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(crispness, t);
        filter.Q.setValueAtTime(2.6, t);

        const clickGain = this.ctx.createGain();
        clickGain.gain.setValueAtTime(gainAmt * 0.85, t);
        clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

        noise.connect(filter);
        filter.connect(clickGain);
        clickGain.connect(this.ctx.destination);
        noise.start(t);
    }

    playSelect() {
        this.playWoodKnock(0, 340, 0.14, 2100);
    }

    playMove() {
        this.playWoodKnock(0, 205, 0.34, 1350);
    }

    playCapture() {
        // Heavier wooden knock + quick piece-take clack
        this.playWoodKnock(0, 175, 0.42, 1650);
        this.playWoodKnock(0.055, 250, 0.28, 1950);
    }

    playCastle() {
        // King lands, then Rook lands right beside it
        this.playWoodKnock(0, 190, 0.34, 1350);
        this.playWoodKnock(0.11, 225, 0.32, 1500);
    }

    playPromote() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        this.playMove();
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
            const t = this.ctx.currentTime + 0.04 + i * 0.065;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.14, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.26);
        });
    }

    playCheck() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        this.playWoodKnock(0, 185, 0.35, 1600);
        // Subtle royal brass/bell alert
        const t = this.ctx.currentTime + 0.03;
        [587.33, 880].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t + idx * 0.07);
            g.gain.setValueAtTime(0.16, t + idx * 0.07);
            g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.32);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t + idx * 0.07);
            osc.stop(t + idx * 0.07 + 0.35);
        });
    }

    playHint() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        [659.25, 987.77].forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t + i * 0.08);
            g.gain.setValueAtTime(0.12, t + i * 0.08);
            g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.24);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t + i * 0.08);
            osc.stop(t + i * 0.08 + 0.25);
        });
    }

    playWin() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((f, i) => {
            const t = this.ctx.currentTime + i * 0.1;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.18, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.5);
        });
    }

    playDraw() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        [440, 392, 349.23].forEach((f, i) => {
            const t = this.ctx.currentTime + i * 0.12;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.14, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.36);
        });
    }
}

window.chessAudio = new ChessAudio();
