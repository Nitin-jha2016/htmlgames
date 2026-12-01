/**
 * CyberBreak 3D - Level Definitions & Architectures
 * 5 hand-crafted 3D levels with diverse layouts, brick types, themes, and mechanics
 */

const BRICK_TYPES = {
    EMPTY: 0,
    CYAN: 1,       // 1-hit standard
    MAGENTA: 2,    // 1-hit standard
    GOLD: 3,       // 1-hit high value
    LIME: 4,       // 1-hit standard
    ARMORED_2: 5,  // 2-hit reinforced
    ARMORED_3: 6,  // 3-hit heavy titanium
    EXPLOSIVE: 7,  // TNT chain reaction
    POWERUP: 8,    // Guaranteed power-up drop
    UNBREAKABLE: 9 // Obsidian indestructible barrier
};

const LEVEL_DEFINITIONS = [
    {
        id: 1,
        name: "Neon Dawn",
        subtitle: "Sector 01 - Grid Initialization",
        theme: {
            arenaColor: 0x0a192f,
            gridColor: 0x00f0ff,
            ambientLight: 0x223355,
            sunColor: 0x00e5ff
        },
        rows: 6,
        cols: 10,
        grid: [
            [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 2, 8, 2, 7, 7, 2, 8, 2, 1],
            [1, 3, 3, 3, 1, 1, 3, 3, 3, 1],
            [0, 1, 4, 4, 8, 8, 4, 4, 1, 0],
            [0, 0, 1, 2, 3, 3, 2, 1, 0, 0],
            [0, 0, 0, 1, 8, 8, 1, 0, 0, 0]
        ]
    },
    {
        id: 2,
        name: "Cyber Fortress",
        subtitle: "Sector 02 - Reinforced Bastion",
        theme: {
            arenaColor: 0x1f0f0a,
            gridColor: 0xff4100,
            ambientLight: 0x442211,
            sunColor: 0xffaa00
        },
        rows: 7,
        cols: 11,
        grid: [
            [5, 0, 5, 0, 5, 7, 5, 0, 5, 0, 5],
            [5, 5, 5, 5, 5, 6, 5, 5, 5, 5, 5],
            [2, 3, 8, 3, 2, 6, 2, 3, 8, 3, 2],
            [2, 7, 1, 7, 2, 6, 2, 7, 1, 7, 2],
            [5, 2, 2, 2, 5, 7, 5, 2, 2, 2, 5],
            [0, 5, 8, 5, 0, 8, 0, 5, 8, 5, 0],
            [0, 0, 5, 0, 0, 0, 0, 0, 5, 0, 0]
        ]
    },
    {
        id: 3,
        name: "Quantum Matrix",
        subtitle: "Sector 03 - Diamond Encryption",
        theme: {
            arenaColor: 0x061a14,
            gridColor: 0x00ff88,
            ambientLight: 0x113322,
            sunColor: 0x55ffaa
        },
        rows: 8,
        cols: 11,
        grid: [
            [0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 3, 8, 3, 0, 0, 0, 0],
            [0, 0, 0, 2, 5, 6, 5, 2, 0, 0, 0],
            [0, 0, 1, 9, 8, 7, 8, 9, 1, 0, 0],
            [0, 4, 5, 1, 9, 6, 9, 1, 5, 4, 0],
            [0, 0, 1, 9, 8, 7, 8, 9, 1, 0, 0],
            [0, 0, 0, 2, 5, 6, 5, 2, 0, 0, 0],
            [0, 0, 0, 0, 3, 8, 3, 0, 0, 0, 0]
        ]
    },
    {
        id: 4,
        name: "Vortex Cascade",
        subtitle: "Sector 04 - Multi-layered Core",
        theme: {
            arenaColor: 0x140a26,
            gridColor: 0xb537f2,
            ambientLight: 0x2e114d,
            sunColor: 0xe056fd
        },
        rows: 8,
        cols: 11,
        grid: [
            [6, 6, 7, 1, 1, 8, 1, 1, 7, 6, 6],
            [6, 5, 5, 3, 3, 7, 3, 3, 5, 5, 6],
            [7, 5, 2, 2, 8, 6, 8, 2, 2, 5, 7],
            [1, 3, 2, 9, 5, 7, 5, 9, 2, 3, 1],
            [1, 3, 8, 5, 6, 8, 6, 5, 8, 3, 1],
            [7, 5, 2, 9, 5, 7, 5, 9, 2, 5, 7],
            [6, 5, 5, 3, 3, 7, 3, 3, 5, 5, 6],
            [6, 6, 7, 1, 1, 8, 1, 1, 7, 6, 6]
        ]
    },
    {
        id: 5,
        name: "The Cyber Dreadnought",
        subtitle: "Sector 05 - Apex Flagship",
        theme: {
            arenaColor: 0x22050e,
            gridColor: 0xff0055,
            ambientLight: 0x3d0b19,
            sunColor: 0xff3366
        },
        rows: 9,
        cols: 11,
        grid: [
            [0, 0, 0, 0, 6, 7, 6, 0, 0, 0, 0],
            [0, 0, 0, 6, 6, 6, 6, 6, 0, 0, 0],
            [0, 6, 7, 5, 8, 6, 8, 5, 7, 6, 0],
            [6, 6, 5, 9, 6, 7, 6, 9, 5, 6, 6],
            [5, 8, 3, 3, 7, 8, 7, 3, 3, 8, 5],
            [5, 2, 9, 2, 6, 6, 6, 2, 9, 2, 5],
            [7, 1, 1, 1, 5, 7, 5, 1, 1, 1, 7],
            [6, 7, 0, 8, 6, 6, 6, 8, 0, 7, 6],
            [6, 0, 0, 0, 9, 0, 9, 0, 0, 0, 6]
        ]
    }
];

// Helper to count breakable bricks in a level
function countBreakableBricks(levelIndex) {
    const level = LEVEL_DEFINITIONS[levelIndex % LEVEL_DEFINITIONS.length];
    let count = 0;
    for (let r = 0; r < level.grid.length; r++) {
        for (let c = 0; c < level.grid[r].length; c++) {
            const val = level.grid[r][c];
            if (val > 0 && val !== BRICK_TYPES.UNBREAKABLE) {
                count++;
            }
        }
    }
    return count;
}

// Explicit global exposure
window.BRICK_TYPES = BRICK_TYPES;
window.LEVEL_DEFINITIONS = LEVEL_DEFINITIONS;
window.countBreakableBricks = countBreakableBricks;
