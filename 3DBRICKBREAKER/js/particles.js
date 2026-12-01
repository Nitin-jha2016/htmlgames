/**
 * CyberBreak 3D - Particle System & Visual Effects
 * High-performance 3D particle pools for brick shattering, shockwaves, sparks, and ball trails
 */

class ParticleEngine {
    constructor(scene) {
        this.scene = scene;
        this.maxParticles = 800;
        
        // Geometry & materials for debris
        this.shardGeom = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        this.sparkGeom = new THREE.BufferGeometry();
        
        // Pool of active mesh shards
        this.shards = [];
        this.shockwaves = [];
        this.ballTrails = [];
        
        // Pre-create shared materials by color hex for efficiency
        this.materials = new Map();
    }

    getMaterial(colorHex) {
        if (!this.materials.has(colorHex)) {
            const mat = new THREE.MeshBasicMaterial({
                color: colorHex,
                transparent: true,
                opacity: 1.0
            });
            this.materials.set(colorHex, mat);
        }
        return this.materials.get(colorHex);
    }

    // Explode a brick into 3D shards
    createBrickShatter(position, colorHex, isExplosion = false) {
        const count = isExplosion ? 30 : 16;
        const spread = isExplosion ? 9.0 : 5.0;

        for (let i = 0; i < count; i++) {
            if (this.shards.length >= this.maxParticles) {
                // Recycle oldest
                const oldest = this.shards.shift();
                this.scene.remove(oldest.mesh);
                if (oldest.mesh.geometry) oldest.mesh.geometry.dispose();
            }

            const size = 0.12 + Math.random() * 0.18;
            const geom = new THREE.BoxGeometry(size, size, size);
            const mat = new THREE.MeshLambertMaterial({
                color: colorHex,
                emissive: colorHex,
                emissiveIntensity: 0.6,
                transparent: true,
                opacity: 1.0
            });
            const mesh = new THREE.Mesh(geom, mat);
            
            mesh.position.set(
                position.x + (Math.random() - 0.5) * 1.0,
                position.y + (Math.random() - 0.5) * 0.5,
                position.z + (Math.random() - 0.5) * 0.5
            );

            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * spread,
                (Math.random() - 0.2) * spread * 1.1,
                (Math.random() - 0.5) * spread
            );

            const rotVelocity = new THREE.Vector3(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10
            );

            this.scene.add(mesh);
            this.shards.push({
                mesh,
                velocity,
                rotVelocity,
                life: 1.0,
                decay: 0.8 + Math.random() * 0.6
            });
        }
    }

    // Expanding shockwave ring (TNT & Level Victory)
    createShockwave(position, colorHex = 0xff3300) {
        const geom = new THREE.RingGeometry(0.2, 0.45, 32);
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.rotation.x = Math.PI / 2; // Flat on X-Z plane
        mesh.position.copy(position);

        this.scene.add(mesh);
        this.shockwaves.push({
            mesh,
            scale: 1,
            maxScale: 14,
            opacity: 0.9,
            decay: 1.6
        });
    }

    // Spark burst on paddle / wall impact
    createSparks(position, colorHex = 0x00f0ff, count = 10) {
        for (let i = 0; i < count; i++) {
            const size = 0.08 + Math.random() * 0.08;
            const geom = new THREE.BoxGeometry(size, size, size);
            const mat = new THREE.MeshBasicMaterial({
                color: colorHex,
                transparent: true,
                opacity: 1.0
            });
            const mesh = new THREE.Mesh(geom, mat);
            mesh.position.copy(position);

            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 6,
                (Math.random() * 4) + 1,
                (Math.random() - 0.5) * 6
            );

            this.scene.add(mesh);
            this.shards.push({
                mesh,
                velocity,
                rotVelocity: new THREE.Vector3(5, 5, 5),
                life: 1.0,
                decay: 1.8 + Math.random() * 1.2
            });
        }
    }

    // Ball particle trail
    emitBallTrail(position, colorHex = 0x00f0ff, radius = 0.1) {
        if (Math.random() > 0.4) return; // limit emission rate for silky smooth 60fps

        const geom = new THREE.SphereGeometry(radius * 0.6, 6, 6);
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.6
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.copy(position);

        this.scene.add(mesh);
        this.shards.push({
            mesh,
            velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3
            ),
            rotVelocity: new THREE.Vector3(0, 0, 0),
            life: 0.6,
            decay: 2.2
        });
    }

    // Update all active particle physics and decays
    update(delta) {
        const gravity = -9.8;

        // Update shards / debris
        for (let i = this.shards.length - 1; i >= 0; i--) {
            const p = this.shards[i];
            p.life -= p.decay * delta;

            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                if (p.mesh.geometry) p.mesh.geometry.dispose();
                this.shards.splice(i, 1);
                continue;
            }

            // Apply gravity and velocity
            p.velocity.y += gravity * delta * 0.6;
            p.mesh.position.addScaledVector(p.velocity, delta);

            // Spin
            p.mesh.rotation.x += p.rotVelocity.x * delta;
            p.mesh.rotation.y += p.rotVelocity.y * delta;
            p.mesh.rotation.z += p.rotVelocity.z * delta;

            // Fade opacity and shrink
            if (p.mesh.material) {
                p.mesh.material.opacity = p.life;
            }
            const currentScale = Math.max(0.1, p.life);
            p.mesh.scale.set(currentScale, currentScale, currentScale);
        }

        // Update shockwaves
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.scale += delta * 15;
            sw.opacity -= sw.decay * delta;

            if (sw.opacity <= 0 || sw.scale >= sw.maxScale) {
                this.scene.remove(sw.mesh);
                if (sw.mesh.geometry) sw.mesh.geometry.dispose();
                this.shockwaves.splice(i, 1);
                continue;
            }

            sw.mesh.scale.set(sw.scale, sw.scale, sw.scale);
            if (sw.mesh.material) {
                sw.mesh.material.opacity = sw.opacity;
            }
        }
    }

    // Clean up all particles (e.g. on level reload)
    clear() {
        for (const p of this.shards) {
            this.scene.remove(p.mesh);
            if (p.mesh.geometry) p.mesh.geometry.dispose();
        }
        this.shards = [];

        for (const sw of this.shockwaves) {
            this.scene.remove(sw.mesh);
            if (sw.mesh.geometry) sw.mesh.geometry.dispose();
        }
        this.shockwaves = [];
    }
}

// Explicit global exposure
window.ParticleEngine = ParticleEngine;
