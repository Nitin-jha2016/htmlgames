/**
 * CyberBreak 3D - AAA Dual Engine (WebGL 3D + True 3D-Projected Canvas Engine)
 * Features:
 * - Dynamic speed escalation across ALL stages: <=30% -> 2.0x, <=20% -> 2.5x, <=10% -> 2.8x
 * - Sub-stepped continuous collision physics (zero tunneling even at 2.8x Hyper Overdrive)
 * - Auto-fitting 3D camera frustum shared across Chrome & Safari
 * - AAA Cyber-Stadium 3D environment: flanking energy pylons, rotating floor reactor,
 *   animated neon rail pulses, glossy beveled 3D bricks, sculpted thruster paddle & comet ball trails.
 */

/* ==========================================================================
   SHARED HELPERS: SPEED TIERS & 3D CAMERA AUTO-FIT
   ========================================================================== */

function getSpeedTierInfo(remaining, total) {
    if (!total || total <= 0) {
        return { tier: 0, multiplier: 1.0, label: '1.0x', title: '', color: '#00f0ff', hex: 0x00f0ff };
    }
    const pctLeft = (remaining / total) * 100;
    if (remaining > 0 && pctLeft <= 10) {
        return { tier: 3, multiplier: 2.8, label: '2.8x', title: '⚡ HYPER OVERDRIVE 2.8x!', color: '#ff2288', hex: 0xff2288 };
    }
    if (remaining > 0 && pctLeft <= 20) {
        return { tier: 2, multiplier: 2.5, label: '2.5x', title: '🔥 TURBO OVERDRIVE 2.5x!', color: '#ff7700', hex: 0xff7700 };
    }
    if (remaining > 0 && pctLeft <= 30) {
        return { tier: 1, multiplier: 2.0, label: '2.0x', title: '🚀 SPEED BOOST 2.0x!', color: '#ffee00', hex: 0xffee00 };
    }
    return { tier: 0, multiplier: 1.0, label: '1.0x', title: '', color: '#00f0ff', hex: 0x00f0ff };
}

function computeFittedCamera(aspect, mode) {
    const isPortraitMobile = aspect < 0.85;

    let elevationDeg = isPortraitMobile ? 68 : 58;
    let fovDeg = isPortraitMobile ? 48 : 44;
    let targetZ = isPortraitMobile ? 0.6 : 1.4;
    let padX = isPortraitMobile ? 0.94 : 0.88;
    let padY = isPortraitMobile ? 0.74 : 0.84;

    if (mode === 'action') {
        elevationDeg = isPortraitMobile ? 52 : 42;
        fovDeg = isPortraitMobile ? 50 : 48;
        targetZ = isPortraitMobile ? 1.2 : 2.0;
        padX = isPortraitMobile ? 0.92 : 0.88;
        padY = isPortraitMobile ? 0.72 : 0.84;
    } else if (mode === 'topdown') {
        elevationDeg = 84;
        fovDeg = 42;
        targetZ = 0.2;
        padX = isPortraitMobile ? 0.92 : 0.88;
        padY = isPortraitMobile ? 0.74 : 0.86;
    }

    const e = (elevationDeg * Math.PI) / 180;
    const vfov = (fovDeg * Math.PI) / 180;
    const tanHalfV = Math.tan(vfov / 2);
    const tanHalfH = tanHalfV * Math.max(0.35, aspect);

    const sinE = Math.sin(e);
    const cosE = Math.cos(e);

    const xs = [-11.4, 11.4];
    const ys = [-0.5, 1.5];
    const zs = [-14.7, 14.8];

    let requiredDist = 20;
    for (const px of xs) {
        for (const py of ys) {
            for (const pz of zs) {
                const vx = px;
                const vy = py;
                const vz = pz - targetZ;

                const rx = vx;
                const ry = vy * cosE - vz * sinE;
                const rz = -vy * sinE - vz * cosE;

                const distY = Math.abs(ry) / (padY * tanHalfV) - rz;
                const distX = Math.abs(rx) / (padX * tanHalfH) - rz;
                if (distY > requiredDist) requiredDist = distY;
                if (distX > requiredDist) requiredDist = distX;
            }
        }
    }

    // On tall portrait mobile screens, gently stretch vertical projection so the arena fills ~70% of phone height
    let verticalStretch = 1.0;
    if (isPortraitMobile) {
        const topZ = -14.7 - targetZ;
        const botZ = 14.8 - targetZ;
        const topNdc = (-topZ * sinE) / ((requiredDist - topZ * cosE) * tanHalfV);
        const botNdc = (-botZ * sinE) / ((requiredDist - botZ * cosE) * tanHalfV);
        const rawHeightFrac = (topNdc - botNdc) / 2;
        if (rawHeightFrac > 0.1 && rawHeightFrac < 0.72) {
            verticalStretch = Math.min(1.58, 0.72 / rawHeightFrac);
        }
    }

    return {
        fovDeg,
        vfov,
        isPortraitMobile,
        verticalStretch,
        target: { x: 0, y: 0, z: targetZ },
        position: {
            x: 0,
            y: requiredDist * sinE,
            z: targetZ + requiredDist * cosE
        },
        distance: requiredDist,
        sinE,
        cosE
    };
}


/* ==========================================================================
   ENGINE 1: WebGL 3D Engine (Hardware Accelerated Three.js)
   ========================================================================== */

class WebGLGameEngine {
    constructor(canvasContainer) {
        this.container = canvasContainer;
        this.engineType = 'webgl';

        this.arenaWidth = 21.0;
        this.arenaLength = 28.0;
        this.minX = -this.arenaWidth / 2;
        this.maxX = this.arenaWidth / 2;
        this.minZ = -this.arenaLength / 2;
        this.maxZ = this.arenaLength / 2;
        this.paddleZ = this.maxZ - 2.0;

        // Game State
        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.combo = 0;
        this.maxComboThisRun = 0;
        this.bricksDestroyedThisRun = 0;
        this.gameStartTime = 0;
        this.isPlaying = false;
        this.isPaused = false;
        this.levelTransition = false;
        this.elapsed = 0;

        // Speed Escalation State
        this.totalBreakables = 1;
        this.breakablesRemaining = 0;
        this.speedTier = 0;
        this.speedMultiplier = 1.0;
        this.speedColorHex = 0x00f0ff;

        // Input
        this.paddleTargetX = 0;
        this.paddleX = 0;
        this.paddleBaseWidth = 4.2;
        this.paddleWidth = this.paddleBaseWidth;
        this.mouseSensitivity = 1.0;
        this.inputMode = 'mouse';
        this.keyLeft = false;
        this.keyRight = false;
        this.joystickAxis = 0;
        this.joystickVelX = 0;

        // Camera
        this.cameraMode = 'arcade';
        this.shakeIntensity = 0;
        this.baseCamPos = new THREE.Vector3(0, 32, 20);
        this.baseCamTarget = new THREE.Vector3(0, 0, 1.4);

        // Collections
        this.bricks = [];
        this.balls = [];
        this.railPulses = [];
        this.pylons = [];

        this.soundEngine = window.soundEngine;
        this.initThree();
        this.particleEngine = new ParticleEngine(this.scene);
        this.powerUpManager = new PowerUpManager(this.scene, this.soundEngine, this.particleEngine);

        this.buildEnvironment();
        this.buildArena();
        this.createPaddle();
        this.createAimGuide();
        this.updateCameraPosition();

        window.addEventListener('resize', () => this.onResize());
    }

    initThree() {
        const width = this.container.clientWidth || window.innerWidth || 1024;
        const height = this.container.clientHeight || window.innerHeight || 768;

        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }

        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        this.container.appendChild(canvas);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x050914);
        this.scene.fog = new THREE.FogExp2(0x050914, 0.009);

        const aspect = width / height;
        this.camera = new THREE.PerspectiveCamera(44, aspect, 0.1, 220);

        let renderer = null;
        try {
            renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
        } catch (e1) {
            try {
                renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default' });
            } catch (e2) {
                renderer = new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false });
            }
        }

        this.renderer = renderer;
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.22;

        // AAA 3-Point Cyber Studio Lighting
        this.hemiLight = new THREE.HemisphereLight(0x99ddff, 0x0b1024, 0.95);
        this.scene.add(this.hemiLight);

        this.ambientLight = new THREE.AmbientLight(0x1f2f52, 0.85);
        this.scene.add(this.ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 1.45);
        this.dirLight.position.set(12, 30, 18);
        this.scene.add(this.dirLight);

        this.rimLight = new THREE.DirectionalLight(0x00f0ff, 0.85);
        this.rimLight.position.set(-16, 16, -20);
        this.scene.add(this.rimLight);

        this.accentLight = new THREE.DirectionalLight(0xff00aa, 0.45);
        this.accentLight.position.set(18, 12, -14);
        this.scene.add(this.accentLight);

        this.paddleLight = new THREE.PointLight(0x00f0ff, 2.8, 15);
        this.paddleLight.position.set(0, 1.8, this.paddleZ);
        this.scene.add(this.paddleLight);
    }

    buildEnvironment() {
        // Deep Space Cyber Starfield
        const starCount = 300;
        const positions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 120;
            positions[i * 3 + 1] = -6 - Math.random() * 28;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 110;
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.28, transparent: true, opacity: 0.65 });
        this.starfield = new THREE.Points(geom, mat);
        this.scene.add(this.starfield);

        // Flanking Futuristic Cyber Stadium Pylons (Left & Right outside arena)
        const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0e1830, metalness: 0.85, roughness: 0.25 });
        this.pylonGlowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.55 });

        const zPositions = [-11, -3, 5, 12];
        for (const side of [-1, 1]) {
            for (const pz of zPositions) {
                const group = new THREE.Group();
                const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 1.1), pylonMat);
                tower.position.y = -0.2;
                group.add(tower);

                const strip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), this.pylonGlowMat);
                strip.position.y = 1.45;
                group.add(strip);

                const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 24), this.pylonGlowMat);
                ring.rotation.x = Math.PI / 2;
                ring.position.y = 1.6;
                group.add(ring);

                group.position.set(side * (this.maxX + 3.2), 0, pz);
                this.scene.add(group);
                this.pylons.push({ group, ring, baseZ: pz });
            }
        }
    }

    buildArena() {
        // Metallic Reflective Arena Floor
        const floorGeom = new THREE.PlaneGeometry(this.arenaWidth + 0.4, this.arenaLength + 0.4);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0x070d1f,
            roughness: 0.25,
            metalness: 0.82
        });
        const floor = new THREE.Mesh(floorGeom, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.5;
        this.scene.add(floor);

        // Under-floor Neon Underglow Frame
        const underGeom = new THREE.PlaneGeometry(this.arenaWidth + 2.4, this.arenaLength + 2.4);
        this.underMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff, transparent: true, opacity: 0.08 });
        const underGlow = new THREE.Mesh(underGeom, this.underMat);
        underGlow.rotation.x = -Math.PI / 2;
        underGlow.position.y = -0.58;
        this.scene.add(underGlow);

        // Bounded Interior Cyber Grid
        const gridPoints = [];
        const stepX = this.arenaWidth / 12;
        const stepZ = this.arenaLength / 16;

        for (let i = 0; i <= 12; i++) {
            const x = this.minX + i * stepX;
            gridPoints.push(x, -0.48, this.minZ, x, -0.48, this.maxZ);
        }
        for (let j = 0; j <= 16; j++) {
            const z = this.minZ + j * stepZ;
            gridPoints.push(this.minX, -0.48, z, this.maxX, -0.48, z);
        }

        const gridGeom = new THREE.BufferGeometry();
        gridGeom.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
        this.gridMat = new THREE.LineBasicMaterial({ color: 0x00d8ff, transparent: true, opacity: 0.18 });
        this.scene.add(new THREE.LineSegments(gridGeom, this.gridMat));

        // Rotating Center Court Holographic Reactor
        this.reactorGroup = new THREE.Group();
        this.reactorGroup.position.set(0, -0.46, 2.2);

        const outerRing = new THREE.Mesh(
            new THREE.RingGeometry(2.8, 2.95, 48),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.2 })
        );
        outerRing.rotation.x = -Math.PI / 2;
        this.reactorGroup.add(outerRing);

        const innerArc = new THREE.Mesh(
            new THREE.RingGeometry(1.75, 1.92, 32, 1, 0, Math.PI * 1.35),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.32 })
        );
        innerArc.rotation.x = -Math.PI / 2;
        this.reactorGroup.add(innerArc);
        this.reactorInnerArc = innerArc;
        this.scene.add(this.reactorGroup);

        // Sleek 3D Beveled Arena Walls
        const wallHeight = 1.5;
        const wallThick = 0.85;
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x111d3a, roughness: 0.22, metalness: 0.88 });
        this.neonBorderMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, this.arenaLength + wallThick), wallMat);
        leftWall.position.set(this.minX - wallThick / 2, wallHeight / 2 - 0.5, 0);
        this.scene.add(leftWall);

        const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, this.arenaLength + 0.2), this.neonBorderMat);
        leftTrim.position.set(this.minX - 0.04, wallHeight - 0.5, 0);
        this.scene.add(leftTrim);

        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, this.arenaLength + wallThick), wallMat);
        rightWall.position.set(this.maxX + wallThick / 2, wallHeight / 2 - 0.5, 0);
        this.scene.add(rightWall);

        const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, this.arenaLength + 0.2), this.neonBorderMat);
        rightTrim.position.set(this.maxX + 0.04, wallHeight - 0.5, 0);
        this.scene.add(rightTrim);

        const topWall = new THREE.Mesh(new THREE.BoxGeometry(this.arenaWidth + wallThick * 2, wallHeight, wallThick), wallMat);
        topWall.position.set(0, wallHeight / 2 - 0.5, this.minZ - wallThick / 2);
        this.scene.add(topWall);

        const topTrim = new THREE.Mesh(new THREE.BoxGeometry(this.arenaWidth + 0.25, 0.16, 0.16), this.neonBorderMat);
        topTrim.position.set(0, wallHeight - 0.5, this.minZ - 0.04);
        this.scene.add(topTrim);

        // Animated Energy Pulses racing along side rails
        const pulseGeom = new THREE.BoxGeometry(0.24, 0.24, 2.2);
        const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        for (let i = 0; i < 4; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            const m = new THREE.Mesh(pulseGeom, pulseMat);
            m.position.set(side * (this.maxX + 0.04), wallHeight - 0.48, this.minZ + i * 7);
            this.scene.add(m);
            this.railPulses.push(m);
        }

        // Bottom Hazard Danger Line
        const hazard = new THREE.Mesh(
            new THREE.BoxGeometry(this.arenaWidth, 0.1, 0.26),
            new THREE.MeshBasicMaterial({ color: 0xff1155, transparent: true, opacity: 0.85 })
        );
        hazard.position.set(0, -0.44, this.maxZ);
        this.scene.add(hazard);
    }

    createPaddle() {
        this.paddleGroup = new THREE.Group();

        // Sculpted metallic hull
        const bodyGeom = new THREE.BoxGeometry(this.paddleWidth, 0.62, 0.96);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a2744, metalness: 0.88, roughness: 0.18 });
        this.paddleMesh = new THREE.Mesh(bodyGeom, bodyMat);
        this.paddleGroup.add(this.paddleMesh);

        // Bright energy core strip
        const stripGeom = new THREE.BoxGeometry(this.paddleWidth * 0.80, 0.18, 0.30);
        this.paddleStripMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
        this.paddleStrip = new THREE.Mesh(stripGeom, this.paddleStripMat);
        this.paddleStrip.position.set(0, 0.28, -0.14);
        this.paddleGroup.add(this.paddleStrip);

        // Glowing side wing-tips
        const capGeom = new THREE.BoxGeometry(0.32, 0.68, 1.08);
        const capMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
        this.leftCap = new THREE.Mesh(capGeom, capMat);
        this.leftCap.position.set(-this.paddleWidth / 2, 0, 0);
        this.paddleGroup.add(this.leftCap);

        this.rightCap = new THREE.Mesh(capGeom, capMat);
        this.rightCap.position.set(this.paddleWidth / 2, 0, 0);
        this.paddleGroup.add(this.rightCap);

        // Twin glowing rear thruster flames
        const flameGeom = new THREE.ConeGeometry(0.22, 0.9, 8);
        const flameMat = new THREE.MeshBasicMaterial({ color: 0x00ccff, transparent: true, opacity: 0.72 });
        this.leftThruster = new THREE.Mesh(flameGeom, flameMat);
        this.leftThruster.rotation.x = Math.PI / 2;
        this.leftThruster.position.set(-this.paddleWidth * 0.28, 0, 0.85);
        this.paddleGroup.add(this.leftThruster);

        this.rightThruster = new THREE.Mesh(flameGeom, flameMat);
        this.rightThruster.rotation.x = Math.PI / 2;
        this.rightThruster.position.set(this.paddleWidth * 0.28, 0, 0.85);
        this.paddleGroup.add(this.rightThruster);

        // Twin laser cannons
        const cannonGeom = new THREE.CylinderGeometry(0.12, 0.15, 0.95, 8);
        const cannonMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff6600, emissiveIntensity: 0.5, metalness: 0.9, roughness: 0.2 });

        this.leftCannon = new THREE.Mesh(cannonGeom, cannonMat);
        this.leftCannon.rotation.x = Math.PI / 2;
        this.leftCannon.position.set(-this.paddleWidth * 0.4, 0.14, -0.68);
        this.leftCannon.visible = false;
        this.paddleGroup.add(this.leftCannon);

        this.rightCannon = new THREE.Mesh(cannonGeom, cannonMat);
        this.rightCannon.rotation.x = Math.PI / 2;
        this.rightCannon.position.set(this.paddleWidth * 0.4, 0.14, -0.68);
        this.rightCannon.visible = false;
        this.paddleGroup.add(this.rightCannon);

        this.paddleGroup.position.set(0, 0, this.paddleZ);
        this.scene.add(this.paddleGroup);
    }

    createAimGuide() {
        const pts = [new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0, 0.12, -7.0)];
        const geom = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineDashedMaterial({ color: 0x00f0ff, dashSize: 0.45, gapSize: 0.3, transparent: true, opacity: 0.7 });
        this.aimLine = new THREE.Line(geom, mat);
        this.aimLine.computeLineDistances();
        this.aimLine.visible = false;
        this.scene.add(this.aimLine);
    }

    setPaddleWidth(width) {
        this.paddleWidth = width;
        const scaleX = width / this.paddleBaseWidth;
        this.paddleMesh.scale.x = scaleX;
        this.paddleStrip.scale.x = scaleX;
        if (this.leftCap) this.leftCap.position.x = -width / 2;
        if (this.rightCap) this.rightCap.position.x = width / 2;
        if (this.leftThruster) this.leftThruster.position.x = -width * 0.28;
        if (this.rightThruster) this.rightThruster.position.x = width * 0.28;
        if (this.leftCannon) this.leftCannon.position.x = -width * 0.4;
        if (this.rightCannon) this.rightCannon.position.x = width * 0.4;
    }

    setCameraMode(mode) {
        this.cameraMode = mode;
        this.updateCameraPosition();
    }

    updateCameraPosition() {
        const width = this.container.clientWidth || window.innerWidth || 1024;
        const height = this.container.clientHeight || window.innerHeight || 768;
        const aspect = width / height;
        const fit = computeFittedCamera(aspect, this.cameraMode);

        this.camera.fov = fit.fovDeg;
        this.camera.aspect = aspect;
        this.baseCamPos.set(fit.position.x, fit.position.y, fit.position.z);
        this.baseCamTarget.set(fit.target.x, fit.target.y, fit.target.z);

        this.camera.position.copy(this.baseCamPos);
        this.camera.lookAt(this.baseCamTarget);
        this.camera.updateProjectionMatrix();

        // Expand vertical fill to ~70% on portrait mobile screens
        if (fit.verticalStretch && fit.verticalStretch > 1.0) {
            this.camera.projectionMatrix.elements[5] *= fit.verticalStretch;
        }

        // Hide wide flanking pylons on narrow portrait mobile so they don't clip off-screen
        for (const p of this.pylons) {
            p.group.visible = !fit.isPortraitMobile;
        }
    }

    screenXToArenaX(clientX) {
        const rect = this.container.getBoundingClientRect();
        if (!rect.width) return 0;
        const leftPt = new THREE.Vector3(this.minX, 0, this.paddleZ).project(this.camera);
        const rightPt = new THREE.Vector3(this.maxX, 0, this.paddleZ).project(this.camera);
        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const halfSpan = Math.max(0.2, (rightPt.x - leftPt.x) / 2);
        return (ndcX / halfSpan) * (this.arenaWidth / 2) * this.mouseSensitivity;
    }

    hasStickyBall() {
        return this.balls.some(b => b.isSticky);
    }

    addScreenShake(amount = 0.5) {
        this.shakeIntensity = Math.min(1.4, this.shakeIntensity + amount);
    }

    // Recalculate effective ball speeds based on remaining bricks % + SLOW buff
    syncBallSpeeds() {
        const isSlow = this.powerUpManager.isBuffActive('SLOW');
        const slowFactor = isSlow ? 0.65 : 1.0;

        for (const b of this.balls) {
            b.speed = b.baseSpeed * this.speedMultiplier * slowFactor;
            if (!b.isSticky) {
                const len = b.velocity.length();
                if (len > 0.001) {
                    b.velocity.multiplyScalar(b.speed / len);
                }
            }
            if (!b.isFireball) {
                b.trailColor = this.speedColorHex;
                if (b.mesh && b.mesh.material) {
                    b.mesh.material.emissive.setHex(this.speedColorHex);
                }
            }
        }
    }

    checkSpeedEscalation(forceNotify = false) {
        const info = getSpeedTierInfo(this.breakablesRemaining, this.totalBreakables);
        const changed = info.tier !== this.speedTier;

        this.speedTier = info.tier;
        this.speedMultiplier = info.multiplier;
        this.speedColorHex = info.hex;

        if (changed || forceNotify) {
            this.syncBallSpeeds();

            // Reactively tint arena overdrive glow
            if (info.tier > 0 && changed) {
                if (this.soundEngine && this.soundEngine.playSpeedBoost) {
                    this.soundEngine.playSpeedBoost(info.tier);
                }
                this.addScreenShake(0.45);
                this.particleEngine.createShockwave(new THREE.Vector3(0, 0, 2.2), info.hex);
                if (this.pylonGlowMat) this.pylonGlowMat.color.setHex(info.hex);
                if (this.underMat) {
                    this.underMat.color.setHex(info.hex);
                    this.underMat.opacity = 0.14;
                }
            }

            if (this.onSpeedTierChange) {
                this.onSpeedTierChange(info, changed && info.tier > 0);
            }
        }
    }

    createBall(isSticky = false, launchAngle = -Math.PI / 2) {
        const radius = 0.38;
        const geom = new THREE.SphereGeometry(radius, 24, 24);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: this.speedColorHex,
            emissiveIntensity: 0.95,
            metalness: 0.35,
            roughness: 0.08
        });
        const mesh = new THREE.Mesh(geom, mat);

        const baseSpeed = 15.5;
        const isSlow = this.powerUpManager.isBuffActive('SLOW');
        const effectiveSpeed = baseSpeed * this.speedMultiplier * (isSlow ? 0.65 : 1.0);

        const vel = new THREE.Vector3(
            Math.cos(launchAngle) * effectiveSpeed,
            0,
            Math.sin(launchAngle) * effectiveSpeed
        );

        const ball = {
            mesh,
            radius,
            velocity: vel,
            baseSpeed,
            speed: effectiveSpeed,
            isSticky,
            stickyOffset: 0,
            isFireball: this.powerUpManager.isBuffActive('FIREBALL'),
            trailColor: this.powerUpManager.isBuffActive('FIREBALL') ? 0xff5500 : this.speedColorHex
        };

        if (ball.isFireball) {
            mat.emissive.setHex(0xff4400);
        }

        mesh.position.set(this.paddleGroup.position.x, 0.08, this.paddleZ - (isSticky ? 0.85 : 1.25));
        this.scene.add(mesh);
        this.balls.push(ball);
        return ball;
    }

    loadLevel(levelIndex) {
        this.levelIndex = levelIndex;
        const levelDef = LEVEL_DEFINITIONS[levelIndex % LEVEL_DEFINITIONS.length];

        for (const b of this.bricks) {
            this.scene.remove(b.mesh);
            if (b.mesh.geometry) b.mesh.geometry.dispose();
            if (b.mesh.material) b.mesh.material.dispose();
        }
        this.bricks = [];
        this.powerUpManager.clear();
        this.particleEngine.clear();

        for (const b of this.balls) {
            this.scene.remove(b.mesh);
        }
        this.balls = [];

        this.scene.background.setHex(levelDef.theme.arenaColor);
        this.scene.fog.color.setHex(levelDef.theme.arenaColor);
        this.ambientLight.color.setHex(levelDef.theme.ambientLight);
        this.dirLight.color.setHex(levelDef.theme.sunColor);
        if (this.gridMat) this.gridMat.color.setHex(levelDef.theme.gridColor);
        if (this.neonBorderMat) this.neonBorderMat.color.setHex(levelDef.theme.gridColor);
        if (this.pylonGlowMat) this.pylonGlowMat.color.setHex(levelDef.theme.gridColor);
        if (this.underMat) {
            this.underMat.color.setHex(levelDef.theme.gridColor);
            this.underMat.opacity = 0.08;
        }

        const rows = levelDef.rows;
        const cols = levelDef.cols;
        const brickW = (this.arenaWidth - 1.6) / cols;
        const brickH = 0.88;
        const brickD = 0.98;
        const startZ = this.minZ + 2.6;
        const startX = -((cols * brickW) / 2) + brickW / 2;

        this.breakablesRemaining = 0;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const type = levelDef.grid[r][c];
                if (type === BRICK_TYPES.EMPTY) continue;

                const posX = startX + c * brickW;
                const posZ = startZ + r * (brickD + 0.28);

                let colorHex = 0x00e5ff;
                let edgeColor = 0xaaffff;
                let maxHp = 1;
                let points = 100;
                let isUnbreakable = false;
                let isExplosive = false;
                let hasPowerUp = false;

                switch (type) {
                    case BRICK_TYPES.CYAN: colorHex = 0x00e5ff; edgeColor = 0xb8ffff; points = 100; break;
                    case BRICK_TYPES.MAGENTA: colorHex = 0xff1e9c; edgeColor = 0xffaadd; points = 120; break;
                    case BRICK_TYPES.GOLD: colorHex = 0xffbb00; edgeColor = 0xfff099; points = 150; break;
                    case BRICK_TYPES.LIME: colorHex = 0x00ff77; edgeColor = 0xb8ffd8; points = 110; break;
                    case BRICK_TYPES.ARMORED_2: colorHex = 0x94a3b8; edgeColor = 0xf1f5f9; maxHp = 2; points = 250; break;
                    case BRICK_TYPES.ARMORED_3: colorHex = 0xd9a726; edgeColor = 0xfef08a; maxHp = 3; points = 450; break;
                    case BRICK_TYPES.EXPLOSIVE: colorHex = 0xff2a00; edgeColor = 0xffbb33; isExplosive = true; points = 300; break;
                    case BRICK_TYPES.POWERUP: colorHex = 0xa855f7; edgeColor = 0xf5d0fe; hasPowerUp = true; points = 150; break;
                    case BRICK_TYPES.UNBREAKABLE: colorHex = 0x334155; edgeColor = 0x64748b; isUnbreakable = true; points = 0; break;
                }

                if (!isUnbreakable) this.breakablesRemaining++;

                const geom = new THREE.BoxGeometry(brickW - 0.16, brickH, brickD);
                const mat = new THREE.MeshStandardMaterial({
                    color: colorHex,
                    emissive: colorHex,
                    emissiveIntensity: isExplosive ? 0.58 : (isUnbreakable ? 0.06 : 0.26),
                    metalness: isUnbreakable || maxHp > 1 ? 0.82 : 0.28,
                    roughness: isUnbreakable ? 0.22 : 0.24
                });
                const mesh = new THREE.Mesh(geom, mat);
                mesh.position.set(posX, 0.05, posZ);

                // Glowing neon bevel edge
                const edges = new THREE.EdgesGeometry(geom);
                const lineMat = new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: isUnbreakable ? 0.45 : 0.78 });
                mesh.add(new THREE.LineSegments(edges, lineMat));

                // Glossy top specular strip
                const sheen = new THREE.Mesh(
                    new THREE.PlaneGeometry((brickW - 0.34), brickD * 0.26),
                    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: isUnbreakable ? 0.08 : 0.22 })
                );
                sheen.rotation.x = -Math.PI / 2;
                sheen.position.set(0, brickH / 2 + 0.01, -brickD * 0.24);
                mesh.add(sheen);

                this.scene.add(mesh);

                this.bricks.push({
                    mesh, type, hp: maxHp, maxHp, points, colorHex,
                    isUnbreakable, isExplosive, hasPowerUp,
                    width: brickW - 0.16, height: brickH, depth: brickD
                });
            }
        }

        this.totalBreakables = Math.max(1, this.breakablesRemaining);
        this.speedTier = 0;
        this.speedMultiplier = 1.0;
        this.speedColorHex = 0x00f0ff;
        this.checkSpeedEscalation(true);

        this.createBall(true);
        this.resetPaddle();
    }

    resetPaddle() {
        this.paddleTargetX = 0;
        this.paddleX = 0;
        this.setPaddleWidth(this.paddleBaseWidth);
        this.paddleGroup.position.set(0, 0, this.paddleZ);
        this.paddleGroup.rotation.z = 0;
        this.leftCannon.visible = false;
        this.rightCannon.visible = false;
    }

    launchStickyBalls() {
        let launched = false;
        for (const b of this.balls) {
            if (b.isSticky) {
                b.isSticky = false;
                const offset = (b.mesh.position.x - this.paddleGroup.position.x) / (this.paddleWidth / 2);
                const jitter = (Math.random() - 0.5) * 0.16;
                const angle = -Math.PI / 2 + (offset + jitter) * (Math.PI / 4.5);
                b.velocity.set(Math.cos(angle) * b.speed, 0, Math.sin(angle) * b.speed);
                launched = true;
            }
        }
        if (launched && this.soundEngine) this.soundEngine.playPaddleHit(0);
    }

    onPrimaryAction() {
        if (!this.isPlaying || this.isPaused) {
            if (this.shakeIntensity > 0) {
                this.shakeIntensity = 0;
                if (this.camera && this.baseCamPos) {
                    this.camera.position.copy(this.baseCamPos);
                    this.camera.lookAt(this.baseCamTarget);
                }
            }
            return;
        }
        if (this.balls.some(b => b.isSticky)) {
            this.launchStickyBalls();
            return;
        }
        if (this.powerUpManager.isBuffActive('LASER')) {
            this.powerUpManager.fireLasers(this.paddleGroup.position, this.paddleWidth);
        }
    }

    hitBrick(brick) {
        if (brick.isUnbreakable) {
            this.soundEngine.playWallHit();
            this.particleEngine.createSparks(brick.mesh.position, 0xffffff, 8);
            return false;
        }

        brick.hp--;
        if (brick.hp > 0) {
            brick.mesh.material.emissiveIntensity = 0.08;
            brick.mesh.material.color.multiplyScalar(0.72);
            this.soundEngine.playBounce(this.combo);
            this.particleEngine.createSparks(brick.mesh.position, brick.colorHex, 10);
            return false;
        }

        this.destroyBrick(brick);
        return true;
    }

    destroyBrick(brick, causedByExplosion = false) {
        const idx = this.bricks.indexOf(brick);
        if (idx === -1) return;

        this.bricks.splice(idx, 1);
        this.scene.remove(brick.mesh);

        this.combo++;
        if (this.combo > this.maxComboThisRun) this.maxComboThisRun = this.combo;
        this.bricksDestroyedThisRun++;

        const comboMultiplier = Math.min(10, 1 + (this.combo - 1) * 0.25);
        const earnedScore = Math.round(brick.points * comboMultiplier);
        this.score += earnedScore;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score, earnedScore, this.combo);

        this.soundEngine.playBrickBreak(brick.maxHp > 1);
        this.soundEngine.playBounce(this.combo);
        this.particleEngine.createBrickShatter(brick.mesh.position, brick.colorHex, causedByExplosion);

        if (brick.isExplosive) this.triggerExplosion(brick.mesh.position);
        if (brick.hasPowerUp || (!causedByExplosion && Math.random() < 0.12)) {
            this.powerUpManager.spawnPickup(brick.mesh.position);
        }

        this.breakablesRemaining = Math.max(0, this.breakablesRemaining - 1);

        // Check 30% / 20% / 10% speed escalation
        this.checkSpeedEscalation(false);

        if (this.breakablesRemaining <= 0 && !this.levelTransition) {
            this.handleLevelComplete();
        }
    }

    triggerExplosion(position) {
        this.soundEngine.playExplosion();
        this.addScreenShake(0.75);
        this.particleEngine.createShockwave(position, 0xff3300);

        const blastRadius = 4.2;
        const toDestroy = [];
        for (const other of this.bricks) {
            if (other.isUnbreakable) continue;
            if (position.distanceTo(other.mesh.position) <= blastRadius) {
                toDestroy.push(other);
            }
        }

        toDestroy.forEach((b, i) => {
            setTimeout(() => this.destroyBrick(b, true), i * 35);
        });
    }

    handleLevelComplete() {
        this.levelTransition = true;
        this.soundEngine.playLevelWin();
        this.addScreenShake(0.8);
        this.particleEngine.createShockwave(new THREE.Vector3(0, 0, 0), 0x00f0ff);
        if (this.onLevelCleared) this.onLevelCleared(this.levelIndex + 1);
    }

    onBallLost(ball) {
        const idx = this.balls.indexOf(ball);
        if (idx !== -1) {
            this.scene.remove(ball.mesh);
            this.balls.splice(idx, 1);
        }

        if (this.balls.length > 0) return;

        this.lives--;
        this.combo = 0;
        this.soundEngine.playBallLost();
        this.addScreenShake(0.6);

        if (this.onLivesUpdate) this.onLivesUpdate(this.lives);

        if (this.lives <= 0) {
            this.handleGameOver();
        } else {
            this.createBall(true);
        }
    }

    handleGameOver() {
        this.isPlaying = false;
        this.shakeIntensity = 0;
        this.camera.position.copy(this.baseCamPos);
        this.camera.lookAt(this.baseCamTarget);
        this.soundEngine.playGameOver();
        if (this.onGameOver) {
            this.onGameOver({
                score: this.score,
                level: this.levelIndex + 1,
                maxCombo: this.maxComboThisRun,
                bricksDestroyed: this.bricksDestroyedThisRun,
                timeSeconds: Math.floor((Date.now() - this.gameStartTime) / 1000)
            });
        }
    }

    applyPowerup(pType) {
        switch (pType.id) {
            case 'MULTIBALL':
                const existing = [...this.balls];
                existing.forEach(b => {
                    if (this.balls.length < 9) {
                        const b1 = this.createBall(false);
                        b1.mesh.position.copy(b.mesh.position);
                        b1.velocity.copy(b.velocity).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);

                        const b2 = this.createBall(false);
                        b2.mesh.position.copy(b.mesh.position);
                        b2.velocity.copy(b.velocity).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.35);
                    }
                });
                break;
            case 'LASER':
                this.leftCannon.visible = true;
                this.rightCannon.visible = true;
                break;
            case 'EXPAND':
                this.setPaddleWidth(this.paddleBaseWidth * 1.45);
                break;
            case 'FIREBALL':
                this.balls.forEach(b => {
                    b.isFireball = true;
                    b.mesh.material.emissive.setHex(0xff4400);
                    b.trailColor = 0xff5500;
                });
                break;
            case 'SLOW':
                this.syncBallSpeeds();
                break;
            case 'STICKY':
                this.paddleStripMat.color.setHex(0xbf00ff);
                break;
            case 'LIFE':
                this.lives = Math.min(5, this.lives + 1);
                if (this.onLivesUpdate) this.onLivesUpdate(this.lives);
                break;
        }
    }

    revertPowerup(typeId) {
        switch (typeId) {
            case 'LASER':
                this.leftCannon.visible = false;
                this.rightCannon.visible = false;
                break;
            case 'EXPAND':
                this.setPaddleWidth(this.paddleBaseWidth);
                break;
            case 'FIREBALL':
                this.balls.forEach(b => {
                    b.isFireball = false;
                    b.mesh.material.emissive.setHex(this.speedColorHex);
                    b.trailColor = this.speedColorHex;
                });
                break;
            case 'SLOW':
                this.syncBallSpeeds();
                break;
            case 'STICKY':
                this.paddleStripMat.color.setHex(0x00f0ff);
                break;
        }
    }

    update(delta) {
        this.elapsed += delta;

        // Ambient 3D stadium animations (even on title screen)
        if (this.starfield) this.starfield.rotation.y += delta * 0.015;
        if (this.reactorInnerArc) this.reactorInnerArc.rotation.z += delta * (0.9 + this.speedMultiplier * 0.7);
        for (const p of this.pylons) {
            p.ring.position.y = 1.6 + Math.sin(this.elapsed * 2.5 + p.baseZ) * 0.25;
        }
        const railSpeed = 12 * this.speedMultiplier;
        for (const rp of this.railPulses) {
            rp.position.z += railSpeed * delta;
            if (rp.position.z > this.maxZ) rp.position.z = this.minZ;
        }

        if (!this.isPlaying || this.isPaused) {
            if (this.shakeIntensity > 0) {
                this.shakeIntensity = 0;
                if (this.camera && this.baseCamPos) {
                    this.camera.position.copy(this.baseCamPos);
                    this.camera.lookAt(this.baseCamTarget);
                }
            }
            return;
        }

        // Thruster flame flicker
        const flameScale = 0.8 + Math.sin(this.elapsed * 32) * 0.25;
        if (this.leftThruster) this.leftThruster.scale.y = flameScale;
        if (this.rightThruster) this.rightThruster.scale.y = flameScale;

        // Pulse TNT & PowerUp bricks
        const pulse = 0.42 + Math.sin(this.elapsed * 5.5) * 0.28;
        for (const br of this.bricks) {
            if (br.isExplosive || br.hasPowerUp) {
                br.mesh.material.emissiveIntensity = pulse;
            }
        }

        const halfW = this.paddleWidth / 2;
        const prevX = this.paddleX;
        // Scale paddle responsiveness dynamically with ball speed tier (1.0x -> 2.0x -> 2.5x -> 2.8x)
        const tierBoost = 1.0 + (this.speedMultiplier - 1.0) * 0.65;

        if (this.inputMode === 'joystick') {
            // Frame-rate-independent ultra-smooth analog steering (zero rubber-band lag, instant reversal)
            const smoothFactor = 1 - Math.exp(-38 * delta);
            this.joystickVelX += (this.joystickAxis - this.joystickVelX) * smoothFactor;
            if (Math.abs(this.joystickAxis) < 0.005 && Math.abs(this.joystickVelX) < 0.01) {
                this.joystickVelX = 0;
            }
            const maxJoySpeed = 30.0 * tierBoost * this.mouseSensitivity;
            this.paddleX = Math.max(this.minX + halfW, Math.min(this.maxX - halfW, this.paddleX + this.joystickVelX * maxJoySpeed * delta));
            this.paddleTargetX = this.paddleX;
        } else {
            this.joystickVelX = 0;
            if (this.inputMode === 'keyboard') {
                const kbSpeed = 26.0 * tierBoost;
                if (this.keyLeft) this.paddleTargetX -= kbSpeed * delta;
                if (this.keyRight) this.paddleTargetX += kbSpeed * delta;
            }
            this.paddleTargetX = Math.max(this.minX + halfW, Math.min(this.maxX - halfW, this.paddleTargetX));
            const followRate = 1 - Math.exp(-28 * tierBoost * delta);
            this.paddleX += (this.paddleTargetX - this.paddleX) * followRate;
        }
        this.paddleGroup.position.x = this.paddleX;

        const paddleVelX = (this.paddleX - prevX) / Math.max(0.001, delta);
        const targetTilt = -paddleVelX * 0.012;
        this.paddleGroup.rotation.z += (targetTilt - this.paddleGroup.rotation.z) * 0.2;
        this.paddleLight.position.x = this.paddleX;

        const stickyBall = this.balls.find(b => b.isSticky);
        if (this.aimLine) {
            if (stickyBall) {
                this.aimLine.visible = true;
                this.aimLine.position.set(this.paddleX + stickyBall.stickyOffset, 0.12, this.paddleZ - 0.85);
            } else {
                this.aimLine.visible = false;
            }
        }

        this.powerUpManager.update(delta, (id) => this.revertPowerup(id));
        this.powerUpManager.checkPaddleCollision(this.paddleGroup.position, this.paddleWidth, (b) => this.applyPowerup(b));

        for (let i = this.powerUpManager.lasers.length - 1; i >= 0; i--) {
            const laser = this.powerUpManager.lasers[i];
            const lx = laser.mesh.position.x;
            const lz = laser.mesh.position.z;

            for (const brick of this.bricks) {
                const bx = brick.mesh.position.x;
                const bz = brick.mesh.position.z;
                if (Math.abs(lx - bx) < brick.width / 2 && Math.abs(lz - bz) < brick.depth / 2) {
                    this.scene.remove(laser.mesh);
                    this.powerUpManager.lasers.splice(i, 1);
                    this.hitBrick(brick);
                    break;
                }
            }
        }

        // Sub-stepped ball physics (prevents tunneling even at 2.8x Hyper Overdrive!)
        const subSteps = Math.max(2, Math.ceil(this.speedMultiplier * 2));
        const subDelta = delta / subSteps;

        for (let i = this.balls.length - 1; i >= 0; i--) {
            const b = this.balls[i];
            if (!b) continue;

            if (b.isSticky) {
                b.mesh.position.x = this.paddleX + b.stickyOffset;
                b.mesh.position.z = this.paddleZ - 0.85;
                continue;
            }

            this.particleEngine.emitBallTrail(b.mesh.position, b.trailColor, b.radius);

            let ballRemoved = false;
            for (let step = 0; step < subSteps; step++) {
                if (Math.abs(b.velocity.z) < 2.5 * this.speedMultiplier) {
                    b.velocity.z = Math.sign(b.velocity.z || 1) * 3.0 * this.speedMultiplier;
                    b.velocity.setLength(b.speed);
                }

                b.mesh.position.addScaledVector(b.velocity, subDelta);

                // Left / Right Walls
                if (b.mesh.position.x - b.radius < this.minX) {
                    b.mesh.position.x = this.minX + b.radius;
                    b.velocity.x = Math.abs(b.velocity.x);
                    this.soundEngine.playWallHit(-0.8);
                    this.particleEngine.createSparks(b.mesh.position, this.speedColorHex, 6);
                } else if (b.mesh.position.x + b.radius > this.maxX) {
                    b.mesh.position.x = this.maxX - b.radius;
                    b.velocity.x = -Math.abs(b.velocity.x);
                    this.soundEngine.playWallHit(0.8);
                    this.particleEngine.createSparks(b.mesh.position, this.speedColorHex, 6);
                }

                // Top Wall
                if (b.mesh.position.z - b.radius < this.minZ) {
                    b.mesh.position.z = this.minZ + b.radius;
                    b.velocity.z = Math.abs(b.velocity.z);
                    this.soundEngine.playWallHit(0);
                    this.particleEngine.createSparks(b.mesh.position, this.speedColorHex, 6);
                }

                // Paddle Collision
                const pz = this.paddleZ;
                const px = this.paddleGroup.position.x;
                const paddleHalfD = 0.56;

                if (b.velocity.z > 0 &&
                    b.mesh.position.z + b.radius >= pz - paddleHalfD &&
                    b.mesh.position.z - b.radius <= pz + paddleHalfD &&
                    b.mesh.position.x >= px - halfW - 0.25 &&
                    b.mesh.position.x <= px + halfW + 0.25) {

                    this.combo = 0;

                    if (this.powerUpManager.isBuffActive('STICKY')) {
                        b.isSticky = true;
                        b.stickyOffset = b.mesh.position.x - px;
                        this.soundEngine.playPaddleHit(px / (this.arenaWidth / 2));
                        break;
                    }

                    const hitFactor = Math.max(-1, Math.min(1, (b.mesh.position.x - px) / halfW));
                    const maxAngle = Math.PI * 0.40;
                    const angle = -Math.PI / 2 + hitFactor * maxAngle;

                    b.velocity.x = Math.cos(angle) * b.speed;
                    b.velocity.z = Math.sin(angle) * b.speed;
                    b.mesh.position.z = pz - paddleHalfD - b.radius;

                    this.soundEngine.playPaddleHit(px / (this.arenaWidth / 2));
                    this.particleEngine.createSparks(b.mesh.position, this.speedColorHex, 12);
                    continue;
                }

                // Bottom Shield Barrier
                if (this.powerUpManager.shieldMesh && this.powerUpManager.shieldMesh.visible) {
                    if (b.mesh.position.z + b.radius >= 14.2) {
                        b.velocity.z = -Math.abs(b.velocity.z);
                        b.mesh.position.z = 14.0;
                        this.soundEngine.playPaddleHit(0);
                        this.particleEngine.createSparks(b.mesh.position, 0x00aaff, 20);
                        this.powerUpManager.shieldMesh.visible = false;
                        this.powerUpManager.activeBuffs.delete('SHIELD');
                        continue;
                    }
                }

                // Ball Lost
                if (b.mesh.position.z > this.maxZ + 1.5) {
                    this.onBallLost(b);
                    ballRemoved = true;
                    break;
                }

                // Brick Collisions
                for (let j = this.bricks.length - 1; j >= 0; j--) {
                    const brick = this.bricks[j];
                    const halfBW = brick.width / 2;
                    const halfBD = brick.depth / 2;

                    const nearestX = Math.max(brick.mesh.position.x - halfBW, Math.min(b.mesh.position.x, brick.mesh.position.x + halfBW));
                    const nearestZ = Math.max(brick.mesh.position.z - halfBD, Math.min(b.mesh.position.z, brick.mesh.position.z + halfBD));
                    const dx = b.mesh.position.x - nearestX;
                    const dz = b.mesh.position.z - nearestZ;

                    if ((dx * dx + dz * dz) < (b.radius * b.radius)) {
                        if (!b.isFireball) {
                            if (Math.abs(dx) > Math.abs(dz)) {
                                b.velocity.x = -b.velocity.x;
                                b.mesh.position.x = nearestX + Math.sign(dx) * (b.radius + 0.02);
                            } else {
                                b.velocity.z = -b.velocity.z;
                                b.mesh.position.z = nearestZ + Math.sign(dz) * (b.radius + 0.02);
                            }
                        }
                        this.hitBrick(brick);
                        break;
                    }
                }
            }
            if (ballRemoved) continue;
        }

        this.particleEngine.update(delta);

        // Non-drifting camera shake
        if (this.shakeIntensity > 0) {
            this.camera.position.set(
                this.baseCamPos.x + (Math.random() - 0.5) * this.shakeIntensity,
                this.baseCamPos.y + (Math.random() - 0.5) * this.shakeIntensity,
                this.baseCamPos.z
            );
            this.camera.lookAt(this.baseCamTarget);
            this.shakeIntensity = Math.max(0, this.shakeIntensity - delta * 3.8);
        } else {
            this.camera.position.copy(this.baseCamPos);
            this.camera.lookAt(this.baseCamTarget);
        }
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }

    onResize() {
        if (!this.container || !this.renderer || !this.camera) return;
        const width = this.container.clientWidth || window.innerWidth || 1024;
        const height = this.container.clientHeight || window.innerHeight || 768;
        this.renderer.setSize(width, height);
        this.updateCameraPosition();
    }

    startNewGame() {
        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.combo = 0;
        this.maxComboThisRun = 0;
        this.bricksDestroyedThisRun = 0;
        this.gameStartTime = Date.now();
        this.isPlaying = true;
        this.isPaused = false;
        this.levelTransition = false;

        this.loadLevel(0);
        this.soundEngine.startMusic();
    }

    nextLevel() {
        this.levelTransition = false;
        this.combo = 0;
        this.loadLevel(this.levelIndex + 1);
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        return this.isPaused;
    }
}


/* ==========================================================================
   ENGINE 2: AAA True 3D-Projected Canvas Engine (Zero WebGL Dependency)
   Flanking 3D energy pylons, rotating floor reactor, glossy beveled 3D bricks,
   thruster paddle, comet speed trails, shockwaves, and sub-stepped physics.
   ========================================================================== */

class Canvas3DGameEngine {
    constructor(canvasContainer) {
        this.container = canvasContainer;
        this.engineType = 'canvas2d';

        this.arenaWidth = 21.0;
        this.arenaLength = 28.0;
        this.minX = -this.arenaWidth / 2;
        this.maxX = this.arenaWidth / 2;
        this.minZ = -this.arenaLength / 2;
        this.maxZ = this.arenaLength / 2;
        this.paddleZ = this.maxZ - 2.0;

        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.combo = 0;
        this.maxComboThisRun = 0;
        this.bricksDestroyedThisRun = 0;
        this.gameStartTime = 0;
        this.isPlaying = false;
        this.isPaused = false;
        this.levelTransition = false;
        this.elapsed = 0;

        // Speed Escalation State
        this.totalBreakables = 1;
        this.breakablesRemaining = 0;
        this.speedTier = 0;
        this.speedMultiplier = 1.0;
        this.speedColor = '#00f0ff';

        this.paddleTargetX = 0;
        this.paddleX = 0;
        this.paddleBaseWidth = 4.2;
        this.paddleWidth = this.paddleBaseWidth;
        this.mouseSensitivity = 1.0;
        this.inputMode = 'mouse';
        this.keyLeft = false;
        this.keyRight = false;
        this.joystickAxis = 0;
        this.joystickVelX = 0;

        this.cameraMode = 'arcade';
        this.shakeIntensity = 0;
        this.themeBg = '#060c1c';
        this.themeGrid = '#00f0ff';

        this.bricks = [];
        this.balls = [];
        this.particles = [];
        this.shockwaves = [];
        this.pickups = [];
        this.lasers = [];
        this.activeBuffs = new Map();
        this.powerUpManager = { activeBuffs: this.activeBuffs };

        // Background stars
        this.stars = [];
        for (let i = 0; i < 160; i++) {
            this.stars.push({
                x: Math.random(),
                y: Math.random(),
                r: 0.6 + Math.random() * 1.5,
                a: 0.2 + Math.random() * 0.6,
                twinkle: Math.random() * Math.PI * 2
            });
        }

        // Animated rail pulses
        this.railPulses = [
            { side: -1, z: -12 },
            { side: 1, z: -4 },
            { side: -1, z: 4 },
            { side: 1, z: 10 }
        ];

        this.soundEngine = window.soundEngine;

        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }

        this.canvas = document.createElement('canvas');
        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.ctx = this.canvas.getContext('2d');
        this.container.appendChild(this.canvas);

        this.onResize();
        window.addEventListener('resize', () => this.onResize());

        console.log('[CyberBreak] AAA True 3D-Projected Canvas Engine mounted.');
    }

    onResize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = this.container.clientWidth || window.innerWidth || 1024;
        this.height = this.container.clientHeight || window.innerHeight || 768;
        this.canvas.width = Math.round(this.width * dpr);
        this.canvas.height = Math.round(this.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.updateCameraFit();
    }

    updateCameraFit() {
        const aspect = this.width / Math.max(1, this.height);
        this.cam = computeFittedCamera(aspect, this.cameraMode);
        this.focalLen = (this.height / 2) / Math.tan(this.cam.vfov / 2);
    }

    project(x, y, z) {
        const vx = x - this.cam.position.x;
        const vy = y - this.cam.position.y;
        const vz = z - this.cam.position.z;

        const camX = vx;
        const camY = vy * this.cam.cosE - vz * this.cam.sinE;
        const camZ = -vy * this.cam.sinE - vz * this.cam.cosE;

        const depth = Math.max(0.5, camZ);
        const scale = this.focalLen / depth;
        const yStretch = this.cam.verticalStretch || 1.0;

        return {
            x: this.width / 2 + camX * scale,
            y: this.height / 2 - camY * scale * yStretch,
            scale,
            depth
        };
    }

    screenXToArenaX(clientX) {
        const rect = this.container.getBoundingClientRect();
        if (!rect.width) return 0;
        const pLeft = this.project(this.minX, 0, this.paddleZ);
        const pRight = this.project(this.maxX, 0, this.paddleZ);
        const localX = clientX - rect.left;
        const centerX = (pLeft.x + pRight.x) / 2;
        const halfPx = Math.max(50, (pRight.x - pLeft.x) / 2);
        return ((localX - centerX) / halfPx) * (this.arenaWidth / 2) * this.mouseSensitivity;
    }

    hasStickyBall() {
        return this.balls.some(b => b.isSticky);
    }

    setCameraMode(mode) {
        this.cameraMode = mode;
        this.updateCameraFit();
    }

    addScreenShake(amount = 0.5) {
        this.shakeIntensity = Math.min(1.4, this.shakeIntensity + amount);
    }

    syncBallSpeeds() {
        const isSlow = this.activeBuffs.has('SLOW');
        const slowFactor = isSlow ? 0.65 : 1.0;

        for (const b of this.balls) {
            b.speed = b.baseSpeed * this.speedMultiplier * slowFactor;
            if (!b.isSticky) {
                const len = Math.hypot(b.vx, b.vz);
                if (len > 0.001) {
                    b.vx = (b.vx / len) * b.speed;
                    b.vz = (b.vz / len) * b.speed;
                }
            }
        }
    }

    checkSpeedEscalation(forceNotify = false) {
        const info = getSpeedTierInfo(this.breakablesRemaining, this.totalBreakables);
        const changed = info.tier !== this.speedTier;

        this.speedTier = info.tier;
        this.speedMultiplier = info.multiplier;
        this.speedColor = info.color;

        if (changed || forceNotify) {
            this.syncBallSpeeds();

            if (info.tier > 0 && changed) {
                if (this.soundEngine && this.soundEngine.playSpeedBoost) {
                    this.soundEngine.playSpeedBoost(info.tier);
                }
                this.addScreenShake(0.45);
                this.shockwaves.push({ x: 0, z: 2.2, radius: 0.6, maxRadius: 14, life: 1.0, color: info.color });
            }

            if (this.onSpeedTierChange) {
                this.onSpeedTierChange(info, changed && info.tier > 0);
            }
        }
    }

    createBall(isSticky = false, launchAngle = -Math.PI / 2) {
        const baseSpeed = 15.5;
        const isSlow = this.activeBuffs.has('SLOW');
        const effectiveSpeed = baseSpeed * this.speedMultiplier * (isSlow ? 0.65 : 1.0);
        const ball = {
            x: this.paddleX,
            y: 0.1,
            z: this.paddleZ - (isSticky ? 0.85 : 1.25),
            vx: Math.cos(launchAngle) * effectiveSpeed,
            vz: Math.sin(launchAngle) * effectiveSpeed,
            radius: 0.38,
            speed: effectiveSpeed,
            baseSpeed,
            isSticky,
            stickyOffset: 0,
            isFireball: this.activeBuffs.has('FIREBALL'),
            trail: []
        };
        this.balls.push(ball);
        return ball;
    }

    loadLevel(levelIndex) {
        this.levelIndex = levelIndex;
        const levelDef = LEVEL_DEFINITIONS[levelIndex % LEVEL_DEFINITIONS.length];

        this.themeBg = '#' + levelDef.theme.arenaColor.toString(16).padStart(6, '0');
        this.themeGrid = '#' + levelDef.theme.gridColor.toString(16).padStart(6, '0');

        this.bricks = [];
        this.balls = [];
        this.particles = [];
        this.shockwaves = [];
        this.pickups = [];
        this.lasers = [];
        this.activeBuffs.clear();

        const rows = levelDef.rows;
        const cols = levelDef.cols;
        const brickW = (this.arenaWidth - 1.6) / cols;
        const brickH = 0.88;
        const brickD = 0.98;
        const startZ = this.minZ + 2.6;
        const startX = -((cols * brickW) / 2) + brickW / 2;

        this.breakablesRemaining = 0;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const type = levelDef.grid[r][c];
                if (type === BRICK_TYPES.EMPTY) continue;

                const posX = startX + c * brickW;
                const posZ = startZ + r * (brickD + 0.28);

                let topColor = '#00e5ff';
                let frontColor = '#009bb8';
                let sideColor = '#006b82';
                let edgeColor = '#b8ffff';
                let maxHp = 1;
                let points = 100;
                let isUnbreakable = false;
                let isExplosive = false;
                let hasPowerUp = false;

                switch (type) {
                    case BRICK_TYPES.CYAN:
                        topColor = '#00e5ff'; frontColor = '#009bb8'; sideColor = '#006b82'; edgeColor = '#b8ffff'; points = 100; break;
                    case BRICK_TYPES.MAGENTA:
                        topColor = '#ff2a9d'; frontColor = '#b8146b'; sideColor = '#7d0a48'; edgeColor = '#fbcfe8'; points = 120; break;
                    case BRICK_TYPES.GOLD:
                        topColor = '#ffc400'; frontColor = '#c78f00'; sideColor = '#8a6000'; edgeColor = '#fef08a'; points = 150; break;
                    case BRICK_TYPES.LIME:
                        topColor = '#00ff77'; frontColor = '#00b353'; sideColor = '#007a39'; edgeColor = '#bbf7d0'; points = 110; break;
                    case BRICK_TYPES.ARMORED_2:
                        topColor = '#94a3b8'; frontColor = '#64748b'; sideColor = '#475569'; edgeColor = '#f1f5f9'; maxHp = 2; points = 250; break;
                    case BRICK_TYPES.ARMORED_3:
                        topColor = '#eab308'; frontColor = '#a16207'; sideColor = '#713f12'; edgeColor = '#fef08a'; maxHp = 3; points = 450; break;
                    case BRICK_TYPES.EXPLOSIVE:
                        topColor = '#ff3b14'; frontColor = '#b81d00'; sideColor = '#7a1100'; edgeColor = '#ffbb33'; isExplosive = true; points = 300; break;
                    case BRICK_TYPES.POWERUP:
                        topColor = '#b366ff'; frontColor = '#7e22ce'; sideColor = '#581c87'; edgeColor = '#f5d0fe'; hasPowerUp = true; points = 150; break;
                    case BRICK_TYPES.UNBREAKABLE:
                        topColor = '#475569'; frontColor = '#334155'; sideColor = '#1e293b'; edgeColor = '#94a3b8'; isUnbreakable = true; points = 0; break;
                }

                if (!isUnbreakable) this.breakablesRemaining++;

                this.bricks.push({
                    x: posX, y: 0.05, z: posZ,
                    w: brickW - 0.16, h: brickH, d: brickD,
                    type, hp: maxHp, maxHp, points,
                    colorStr: topColor, topColor, frontColor, sideColor, edgeColor,
                    isUnbreakable, isExplosive, hasPowerUp
                });
            }
        }

        this.totalBreakables = Math.max(1, this.breakablesRemaining);
        this.speedTier = 0;
        this.speedMultiplier = 1.0;
        this.speedColor = '#00f0ff';
        this.checkSpeedEscalation(true);

        this.createBall(true);
        this.paddleTargetX = 0;
        this.paddleX = 0;
        this.paddleWidth = this.paddleBaseWidth;
    }

    launchStickyBalls() {
        let launched = false;
        for (const b of this.balls) {
            if (b.isSticky) {
                b.isSticky = false;
                const offset = (b.x - this.paddleX) / (this.paddleWidth / 2);
                const jitter = (Math.random() - 0.5) * 0.16;
                const angle = -Math.PI / 2 + (offset + jitter) * (Math.PI / 4.5);
                b.vx = Math.cos(angle) * b.speed;
                b.vz = Math.sin(angle) * b.speed;
                launched = true;
            }
        }
        if (launched && this.soundEngine) this.soundEngine.playPaddleHit(0);
    }

    onPrimaryAction() {
        if (!this.isPlaying || this.isPaused) {
            if (this.shakeIntensity > 0) {
                this.shakeIntensity = 0;
                if (this.camera && this.baseCamPos) {
                    this.camera.position.copy(this.baseCamPos);
                    this.camera.lookAt(this.baseCamTarget);
                }
            }
            return;
        }
        if (this.balls.some(b => b.isSticky)) {
            this.launchStickyBalls();
            return;
        }
        if (this.activeBuffs.has('LASER')) {
            const offset = this.paddleWidth * 0.35;
            this.lasers.push({ x: this.paddleX - offset, y: 0.2, z: this.paddleZ - 0.8, speed: 28 });
            this.lasers.push({ x: this.paddleX + offset, y: 0.2, z: this.paddleZ - 0.8, speed: 28 });
            if (this.soundEngine) this.soundEngine.playLaserFire();
        }
    }

    hitBrick(brick) {
        if (brick.isUnbreakable) {
            if (this.soundEngine) this.soundEngine.playWallHit();
            this.createSparks(brick.x, brick.z, '#ffffff', 8);
            return;
        }

        brick.hp--;
        if (brick.hp > 0) {
            if (this.soundEngine) this.soundEngine.playBounce(this.combo);
            this.createSparks(brick.x, brick.z, brick.colorStr, 10);
            return;
        }

        this.destroyBrick(brick);
    }

    destroyBrick(brick, causedByExplosion = false) {
        const idx = this.bricks.indexOf(brick);
        if (idx === -1) return;

        this.bricks.splice(idx, 1);

        this.combo++;
        if (this.combo > this.maxComboThisRun) this.maxComboThisRun = this.combo;
        this.bricksDestroyedThisRun++;

        const comboMultiplier = Math.min(10, 1 + (this.combo - 1) * 0.25);
        const earnedScore = Math.round(brick.points * comboMultiplier);
        this.score += earnedScore;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score, earnedScore, this.combo);

        if (this.soundEngine) {
            this.soundEngine.playBrickBreak(brick.maxHp > 1);
            this.soundEngine.playBounce(this.combo);
        }

        this.createShatter(brick.x, brick.z, brick.colorStr, causedByExplosion);

        if (brick.isExplosive) this.triggerExplosion(brick.x, brick.z);
        if (brick.hasPowerUp || (!causedByExplosion && Math.random() < 0.12)) {
            this.spawnPickup(brick.x, brick.z);
        }

        this.breakablesRemaining = Math.max(0, this.breakablesRemaining - 1);

        // Check 30% / 20% / 10% speed escalation
        this.checkSpeedEscalation(false);

        if (this.breakablesRemaining <= 0 && !this.levelTransition) {
            this.levelTransition = true;
            if (this.soundEngine) this.soundEngine.playLevelWin();
            this.addScreenShake(0.8);
            this.shockwaves.push({ x: 0, z: 0, radius: 0.5, maxRadius: 16, life: 1.0, color: '#00f0ff' });
            if (this.onLevelCleared) this.onLevelCleared(this.levelIndex + 1);
        }
    }

    triggerExplosion(x, z) {
        if (this.soundEngine) this.soundEngine.playExplosion();
        this.addScreenShake(0.75);
        this.shockwaves.push({ x, z, radius: 0.4, maxRadius: 6.0, life: 1.0, color: '#ff4400' });

        const blastRadius = 4.2;
        const toDestroy = [];
        for (const other of this.bricks) {
            if (other.isUnbreakable) continue;
            const dist = Math.hypot(x - other.x, z - other.z);
            if (dist <= blastRadius) toDestroy.push(other);
        }

        toDestroy.forEach((b, i) => {
            setTimeout(() => this.destroyBrick(b, true), i * 35);
        });
    }

    spawnPickup(x, z) {
        const keys = ['MULTIBALL', 'MULTIBALL', 'LASER', 'LASER', 'EXPAND', 'FIREBALL', 'SHIELD', 'SLOW', 'STICKY', 'LIFE'];
        const typeKey = keys[Math.floor(Math.random() * keys.length)];
        const pType = POWERUP_TYPES[typeKey];
        if (pType) {
            this.pickups.push({ x, z, type: pType, speed: 6.0 });
            if (this.soundEngine) this.soundEngine.playPowerupSpawn();
        }
    }

    createShatter(x, z, colorStr, isBig = false) {
        const count = isBig ? 26 : 14;
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x, y: 0.3, z,
                vx: (Math.random() - 0.5) * 9,
                vy: (Math.random() * 6) + 2,
                vz: (Math.random() - 0.5) * 9,
                color: colorStr,
                size: 0.16 + Math.random() * 0.18,
                life: 1.0,
                decay: 1.1 + Math.random() * 0.7
            });
        }
    }

    createSparks(x, z, colorStr, count = 10) {
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x, y: 0.2, z,
                vx: (Math.random() - 0.5) * 6,
                vy: (Math.random() * 4) + 1.5,
                vz: (Math.random() - 0.5) * 6,
                color: colorStr,
                size: 0.1 + Math.random() * 0.1,
                life: 0.65,
                decay: 2.2
            });
        }
    }

    onBallLost(ball) {
        const idx = this.balls.indexOf(ball);
        if (idx !== -1) this.balls.splice(idx, 1);
        if (this.balls.length > 0) return;

        this.lives--;
        this.combo = 0;
        if (this.soundEngine) this.soundEngine.playBallLost();
        this.addScreenShake(0.6);

        if (this.onLivesUpdate) this.onLivesUpdate(this.lives);

        if (this.lives <= 0) {
            this.isPlaying = false;
            this.shakeIntensity = 0;
            if (this.soundEngine) this.soundEngine.playGameOver();
            if (this.onGameOver) {
                this.onGameOver({
                    score: this.score,
                    level: this.levelIndex + 1,
                    maxCombo: this.maxComboThisRun,
                    bricksDestroyed: this.bricksDestroyedThisRun,
                    timeSeconds: Math.floor((Date.now() - this.gameStartTime) / 1000)
                });
            }
        } else {
            this.createBall(true);
        }
    }

    applyBuff(pType) {
        if (pType.duration > 0) {
            this.activeBuffs.set(pType.id, {
                type: pType,
                remainingTime: pType.duration,
                totalDuration: pType.duration
            });
        }

        switch (pType.id) {
            case 'MULTIBALL':
                const existing = [...this.balls];
                existing.forEach(b => {
                    if (this.balls.length < 9) {
                        const b1 = this.createBall(false);
                        b1.x = b.x; b1.z = b.z;
                        const ang1 = Math.atan2(b.vz, b.vx) + 0.35;
                        b1.vx = Math.cos(ang1) * b1.speed;
                        b1.vz = Math.sin(ang1) * b1.speed;

                        const b2 = this.createBall(false);
                        b2.x = b.x; b2.z = b.z;
                        const ang2 = Math.atan2(b.vz, b.vx) - 0.35;
                        b2.vx = Math.cos(ang2) * b2.speed;
                        b2.vz = Math.sin(ang2) * b2.speed;
                    }
                });
                break;
            case 'EXPAND':
                this.paddleWidth = this.paddleBaseWidth * 1.45;
                break;
            case 'FIREBALL':
                this.balls.forEach(b => b.isFireball = true);
                break;
            case 'SLOW':
                this.syncBallSpeeds();
                break;
            case 'LIFE':
                this.lives = Math.min(5, this.lives + 1);
                if (this.onLivesUpdate) this.onLivesUpdate(this.lives);
                break;
        }

        if (this.soundEngine) this.soundEngine.playPowerupCollect();
    }

    revertBuff(id) {
        if (id === 'EXPAND') this.paddleWidth = this.paddleBaseWidth;
        if (id === 'FIREBALL') this.balls.forEach(b => b.isFireball = false);
        if (id === 'SLOW') this.syncBallSpeeds();
    }

    update(delta) {
        this.elapsed += delta;

        // Animate rail pulses
        const railSpeed = 12 * this.speedMultiplier;
        for (const rp of this.railPulses) {
            rp.z += railSpeed * delta;
            if (rp.z > this.maxZ) rp.z = this.minZ;
        }

        if (!this.isPlaying || this.isPaused) {
            if (this.shakeIntensity > 0) {
                this.shakeIntensity = 0;
                if (this.camera && this.baseCamPos) {
                    this.camera.position.copy(this.baseCamPos);
                    this.camera.lookAt(this.baseCamTarget);
                }
            }
            return;
        }

        const halfW = this.paddleWidth / 2;
        const tierBoost = 1.0 + (this.speedMultiplier - 1.0) * 0.65;

        if (this.inputMode === 'joystick') {
            const smoothFactor = 1 - Math.exp(-38 * delta);
            this.joystickVelX += (this.joystickAxis - this.joystickVelX) * smoothFactor;
            if (Math.abs(this.joystickAxis) < 0.005 && Math.abs(this.joystickVelX) < 0.01) {
                this.joystickVelX = 0;
            }
            const maxJoySpeed = 30.0 * tierBoost * this.mouseSensitivity;
            this.paddleX = Math.max(this.minX + halfW, Math.min(this.maxX - halfW, this.paddleX + this.joystickVelX * maxJoySpeed * delta));
            this.paddleTargetX = this.paddleX;
        } else {
            this.joystickVelX = 0;
            if (this.inputMode === 'keyboard') {
                const kbSpeed = 26.0 * tierBoost;
                if (this.keyLeft) this.paddleTargetX -= kbSpeed * delta;
                if (this.keyRight) this.paddleTargetX += kbSpeed * delta;
            }
            this.paddleTargetX = Math.max(this.minX + halfW, Math.min(this.maxX - halfW, this.paddleTargetX));
            const followRate = 1 - Math.exp(-28 * tierBoost * delta);
            this.paddleX += (this.paddleTargetX - this.paddleX) * followRate;
        }

        for (const [key, buff] of this.activeBuffs.entries()) {
            buff.remainingTime -= delta;
            if (buff.remainingTime <= 0) {
                this.activeBuffs.delete(key);
                this.revertBuff(key);
            }
        }

        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            p.z += p.speed * delta;

            if (Math.abs(p.z - this.paddleZ) < 0.9 && Math.abs(p.x - this.paddleX) < (halfW + 0.6)) {
                this.applyBuff(p.type);
                this.createSparks(p.x, p.z, '#00f0ff', 20);
                this.pickups.splice(i, 1);
                continue;
            }
            if (p.z > this.maxZ + 3) this.pickups.splice(i, 1);
        }

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.z -= l.speed * delta;
            let hit = false;
            for (const b of this.bricks) {
                if (Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.z - b.z) < b.d / 2) {
                    this.lasers.splice(i, 1);
                    this.hitBrick(b);
                    hit = true;
                    break;
                }
            }
            if (!hit && l.z < this.minZ - 2) this.lasers.splice(i, 1);
        }

        // Sub-stepped ball collision physics (zero tunneling at 2.0x / 2.5x / 2.8x)
        const subSteps = Math.max(2, Math.ceil(this.speedMultiplier * 2));
        const subDelta = delta / subSteps;

        for (let i = this.balls.length - 1; i >= 0; i--) {
            const b = this.balls[i];
            if (!b) continue;

            if (b.isSticky) {
                b.x = this.paddleX + b.stickyOffset;
                b.z = this.paddleZ - 0.85;
                continue;
            }

            b.trail.push({ x: b.x, z: b.z });
            const maxTrail = this.speedTier >= 2 ? 16 : (this.speedTier === 1 ? 13 : 10);
            while (b.trail.length > maxTrail) b.trail.shift();

            let ballRemoved = false;
            for (let step = 0; step < subSteps; step++) {
                if (Math.abs(b.vz) < 2.5 * this.speedMultiplier) {
                    b.vz = Math.sign(b.vz || 1) * 3.0 * this.speedMultiplier;
                    const len = Math.hypot(b.vx, b.vz) || 1;
                    b.vx = (b.vx / len) * b.speed;
                    b.vz = (b.vz / len) * b.speed;
                }

                b.x += b.vx * subDelta;
                b.z += b.vz * subDelta;

                if (b.x - b.radius < this.minX) {
                    b.x = this.minX + b.radius;
                    b.vx = Math.abs(b.vx);
                    if (this.soundEngine) this.soundEngine.playWallHit(-0.8);
                    this.createSparks(b.x, b.z, this.speedColor, 6);
                } else if (b.x + b.radius > this.maxX) {
                    b.x = this.maxX - b.radius;
                    b.vx = -Math.abs(b.vx);
                    if (this.soundEngine) this.soundEngine.playWallHit(0.8);
                    this.createSparks(b.x, b.z, this.speedColor, 6);
                }

                if (b.z - b.radius < this.minZ) {
                    b.z = this.minZ + b.radius;
                    b.vz = Math.abs(b.vz);
                    if (this.soundEngine) this.soundEngine.playWallHit(0);
                    this.createSparks(b.x, b.z, this.speedColor, 6);
                }

                const pz = this.paddleZ;
                const px = this.paddleX;
                if (b.vz > 0 &&
                    b.z + b.radius >= pz - 0.56 &&
                    b.z - b.radius <= pz + 0.56 &&
                    b.x >= px - halfW - 0.25 &&
                    b.x <= px + halfW + 0.25) {

                    this.combo = 0;
                    if (this.activeBuffs.has('STICKY')) {
                        b.isSticky = true;
                        b.stickyOffset = b.x - px;
                        if (this.soundEngine) this.soundEngine.playPaddleHit(px / (this.arenaWidth / 2));
                        break;
                    }

                    const hitFactor = Math.max(-1, Math.min(1, (b.x - px) / halfW));
                    const maxAngle = Math.PI * 0.40;
                    const angle = -Math.PI / 2 + hitFactor * maxAngle;

                    b.vx = Math.cos(angle) * b.speed;
                    b.vz = Math.sin(angle) * b.speed;
                    b.z = pz - 0.56 - b.radius;

                    if (this.soundEngine) this.soundEngine.playPaddleHit(px / (this.arenaWidth / 2));
                    this.createSparks(b.x, b.z, this.speedColor, 12);
                    this.shockwaves.push({ x: b.x, z: pz, radius: 0.2, maxRadius: 2.2, life: 0.75, color: this.speedColor });
                    continue;
                }

                if (this.activeBuffs.has('SHIELD') && b.z + b.radius >= 14.2) {
                    b.vz = -Math.abs(b.vz);
                    b.z = 14.0;
                    this.createSparks(b.x, b.z, '#00ccff', 20);
                    this.activeBuffs.delete('SHIELD');
                    continue;
                }

                if (b.z > this.maxZ + 1.5) {
                    this.onBallLost(b);
                    ballRemoved = true;
                    break;
                }

                for (let j = this.bricks.length - 1; j >= 0; j--) {
                    const brick = this.bricks[j];
                    const halfBW = brick.w / 2;
                    const halfBD = brick.d / 2;

                    const nearestX = Math.max(brick.x - halfBW, Math.min(b.x, brick.x + halfBW));
                    const nearestZ = Math.max(brick.z - halfBD, Math.min(b.z, brick.z + halfBD));
                    const dx = b.x - nearestX;
                    const dz = b.z - nearestZ;

                    if ((dx * dx + dz * dz) < (b.radius * b.radius)) {
                        if (!b.isFireball) {
                            if (Math.abs(dx) > Math.abs(dz)) {
                                b.vx = -b.vx;
                                b.x = nearestX + Math.sign(dx) * (b.radius + 0.02);
                            } else {
                                b.vz = -b.vz;
                                b.z = nearestZ + Math.sign(dz) * (b.radius + 0.02);
                            }
                        }
                        this.hitBrick(brick);
                        break;
                    }
                }
            }
            if (ballRemoved) continue;
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= p.decay * delta;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * delta;
            p.y += p.vy * delta;
            p.z += p.vz * delta;
            p.vy -= 9.8 * delta;
        }

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.radius += delta * 14;
            sw.life -= delta * 1.9;
            if (sw.life <= 0 || sw.radius >= sw.maxRadius) {
                this.shockwaves.splice(i, 1);
            }
        }

        if (this.shakeIntensity > 0) {
            this.shakeIntensity = Math.max(0, this.shakeIntensity - delta * 3.8);
        }
    }

    drawQuad(ctx, p1, p2, p3, p4, fillStyle, strokeStyle = null, lineWidth = 1) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        if (fillStyle) {
            ctx.fillStyle = fillStyle;
            ctx.fill();
        }
        if (strokeStyle) {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
        }
    }

    drawBox3D(ctx, cx, cy, cz, w, h, d, topCol, frontCol, sideCol, edgeCol, glow = null, glossy = false) {
        const hx = w / 2;
        const hz = d / 2;
        const yBot = cy - h / 2;
        const yTop = cy + h / 2;

        const btl = this.project(cx - hx, yBot, cz - hz);
        const btr = this.project(cx + hx, yBot, cz - hz);
        const bbr = this.project(cx + hx, yBot, cz + hz);
        const bbl = this.project(cx - hx, yBot, cz + hz);

        const ttl = this.project(cx - hx, yTop, cz - hz);
        const ttr = this.project(cx + hx, yTop, cz - hz);
        const tbr = this.project(cx + hx, yTop, cz + hz);
        const tbl = this.project(cx - hx, yTop, cz + hz);

        if (glow) {
            ctx.shadowColor = glow;
            ctx.shadowBlur = 14;
        }

        if (cx > 0.05) {
            this.drawQuad(ctx, btl, bbl, tbl, ttl, sideCol);
        } else if (cx < -0.05) {
            this.drawQuad(ctx, btr, bbr, tbr, ttr, sideCol);
        }

        this.drawQuad(ctx, bbl, bbr, tbr, tbl, frontCol);
        this.drawQuad(ctx, ttl, ttr, tbr, tbl, topCol, edgeCol, 1.15);

        if (glow) {
            ctx.shadowBlur = 0;
        }

        // Specular glass sheen on top edge of bricks
        if (glossy) {
            const s1 = this.project(cx - hx * 0.84, yTop + 0.01, cz - hz * 0.72);
            const s2 = this.project(cx + hx * 0.84, yTop + 0.01, cz - hz * 0.72);
            const s3 = this.project(cx + hx * 0.84, yTop + 0.01, cz - hz * 0.15);
            const s4 = this.project(cx - hx * 0.84, yTop + 0.01, cz - hz * 0.15);
            this.drawQuad(ctx, s1, s2, s3, s4, 'rgba(255, 255, 255, 0.22)');
        }
    }

    render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const accentColor = this.speedTier > 0 ? this.speedColor : this.themeGrid;

        ctx.save();

        // 1. Deep Atmospheric Cyber Nebula Backdrop
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        bgGrad.addColorStop(0, this.speedTier >= 3 ? '#260a24' : (this.speedTier >= 2 ? '#231308' : '#101f42'));
        bgGrad.addColorStop(0.5, this.themeBg);
        bgGrad.addColorStop(1, '#02050c');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Twinkling starfield
        for (const s of this.stars) {
            const alpha = s.a * (0.65 + 0.35 * Math.sin(this.elapsed * 2.0 + s.twinkle));
            ctx.fillStyle = `rgba(145, 220, 255, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
            ctx.fill();
        }

        if (this.isPlaying && !this.isPaused && this.shakeIntensity > 0) {
            ctx.translate((Math.random() - 0.5) * this.shakeIntensity * 14, (Math.random() - 0.5) * this.shakeIntensity * 14);
        }

        // 2. Flanking Futuristic 3D Cyber Stadium Pylons (Desktop / Landscape only)
        if (!this.cam.isPortraitMobile) {
            const pylonZs = [-11, -3, 5, 12];
            for (const pz of pylonZs) {
                for (const side of [-1, 1]) {
                    const px = side * (this.maxX + 3.2);
                    this.drawBox3D(ctx, px, 0.2, pz, 1.05, 3.0, 1.05, '#162547', '#0d1730', '#091022', accentColor);
                    const hoverY = 1.85 + Math.sin(this.elapsed * 2.6 + pz) * 0.2;
                    this.drawBox3D(ctx, px, hoverY, pz, 0.85, 0.16, 0.85, accentColor, accentColor, accentColor, '#ffffff', accentColor);
                }
            }
        }

        // 3. Arena Floor + Subtle Outer Neon Halo
        const fTL = this.project(this.minX, -0.5, this.minZ);
        const fTR = this.project(this.maxX, -0.5, this.minZ);
        const fBR = this.project(this.maxX, -0.5, this.maxZ);
        const fBL = this.project(this.minX, -0.5, this.maxZ);

        ctx.shadowColor = accentColor;
        ctx.shadowBlur = this.speedTier > 0 ? 34 : 22;
        this.drawQuad(ctx, fTL, fTR, fBR, fBL, 'rgba(6, 12, 28, 0.96)');
        ctx.shadowBlur = 0;

        // Dynamic paddle glow reflection on floor
        const padGlow = this.project(this.paddleX, -0.48, this.paddleZ);
        const glowRad = Math.max(45, this.paddleWidth * 0.95 * padGlow.scale);
        const pGrad = ctx.createRadialGradient(padGlow.x, padGlow.y, 4, padGlow.x, padGlow.y, glowRad);
        pGrad.addColorStop(0, this.speedTier >= 2 ? 'rgba(255, 120, 40, 0.28)' : 'rgba(0, 240, 255, 0.28)');
        pGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(padGlow.x, padGlow.y, glowRad, 0, Math.PI * 2);
        ctx.fill();

        // 4. Bounded Interior Perspective Grid
        ctx.strokeStyle = this.speedTier >= 3
            ? 'rgba(255, 40, 140, 0.20)'
            : (this.speedTier >= 1 ? 'rgba(255, 200, 40, 0.18)' : 'rgba(0, 224, 255, 0.16)');
        ctx.lineWidth = 1;
        const stepX = this.arenaWidth / 12;
        const stepZ = this.arenaLength / 16;

        for (let i = 0; i <= 12; i++) {
            const x = this.minX + i * stepX;
            const p1 = this.project(x, -0.48, this.minZ);
            const p2 = this.project(x, -0.48, this.maxZ);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
        }
        for (let j = 0; j <= 16; j++) {
            const z = this.minZ + j * stepZ;
            const p1 = this.project(this.minX, -0.48, z);
            const p2 = this.project(this.maxX, -0.48, z);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
        }

        // Rotating Center Court Holographic Reactor Ring
        ctx.strokeStyle = accentColor;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let a = 0; a <= 36; a++) {
            const ang = (a / 36) * Math.PI * 2;
            const pt = this.project(Math.cos(ang) * 2.8, -0.47, 2.2 + Math.sin(ang) * 2.8);
            if (a === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // Rotating inner reactor arc
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 2.6;
        const rotOffset = this.elapsed * (1.0 + this.speedMultiplier * 0.7);
        ctx.beginPath();
        for (let a = 0; a <= 24; a++) {
            const ang = rotOffset + (a / 24) * Math.PI * 1.3;
            const pt = this.project(Math.cos(ang) * 1.85, -0.47, 2.2 + Math.sin(ang) * 1.85);
            if (a === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        // 5. 3D Arena Perimeter Walls (Top, Left, Right)
        const wallH = 1.45;
        const wallT = 0.78;
        this.drawBox3D(ctx, 0, wallH / 2 - 0.5, this.minZ - wallT / 2, this.arenaWidth + wallT * 2, wallH, wallT, '#1b2c57', '#111b38', '#0a1124', accentColor);
        this.drawBox3D(ctx, this.minX - wallT / 2, wallH / 2 - 0.5, 0, wallT, wallH, this.arenaLength + wallT, '#1b2c57', '#111b38', '#0e1730', accentColor);
        this.drawBox3D(ctx, this.maxX + wallT / 2, wallH / 2 - 0.5, 0, wallT, wallH, this.arenaLength + wallT, '#1b2c57', '#111b38', '#0e1730', accentColor);

        // Glowing Neon Inner Rail
        const railTL = this.project(this.minX, wallH - 0.5, this.minZ);
        const railTR = this.project(this.maxX, wallH - 0.5, this.minZ);
        const railBL = this.project(this.minX, wallH - 0.5, this.maxZ);
        const railBR = this.project(this.maxX, wallH - 0.5, this.maxZ);

        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2.8;
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(railBL.x, railBL.y);
        ctx.lineTo(railTL.x, railTL.y);
        ctx.lineTo(railTR.x, railTR.y);
        ctx.lineTo(railBR.x, railBR.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Animated Energy Pulses racing down the neon rails
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 12;
        for (const rp of this.railPulses) {
            const p1 = this.project(rp.side * this.maxX, wallH - 0.48, Math.max(this.minZ, rp.z - 1.2));
            const p2 = this.project(rp.side * this.maxX, wallH - 0.48, Math.min(this.maxZ, rp.z + 1.2));
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Bottom Hazard Danger Line
        ctx.strokeStyle = '#ff1155';
        ctx.lineWidth = 3.2;
        ctx.shadowColor = '#ff1155';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(fBL.x, fBL.y);
        ctx.lineTo(fBR.x, fBR.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Safety Shield
        if (this.activeBuffs.has('SHIELD')) {
            const s1 = this.project(this.minX, 0.2, 14.1);
            const s2 = this.project(this.maxX, 0.2, 14.1);
            ctx.strokeStyle = '#00ccff';
            ctx.lineWidth = 5;
            ctx.shadowColor = '#00ffff';
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.moveTo(s1.x, s1.y);
            ctx.lineTo(s2.x, s2.y);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }

        // 6. Shockwave Rings
        for (const sw of this.shockwaves) {
            ctx.strokeStyle = sw.color;
            ctx.globalAlpha = Math.max(0, sw.life);
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let a = 0; a <= 32; a++) {
                const ang = (a / 32) * Math.PI * 2;
                const pt = this.project(sw.x + Math.cos(ang) * sw.radius, 0.1, sw.z + Math.sin(ang) * sw.radius);
                if (a === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
            }
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        // 7. Glossy Beveled 3D Bricks
        const sortedBricks = [...this.bricks].sort((a, b) => {
            if (Math.abs(a.z - b.z) > 0.1) return a.z - b.z;
            return Math.abs(b.x) - Math.abs(a.x);
        });

        for (const b of sortedBricks) {
            const damaged = b.maxHp > 1 && b.hp < b.maxHp;
            const topCol = damaged ? b.frontColor : b.topColor;
            const glow = b.isExplosive ? '#ff3300' : (b.hasPowerUp ? '#c084fc' : null);

            this.drawBox3D(ctx, b.x, b.y, b.z, b.w, b.h, b.d, topCol, b.frontColor, b.sideColor, b.edgeColor, glow, !b.isUnbreakable);

            // Power-up crystal diamond emblem
            if (b.hasPowerUp) {
                const c = this.project(b.x, b.y + b.h / 2 + 0.03, b.z);
                const r = Math.max(3, 0.22 * c.scale);
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(c.x, c.y - r);
                ctx.lineTo(c.x + r, c.y);
                ctx.lineTo(c.x, c.y + r);
                ctx.lineTo(c.x - r, c.y);
                ctx.closePath();
                ctx.fill();
            }

            // Crack mark on damaged armored brick
            if (damaged) {
                const c1 = this.project(b.x - b.w * 0.28, b.y + b.h / 2 + 0.02, b.z - b.d * 0.2);
                const c2 = this.project(b.x + b.w * 0.05, b.y + b.h / 2 + 0.02, b.z + b.d * 0.05);
                const c3 = this.project(b.x + b.w * 0.26, b.y + b.h / 2 + 0.02, b.z + b.d * 0.24);
                ctx.strokeStyle = '#090d16';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(c1.x, c1.y);
                ctx.lineTo(c2.x, c2.y);
                ctx.lineTo(c3.x, c3.y);
                ctx.stroke();
            }
        }

        // 8. Lasers
        for (const l of this.lasers) {
            const p1 = this.project(l.x, 0.2, l.z);
            const p2 = this.project(l.x, 0.2, l.z - 1.3);
            ctx.strokeStyle = '#00ffff';
            ctx.lineWidth = 3.5;
            ctx.shadowColor = '#00ffff';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
            ctx.shadowBlur = 0;
        }

        // 9. Falling Power-Up Capsules
        for (const p of this.pickups) {
            const pt = this.project(p.x, 0.25, p.z);
            const col = '#' + p.type.color.toString(16).padStart(6, '0');
            const rad = Math.max(6, 0.44 * pt.scale);
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.shadowBlur = 0;
        }

        // 10. Aim Guide when ball is sticky
        const stickyBall = this.balls.find(b => b.isSticky);
        if (stickyBall && this.isPlaying) {
            const a1 = this.project(this.paddleX + stickyBall.stickyOffset, 0.15, this.paddleZ - 0.85);
            const a2 = this.project(this.paddleX + stickyBall.stickyOffset, 0.15, this.paddleZ - 7.5);
            ctx.save();
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.7)';
            ctx.lineWidth = 2;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            ctx.moveTo(a1.x, a1.y);
            ctx.lineTo(a2.x, a2.y);
            ctx.stroke();
            ctx.restore();
        }

        // 11. Next-Gen 3D Sculpted Paddle + Twin Thruster Flames
        const padAccent = this.activeBuffs.has('STICKY') ? '#bf00ff' : accentColor;
        const flicker = 0.75 + Math.sin(this.elapsed * 32) * 0.25;
        for (const side of [-1, 1]) {
            const tx = this.paddleX + side * (this.paddleWidth * 0.28);
            const tf1 = this.project(tx - 0.22, 0.05, this.paddleZ + 0.48);
            const tf2 = this.project(tx + 0.22, 0.05, this.paddleZ + 0.48);
            const tfTip = this.project(tx, 0.05, this.paddleZ + 0.55 + 0.75 * flicker);
            ctx.fillStyle = padAccent;
            ctx.globalAlpha = 0.65;
            ctx.beginPath();
            ctx.moveTo(tf1.x, tf1.y);
            ctx.lineTo(tf2.x, tf2.y);
            ctx.lineTo(tfTip.x, tfTip.y);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1.0;
        }

        this.drawBox3D(
            ctx,
            this.paddleX, 0.05, this.paddleZ,
            this.paddleWidth, 0.62, 0.96,
            '#24365a', '#142038', '#0c1426', padAccent, padAccent, true
        );
        // Side wing-tips
        this.drawBox3D(ctx, this.paddleX - this.paddleWidth / 2, 0.06, this.paddleZ, 0.34, 0.68, 1.08, padAccent, '#007799', '#005577', '#ffffff');
        this.drawBox3D(ctx, this.paddleX + this.paddleWidth / 2, 0.06, this.paddleZ, 0.34, 0.68, 1.08, padAccent, '#007799', '#005577', '#ffffff');
        // Core energy bar
        this.drawBox3D(
            ctx,
            this.paddleX, 0.37, this.paddleZ - 0.12,
            this.paddleWidth * 0.76, 0.14, 0.28,
            padAccent, padAccent, padAccent, '#ffffff', padAccent
        );

        if (this.activeBuffs.has('LASER')) {
            const off = this.paddleWidth * 0.4;
            this.drawBox3D(ctx, this.paddleX - off, 0.25, this.paddleZ - 0.55, 0.28, 0.28, 0.75, '#ffbb00', '#cc7700', '#994400', '#ffee88');
            this.drawBox3D(ctx, this.paddleX + off, 0.25, this.paddleZ - 0.55, 0.28, 0.28, 0.75, '#ffbb00', '#cc7700', '#994400', '#ffee88');
        }

        // 12. Hyper-Speed Energy Balls & Comet Ribbon Trails
        for (const b of this.balls) {
            const ballColor = b.isFireball ? '#ff5500' : this.speedColor;

            for (let i = 0; i < b.trail.length; i++) {
                const tr = this.project(b.trail[i].x, 0.12, b.trail[i].z);
                const frac = (i + 1) / b.trail.length;
                ctx.fillStyle = ballColor;
                ctx.globalAlpha = frac * 0.52;
                ctx.beginPath();
                ctx.arc(tr.x, tr.y, Math.max(2, b.radius * frac * 0.92 * tr.scale), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1.0;

            const pt = this.project(b.x, b.y, b.z);
            const r = Math.max(5.5, b.radius * pt.scale);

            const bGrad = ctx.createRadialGradient(pt.x - r * 0.25, pt.y - r * 0.25, r * 0.1, pt.x, pt.y, r);
            bGrad.addColorStop(0, '#ffffff');
            bGrad.addColorStop(0.5, ballColor);
            bGrad.addColorStop(1, b.isFireball ? '#991b1b' : '#0369a1');

            ctx.shadowColor = ballColor;
            ctx.shadowBlur = this.speedTier >= 2 ? 26 : 18;
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        // 13. 3D Shatter Particles
        for (const pt of this.particles) {
            const p = this.project(pt.x, pt.y, pt.z);
            const sz = Math.max(2.2, pt.size * p.scale);
            ctx.fillStyle = pt.color;
            ctx.globalAlpha = Math.max(0, pt.life);
            ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
        }
        ctx.globalAlpha = 1.0;

        ctx.restore();
    }

    startNewGame() {
        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.combo = 0;
        this.maxComboThisRun = 0;
        this.bricksDestroyedThisRun = 0;
        this.gameStartTime = Date.now();
        this.isPlaying = true;
        this.isPaused = false;
        this.levelTransition = false;

        this.loadLevel(0);
        if (this.soundEngine) this.soundEngine.startMusic();
    }

    nextLevel() {
        this.levelTransition = false;
        this.combo = 0;
        this.loadLevel(this.levelIndex + 1);
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        return this.isPaused;
    }
}


/* ==========================================================================
   UNIFIED FACTORY: GameEngine
   ========================================================================== */

function GameEngine(canvasContainer) {
    if (typeof THREE !== 'undefined') {
        try {
            console.log('[CyberBreak] Initializing WebGL 3D Engine...');
            const engine = new WebGLGameEngine(canvasContainer);
            console.log('[CyberBreak] WebGL 3D Engine running.');
            return engine;
        } catch (e) {
            console.warn('[CyberBreak] WebGL unavailable:', e.message);
            console.log('[CyberBreak] Engaging AAA True 3D-Projected Canvas Engine...');
        }
    }
    return new Canvas3DGameEngine(canvasContainer);
}

// Global Exports
window.getSpeedTierInfo = getSpeedTierInfo;
window.computeFittedCamera = computeFittedCamera;
window.WebGLGameEngine = WebGLGameEngine;
window.Canvas3DGameEngine = Canvas3DGameEngine;
window.GameEngine = GameEngine;
