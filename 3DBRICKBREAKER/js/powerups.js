/**
 * CyberBreak 3D - Power-Up System
 * 3D Falling capsules, active buffs, timers, laser weaponry, and shields
 */

const POWERUP_TYPES = {
    MULTIBALL: {
        id: 'MULTIBALL',
        name: 'Multi-Ball',
        icon: '💥',
        color: 0xff00ff,
        duration: 0, // Instant
        desc: 'Splits all balls into 3!'
    },
    LASER: {
        id: 'LASER',
        name: 'Laser Cannons',
        icon: '⚡',
        color: 0x00f0ff,
        duration: 12, // 12 seconds
        desc: 'Twin blaster cannons activated! Space or Click to fire.'
    },
    EXPAND: {
        id: 'EXPAND',
        name: 'Wide Paddle',
        icon: '📏',
        color: 0x00ff88,
        duration: 14,
        desc: 'Paddle width increased by 45%'
    },
    FIREBALL: {
        id: 'FIREBALL',
        name: 'Fireball',
        icon: '🔥',
        color: 0xff5500,
        duration: 10,
        desc: 'Ball blasts through bricks without bouncing!'
    },
    SHIELD: {
        id: 'SHIELD',
        name: 'Safety Barrier',
        icon: '🛡️',
        color: 0x3399ff,
        duration: 25,
        desc: 'Energy floor prevents 1 ball loss'
    },
    SLOW: {
        id: 'SLOW',
        name: 'Slow Motion',
        icon: '⏳',
        color: 0xffee00,
        duration: 12,
        desc: 'Ball speed reduced for precision'
    },
    STICKY: {
        id: 'STICKY',
        name: 'Magnet Paddle',
        icon: '🧲',
        color: 0xbf00ff,
        duration: 14,
        desc: 'Catches ball for aimed relaunch'
    },
    LIFE: {
        id: 'LIFE',
        name: 'Extra Life',
        icon: '❤️',
        color: 0xff1493,
        duration: 0,
        desc: '+1 Life Restored'
    }
};

class PowerUpManager {
    constructor(scene, soundEngine, particleEngine) {
        this.scene = scene;
        this.soundEngine = soundEngine;
        this.particles = particleEngine;

        this.fallingPickups = [];
        this.activeBuffs = new Map(); // typeId -> { remainingTime, totalDuration }
        this.lasers = []; // active laser projectiles fired from paddle
        
        // Shield mesh at arena bottom
        this.shieldMesh = null;
        this.initShield();
    }

    initShield() {
        const geom = new THREE.BoxGeometry(24, 0.4, 0.8);
        const mat = new THREE.MeshLambertMaterial({
            color: 0x00ccff,
            emissive: 0x0066aa,
            emissiveIntensity: 0.8,
            transparent: true,
            opacity: 0.75
        });
        this.shieldMesh = new THREE.Mesh(geom, mat);
        this.shieldMesh.position.set(0, 0, 14.5);
        this.shieldMesh.visible = false;
        this.scene.add(this.shieldMesh);
    }

    // Spawn falling 3D capsule from destroyed brick
    spawnPickup(position, forcedType = null) {
        let typeKey = forcedType;
        if (!typeKey) {
            const keys = Object.keys(POWERUP_TYPES);
            // Weighted selection (Life is slightly rarer)
            const weights = [
                'MULTIBALL', 'MULTIBALL',
                'LASER', 'LASER',
                'EXPAND', 'EXPAND',
                'FIREBALL',
                'SHIELD', 'SHIELD',
                'SLOW',
                'STICKY',
                'LIFE'
            ];
            typeKey = weights[Math.floor(Math.random() * weights.length)];
        }

        const pType = POWERUP_TYPES[typeKey];
        if (!pType) return;

        // Create 3D Capsule Mesh
        const group = new THREE.Group();
        
        // Inner glowing core
        const coreGeom = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 12);
        const coreMat = new THREE.MeshBasicMaterial({
            color: pType.color
        });
        const core = new THREE.Mesh(coreGeom, coreMat);
        core.rotation.z = Math.PI / 2;
        group.add(core);

        // Outer translucent capsule shell
        const shellGeom = new THREE.CylinderGeometry(0.36, 0.36, 0.9, 12);
        const shellMat = new THREE.MeshLambertMaterial({
            color: pType.color,
            transparent: true,
            opacity: 0.45
        });
        const shell = new THREE.Mesh(shellGeom, shellMat);
        shell.rotation.z = Math.PI / 2;
        group.add(shell);

        group.position.set(position.x, position.y, position.z);
        this.scene.add(group);

        this.fallingPickups.push({
            group,
            type: pType,
            speed: 5.5 + Math.random() * 1.5,
            rotSpeed: 3.0
        });

        if (this.soundEngine) {
            this.soundEngine.playPowerupSpawn();
        }
    }

    // Check collision with paddle
    checkPaddleCollision(paddlePos, paddleWidth, onBuffActivated) {
        const paddleZ = paddlePos.z;
        const halfW = paddleWidth / 2;

        for (let i = this.fallingPickups.length - 1; i >= 0; i--) {
            const p = this.fallingPickups[i];
            const pz = p.group.position.z;
            const px = p.group.position.x;

            // Check if pickup reaches paddle Z-range
            if (Math.abs(pz - paddleZ) < 0.9 && Math.abs(px - paddlePos.x) < (halfW + 0.6)) {
                // Caught!
                this.activateBuff(p.type, onBuffActivated);
                
                // Visual spark & sound
                this.particles.createSparks(p.group.position, p.type.color, 25);
                this.soundEngine.playPowerupCollect();

                // Remove 3D pickup
                this.scene.remove(p.group);
                this.fallingPickups.splice(i, 1);
                continue;
            }

            // Off screen check
            if (pz > paddleZ + 3) {
                this.scene.remove(p.group);
                this.fallingPickups.splice(i, 1);
            }
        }
    }

    activateBuff(pType, callback) {
        if (pType.duration > 0) {
            this.activeBuffs.set(pType.id, {
                type: pType,
                remainingTime: pType.duration,
                totalDuration: pType.duration
            });
        }

        // Apply special state toggles
        if (pType.id === 'SHIELD') {
            this.shieldMesh.visible = true;
        }

        if (callback) {
            callback(pType);
        }
    }

    isBuffActive(typeId) {
        return this.activeBuffs.has(typeId);
    }

    // Fire Twin Lasers from paddle
    fireLasers(paddlePos, paddleWidth) {
        if (!this.isBuffActive('LASER')) return;

        const offset = paddleWidth * 0.35;
        const laserGeom = new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8);
        const laserMat = new THREE.MeshBasicMaterial({
            color: 0x00ffff
        });

        // Left laser
        const leftL = new THREE.Mesh(laserGeom, laserMat);
        leftL.rotation.x = Math.PI / 2;
        leftL.position.set(paddlePos.x - offset, paddlePos.y, paddlePos.z - 0.8);
        this.scene.add(leftL);

        // Right laser
        const rightL = new THREE.Mesh(laserGeom, laserMat);
        rightL.rotation.x = Math.PI / 2;
        rightL.position.set(paddlePos.x + offset, paddlePos.y, paddlePos.z - 0.8);
        this.scene.add(rightL);

        this.lasers.push({ mesh: leftL, speed: 28 });
        this.lasers.push({ mesh: rightL, speed: 28 });

        this.soundEngine.playLaserFire();
    }

    // Update positions and timers
    update(delta, onBuffExpired) {
        // Update falling power-ups
        for (const p of this.fallingPickups) {
            p.group.position.z += p.speed * delta;
            p.group.rotation.y += p.rotSpeed * delta;
            p.group.rotation.x += p.rotSpeed * 0.5 * delta;
        }

        // Update active laser projectiles
        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.mesh.position.z -= l.speed * delta;

            // Remove when top wall reached
            if (l.mesh.position.z < -16) {
                this.scene.remove(l.mesh);
                this.lasers.splice(i, 1);
            }
        }

        // Update buff timers
        for (const [key, buff] of this.activeBuffs.entries()) {
            buff.remainingTime -= delta;
            if (buff.remainingTime <= 0) {
                this.activeBuffs.delete(key);
                if (key === 'SHIELD' && this.shieldMesh) {
                    this.shieldMesh.visible = false;
                }
                if (onBuffExpired) {
                    onBuffExpired(key);
                }
            }
        }

        // Pulsing shield animation
        if (this.shieldMesh && this.shieldMesh.visible) {
            const pulse = 0.65 + Math.sin(Date.now() * 0.008) * 0.25;
            this.shieldMesh.material.opacity = pulse;
        }
    }

    // Clear all pickups and buffs (e.g. level reset or game over)
    clear() {
        for (const p of this.fallingPickups) {
            this.scene.remove(p.group);
        }
        this.fallingPickups = [];

        for (const l of this.lasers) {
            this.scene.remove(l.mesh);
        }
        this.lasers = [];

        this.activeBuffs.clear();
        if (this.shieldMesh) {
            this.shieldMesh.visible = false;
        }
    }
}

// Explicit global exposure
window.POWERUP_TYPES = POWERUP_TYPES;
window.PowerUpManager = PowerUpManager;
