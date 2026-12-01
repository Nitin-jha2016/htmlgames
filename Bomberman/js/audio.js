/**
 * Bomberman '90s - Authentic 8-Bit / 16-Bit Retro Arcade Web Audio Synthesizer
 */

class BomberAudio {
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

    tone(freq, dur, type = 'square', gainVal = 0.14, delay = 0, freqEnd = null) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (freqEnd !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
        }
        g.gain.setValueAtTime(gainVal, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.01);
    }

    playStep(alt = false) {
        // Classic 90s Bomberman rapid "drrr" retro footstep tick
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        const f = alt ? 165 : 132;
        this.tone(f, 0.036, 'square', 0.065, 0, f * 0.72);
        this.tone(f * 2.1, 0.022, 'triangle', 0.04, 0, f * 1.4);
    }

    playBombPlace() {
        this.tone(240, 0.09, 'triangle', 0.22, 0, 110);
        this.tone(420, 0.05, 'square', 0.08, 0.02, 200);
    }

    playExplosion(big = false) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        const dur = big ? 0.52 : 0.36;
        const t = this.ctx.currentTime;

        // 1. Punchy filtered noise blast
        const bufSize = Math.floor(this.ctx.sampleRate * dur);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
            const env = Math.pow(1 - i / bufSize, 1.5);
            data[i] = (Math.random() * 2 - 1) * env;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(big ? 1600 : 1200, t);
        filter.frequency.exponentialRampToValueAtTime(120, t + dur);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(big ? 0.42 : 0.32, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(t);

        // 2. Deep sub-bass boom
        this.tone(130, dur * 0.85, 'sawtooth', big ? 0.24 : 0.18, 0, 32);
    }

    playPowerUp() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => this.tone(f, 0.11, 'square', 0.11, i * 0.055));
    }

    playEnemyDie() {
        this.tone(460, 0.08, 'square', 0.12, 0, 220);
        this.tone(680, 0.12, 'triangle', 0.14, 0.05, 980);
    }

    playBossHit() {
        this.tone(180, 0.16, 'sawtooth', 0.22, 0, 70);
        this.tone(720, 0.1, 'square', 0.12, 0.04, 320);
    }

    playDoorUnlock() {
        const notes = [392, 523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16, i * 0.07));
    }

    playDoorPenalty() {
        this.tone(310, 0.18, 'sawtooth', 0.18, 0, 140);
        this.tone(240, 0.24, 'sawtooth', 0.18, 0.14, 95);
    }

    playPlayerDie() {
        const notes = [493.88, 440, 392, 349.23, 293.66, 220, 146.83];
        notes.forEach((f, i) => this.tone(f, 0.14, 'sawtooth', 0.15, i * 0.095));
    }

    playStageClear() {
        const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
        const times = [0, 0.11, 0.22, 0.33, 0.46, 0.57, 0.72];
        notes.forEach((f, i) => this.tone(f, i === notes.length - 1 ? 0.42 : 0.12, 'square', 0.12, times[i]));
    }

    playGameOver() {
        const notes = [392, 369.99, 349.23, 329.63, 261.63];
        notes.forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.18, i * 0.22));
    }
}

window.bomberAudio = new BomberAudio();
