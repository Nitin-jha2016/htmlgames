/**
 * CyberBreak 3D - Procedural Web Audio Engine
 * Pure procedural synthesis using HTML5 Web Audio API
 * No external sound assets required - guaranteed 0% loading failure rate
 */

class SoundEngine {
    constructor() {
        this.ctx = null;
        this.isMuted = false;
        this.sfxVolume = 0.7;
        this.musicVolume = 0.4;
        this.musicRunning = false;
        this.musicInterval = null;
        this.step = 0;
        this.initialized = false;
        this.unlocked = false;
        this.silentAudioEl = null;

        // Load user audio preferences
        this.loadSettings();
    }

    init() {
        if (this.initialized && this.ctx) return;
        try {
            // iOS 17+ Safari: force media playback channel so audio works even with Silent Switch ON
            if (typeof navigator !== 'undefined' && navigator.audioSession) {
                try {
                    navigator.audioSession.type = 'playback';
                } catch (e) {}
            }
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
                this.initialized = true;
            }
        } catch (e) {
            console.warn('Web Audio API not supported in this browser.', e);
        }
    }

    // Must be called synchronously inside a touchstart / touchend / pointerdown / click handler on mobile
    unlock() {
        // Fast zero-cost exit once already unlocked and running (prevents touch hitching!)
        if (this.unlocked && this.ctx && this.ctx.state === 'running') return;

        this.init();
        if (!this.ctx) return;

        // 1. Resume AudioContext if suspended or iOS-interrupted
        if (this.ctx.state !== 'running') {
            try {
                const p = this.ctx.resume();
                if (p && p.catch) p.catch(() => {});
            } catch (e) {}
        }

        // 2. Play 1-sample silent Web Audio buffer to unlock iOS WebKit audio hardware
        try {
            const buffer = this.ctx.createBuffer(1, 1, 22050);
            const source = this.ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(this.ctx.destination);
            if (source.start) source.start(0);
            else if (source.noteOn) source.noteOn(0);
        } catch (e) {}

        // 3. Play tiny silent HTML5 <audio> WAV on first touch so iOS switches to Media Playback channel
        if (!this.unlocked) {
            this.unlocked = true;
            try {
                if (!this.silentAudioEl && typeof Audio !== 'undefined') {
                    // Valid 44-byte silent mono PCM WAV
                    const silentWav = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
                    this.silentAudioEl = new Audio(silentWav);
                    this.silentAudioEl.setAttribute('playsinline', 'true');
                    this.silentAudioEl.volume = 0.01;
                }
                if (this.silentAudioEl) {
                    const p = this.silentAudioEl.play();
                    if (p && p.catch) p.catch(() => {});
                }
            } catch (e) {}
        }
    }

    ensureContext() {
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state !== 'running') {
            try {
                const p = this.ctx.resume();
                if (p && p.catch) p.catch(() => {});
            } catch (e) {}
        }
    }

    loadSettings() {
        try {
            const savedMute = localStorage.getItem('cyberbreak_muted');
            if (savedMute !== null) this.isMuted = savedMute === 'true';
            
            const savedSfx = localStorage.getItem('cyberbreak_sfx_vol');
            if (savedSfx !== null) this.sfxVolume = parseFloat(savedSfx);
            
            const savedMusic = localStorage.getItem('cyberbreak_music_vol');
            if (savedMusic !== null) this.musicVolume = parseFloat(savedMusic);
        } catch (e) {
            // LocalStorage might be disabled
        }
    }

    saveSettings() {
        try {
            localStorage.setItem('cyberbreak_muted', this.isMuted);
            localStorage.setItem('cyberbreak_sfx_vol', this.sfxVolume);
            localStorage.setItem('cyberbreak_music_vol', this.musicVolume);
        } catch (e) {}
    }

    setMuted(muted) {
        this.isMuted = muted;
        this.saveSettings();
        if (this.isMuted && this.musicRunning) {
            this.stopMusic();
        }
    }

    setSfxVolume(vol) {
        this.sfxVolume = Math.max(0, Math.min(1, vol));
        this.saveSettings();
    }

    setMusicVolume(vol) {
        this.musicVolume = Math.max(0, Math.min(1, vol));
        this.saveSettings();
    }

    // Helper to create panned stereo nodes if available
    createPanner(pan = 0) {
        if (!this.ctx) return null;
        if (this.ctx.createStereoPanner) {
            const panner = this.ctx.createStereoPanner();
            panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime);
            return panner;
        }
        return null;
    }

    // Brick Bounce Sound - Pitch scales with combo
    playBounce(combo = 1, pan = 0) {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const panner = this.createPanner(pan);

        // Musical scale progression based on combo
        const baseFreq = 380;
        const semiTones = Math.min(24, combo * 2);
        const freq = baseFreq * Math.pow(1.05946, semiTones);

        osc.type = combo > 4 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.3, now + 0.08);

        const vol = 0.25 * this.sfxVolume;
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        if (panner) {
            osc.connect(gain);
            gain.connect(panner);
            panner.connect(this.ctx.destination);
        } else {
            osc.connect(gain);
            gain.connect(this.ctx.destination);
        }

        osc.start(now);
        osc.stop(now + 0.13);
    }

    // Paddle Hit - Satisfying punchy metallic ping
    playPaddleHit(pan = 0) {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        
        // Low punch oscillator
        const oscLow = this.ctx.createOscillator();
        const gainLow = this.ctx.createGain();
        oscLow.type = 'triangle';
        oscLow.frequency.setValueAtTime(140, now);
        oscLow.frequency.exponentialRampToValueAtTime(60, now + 0.12);
        gainLow.gain.setValueAtTime(0.35 * this.sfxVolume, now);
        gainLow.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        // Metallic harmonic
        const oscHigh = this.ctx.createOscillator();
        const gainHigh = this.ctx.createGain();
        oscHigh.type = 'sine';
        oscHigh.frequency.setValueAtTime(560, now);
        oscHigh.frequency.exponentialRampToValueAtTime(320, now + 0.09);
        gainHigh.gain.setValueAtTime(0.2 * this.sfxVolume, now);
        gainHigh.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

        const panner = this.createPanner(pan);
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(1.0, now);

        oscLow.connect(gainLow);
        oscHigh.connect(gainHigh);
        gainLow.connect(master);
        gainHigh.connect(master);

        if (panner) {
            master.connect(panner);
            panner.connect(this.ctx.destination);
        } else {
            master.connect(this.ctx.destination);
        }

        oscLow.start(now);
        oscHigh.start(now);
        oscLow.stop(now + 0.13);
        oscHigh.stop(now + 0.13);
    }

    // Wall Bounce
    playWallHit(pan = 0) {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const panner = this.createPanner(pan);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.07);

        gain.gain.setValueAtTime(0.2 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        if (panner) {
            osc.connect(gain);
            gain.connect(panner);
            panner.connect(this.ctx.destination);
        } else {
            osc.connect(gain);
            gain.connect(this.ctx.destination);
        }

        osc.start(now);
        osc.stop(now + 0.09);
    }

    // Brick Break - Crisp shattering crunch
    playBrickBreak(isHard = false) {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const duration = isHard ? 0.22 : 0.15;

        // White noise burst
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        // Bandpass filter for crystal/glass shatter
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isHard ? 800 : 1800, now);
        filter.Q.setValueAtTime(2.5, now);
        filter.frequency.exponentialRampToValueAtTime(400, now + duration);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.3 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        noise.start(now);
    }

    // Explosion - TNT chain reaction deep thunder
    playExplosion() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const duration = 0.6;

        // Noise rumble
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(350, now);
        filter.frequency.exponentialRampToValueAtTime(40, now + duration);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.6 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        // Sub bass drop
        const sub = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(110, now);
        sub.frequency.exponentialRampToValueAtTime(25, now + 0.45);
        subGain.gain.setValueAtTime(0.5 * this.sfxVolume, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        sub.connect(subGain);
        subGain.connect(this.ctx.destination);

        noise.start(now);
        sub.start(now);
        sub.stop(now + 0.5);
    }

    // Power-up Spawn
    playPowerupSpawn() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1040, now + 0.1);

        gain.gain.setValueAtTime(0.2 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.16);
    }

    // Speed Overdrive Tier Escalation Cue
    playSpeedBoost(tier = 1) {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const base = tier === 3 ? 660 : (tier === 2 ? 520 : 420);
        const freqs = [base, base * 1.25, base * 1.5, base * 2.0];

        freqs.forEach((f, i) => {
            const start = now + i * 0.045;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(f, start);
            osc.frequency.exponentialRampToValueAtTime(f * 1.15, start + 0.12);

            gain.gain.setValueAtTime(0.18 * this.sfxVolume, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(start);
            osc.stop(start + 0.15);
        });
    }

    // Power-up Collected - Glorious multi-tone arpeggio
    playPowerupCollect() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
        const now = this.ctx.currentTime;

        notes.forEach((freq, idx) => {
            const start = now + idx * 0.045;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.25 * this.sfxVolume, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start);
            osc.stop(start + 0.13);
        });
    }

    // Laser Cannon Fire
    playLaserFire() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);

        gain.gain.setValueAtTime(0.22 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.13);
    }

    // Ball Lost
    playBallLost() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.4);

        gain.gain.setValueAtTime(0.3 * this.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.46);
    }

    // Level Win Fanfare
    playLevelWin() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const chords = [
            [523.25, 659.25], // C5, E5
            [587.33, 698.46], // D5, F5
            [659.25, 783.99], // E5, G5
            [783.99, 1046.50] // G5, C6
        ];
        const now = this.ctx.currentTime;

        chords.forEach((chord, step) => {
            const start = now + step * 0.12;
            chord.forEach(freq => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, start);

                const dur = step === 3 ? 0.5 : 0.14;
                gain.gain.setValueAtTime(0.28 * this.sfxVolume, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

                osc.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(start);
                osc.stop(start + dur + 0.05);
            });
        });
    }

    // Game Over Theme
    playGameOver() {
        if (this.isMuted || !this.sfxVolume) return;
        this.ensureContext();
        if (!this.ctx) return;

        const notes = [330, 311, 293, 261]; // E4, Eb4, D4, C4
        const now = this.ctx.currentTime;

        notes.forEach((freq, idx) => {
            const start = now + idx * 0.22;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.2 * this.sfxVolume, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start);
            osc.stop(start + 0.3);
        });
    }

    // Procedural Synthwave Background Beat
    startMusic() {
        if (this.musicRunning || this.isMuted) return;
        this.ensureContext();
        if (!this.ctx) return;

        this.musicRunning = true;
        this.step = 0;
        
        // 124 BPM, 16th notes = ~121ms per step
        const stepInterval = 125;
        
        // Mobile-audible Synth Bassline (A2-G2 range so phone speakers reproduce it clearly)
        const bassNotes = [110, 110, 130.8, 146.8, 87.3, 87.3, 98.0, 82.4];
        const arpeggio = [220, 330, 440, 523.25, 440, 330, 261.6, 330];

        this.musicInterval = setInterval(() => {
            if (!this.musicRunning || this.isMuted || this.musicVolume <= 0) return;
            if (!this.ctx || this.ctx.state !== 'running') return;

            const now = this.ctx.currentTime;
            const currentStep = this.step % 16;
            
            // Kick drum on beats 0, 4, 8, 12
            if (currentStep % 4 === 0) {
                const kick = this.ctx.createOscillator();
                const kickGain = this.ctx.createGain();
                kick.type = 'sine';
                kick.frequency.setValueAtTime(130, now);
                kick.frequency.exponentialRampToValueAtTime(35, now + 0.08);
                kickGain.gain.setValueAtTime(0.4 * this.musicVolume, now);
                kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
                kick.connect(kickGain);
                kickGain.connect(this.ctx.destination);
                kick.start(now);
                kick.stop(now + 0.1);
            }

            // Hi-hat on every 2nd 16th note
            if (currentStep % 2 === 1) {
                const hatFilter = this.ctx.createBiquadFilter();
                hatFilter.type = 'highpass';
                hatFilter.frequency.setValueAtTime(7000, now);
                
                const bufferSize = this.ctx.sampleRate * 0.03;
                const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
                const d = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) d[i] = Math.random() * 2 - 1;

                const noise = this.ctx.createBufferSource();
                noise.buffer = buffer;
                const hatGain = this.ctx.createGain();
                hatGain.gain.setValueAtTime(0.08 * this.musicVolume, now);
                hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

                noise.connect(hatFilter);
                hatFilter.connect(hatGain);
                hatGain.connect(this.ctx.destination);
                noise.start(now);
            }

            // Synth bassline on every 2nd step
            if (currentStep % 2 === 0) {
                const noteIdx = Math.floor(currentStep / 2) % bassNotes.length;
                const bassFreq = bassNotes[noteIdx];
                const bass = this.ctx.createOscillator();
                const bassFilter = this.ctx.createBiquadFilter();
                const bassGain = this.ctx.createGain();

                bass.type = 'sawtooth';
                bass.frequency.setValueAtTime(bassFreq, now);

                bassFilter.type = 'lowpass';
                bassFilter.frequency.setValueAtTime(900, now);

                bassGain.gain.setValueAtTime(0.24 * this.musicVolume, now);
                bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

                bass.connect(bassFilter);
                bassFilter.connect(bassGain);
                bassGain.connect(this.ctx.destination);

                bass.start(now);
                bass.stop(now + 0.15);
            }

            // Arpeggio sparkle
            if (currentStep % 2 === 1 && Math.random() > 0.25) {
                const arpFreq = arpeggio[currentStep % arpeggio.length];
                const arp = this.ctx.createOscillator();
                const arpGain = this.ctx.createGain();

                arp.type = 'triangle';
                arp.frequency.setValueAtTime(arpFreq, now);

                arpGain.gain.setValueAtTime(0.14 * this.musicVolume, now);
                arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

                arp.connect(arpGain);
                arpGain.connect(this.ctx.destination);

                arp.start(now);
                arp.stop(now + 0.11);
            }

            this.step++;
        }, stepInterval);
    }

    stopMusic() {
        this.musicRunning = false;
        if (this.musicInterval) {
            clearInterval(this.musicInterval);
            this.musicInterval = null;
        }
    }
}

// Global singleton instance
window.soundEngine = new SoundEngine();
