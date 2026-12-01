/**
 * CyberBreak 3D - High Scores & Leaderboard System
 * Persistent storage, rich statistics, player ranks, and achievements
 */

class LeaderboardManager {
    constructor() {
        this.STORAGE_KEY = 'cyberbreak_leaderboard_v1';
        this.STATS_KEY = 'cyberbreak_player_stats_v1';
        this.PROFILE_KEY = 'cyberbreak_player_profile_v1';

        this.defaultScores = [
            { id: 'seed_1', name: 'NEO_BREAKER', score: 48500, level: 5, maxCombo: 14, date: '2026-11-10T12:00:00Z', badge: '👑 Legend' },
            { id: 'seed_2', name: 'CYBER_NINJA', score: 39200, level: 5, maxCombo: 11, date: '2026-11-11T15:30:00Z', badge: '⚡ Master' },
            { id: 'seed_3', name: 'VORTEX_99', score: 31800, level: 4, maxCombo: 9, date: '2026-11-12T09:15:00Z', badge: '🔥 Elite' },
            { id: 'seed_4', name: 'SYNTH_WAVE', score: 26400, level: 4, maxCombo: 8, date: '2026-11-12T18:40:00Z', badge: '💎 Pro' },
            { id: 'seed_5', name: 'GLITCH_GOD', score: 21900, level: 3, maxCombo: 7, date: '2026-11-13T08:20:00Z', badge: '💎 Pro' },
            { id: 'seed_6', name: 'RETRO_QUEEN', score: 17500, level: 3, maxCombo: 6, date: '2026-11-13T10:05:00Z', badge: '⭐ Veteran' },
            { id: 'seed_7', name: 'BYTE_RUNNER', score: 14200, level: 2, maxCombo: 5, date: '2026-11-13T11:45:00Z', badge: '⭐ Veteran' },
            { id: 'seed_8', name: 'PIXEL_PUNK', score: 11000, level: 2, maxCombo: 4, date: '2026-11-13T12:10:00Z', badge: '🚀 Rookie' }
        ];

        this.init();
    }

    init() {
        this.scores = this.loadScores();
        this.stats = this.loadStats();
        this.profile = this.loadProfile();
        this.syncWithServer();
    }

    async syncWithServer() {
        try {
            const resp = await fetch('/api/leaderboard', { cache: 'no-store' });
            if (resp.ok) {
                const srvScores = await resp.json();
                if (Array.isArray(srvScores) && srvScores.length > 0) {
                    // Merge and deduplicate by id
                    const map = new Map();
                    [...srvScores, ...this.scores].forEach(item => {
                        if (item && item.id) map.set(item.id, item);
                    });
                    this.scores = Array.from(map.values()).sort((a, b) => b.score - a.score).slice(0, 50);
                    this.saveScores();
                }
            }
        } catch (e) {
            // Running as file:// or without server.py - silently fall back to localStorage
        }
    }

    loadScores() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEY);
            if (data) {
                const parsed = JSON.parse(data);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (e) {
            console.error('Failed to load leaderboard scores:', e);
        }
        return [...this.defaultScores];
    }

    saveScores() {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.scores));
        } catch (e) {
            console.error('Failed to save scores:', e);
        }
    }

    loadProfile() {
        try {
            const data = localStorage.getItem(this.PROFILE_KEY);
            if (data) return JSON.parse(data);
        } catch (e) {}
        return {
            name: 'PLAYER_ONE',
            avatar: '🚀',
            createdAt: new Date().toISOString()
        };
    }

    saveProfile(profile) {
        this.profile = { ...this.profile, ...profile };
        try {
            localStorage.setItem(this.PROFILE_KEY, JSON.stringify(this.profile));
        } catch (e) {}
    }

    loadStats() {
        try {
            const data = localStorage.getItem(this.STATS_KEY);
            if (data) return JSON.parse(data);
        } catch (e) {}
        return {
            gamesPlayed: 0,
            totalBricksDestroyed: 0,
            highestScore: 0,
            highestCombo: 0,
            totalScore: 0,
            levelsCompleted: 0,
            achievements: {}
        };
    }

    saveStats() {
        try {
            localStorage.setItem(this.STATS_KEY, JSON.stringify(this.stats));
        } catch (e) {}
    }

    isHighScore(score) {
        if (score <= 0) return false;
        if (this.scores.length < 10) return true;
        return score > this.scores[this.scores.length - 1].score;
    }

    getRank(score) {
        const sorted = [...this.scores].sort((a, b) => b.score - a.score);
        const index = sorted.findIndex(s => score >= s.score);
        return index === -1 ? sorted.length + 1 : index + 1;
    }

    addScore({ name, score, level, maxCombo, timeSeconds, bricksDestroyed }) {
        const playerName = (name || this.profile.name || 'ANON').trim().toUpperCase().substring(0, 14);
        
        // Update player profile name
        this.saveProfile({ name: playerName });

        const entry = {
            id: 'run_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            name: playerName,
            score: Math.round(score),
            level: level || 1,
            maxCombo: maxCombo || 1,
            timeSeconds: timeSeconds || 0,
            bricksDestroyed: bricksDestroyed || 0,
            date: new Date().toISOString(),
            isPlayer: true
        };

        // Determine badge based on score rank
        if (entry.score >= 40000) entry.badge = '👑 Legend';
        else if (entry.score >= 30000) entry.badge = '⚡ Master';
        else if (entry.score >= 20000) entry.badge = '🔥 Elite';
        else if (entry.score >= 10000) entry.badge = '💎 Pro';
        else entry.badge = '⭐ Veteran';

        this.scores.push(entry);
        this.scores.sort((a, b) => b.score - a.score);
        
        // Keep top 50 in storage
        if (this.scores.length > 50) {
            this.scores = this.scores.slice(0, 50);
        }
        this.saveScores();

        // Async background sync with server API if available
        fetch('/api/leaderboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry)
        }).catch(() => {});

        // Update overall player stats
        this.stats.gamesPlayed++;
        this.stats.totalBricksDestroyed += (bricksDestroyed || 0);
        this.stats.totalScore += score;
        if (score > this.stats.highestScore) this.stats.highestScore = score;
        if (maxCombo > this.stats.highestCombo) this.stats.highestCombo = maxCombo;
        this.saveStats();

        return entry;
    }

    getScores(tab = 'all') {
        const sorted = [...this.scores].sort((a, b) => b.score - a.score);
        if (tab === 'player') {
            return sorted.filter(s => s.isPlayer);
        }
        if (tab === 'today') {
            const todayStr = new Date().toISOString().slice(0, 10);
            return sorted.filter(s => s.date && s.date.startsWith(todayStr));
        }
        return sorted.slice(0, 15);
    }

    resetAll() {
        this.scores = [...this.defaultScores];
        this.stats = {
            gamesPlayed: 0,
            totalBricksDestroyed: 0,
            highestScore: 0,
            highestCombo: 0,
            totalScore: 0,
            levelsCompleted: 0,
            achievements: {}
        };
        this.saveScores();
        this.saveStats();
    }

    exportJSON() {
        return JSON.stringify({
            scores: this.scores,
            stats: this.stats,
            profile: this.profile,
            version: 1
        }, null, 2);
    }

    importJSON(jsonString) {
        try {
            const data = JSON.parse(jsonString);
            if (data.scores && Array.isArray(data.scores)) {
                this.scores = data.scores;
                this.saveScores();
            }
            if (data.stats) {
                this.stats = data.stats;
                this.saveStats();
            }
            if (data.profile) {
                this.profile = data.profile;
                this.saveProfile(data.profile);
            }
            return true;
        } catch (e) {
            console.error('Failed to import JSON data:', e);
            return false;
        }
    }
}

// Global singleton instance
window.leaderboardManager = new LeaderboardManager();
