/**
 * Bomberman '90s - 10 Multi-World Stages, Classic Enemies & Power-Up Tables
 */

const BOMBER_WORLDS = {
    meadow: {
        name: 'World 1: Classic Meadow',
        floorA: '#4aad4e',
        floorB: '#3f9c43',
        pillarTop: '#d8e1eb',
        pillarBody: '#9aa7b8',
        pillarDark: '#526071',
        brickMain: '#dc683c',
        brickLight: '#f38c63',
        brickMortar: '#6e3018'
    },
    magma: {
        name: 'World 2: Magma Fortress',
        floorA: '#3b2420',
        floorB: '#321e1a',
        pillarTop: '#6b7280',
        pillarBody: '#4b5563',
        pillarDark: '#1f2937',
        brickMain: '#b93815',
        brickLight: '#ef5b25',
        brickMortar: '#3d0e04'
    },
    crypt: {
        name: 'World 3: Haunted Crypt',
        floorA: '#2c2246',
        floorB: '#241c3b',
        pillarTop: '#8e82b5',
        pillarBody: '#5b4f82',
        pillarDark: '#261e40',
        brickMain: '#6d4c7d',
        brickLight: '#936ea6',
        brickMortar: '#2c1836'
    },
    citadel: {
        name: 'World 4: Cyber Citadel',
        floorA: '#132742',
        floorB: '#0f2038',
        pillarTop: '#38bdf8',
        pillarBody: '#0284c7',
        pillarDark: '#0c4a6e',
        brickMain: '#334155',
        brickLight: '#64748b',
        brickMortar: '#0f172a'
    }
};

// Classic 90s Enemy Roster
const ENEMY_TYPES = {
    ballom: {
        id: 'ballom', name: 'Ballom', color: '#f97316', accent: '#fed7aa',
        speed: 1.55, score: 100, hp: 1, smart: 0.1, wallPass: false, isBoss: false
    },
    onil: {
        id: 'onil', name: 'Onil', color: '#3b82f6', accent: '#bfdbfe',
        speed: 2.15, score: 200, hp: 1, smart: 0.45, wallPass: false, isBoss: false
    },
    dahl: {
        id: 'dahl', name: 'Dahl', color: '#eab308', accent: '#fef08a',
        speed: 2.55, score: 400, hp: 1, smart: 0.55, wallPass: false, isBoss: false
    },
    minvo: {
        id: 'minvo', name: 'Minvo', color: '#ef4444', accent: '#fecaca',
        speed: 2.75, score: 800, hp: 1, smart: 0.8, wallPass: false, isBoss: false
    },
    ovapi: {
        id: 'ovapi', name: 'Ovapi', color: '#a855f7', accent: '#e9d5ff',
        speed: 1.95, score: 1000, hp: 1, smart: 0.65, wallPass: true, isBoss: false
    },
    pontan: {
        id: 'pontan', name: 'Pontan', color: '#facc15', accent: '#ffffff',
        speed: 3.45, score: 4000, hp: 1, smart: 0.9, wallPass: true, isBoss: false
    },
    boss_mecha: {
        id: 'boss_mecha', name: 'MECHA-BOMBER', color: '#dc2626', accent: '#fde047',
        speed: 2.0, score: 5000, hp: 5, smart: 0.85, wallPass: false, isBoss: true, dropBombs: true
    },
    boss_emperor: {
        id: 'boss_emperor', name: 'DARK EMPEROR', color: '#7c3aed', accent: '#38bdf8',
        speed: 2.35, score: 10000, hp: 8, smart: 0.92, wallPass: false, isBoss: true, dropBombs: true
    }
};

// Classic 90s Power-Up Catalog
const POWERUP_TYPES = {
    bomb:      { id: 'bomb',      label: 'BOMB +1',   short: '+B',  bg: '#1e3a8a', fg: '#ffffff', desc: 'Place an extra bomb at once!' },
    fire:      { id: 'fire',      label: 'FIRE +1',   short: '+F',  bg: '#dc2626', fg: '#fef08a', desc: 'Longer cross explosion blast!' },
    speed:     { id: 'speed',     label: 'SKATES',    short: 'SPD', bg: '#0284c7', fg: '#ffffff', desc: 'Faster running speed!' },
    detonator: { id: 'detonator', label: 'DETONATOR', short: 'DET', bg: '#ca8a04', fg: '#111827', desc: 'Press X / DET to detonate bombs manually!' },
    bombpass:  { id: 'bombpass',  label: 'BOMB PASS', short: 'BP',  bg: '#15803d', fg: '#ffffff', desc: 'Walk straight over placed bombs!' },
    wallpass:  { id: 'wallpass',  label: 'WALL PASS', short: 'WP',  bg: '#7e22ce', fg: '#ffffff', desc: 'Phase right through soft brick walls!' },
    vest:      { id: 'vest',      label: 'FLAME VEST',short: 'SHD', bg: '#ea580c', fg: '#fef08a', desc: '18s immunity to bomb flames!' },
    freebee:   { id: 'freebee',   label: 'FREE BEE',  short: '🐝',  bg: '#facc15', fg: '#111827', desc: '15s Invincibility! Enemies flee & cannot touch you!' },
    superbee:  { id: 'superbee',  label: 'SUPER BEE', short: '⚡🐝', bg: '#f59e0b', fg: '#ffffff', desc: 'Next Bomb blasts ENTIRE ROW & COLUMN + breaks ALL walls!' }
};

// 10 Authentic Escalating Stages (Stages 5 & 10 are Boss Arenas!)
const BOMBER_STAGES = [
    {
        stage: 1, world: 'meadow', title: 'STAGE 1-1: GREEN MAZE',
        timeLimit: 200, brickDensity: 0.34,
        enemies: ['ballom', 'ballom', 'ballom', 'ballom'],
        powerups: ['fire', 'bomb', 'freebee']
    },
    {
        stage: 2, world: 'meadow', title: 'STAGE 1-2: BRICK GARDEN',
        timeLimit: 200, brickDensity: 0.38,
        enemies: ['ballom', 'ballom', 'ballom', 'onil', 'onil'],
        powerups: ['bomb', 'speed', 'fire']
    },
    {
        stage: 3, world: 'meadow', title: 'STAGE 1-3: DETONATOR FIELD',
        timeLimit: 200, brickDensity: 0.40,
        enemies: ['ballom', 'onil', 'onil', 'dahl', 'dahl'],
        powerups: ['detonator', 'fire', 'freebee']
    },
    {
        stage: 4, world: 'magma', title: 'STAGE 2-1: LAVA CORRIDOR',
        timeLimit: 200, brickDensity: 0.42,
        enemies: ['onil', 'onil', 'dahl', 'dahl', 'minvo'],
        powerups: ['fire', 'bombpass', 'speed']
    },
    {
        stage: 5, world: 'magma', title: 'STAGE 2-2: BOSS — MECHA-BOMBER',
        timeLimit: 220, brickDensity: 0.22, isBossStage: true,
        enemies: ['boss_mecha', 'onil', 'onil'],
        powerups: ['fire', 'bomb', 'vest']
    },
    {
        stage: 6, world: 'crypt', title: 'STAGE 3-1: PHANTOM HALLS',
        timeLimit: 200, brickDensity: 0.44,
        enemies: ['dahl', 'dahl', 'minvo', 'ovapi', 'ovapi'],
        powerups: ['wallpass', 'fire', 'bomb']
    },
    {
        stage: 7, world: 'crypt', title: 'STAGE 3-2: SHADOW LABYRINTH',
        timeLimit: 200, brickDensity: 0.46,
        enemies: ['onil', 'minvo', 'minvo', 'ovapi', 'ovapi'],
        powerups: ['detonator', 'speed', 'vest']
    },
    {
        stage: 8, world: 'crypt', title: 'STAGE 3-3: CURSED VAULT',
        timeLimit: 200, brickDensity: 0.45,
        enemies: ['dahl', 'minvo', 'minvo', 'ovapi', 'ovapi', 'ovapi'],
        powerups: ['fire', 'bomb', 'bombpass']
    },
    {
        stage: 9, world: 'citadel', title: 'STAGE 4-1: CYBER GAUNTLET',
        timeLimit: 200, brickDensity: 0.44,
        enemies: ['minvo', 'minvo', 'minvo', 'ovapi', 'ovapi', 'dahl'],
        powerups: ['fire', 'bomb', 'wallpass', 'vest']
    },
    {
        stage: 10, world: 'citadel', title: 'FINAL STAGE: DARK EMPEROR',
        timeLimit: 240, brickDensity: 0.24, isBossStage: true,
        enemies: ['boss_emperor', 'minvo', 'ovapi'],
        powerups: ['fire', 'bomb', 'detonator', 'vest']
    }
];

window.BOMBER_WORLDS = BOMBER_WORLDS;
window.ENEMY_TYPES = ENEMY_TYPES;
window.POWERUP_TYPES = POWERUP_TYPES;
window.BOMBER_STAGES = BOMBER_STAGES;
