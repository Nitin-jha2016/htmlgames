/**
 * Wooden 3D Ludo - Three.js Scene, Handcrafted Wood Board, 3D Pawns & Tumbling 3D Dice
 * Visually modeled after a sunlit handcrafted wooden Ludo board with turned wooden pawns,
 * circular colored bases, wooden dice cups, and physical 3D dice rolls.
 */

class LudoWebGLRenderer {
    constructor(container, logic) {
        this.container = container;
        this.logic = logic;

        // Board dimensions: 15x15 cells of size 1.0 -> -7.0 to +7.0
        this.boardSize = 15.0;
        this.boardTopY = 0.35;
        this.themeId = 'wood';
        this.theme = BOARD_THEMES.wood;

        // Camera Orbit State (Straight Top-Down View by Default, zoomed in cleanly)
        this.camMode = 'top'; // 'top' | 'isometric' | 'low'
        this.orbitAngle = Math.PI / 2; // Straight square view: Green TL, Yellow TR, Red BL, Blue BR
        this.targetOrbitAngle = Math.PI / 2;
        this.camRadius = 18.2;
        this.camElevation = Math.PI / 2 - 0.002; // Pure straight 90-deg square top view (zero trapezoid slant)
        this.isDraggingOrbit = false;
        this.dragStartX = 0;

        // 3D Object Maps
        this.pawnMeshes = new Map(); // pawnId -> { group, halo, baseY }
        this.activeHopAnims = [];
        this.diceAnim = null;
        this.highlightedIds = new Set();
        this.elapsed = 0;

        // Raycaster for clicking 3D pawns and 3D dice
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();

        this.initThree();
        this.buildTabletop();
        this.buildWoodenBoard();
        this.buildDiceCups();
        this.build3DDice();
        this.bindPointerEvents();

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
        canvas.style.inset = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        this.container.appendChild(canvas);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(this.theme.tableBg);

        this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 150);

        let renderer = null;
        try {
            renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
        } catch (e1) {
            renderer = new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false });
        }

        this.renderer = renderer;
        this.lastWidth = width;
        this.lastHeight = height;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(width, height, false);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        // Exact sRGB output with no fog and no filmic washout -> rich, vivid colors on iPhone & Safari!
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        this.renderer.toneMapping = THREE.NoToneMapping;

        // Crisp, balanced studio lighting (rich contrast, zero washed-out fade)
        const hemi = new THREE.HemisphereLight(0xffffff, 0x3a2a1c, 0.62);
        this.scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xfff6e5, 0.92);
        sun.position.set(12, 26, 12);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        sun.shadow.camera.near = 2;
        sun.shadow.camera.far = 70;
        const d = 14;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.0005;
        this.scene.add(sun);

        const fill = new THREE.DirectionalLight(0xdceeff, 0.22);
        fill.position.set(-14, 12, -12);
        this.scene.add(fill);

        this.updateCamera();
    }

    // Procedural Rustic Wooden Tabletop Planks Texture
    createTableWoodTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#5c4430';
        ctx.fillRect(0, 0, 512, 512);

        const plankCount = 6;
        const plankH = 512 / plankCount;
        for (let p = 0; p < plankCount; p++) {
            const y = p * plankH;
            const shade = 78 + (p % 3) * 10 + Math.floor(Math.random() * 8);
            ctx.fillStyle = `rgb(${shade + 22}, ${shade}, ${shade - 18})`;
            ctx.fillRect(0, y, 512, plankH - 3);

            // Wood grain streaks
            for (let g = 0; g < 35; g++) {
                ctx.strokeStyle = `rgba(38, 24, 14, ${0.06 + Math.random() * 0.1})`;
                ctx.lineWidth = 1 + Math.random() * 2;
                ctx.beginPath();
                const gy = y + Math.random() * (plankH - 4);
                ctx.moveTo(0, gy);
                ctx.bezierCurveTo(170, gy + (Math.random() - 0.5) * 8, 340, gy + (Math.random() - 0.5) * 8, 512, gy);
                ctx.stroke();
            }

            // Plank seam gap
            ctx.fillStyle = '#24180e';
            ctx.fillRect(0, y + plankH - 3, 512, 3);
        }

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 3);
        return tex;
    }

    buildTabletop() {
        const tableGeom = new THREE.PlaneGeometry(75, 75);
        this.tableMat = new THREE.MeshStandardMaterial({
            map: this.createTableWoodTexture(),
            roughness: 0.78,
            metalness: 0.04
        });
        const table = new THREE.Mesh(tableGeom, this.tableMat);
        table.rotation.x = -Math.PI / 2;
        table.position.y = -0.35;
        table.receiveShadow = true;
        this.scene.add(table);
    }

    // High-Resolution Theme-Aware Ludo Board Top Texture (1024x1024)
    createLudoBoardTexture() {
        const size = 1024;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const th = this.theme || BOARD_THEMES.wood;

        // Helper: rounded rect path
        const roundRectPath = (x, y, w, h, r) => {
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
            else ctx.rect(x, y, w, h);
        };

        // Clip entire board texture to a sleek curved-corner silhouette
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        roundRectPath(4, 4, size - 8, size - 8, 66);
        ctx.clip();

        // 1. Rich Theme Surface Background
        const woodGrad = ctx.createLinearGradient(0, 0, size, size);
        woodGrad.addColorStop(0, th.boardTop[0]);
        woodGrad.addColorStop(0.5, th.boardTop[1]);
        woodGrad.addColorStop(1, th.boardTop[2]);
        ctx.fillStyle = woodGrad;
        ctx.fillRect(0, 0, size, size);

        // Theme-specific surface detail (wood grain / marble veins / cyber grid / felt weave)
        if (th.id === 'wood') {
            for (let i = 0; i < 150; i++) {
                ctx.strokeStyle = `rgba(120, 74, 30, ${0.04 + Math.random() * 0.05})`;
                ctx.lineWidth = 1 + Math.random() * 2;
                const y = Math.random() * size;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.bezierCurveTo(size * 0.33, y + (Math.random() - 0.5) * 14, size * 0.66, y + (Math.random() - 0.5) * 14, size, y);
                ctx.stroke();
            }
        } else if (th.id === 'royal') {
            for (let i = 0; i < 40; i++) {
                ctx.strokeStyle = `rgba(195, 165, 95, ${0.08 + Math.random() * 0.1})`;
                ctx.lineWidth = 1 + Math.random() * 2.5;
                ctx.beginPath();
                ctx.moveTo(Math.random() * size, 0);
                ctx.bezierCurveTo(Math.random() * size, size * 0.35, Math.random() * size, size * 0.65, Math.random() * size, size);
                ctx.stroke();
            }
        } else if (th.id === 'neon') {
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
            ctx.lineWidth = 1;
            for (let p = 0; p < size; p += 32) {
                ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
            }
        }

        // Padding around 15x15 board grid
        const margin = 44;
        const gridPx = size - margin * 2;
        const cell = gridPx / 15;

        const gx = (col) => margin + col * cell;
        const gy = (row) => margin + row * cell;

        // Ornate Royal Gold Beveled Outer Frame + Corner Medallions
        const fg = th.frameGrad || ['#fff2a8', '#d99a26', '#7c4c0a', '#f3c34d'];
        const frameGrad = ctx.createLinearGradient(0, 0, size, size);
        frameGrad.addColorStop(0, fg[0]);
        frameGrad.addColorStop(0.35, fg[1]);
        frameGrad.addColorStop(0.7, fg[2]);
        frameGrad.addColorStop(1, fg[3]);

        // Deep dark curved inlay border around the grid
        ctx.fillStyle = th.id === 'neon' ? '#050c1f' : '#241409';
        roundRectPath(margin - 26, margin - 26, gridPx + 52, gridPx + 52, 48);
        ctx.fill();

        // Metallic gold curved outer & inner frame lines
        ctx.strokeStyle = frameGrad;
        ctx.lineWidth = 11;
        roundRectPath(margin - 26, margin - 26, gridPx + 52, gridPx + 52, 48);
        ctx.stroke();

        ctx.lineWidth = 4;
        roundRectPath(margin - 9, margin - 9, gridPx + 18, gridPx + 18, 30);
        ctx.stroke();

        // 4 Gleaming Gold Corner Jewels tucked neatly inside curved corners
        const cornerPts = [
            [margin - 12, margin - 12], [size - margin + 12, margin - 12],
            [margin - 12, size - margin + 12], [size - margin + 12, size - margin + 12]
        ];
        for (const [cx0, cy0] of cornerPts) {
            ctx.beginPath();
            ctx.arc(cx0, cy0, 8, 0, Math.PI * 2);
            ctx.fillStyle = fg[0];
            ctx.fill();
            ctx.strokeStyle = fg[2];
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Helper: Royal beveled cell (subtle inner gloss + refined gold/bronze grid stroke)
        const drawCell = (col, row, fill = null, isColored = false) => {
            const x = gx(col), y = gy(row);
            if (fill) {
                if (isColored) {
                    const cg = ctx.createLinearGradient(x, y, x + cell, y + cell);
                    cg.addColorStop(0, fill);
                    cg.addColorStop(1, fill);
                    ctx.fillStyle = cg;
                    ctx.fillRect(x, y, cell, cell);
                    // Top gloss bevel
                    const gloss = ctx.createLinearGradient(x, y, x, y + cell);
                    gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
                    gloss.addColorStop(0.48, 'rgba(255,255,255,0.03)');
                    gloss.addColorStop(1, 'rgba(0,0,0,0.18)');
                    ctx.fillStyle = gloss;
                    ctx.fillRect(x, y, cell, cell);
                } else {
                    ctx.fillStyle = fill;
                    ctx.fillRect(x, y, cell, cell);
                    // Subtle inner ivory bevel
                    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
                }
            }
            ctx.strokeStyle = th.gridCol;
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, cell, cell);
        };

        // 2. Draw all 52 main path cells (including tinted BG on all 4 star safe tiles)
        const starTileSet = new Set(STAR_PATH_INDICES);
        for (let i = 0; i < MAIN_PATH.length; i++) {
            const [col, row] = MAIN_PATH[i];
            let fill = th.trackFill;
            let colored = false;
            if (i === 0) { fill = PLAYER_META.red.css; colored = true; }
            else if (i === 13) { fill = PLAYER_META.green.css; colored = true; }
            else if (i === 26) { fill = PLAYER_META.yellow.css; colored = true; }
            else if (i === 39) { fill = PLAYER_META.blue.css; colored = true; }
            else if (starTileSet.has(i)) { fill = th.safeFill; colored = true; }
            drawCell(col, row, fill, colored);
        }

        // 3. Draw 4 colored home-stretch lanes (5 cells each) with royal sheen
        for (const color of LUDO_COLORS) {
            const lane = HOME_PATHS[color];
            for (let i = 0; i < 5; i++) {
                const [col, row] = lane[i];
                drawCell(col, row, PLAYER_META[color].css, true);
            }
        }

        // 3b. Subtle Royal Entry Arrows on the 4 Home-Lane Entrance Tiles
        const drawEntryArrow = (col, row, angle, color) => {
            const ax = gx(col + 0.5), ay = gy(row + 0.5);
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(angle);
            ctx.beginPath();
            ctx.moveTo(0, -cell * 0.24);
            ctx.lineTo(cell * 0.22, cell * 0.14);
            ctx.lineTo(0, cell * 0.05);
            ctx.lineTo(-cell * 0.22, cell * 0.14);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();
        };
        drawEntryArrow(7, 14, 0, PLAYER_META.red.css);               // Up into Red lane
        drawEntryArrow(0, 7, Math.PI / 2, PLAYER_META.green.css);    // Right into Green lane
        drawEntryArrow(7, 0, Math.PI, PLAYER_META.yellow.css);       // Down into Yellow lane
        drawEntryArrow(14, 7, -Math.PI / 2, PLAYER_META.blue.css);   // Left into Blue lane

        // 4. Crisp Star icons on ALL 4 Start tiles (white star) + ALL 4 Star Safe tiles (colored star)
        const drawStar = (col, row, fillCol, strokeCol) => {
            const cx = gx(col + 0.5);
            const cy = gy(row + 0.5);
            const rOuter = cell * 0.35;
            const rInner = cell * 0.15;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.shadowColor = 'rgba(0,0,0,0.3)';
            ctx.shadowBlur = 4;
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const a = (i * Math.PI) / 5 - Math.PI / 2;
                const r = i % 2 === 0 ? rOuter : rInner;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fillStyle = fillCol;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        };

        // White stars on the 4 colored Start tiles
        for (const startIdx of [0, 13, 26, 39]) {
            const [col, row] = MAIN_PATH[startIdx];
            drawStar(col, row, '#ffffff', 'rgba(40, 20, 10, 0.45)');
        }

        // Bold stars on the 4 golden Safe tiles
        const starColors = [PLAYER_META.red.css, PLAYER_META.green.css, PLAYER_META.yellow.css, PLAYER_META.blue.css];
        STAR_PATH_INDICES.forEach((idx, sIdx) => {
            const [col, row] = MAIN_PATH[idx];
            drawStar(col, row, starColors[sIdx % 4], '#5c3a0e');
        });

        // 6. Imperial Center 3x3 Home Triangles with Jewel Gradients & Gold Dividers
        const cx = gx(7.5);
        const cy = gy(7.5);
        const tl = [gx(6), gy(6)];
        const tr = [gx(9), gy(6)];
        const br = [gx(9), gy(9)];
        const bl = [gx(6), gy(9)];

        const drawTri = (p1, p2, meta) => {
            const mx = (p1[0] + p2[0]) * 0.5;
            const my = (p1[1] + p2[1]) * 0.5;
            const tg = ctx.createLinearGradient(mx, my, cx, cy);
            tg.addColorStop(0, meta.css);
            tg.addColorStop(0.65, meta.light);
            tg.addColorStop(1, meta.dark);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.closePath();
            ctx.fillStyle = tg;
            ctx.fill();
            ctx.strokeStyle = fg[0];
            ctx.lineWidth = 3;
            ctx.stroke();
        };

        drawTri(bl, br, PLAYER_META.red);    // Bottom
        drawTri(tl, bl, PLAYER_META.green);  // Left
        drawTri(tl, tr, PLAYER_META.yellow); // Top
        drawTri(tr, br, PLAYER_META.blue);   // Right

        // Gold outer border around Center Home + Royal Center Crest Ring
        ctx.strokeStyle = frameGrad;
        ctx.lineWidth = 4;
        ctx.strokeRect(gx(6), gy(6), cell * 3, cell * 3);
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 244, 196, 0.25)';
        ctx.fill();
        ctx.strokeStyle = fg[0];
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 7. Four Royal Jeweled Home Yards with Gold Double Trim, Rounded Ivory Sanctuary & Recessed Gold Pedestals
        const yardOrigins = {
            green:  [0, 0],
            yellow: [9, 0],
            blue:   [9, 9],
            red:    [0, 9]
        };

        const fillRoundedRect = (x, y, w, h, r) => {
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
            else ctx.rect(x, y, w, h);
        };

        for (const color of LUDO_COLORS) {
            const meta = PLAYER_META[color];
            const [ox, oy] = yardOrigins[color];
            const x0 = gx(ox);
            const y0 = gy(oy);
            const yardPx = cell * 6;

            // Rich radial jewel gradient for 6x6 yard
            const yg = ctx.createRadialGradient(
                x0 + yardPx * 0.35, y0 + yardPx * 0.3, yardPx * 0.08,
                x0 + yardPx * 0.5, y0 + yardPx * 0.5, yardPx * 0.78
            );
            yg.addColorStop(0, meta.light);
            yg.addColorStop(0.45, meta.css);
            yg.addColorStop(1, meta.dark);
            ctx.fillStyle = yg;
            ctx.fillRect(x0, y0, yardPx, yardPx);

            // Subtle royal diagonal sheen
            const sheen = ctx.createLinearGradient(x0, y0, x0 + yardPx, y0 + yardPx);
            sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
            sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
            sheen.addColorStop(1, 'rgba(0,0,0,0.2)');
            ctx.fillStyle = sheen;
            ctx.fillRect(x0, y0, yardPx, yardPx);

            // Outer & inner metallic gold royal trim
            ctx.strokeStyle = frameGrad;
            ctx.lineWidth = 4.5;
            ctx.strokeRect(x0 + 2, y0 + 2, yardPx - 4, yardPx - 4);
            ctx.strokeStyle = 'rgba(255, 243, 176, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x0 + 11, y0 + 11, yardPx - 22, yardPx - 22);

            // Rounded glossy ivory/pearl inner sanctuary card
            const pad = cell * 0.88;
            const innerW = yardPx - pad * 2;
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
            ctx.shadowBlur = 12;
            ctx.shadowOffsetY = 4;
            fillRoundedRect(x0 + pad, y0 + pad, innerW, innerW, 20);
            const cardGrad = ctx.createLinearGradient(x0 + pad, y0 + pad, x0 + pad + innerW, y0 + pad + innerW);
            if (th.id === 'neon') {
                cardGrad.addColorStop(0, '#132145');
                cardGrad.addColorStop(1, '#091128');
            } else {
                cardGrad.addColorStop(0, '#ffffff');
                cardGrad.addColorStop(1, '#f4ecd8');
            }
            ctx.fillStyle = cardGrad;
            ctx.fill();
            ctx.restore();

            fillRoundedRect(x0 + pad, y0 + pad, innerW, innerW, 20);
            ctx.strokeStyle = frameGrad;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            // 4 Recessed Golden-Rimmed Circular Token Pedestals
            const [bcCol, bcRow] = BASE_CENTERS[color];
            for (const [dx, dy] of BASE_OFFSETS) {
                const sx = gx(bcCol + dx + 0.5);
                const sy = gy(bcRow + dy + 0.5);
                const rad = cell * 0.56;

                // Outer golden bezel ring
                ctx.beginPath();
                ctx.arc(sx, sy, rad + 4, 0, Math.PI * 2);
                ctx.fillStyle = frameGrad;
                ctx.fill();

                // Glossy jeweled token socket
                const pg = ctx.createRadialGradient(sx - rad * 0.28, sy - rad * 0.28, rad * 0.1, sx, sy, rad);
                pg.addColorStop(0, meta.light);
                pg.addColorStop(0.55, meta.css);
                pg.addColorStop(1, meta.dark);
                ctx.beginPath();
                ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                ctx.fillStyle = pg;
                ctx.fill();

                // Delicate inner highlight ring
                ctx.beginPath();
                ctx.arc(sx, sy, rad * 0.78, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.lineWidth = 1.8;
                ctx.stroke();
            }
        }

        ctx.restore(); // end curved board clip

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 8;
        return tex;
    }

    buildWoodenBoard() {
        const boardW = 16.4;
        const boardH = 0.7;
        const half = boardW / 2;
        const cr = 1.05; // Smooth curved corners on the physical 3D board slab

        this.sideWoodMat = new THREE.MeshStandardMaterial({
            color: this.theme.boardSide,
            roughness: 0.42,
            metalness: 0.14
        });
        this.topWoodMat = new THREE.MeshStandardMaterial({
            map: this.createLudoBoardTexture(),
            roughness: 0.34,
            metalness: 0.06,
            transparent: true,
            alphaTest: 0.05,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
        });

        // Curved-corner 3D Extruded Board Base
        const slabBevel = 0.06;
        const shape = new THREE.Shape();
        shape.moveTo(-half + cr, -half);
        shape.lineTo(half - cr, -half);
        shape.quadraticCurveTo(half, -half, half, -half + cr);
        shape.lineTo(half, half - cr);
        shape.quadraticCurveTo(half, half, half - cr, half);
        shape.lineTo(-half + cr, half);
        shape.quadraticCurveTo(-half, half, -half, half - cr);
        shape.lineTo(-half, -half + cr);
        shape.quadraticCurveTo(-half, -half, -half + cr, -half);

        const slabGeom = new THREE.ExtrudeGeometry(shape, {
            depth: boardH,
            bevelEnabled: true,
            bevelThickness: slabBevel,
            bevelSize: slabBevel,
            bevelSegments: 3,
            curveSegments: 14
        });
        slabGeom.rotateX(Math.PI / 2);
        const slab = new THREE.Mesh(slabGeom, this.sideWoodMat);
        // After rotateX(PI/2), slabGeom top bevel reaches +slabBevel -> align flush with boardTopY
        slab.position.y = this.boardTopY - slabBevel;
        slab.castShadow = true;
        slab.receiveShadow = true;
        this.scene.add(slab);

        // Crisp 1:1 UV-mapped curved-corner top board graphic seated cleanly above slab
        const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardW), this.topWoodMat);
        topPlane.rotation.x = -Math.PI / 2;
        topPlane.position.y = this.boardTopY + 0.014;
        topPlane.receiveShadow = true;
        this.scene.add(topPlane);
    }

    setTheme(themeId) {
        const th = BOARD_THEMES[themeId] || BOARD_THEMES.wood;
        this.themeId = th.id;
        this.theme = th;

        this.scene.background.set(th.tableBg);
        if (this.topWoodMat) {
            if (this.topWoodMat.map) this.topWoodMat.map.dispose();
            this.topWoodMat.map = this.createLudoBoardTexture();
            this.topWoodMat.needsUpdate = true;
        }
        if (this.sideWoodMat) {
            this.sideWoodMat.color.setHex(th.boardSide);
        }
        if (this.tableMat) {
            if (th.id === 'wood') {
                this.tableMat.color.set('#ffffff');
            } else {
                this.tableMat.color.set(th.tableRadial[1]);
            }
        }
        // Refresh 3D dice face colors
        if (this.diceMesh && Array.isArray(this.diceMesh.material)) {
            const faceValues = [3, 4, 1, 6, 2, 5];
            this.diceMesh.material.forEach((m, idx) => {
                if (m.map) m.map.dispose();
                m.map = this.createDiceFaceTexture(faceValues[idx]);
                m.needsUpdate = true;
            });
        }
    }

    // Two decorative turned wooden dice cups beside the board (matching the photo!)
    buildDiceCups() {
        const cupMat = new THREE.MeshStandardMaterial({
            color: 0xd2a46c,
            roughness: 0.48,
            metalness: 0.05
        });
        const innerMat = new THREE.MeshStandardMaterial({
            color: 0x7c542c,
            roughness: 0.7,
            side: THREE.BackSide
        });

        const cupPositions = [[-10.4, -4.5], [-10.6, -1.2]];
        for (const [cx, cz] of cupPositions) {
            const g = new THREE.Group();
            const outer = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.96, 2.5, 28, 1, true), cupMat);
            outer.position.y = 1.25;
            outer.castShadow = true;
            outer.receiveShadow = true;
            g.add(outer);

            const inner = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.85, 2.45, 24, 1, true), innerMat);
            inner.position.y = 1.25;
            g.add(inner);

            const rim = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.08, 10, 28), cupMat);
            rim.rotation.x = Math.PI / 2;
            rim.position.y = 2.5;
            g.add(rim);

            const base = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.14, 24), cupMat);
            base.position.y = 0.07;
            g.add(base);

            g.position.set(cx, -0.35, cz);
            this.scene.add(g);
        }
    }

    // 3D Wooden/Themed Dice with carved pips on all 6 faces
    createDiceFaceTexture(pipCount) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        const th = this.theme || BOARD_THEMES.wood;

        const g = ctx.createRadialGradient(128, 128, 15, 128, 128, 165);
        g.addColorStop(0, th.diceBg[0]);
        g.addColorStop(1, th.diceBg[1]);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);

        ctx.strokeStyle = th.id === 'neon' ? 'rgba(0, 240, 255, 0.55)' : 'rgba(92, 58, 24, 0.35)';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, 246, 246);

        const pos = {
            c:  [128, 128],
            tl: [66, 66],   tr: [190, 66],
            ml: [66, 128],  mr: [190, 128],
            bl: [66, 190],  br: [190, 190]
        };

        const layouts = {
            1: ['c'],
            2: ['tl', 'br'],
            3: ['tl', 'c', 'br'],
            4: ['tl', 'tr', 'bl', 'br'],
            5: ['tl', 'tr', 'c', 'bl', 'br'],
            6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br']
        };

        for (const key of layouts[pipCount]) {
            const [x, y] = pos[key];
            ctx.beginPath();
            ctx.arc(x, y, 22, 0, Math.PI * 2);
            ctx.fillStyle = pipCount === 1 ? th.diceOnePip : th.dicePip;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 235, 200, 0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    build3DDice() {
        // Three.js BoxGeometry face order: [+X (right), -X (left), +Y (top), -Y (bottom), +Z (front), -Z (back)]
        // Standard opposite faces sum to 7: +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
        const faceValues = [3, 4, 1, 6, 2, 5];
        const mats = faceValues.map(v => new THREE.MeshStandardMaterial({
            map: this.createDiceFaceTexture(v),
            roughness: 0.38,
            metalness: 0.04
        }));

        this.diceSize = 1.05;
        this.diceMesh = new THREE.Mesh(new THREE.BoxGeometry(this.diceSize, this.diceSize, this.diceSize), mats);
        this.diceMesh.position.set(0, this.boardTopY + this.diceSize / 2, 0);
        this.diceMesh.castShadow = true;
        this.diceMesh.receiveShadow = true;
        this.diceMesh.userData = { isDice: true };
        this.scene.add(this.diceMesh);

        // Target Euler rotations so each value 1..6 faces straight UP (+Y)
        this.diceFaceRotations = {
            1: new THREE.Euler(0, 0, 0),
            6: new THREE.Euler(Math.PI, 0, 0),
            2: new THREE.Euler(-Math.PI / 2, 0, 0),
            5: new THREE.Euler(Math.PI / 2, 0, 0),
            3: new THREE.Euler(0, 0, Math.PI / 2),
            4: new THREE.Euler(0, 0, -Math.PI / 2)
        };
    }

    // Convert 15x15 grid coordinates [col, row] into 3D world [x, z]
    gridToWorld(col, row) {
        // Inner 15x15 grid occupies ~15.0 units centered at (0,0) inside the 16.4 wooden board
        const cellWorld = 15.0 / 15;
        const x = (col - 7.0) * cellWorld;
        const z = (row - 7.0) * cellWorld;
        return { x, z };
    }

    // Crisp High-Res Texture for Exact Ludo King Map-Pin Gitti (White Teardrop Pin + Colored Gem Center)
    createPinGittiTexture(color) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 320;
        const ctx = c.getContext('2d');
        const meta = PLAYER_META[color];

        ctx.clearRect(0, 0, 256, 320);

        // Outer metallic-white teardrop map-pin body
        const pinGrad = ctx.createLinearGradient(54, 24, 202, 260);
        pinGrad.addColorStop(0, '#ffffff');
        pinGrad.addColorStop(0.65, '#f1f5f9');
        pinGrad.addColorStop(1, '#cbd5e1');

        ctx.save();
        ctx.beginPath();
        // Classic map-pin teardrop path: round top head -> smooth taper to bottom tip
        ctx.moveTo(128, 294);
        ctx.bezierCurveTo(96, 232, 34, 174, 34, 114);
        ctx.arc(128, 114, 94, Math.PI, 0, false);
        ctx.bezierCurveTo(222, 174, 160, 232, 128, 294);
        ctx.closePath();

        ctx.fillStyle = pinGrad;
        ctx.fill();
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#1f2937';
        ctx.stroke();

        // Inner glossy player-colored circular gem
        const gemGrad = ctx.createRadialGradient(110, 94, 8, 128, 114, 58);
        gemGrad.addColorStop(0, meta.light);
        gemGrad.addColorStop(0.55, meta.css);
        gemGrad.addColorStop(1, meta.dark || '#111827');

        ctx.beginPath();
        ctx.arc(128, 114, 54, 0, Math.PI * 2);
        ctx.fillStyle = gemGrad;
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#1f2937';
        ctx.stroke();

        // Bright white specular gloss dot on top-left of colored gem
        ctx.beginPath();
        ctx.ellipse(108, 94, 16, 10, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fill();
        ctx.restore();

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    // Exact Ludo King Map-Pin 3D Gitti Mesh (Colored Base Ring + Upright White Teardrop Pin)
    createPawnMesh(pawn) {
        const group = new THREE.Group();
        const colorHex = PLAYER_META[pawn.color].hex;

        // 1. Colored Circular Base Ring sitting on the board
        const baseOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(0.38, 0.40, 0.08, 28),
            new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.1 })
        );
        baseOuter.position.y = 0.04;
        baseOuter.castShadow = true;
        baseOuter.receiveShadow = true;
        baseOuter.userData = { pawnId: pawn.id };
        group.add(baseOuter);

        const baseRim = new THREE.Mesh(
            new THREE.RingGeometry(0.24, 0.34, 28),
            new THREE.MeshBasicMaterial({ color: 0x1f2937, side: THREE.DoubleSide })
        );
        baseRim.rotation.x = -Math.PI / 2;
        baseRim.position.y = 0.085;
        group.add(baseRim);

        // 2. Upright White Map-Pin Gitti Card with Glossy Colored Gem
        if (!this.pinTextures) this.pinTextures = {};
        if (!this.pinTextures[pawn.color]) {
            this.pinTextures[pawn.color] = this.createPinGittiTexture(pawn.color);
        }

        const pinGeom = new THREE.PlaneGeometry(1.18, 1.48);
        pinGeom.translate(0, 0.72, 0); // Pivot at bottom tip
        const pinMat = new THREE.MeshBasicMaterial({
            map: this.pinTextures[pawn.color],
            transparent: true,
            alphaTest: 0.15,
            side: THREE.DoubleSide
        });
        const body = new THREE.Mesh(pinGeom, pinMat);
        body.position.y = 0.1;
        body.renderOrder = 2;
        body.userData = { pawnId: pawn.id };
        group.add(body);

        // 3. Glowing golden selection halo ring under movable pawns
        const haloGeom = new THREE.RingGeometry(0.44, 0.58, 32);
        const haloMat = new THREE.MeshBasicMaterial({
            color: 0xffe066,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95
        });
        const halo = new THREE.Mesh(haloGeom, haloMat);
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.03;
        halo.visible = false;
        group.add(halo);

        group.userData = { pawnId: pawn.id };
        return { group, body, halo };
    }

    syncAllPawns() {
        // Clear old pawns
        for (const entry of this.pawnMeshes.values()) {
            this.scene.remove(entry.group);
        }
        this.pawnMeshes.clear();
        this.activeHopAnims = [];
        this.highlightedIds.clear();

        for (const pawn of this.logic.pawns) {
            const meshEntry = this.createPawnMesh(pawn);
            this.scene.add(meshEntry.group);
            this.pawnMeshes.set(pawn.id, meshEntry);
        }
        this.layoutStaticPawns();
    }

    // Position all non-animating pawns cleanly, fanning out stacks on shared tiles
    layoutStaticPawns() {
        const tileGroups = new Map();
        for (const pawn of this.logic.pawns) {
            const [col, row] = this.logic.getPawnGridCoords(pawn);
            const key = `${col.toFixed(2)},${row.toFixed(2)}`;
            if (!tileGroups.has(key)) tileGroups.set(key, []);
            tileGroups.get(key).push({ pawn, col, row });
        }

        const clusterOffsets = [
            [0, 0],
            [-0.22, -0.22],
            [0.22, -0.22],
            [-0.22, 0.22],
            [0.22, 0.22]
        ];

        for (const list of tileGroups.values()) {
            list.forEach((item, idx) => {
                const entry = this.pawnMeshes.get(item.pawn.id);
                if (!entry) return;
                const world = this.gridToWorld(item.col, item.row);
                const off = list.length === 1 ? [0, 0] : clusterOffsets[(idx % 4) + 1];
                const scale = list.length > 1 ? 0.86 : 1.0;
                entry.group.position.set(world.x + off[0], this.boardTopY, world.z + off[1]);
                entry.group.scale.set(scale, scale, scale);
            });
        }
    }

    setHighlights(movablePawns) {
        this.highlightedIds = new Set(movablePawns.map(p => p.id));
        for (const [id, entry] of this.pawnMeshes.entries()) {
            entry.halo.visible = this.highlightedIds.has(id);
        }
    }

    // Animate 3D wooden dice tumbling & landing on exact rolled value (1..6)
    animateDiceRoll(value, onComplete) {
        const targetEuler = this.diceFaceRotations[value] || this.diceFaceRotations[1];
        const targetQuat = new THREE.Quaternion().setFromEuler(targetEuler);
        const randomYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.6);
        targetQuat.premultiply(randomYaw);

        const landX = (Math.random() - 0.5) * 1.1;
        const landZ = (Math.random() - 0.5) * 1.1;

        this.diceAnim = {
            elapsed: 0,
            duration: 0.72,
            startPos: this.diceMesh.position.clone(),
            endPos: new THREE.Vector3(landX, this.boardTopY + this.diceSize / 2, landZ),
            startQuat: this.diceMesh.quaternion.clone(),
            endQuat: targetQuat,
            spinX: Math.PI * (4 + Math.floor(Math.random() * 3)),
            spinY: Math.PI * (3 + Math.floor(Math.random() * 3)),
            spinZ: Math.PI * (4 + Math.floor(Math.random() * 3)),
            onComplete
        };
    }

    // Animate a pawn hopping tile-by-tile along waypoints
    animatePawnMove(pawn, waypoints, onComplete) {
        const entry = this.pawnMeshes.get(pawn.id);
        if (!entry || waypoints.length === 0) {
            this.layoutStaticPawns();
            if (onComplete) onComplete();
            return;
        }

        const worldPoints = [
            { x: entry.group.position.x, z: entry.group.position.z }
        ];
        for (const [col, row] of waypoints) {
            worldPoints.push(this.gridToWorld(col, row));
        }

        this.activeHopAnims.push({
            pawn,
            entry,
            points: worldPoints,
            segIdx: 0,
            segElapsed: 0,
            segDuration: 0.16,
            onComplete
        });
    }

    setCameraMode(mode) {
        this.camMode = mode;
        if (mode === 'isometric') {
            this.camRadius = 21.5;
            this.camElevation = 0.78;
        } else if (mode === 'top') {
            this.camRadius = 18.2;
            this.camElevation = Math.PI / 2 - 0.002;
        } else if (mode === 'low') {
            this.camRadius = 19.5;
            this.camElevation = 0.52;
        }
        this.updateCamera();
    }

    // Orient camera straight & square (90-degree increments) with player's color at Bottom-Left
    focusPlayerColor(color) {
        const angles = {
            red: Math.PI / 2,      // Green TL, Yellow TR, Red BL, Blue BR (exact Poki layout)
            green: Math.PI,        // Rotate 90 deg so Green is at Bottom-Left
            yellow: -Math.PI / 2,  // Rotate 180 deg so Yellow is at Bottom-Left
            blue: 0                // Rotate 270 deg so Blue is at Bottom-Left
        };
        this.targetOrbitAngle = angles[color] !== undefined ? angles[color] : Math.PI / 2;
        this.orbitAngle = this.targetOrbitAngle;
        this.updateCamera();
    }

    updateCamera() {
        const w = this.container.clientWidth || window.innerWidth || 1024;
        const h = this.container.clientHeight || window.innerHeight || 768;
        const aspect = w / Math.max(1, h);

        // Auto-fit radius so all 4 wooden board sides fit cleanly without clipping on mobile or desktop
        let effRadius = this.camRadius;
        if (this.camMode === 'top') {
            const vfov = (this.camera.fov * Math.PI) / 180;
            const tanHalfV = Math.tan(vfov / 2);
            const tanHalfH = tanHalfV * aspect;
            const halfBoard = 8.8; // board half-width + breathing margin
            const distV = halfBoard / (0.76 * tanHalfV);
            const distH = halfBoard / (0.92 * tanHalfH);
            effRadius = Math.max(distV, distH);
        }

        const y = Math.sin(this.camElevation) * effRadius;
        const horiz = Math.cos(this.camElevation) * effRadius;
        const x = Math.cos(this.orbitAngle) * horiz;
        const z = Math.sin(this.orbitAngle) * horiz;

        this.camera.position.set(x, y, z);
        this.camera.lookAt(0, 0.2, 0);
    }

    bindPointerEvents() {
        const dom = this.renderer.domElement;
        let pointerDownPos = { x: 0, y: 0 };

        dom.addEventListener('pointerdown', (e) => {
            this.isDraggingOrbit = true;
            this.dragStartX = e.clientX;
            pointerDownPos = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('pointermove', (e) => {
            if (!this.isDraggingOrbit) return;
            // Keep Top View locked razor-straight & square (no accidental crooked drag)
            if (this.camMode === 'top') return;
            const dx = e.clientX - this.dragStartX;
            this.dragStartX = e.clientX;
            this.targetOrbitAngle += dx * 0.006;
        });

        window.addEventListener('pointerup', (e) => {
            if (!this.isDraggingOrbit) return;
            this.isDraggingOrbit = false;

            const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
            if (moved < 8) {
                this.handleBoardClick(e.clientX, e.clientY);
            }
        });

        dom.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.camRadius = Math.max(14, Math.min(30, this.camRadius + e.deltaY * 0.015));
            this.updateCamera();
        }, { passive: false });
    }

    handleBoardClick(clientX, clientY) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.pointer, this.camera);

        // 1. Check highlighted pawns first
        const pawnTargets = [];
        for (const id of this.highlightedIds) {
            const entry = this.pawnMeshes.get(id);
            if (entry) pawnTargets.push(entry.body);
        }

        if (pawnTargets.length > 0) {
            const hits = this.raycaster.intersectObjects(pawnTargets, false);
            if (hits.length > 0 && this.onPawnClicked) {
                this.onPawnClicked(hits[0].object.userData.pawnId);
                return;
            }
        }

        // 2. Check clicking directly on the 3D dice to roll!
        const diceHits = this.raycaster.intersectObject(this.diceMesh, false);
        if (diceHits.length > 0 && this.onDiceClicked) {
            this.onDiceClicked();
        }
    }

    update(delta) {
        this.elapsed += delta;

        // Smooth camera orbit interpolation
        if (Math.abs(this.targetOrbitAngle - this.orbitAngle) > 0.0005) {
            this.orbitAngle += (this.targetOrbitAngle - this.orbitAngle) * Math.min(1, 10 * delta);
            this.updateCamera();
        }

        // Pulse highlighted movable pawns & keep pins razor-straight vertical in Top View (zero perspective lean!)
        const bounce = Math.abs(Math.sin(this.elapsed * 5.2)) * 0.24;
        const faceYaw = Math.PI / 2 - this.orbitAngle;

        for (const [id, entry] of this.pawnMeshes.entries()) {
            if (this.camMode === 'top') {
                // Align pin plane exactly parallel to the screen so every pawn stands 100% straight across all 4 corners
                entry.body.quaternion.copy(this.camera.quaternion);
            } else {
                entry.body.rotation.order = 'YXZ';
                entry.body.rotation.set(0, faceYaw, 0);
            }

            if (this.highlightedIds.has(id) && !this.activeHopAnims.some(a => a.pawn.id === id)) {
                entry.group.position.y = this.boardTopY + bounce;
                const haloScale = 1.0 + Math.sin(this.elapsed * 6.0) * 0.14;
                entry.halo.scale.set(haloScale, haloScale, 1);
            }
        }

        // 3D Tumbling Dice Animation
        if (this.diceAnim) {
            const a = this.diceAnim;
            a.elapsed += delta;
            const t = Math.min(1, a.elapsed / a.duration);

            // Multi-bounce height arc
            let jumpY = 0;
            if (t < 0.6) {
                const u = t / 0.6;
                jumpY = Math.sin(u * Math.PI) * 3.8;
            } else if (t < 0.85) {
                const u = (t - 0.6) / 0.25;
                jumpY = Math.sin(u * Math.PI) * 1.1;
            } else {
                const u = (t - 0.85) / 0.15;
                jumpY = Math.sin(u * Math.PI) * 0.25;
            }

            this.diceMesh.position.lerpVectors(a.startPos, a.endPos, t);
            this.diceMesh.position.y = this.boardTopY + this.diceSize / 2 + jumpY;

            if (t < 0.82) {
                const ease = 1 - Math.pow(1 - t / 0.82, 2);
                this.diceMesh.rotation.set(
                    a.spinX * ease,
                    a.spinY * ease,
                    a.spinZ * ease
                );
            } else {
                const settle = (t - 0.82) / 0.18;
                this.diceMesh.quaternion.slerp(a.endQuat, Math.min(1, settle * 0.45 + 0.2));
            }

            if (t >= 1) {
                this.diceMesh.position.copy(a.endPos);
                this.diceMesh.quaternion.copy(a.endQuat);
                const cb = a.onComplete;
                this.diceAnim = null;
                if (cb) cb();
            }
        }

        // Parabolic Tile-by-Tile Pawn Hop Animations
        for (let i = this.activeHopAnims.length - 1; i >= 0; i--) {
            const anim = this.activeHopAnims[i];
            anim.segElapsed += delta;
            const t = Math.min(1, anim.segElapsed / anim.segDuration);

            const p0 = anim.points[anim.segIdx];
            const p1 = anim.points[anim.segIdx + 1];

            const x = p0.x + (p1.x - p0.x) * t;
            const z = p0.z + (p1.z - p0.z) * t;
            const y = this.boardTopY + Math.sin(t * Math.PI) * 0.95;

            anim.entry.group.position.set(x, y, z);

            if (t >= 1) {
                if (window.ludoAudio) window.ludoAudio.playPawnHop(anim.segIdx);
                anim.segIdx++;
                anim.segElapsed = 0;

                if (anim.segIdx >= anim.points.length - 1) {
                    const cb = anim.onComplete;
                    this.activeHopAnims.splice(i, 1);
                    this.layoutStaticPawns();
                    if (cb) cb();
                }
            }
        }
    }

    render() {
        if (this.container && this.renderer && this.camera) {
            const w = this.container.clientWidth || window.innerWidth || 1024;
            const h = this.container.clientHeight || window.innerHeight || 768;
            if (w !== this.lastWidth || h !== this.lastHeight) {
                this.onResize();
            }
        }
        this.renderer.render(this.scene, this.camera);
    }

    onResize() {
        if (!this.container || !this.renderer || !this.camera) return;
        const w = this.container.clientWidth || window.innerWidth || 1024;
        const h = this.container.clientHeight || window.innerHeight || 768;
        this.lastWidth = w;
        this.lastHeight = h;
        this.camera.aspect = w / Math.max(1, h);
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(w, h, false);
        this.updateCamera();
    }
}

/* ==========================================================================
   ENGINE 2: True 3D-Projected Canvas Wooden Ludo Engine (Zero WebGL Dependency)
   Runs automatically in Chrome when WebGL context is unavailable/exhausted.
   ========================================================================== */

class LudoCanvas3DRenderer {
    constructor(container, logic) {
        this.container = container;
        this.logic = logic;
        this.boardTopY = 0.35;
        this.themeId = 'wood';
        this.theme = BOARD_THEMES.wood;

        this.camMode = 'top';
        this.orbitAngle = Math.PI / 2;
        this.targetOrbitAngle = Math.PI / 2;
        this.camRadius = 18.2;
        this.camElevation = Math.PI / 2 - 0.002;
        this.isDraggingOrbit = false;
        this.dragStartX = 0;

        this.pawnStates = new Map(); // id -> { x, y, z, scale }
        this.activeHopAnims = [];
        this.highlightedIds = new Set();
        this.elapsed = 0;

        this.diceValue = 1;
        this.dicePos = { x: 0, y: this.boardTopY + 0.52, z: 0 };
        this.diceAnim = null;

        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }

        this.canvas = document.createElement('canvas');
        this.canvas.style.position = 'absolute';
        this.canvas.style.inset = '0';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.ctx = this.canvas.getContext('2d');
        this.container.appendChild(this.canvas);

        this.onResize();
        this.bindPointerEvents();
        window.addEventListener('resize', () => this.onResize());
        console.log('[Ludo3D] True 3D-Projected Canvas Wooden Engine active.');
    }

    onResize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = this.container.clientWidth || window.innerWidth || 1024;
        this.height = this.container.clientHeight || window.innerHeight || 768;
        this.canvas.width = Math.round(this.width * dpr);
        this.canvas.height = Math.round(this.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.updateCameraBasis();
    }

    updateCameraBasis() {
        const y = Math.sin(this.camElevation) * this.camRadius;
        const horiz = Math.cos(this.camElevation) * this.camRadius;
        this.camPos = {
            x: Math.cos(this.orbitAngle) * horiz,
            y,
            z: Math.sin(this.orbitAngle) * horiz
        };

        // Forward vector from camPos to (0, 0.2, 0)
        let fx = -this.camPos.x, fy = 0.2 - this.camPos.y, fz = -this.camPos.z;
        const fl = Math.hypot(fx, fy, fz) || 1;
        fx /= fl; fy /= fl; fz /= fl;

        // Right = normalize(Forward x WorldUp(0,1,0))
        let rx = -fz, ry = 0, rz = fx;
        const rl = Math.hypot(rx, ry, rz) || 1;
        rx /= rl; rz /= rl;

        // Up = Right x Forward
        const ux = ry * fz - rz * fy;
        const uy = rz * fx - rx * fz;
        const uz = rx * fy - ry * fx;

        this.basis = { fx, fy, fz, rx, ry, rz, ux, uy, uz };

        // Auto-fit board cleanly inside safe viewport between Top HUD and Bottom Dice Bar (zero clipping on mobile & desktop!)
        const isMobile = this.width < 600;
        const topPad = isMobile ? 92 : 68;
        const bottomPad = isMobile ? 84 : 86;
        const sidePad = isMobile ? 6 : 16;
        const availW = Math.max(200, this.width - sidePad * 2);
        const availH = Math.max(200, this.height - topPad - bottomPad);
        const boardPx = Math.min(availW, availH) * 0.98;

        this.centerX = this.width / 2;
        this.centerY = topPad + availH / 2;
        // Exact edge-to-edge fit for the 16.4-unit wooden board (accounting for front-edge perspective)
        this.focal = (boardPx / 17.3) * this.camRadius;
        // Slight vertical boost on tall portrait phones so board feels big & close
        this.portraitYScale = (this.camMode === 'top' && this.height > this.width * 1.25) ? 1.14 : 1.0;
    }

    project(x, y, z) {
        const vx = x - this.camPos.x;
        const vy = y - this.camPos.y;
        const vz = z - this.camPos.z;
        const b = this.basis;

        const cx = vx * b.rx + vy * b.ry + vz * b.rz;
        const cy = vx * b.ux + vy * b.uy + vz * b.uz;
        const cz = vx * b.fx + vy * b.fy + vz * b.fz;

        const depth = Math.max(0.5, cz);
        const scale = this.focal / depth;
        return {
            x: (this.centerX || this.width / 2) + cx * scale,
            y: (this.centerY || this.height / 2) - cy * scale * (this.portraitYScale || 1.0),
            scale,
            depth
        };
    }

    gridToWorld(col, row) {
        return { x: col - 7.0, z: row - 7.0 };
    }

    syncAllPawns() {
        this.pawnStates.clear();
        this.activeHopAnims = [];
        this.highlightedIds.clear();
        for (const pawn of this.logic.pawns) {
            this.pawnStates.set(pawn.id, { x: 0, y: this.boardTopY, z: 0, scale: 1 });
        }
        this.layoutStaticPawns();
    }

    layoutStaticPawns() {
        const tileGroups = new Map();
        for (const pawn of this.logic.pawns) {
            const [col, row] = this.logic.getPawnGridCoords(pawn);
            const key = `${col.toFixed(2)},${row.toFixed(2)}`;
            if (!tileGroups.has(key)) tileGroups.set(key, []);
            tileGroups.get(key).push({ pawn, col, row });
        }

        const offsets = [[0, 0], [-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]];
        for (const list of tileGroups.values()) {
            list.forEach((item, idx) => {
                const st = this.pawnStates.get(item.pawn.id);
                if (!st) return;
                const w = this.gridToWorld(item.col, item.row);
                const off = list.length === 1 ? [0, 0] : offsets[(idx % 4) + 1];
                st.x = w.x + off[0];
                st.y = this.boardTopY;
                st.z = w.z + off[1];
                st.scale = list.length > 1 ? 0.86 : 1.0;
            });
        }
    }

    setHighlights(movablePawns) {
        this.highlightedIds = new Set(movablePawns.map(p => p.id));
    }

    animateDiceRoll(value, onComplete) {
        this.diceValue = value;
        const endX = (Math.random() - 0.5) * 1.1;
        const endZ = (Math.random() - 0.5) * 1.1;
        this.diceAnim = {
            elapsed: 0,
            duration: 0.72,
            startX: this.dicePos.x,
            startZ: this.dicePos.z,
            endX,
            endZ,
            displayFace: value,
            onComplete
        };
    }

    animatePawnMove(pawn, waypoints, onComplete) {
        const st = this.pawnStates.get(pawn.id);
        if (!st || waypoints.length === 0) {
            this.layoutStaticPawns();
            if (onComplete) onComplete();
            return;
        }
        const pts = [{ x: st.x, z: st.z }];
        for (const [col, row] of waypoints) pts.push(this.gridToWorld(col, row));

        this.activeHopAnims.push({
            pawn, st, points: pts, segIdx: 0, segElapsed: 0, segDuration: 0.16, onComplete
        });
    }

    setTheme(themeId) {
        const th = BOARD_THEMES[themeId] || BOARD_THEMES.wood;
        this.themeId = th.id;
        this.theme = th;
    }

    setCameraMode(mode) {
        this.camMode = mode;
        if (mode === 'isometric') { this.camRadius = 22.0; this.camElevation = 0.78; }
        else if (mode === 'top') { this.camRadius = 18.2; this.camElevation = Math.PI / 2 - 0.002; }
        else if (mode === 'low') { this.camRadius = 19.8; this.camElevation = 0.52; }
        this.updateCameraBasis();
    }

    focusPlayerColor(color) {
        const angles = { red: Math.PI / 2, green: Math.PI, yellow: -Math.PI / 2, blue: 0 };
        this.targetOrbitAngle = angles[color] !== undefined ? angles[color] : Math.PI / 2;
        this.orbitAngle = this.targetOrbitAngle;
        this.updateCameraBasis();
    }

    bindPointerEvents() {
        let downPos = { x: 0, y: 0 };
        this.canvas.addEventListener('pointerdown', (e) => {
            this.isDraggingOrbit = true;
            this.dragStartX = e.clientX;
            downPos = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('pointermove', (e) => {
            if (!this.isDraggingOrbit) return;
            // Keep Top View locked razor-straight & square (no accidental crooked drag)
            if (this.camMode === 'top') return;
            const dx = e.clientX - this.dragStartX;
            this.dragStartX = e.clientX;
            this.targetOrbitAngle += dx * 0.006;
        });

        window.addEventListener('pointerup', (e) => {
            if (!this.isDraggingOrbit) return;
            this.isDraggingOrbit = false;
            if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 8) {
                this.handleBoardClick(e.clientX, e.clientY);
            }
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.camRadius = Math.max(15, Math.min(31, this.camRadius + e.deltaY * 0.015));
            this.updateCameraBasis();
        }, { passive: false });
    }

    handleBoardClick(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = clientX - rect.left;
        const my = clientY - rect.top;

        // 1. Check highlighted pawns (closest projected screen hit)
        let bestId = null;
        let bestDist = 42;
        for (const id of this.highlightedIds) {
            const st = this.pawnStates.get(id);
            if (!st) continue;
            const p = this.project(st.x, st.y + 0.75, st.z);
            const d = Math.hypot(mx - p.x, my - p.y);
            if (d < bestDist) {
                bestDist = d;
                bestId = id;
            }
        }
        if (bestId && this.onPawnClicked) {
            this.onPawnClicked(bestId);
            return;
        }

        // 2. Check clicking on 3D dice
        const dp = this.project(this.dicePos.x, this.dicePos.y, this.dicePos.z);
        if (Math.hypot(mx - dp.x, my - dp.y) < 42 && this.onDiceClicked) {
            this.onDiceClicked();
        }
    }

    update(delta) {
        this.elapsed += delta;
        if (Math.abs(this.targetOrbitAngle - this.orbitAngle) > 0.0005) {
            this.orbitAngle += (this.targetOrbitAngle - this.orbitAngle) * Math.min(1, 10 * delta);
            this.updateCameraBasis();
        }

        // Dice bounce animation
        if (this.diceAnim) {
            const a = this.diceAnim;
            a.elapsed += delta;
            const t = Math.min(1, a.elapsed / a.duration);
            let jumpY = 0;
            if (t < 0.6) jumpY = Math.sin((t / 0.6) * Math.PI) * 3.8;
            else if (t < 0.85) jumpY = Math.sin(((t - 0.6) / 0.25) * Math.PI) * 1.1;
            else jumpY = Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.25;

            this.dicePos.x = a.startX + (a.endX - a.startX) * t;
            this.dicePos.z = a.startZ + (a.endZ - a.startZ) * t;
            this.dicePos.y = this.boardTopY + 0.52 + jumpY;

            if (t < 0.85) {
                a.displayFace = 1 + (Math.floor(a.elapsed * 22) % 6);
            } else {
                a.displayFace = this.diceValue;
            }

            if (t >= 1) {
                this.dicePos.x = a.endX;
                this.dicePos.z = a.endZ;
                this.dicePos.y = this.boardTopY + 0.52;
                const cb = a.onComplete;
                this.diceAnim = null;
                if (cb) cb();
            }
        }

        // Pawn hops
        for (let i = this.activeHopAnims.length - 1; i >= 0; i--) {
            const anim = this.activeHopAnims[i];
            anim.segElapsed += delta;
            const t = Math.min(1, anim.segElapsed / anim.segDuration);
            const p0 = anim.points[anim.segIdx];
            const p1 = anim.points[anim.segIdx + 1];

            anim.st.x = p0.x + (p1.x - p0.x) * t;
            anim.st.z = p0.z + (p1.z - p0.z) * t;
            anim.st.y = this.boardTopY + Math.sin(t * Math.PI) * 0.95;

            if (t >= 1) {
                if (window.ludoAudio) window.ludoAudio.playPawnHop(anim.segIdx);
                anim.segIdx++;
                anim.segElapsed = 0;
                if (anim.segIdx >= anim.points.length - 1) {
                    const cb = anim.onComplete;
                    this.activeHopAnims.splice(i, 1);
                    this.layoutStaticPawns();
                    if (cb) cb();
                }
            }
        }
    }

    drawPoly(pts, fill, stroke = null, lw = 1) {
        const ctx = this.ctx;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    }

    drawCellQuad(col, row, fill, stroke = '#4a321d') {
        const x0 = col - 7.5, x1 = col - 6.5;
        const z0 = row - 7.5, z1 = row - 6.5;
        const y = this.boardTopY + 0.01;
        this.drawPoly([
            this.project(x0, y, z0),
            this.project(x1, y, z0),
            this.project(x1, y, z1),
            this.project(x0, y, z1)
        ], fill, stroke, 1.1);
    }

    drawCircle3D(cx, y, cz, radius, fill, stroke = '#3a2614', lw = 2) {
        const pts = [];
        for (let i = 0; i < 28; i++) {
            const a = (i / 28) * Math.PI * 2;
            pts.push(this.project(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius));
        }
        this.drawPoly(pts, fill, stroke, lw);
    }

    drawTurnedPawn(pawn, st, highlighted) {
        const ctx = this.ctx;
        const bounce = highlighted && !this.activeHopAnims.some(a => a.pawn.id === pawn.id)
            ? Math.abs(Math.sin(this.elapsed * 5.2)) * 0.24 : 0;
        const py = st.y + bounce;
        const s = st.scale;
        const meta = PLAYER_META[pawn.color];

        // 1. Glowing golden selection halo under movable pawn
        if (highlighted) {
            const pulseR = 0.56 + Math.sin(this.elapsed * 6) * 0.08;
            this.drawCircle3D(st.x, this.boardTopY + 0.02, st.z, pulseR, 'rgba(255, 224, 102, 0.34)', '#ffe066', 2.6);
        }

        // 2. Colored Circular Base Ring on the board (matching exact Ludo King map-pin base)
        const baseP = this.project(st.x, py, st.z);
        const ringR = Math.max(6, 0.40 * s * baseP.scale);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(baseP.x, baseP.y, ringR, ringR * 0.85, 0, 0, Math.PI * 2);
        ctx.fillStyle = meta.css;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#1f2937';
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(baseP.x, baseP.y, ringR * 0.56, ringR * 0.48, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // 3. Exact Ludo King White Teardrop Map-Pin Gitti standing upright from baseP
        const pinH = Math.max(20, 1.34 * s * baseP.scale);
        const pinR = pinH * 0.36;
        const tipX = baseP.x;
        const tipY = baseP.y - pinH * 0.04;
        const headY = tipY - pinH * 0.64;

        const pinGrad = ctx.createLinearGradient(tipX - pinR, headY - pinR, tipX + pinR, tipY);
        pinGrad.addColorStop(0, '#ffffff');
        pinGrad.addColorStop(0.65, '#f1f5f9');
        pinGrad.addColorStop(1, '#cbd5e1');

        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 3;

        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.bezierCurveTo(tipX - pinR * 0.38, tipY - pinH * 0.24, tipX - pinR, headY + pinR * 0.62, tipX - pinR, headY);
        ctx.arc(tipX, headY, pinR, Math.PI, 0, false);
        ctx.bezierCurveTo(tipX + pinR, headY + pinR * 0.62, tipX + pinR * 0.38, tipY - pinH * 0.24, tipX, tipY);
        ctx.closePath();

        ctx.fillStyle = pinGrad;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = '#1f2937';
        ctx.stroke();

        // 4. Glossy Player-Colored Circular Gem inside the pin head
        const gemR = pinR * 0.58;
        const gemGrad = ctx.createRadialGradient(tipX - gemR * 0.3, headY - gemR * 0.3, gemR * 0.12, tipX, headY, gemR);
        gemGrad.addColorStop(0, meta.light);
        gemGrad.addColorStop(0.55, meta.css);
        gemGrad.addColorStop(1, meta.dark || '#111827');

        ctx.beginPath();
        ctx.arc(tipX, headY, gemR, 0, Math.PI * 2);
        ctx.fillStyle = gemGrad;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#1f2937';
        ctx.stroke();

        // Specular white highlight dot
        ctx.beginPath();
        ctx.arc(tipX - gemR * 0.28, headY - gemR * 0.28, Math.max(1.5, gemR * 0.24), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fill();
        ctx.restore();
    }

    draw3DDice() {
        const ctx = this.ctx;
        const { x, y, z } = this.dicePos;
        const p = this.project(x, y, z);
        const sh = this.project(x + 0.18, this.boardTopY + 0.02, z + 0.18);
        const sz = Math.max(14, 1.05 * p.scale);

        // Shadow
        ctx.fillStyle = 'rgba(18, 10, 4, 0.35)';
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y, sz * 0.55, sz * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();

        const rot = this.diceAnim ? this.diceAnim.elapsed * 14 : 0;
        const face = this.diceAnim ? this.diceAnim.displayFace : this.diceValue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(rot);

        // Wooden / Themed 3D bevel cube face
        const th = this.theme || BOARD_THEMES.wood;
        const g = ctx.createLinearGradient(-sz / 2, -sz / 2, sz / 2, sz / 2);
        g.addColorStop(0, th.diceBg[0]);
        g.addColorStop(1, th.diceBg[1]);
        ctx.fillStyle = g;
        ctx.strokeStyle = th.id === 'neon' ? '#00f0ff' : th.borderCol;
        ctx.lineWidth = 2;

        if (th.id === 'neon') {
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 12;
        }
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-sz / 2, -sz / 2, sz, sz, sz * 0.18);
        else ctx.rect(-sz / 2, -sz / 2, sz, sz);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Carved pips
        const o = sz * 0.25;
        const pipLayouts = {
            1: [[0, 0]],
            2: [[-o, -o], [o, o]],
            3: [[-o, -o], [0, 0], [o, o]],
            4: [[-o, -o], [o, -o], [-o, o], [o, o]],
            5: [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
            6: [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]]
        };
        const pr = Math.max(2.2, sz * 0.095);
        ctx.fillStyle = face === 1 ? th.diceOnePip : th.dicePip;
        for (const [px, py] of (pipLayouts[face] || pipLayouts[1])) {
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const th = this.theme || BOARD_THEMES.wood;

        // 1. Rich Royal Theme-Matched Tabletop Backdrop + Subtle Diamond Filigree
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        bg.addColorStop(0, th.tableRadial[0]);
        bg.addColorStop(0.55, th.tableRadial[1]);
        bg.addColorStop(1, th.tableRadial[2]);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Subtle Royal Geometric Filigree Pattern
        ctx.save();
        if (th.id === 'neon') {
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
            ctx.lineWidth = 1;
            for (let x = 0; x < w; x += 44) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
            for (let y = 0; y < h; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        } else {
            ctx.strokeStyle = 'rgba(255, 224, 130, 0.045)';
            ctx.lineWidth = 1;
            const step = 54;
            for (let x = -h; x < w + h; x += step) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(x + h, 0); ctx.lineTo(x, h); ctx.stroke();
            }
        }
        ctx.restore();

        // Helper: 3D-projected smooth rounded rectangle (custom radius per corner or uniform)
        const buildRoundedRect3D = (x0, z0, x1, z1, y, radii, segs = 7) => {
            const [rTL, rTR, rBR, rBL] = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
            const pts = [];
            const addArc = (cx, cz, r, aStart, aEnd) => {
                if (r <= 0.001) {
                    pts.push(this.project(cx, y, cz));
                    return;
                }
                for (let i = 0; i <= segs; i++) {
                    const a = aStart + ((aEnd - aStart) * i) / segs;
                    pts.push(this.project(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
                }
            };
            addArc(x0 + rTL, z0 + rTL, rTL, Math.PI, Math.PI * 1.5);          // TL
            addArc(x1 - rTR, z0 + rTR, rTR, Math.PI * 1.5, Math.PI * 2);      // TR
            addArc(x1 - rBR, z1 - rBR, rBR, 0, Math.PI * 0.5);                // BR
            addArc(x0 + rBL, z1 - rBL, rBL, Math.PI * 0.5, Math.PI);          // BL
            return pts;
        };

        // 2. Royal Curved-Corner 3D Board Slab (Drop Shadow + Rounded Side Wall + Beveled Gold Rim)
        const s = 8.28;
        const yT = this.boardTopY;
        const yB = -0.35;
        const outerR = 1.05;

        const shPts = buildRoundedRect3D(-s + 0.25, -s + 0.25, s + 0.25, s + 0.25, yB, outerR);
        ctx.save();
        ctx.shadowColor = th.id === 'neon' ? 'rgba(0, 240, 255, 0.38)' : 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 26;
        this.drawPoly(shPts, th.id === 'neon' ? 'rgba(0, 240, 255, 0.2)' : 'rgba(8, 4, 2, 0.55)');
        ctx.restore();

        const tRim = buildRoundedRect3D(-s, -s, s, s, yT, outerR);
        const bRim = buildRoundedRect3D(-s, -s, s, s, yB, outerR);

        // Smooth curved 3D side skirt
        for (let i = 0; i < tRim.length; i++) {
            const j = (i + 1) % tRim.length;
            const sideCol = th.boardSideCols[Math.floor((i / tRim.length) * 4) % 4];
            this.drawPoly([tRim[i], tRim[j], bRim[j], bRim[i]], sideCol, null, 0);
        }

        // Metallic Royal Gold Curved Outer Rim
        const fg = th.frameGrad || ['#fff2a8', '#d99a26', '#7c4c0a', '#f3c34d'];
        const pTL = this.project(-s, yT, -s);
        const pBR = this.project(s, yT, s);
        const frameGrad = ctx.createLinearGradient(pTL.x, pTL.y, pBR.x, pBR.y);
        frameGrad.addColorStop(0, fg[0]);
        frameGrad.addColorStop(0.35, fg[1]);
        frameGrad.addColorStop(0.7, fg[2]);
        frameGrad.addColorStop(1, fg[3]);

        this.drawPoly(tRim, frameGrad, fg[2], 2);

        // Deep Royal Curved Inlay Band
        const inlayS = 7.98;
        const inlayRim = buildRoundedRect3D(-inlayS, -inlayS, inlayS, inlayS, yT + 0.005, 0.82);
        this.drawPoly(inlayRim, th.id === 'neon' ? '#061026' : '#241309', fg[0], 1.6);

        // Rich Gradient Curved Inner Board Surface
        const boardS = 7.62;
        const boardRim = buildRoundedRect3D(-boardS, -boardS, boardS, boardS, yT + 0.008, 0.58);
        const boardGrad = ctx.createLinearGradient(pTL.x, pTL.y, pBR.x, pBR.y);
        boardGrad.addColorStop(0, th.boardTop[0]);
        boardGrad.addColorStop(0.5, th.boardTop[1]);
        boardGrad.addColorStop(1, th.boardTop[2]);
        this.drawPoly(boardRim, boardGrad, fg[0], 2);

        // 4 Gleaming Gold Corner Medallions tucked into the curved bezel
        const cornerW = 7.72;
        for (const [cxw, czw] of [[-cornerW, -cornerW], [cornerW, -cornerW], [cornerW, cornerW], [-cornerW, cornerW]]) {
            const cp = this.project(cxw, yT + 0.015, czw);
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, Math.max(3.2, 0.14 * cp.scale), 0, Math.PI * 2);
            ctx.fillStyle = fg[0];
            ctx.fill();
            ctx.strokeStyle = fg[2];
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }

        // Helper: Royal glossy cell quad
        const drawRoyalCell = (col, row, fill, isColored = false) => {
            const x0 = col - 7.5, x1 = col - 6.5;
            const z0 = row - 7.5, z1 = row - 6.5;
            const y = yT + 0.01;
            const pts = [
                this.project(x0, y, z0), this.project(x1, y, z0),
                this.project(x1, y, z1), this.project(x0, y, z1)
            ];
            if (isColored) {
                const cg = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[2].x, pts[2].y);
                cg.addColorStop(0, fill);
                cg.addColorStop(1, fill);
                this.drawPoly(pts, cg, th.gridCol, 1.1);
                // Glossy top sheen overlay
                const sheen = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[0].x, pts[2].y);
                sheen.addColorStop(0, 'rgba(255,255,255,0.26)');
                sheen.addColorStop(0.5, 'rgba(255,255,255,0.02)');
                sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
                this.drawPoly(pts, sheen, null, 0);
            } else {
                this.drawPoly(pts, fill, th.gridCol, 1.0);
            }
        };

        // 3. Draw 52 outer track cells (with theme-matched ivory & golden safe-zone fills)
        const starTileSet = new Set(STAR_PATH_INDICES);
        for (let i = 0; i < MAIN_PATH.length; i++) {
            const [col, row] = MAIN_PATH[i];
            let fill = th.trackFill;
            let colored = false;
            if (i === 0) { fill = PLAYER_META.red.css; colored = true; }
            else if (i === 13) { fill = PLAYER_META.green.css; colored = true; }
            else if (i === 26) { fill = PLAYER_META.yellow.css; colored = true; }
            else if (i === 39) { fill = PLAYER_META.blue.css; colored = true; }
            else if (starTileSet.has(i)) { fill = th.safeFill; colored = true; }
            drawRoyalCell(col, row, fill, colored);
        }

        // 4. Draw 4 colored home-stretch lanes with glossy royal sheen
        for (const color of LUDO_COLORS) {
            for (let i = 0; i < 5; i++) {
                const [col, row] = HOME_PATHS[color][i];
                drawRoyalCell(col, row, PLAYER_META[color].css, true);
            }
        }

        // 4b. Subtle Royal Entry Arrows on the 4 Home-Lane Entrances
        const drawLaneArrow = (col, row, angle, color) => {
            const wPos = this.gridToWorld(col, row);
            const p = this.project(wPos.x, yT + 0.02, wPos.z);
            const r = Math.max(4, 0.24 * p.scale);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(angle);
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.85, r * 0.6);
            ctx.lineTo(0, r * 0.22);
            ctx.lineTo(-r * 0.85, r * 0.6);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
        };
        drawLaneArrow(7, 14, 0, PLAYER_META.red.css);
        drawLaneArrow(0, 7, Math.PI / 2, PLAYER_META.green.css);
        drawLaneArrow(7, 0, Math.PI, PLAYER_META.yellow.css);
        drawLaneArrow(14, 7, -Math.PI / 2, PLAYER_META.blue.css);

        // Helper: Crisp 5-point Star on Start & Safe tiles
        const drawBoardStar = (col, row, fillCol, strokeCol) => {
            const wPos = this.gridToWorld(col, row);
            const p = this.project(wPos.x, yT + 0.02, wPos.z);
            const rOuter = Math.max(5, 0.35 * p.scale);
            const rInner = rOuter * 0.45;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.shadowColor = 'rgba(0,0,0,0.28)';
            ctx.shadowBlur = 3;
            ctx.beginPath();
            for (let k = 0; k < 10; k++) {
                const a = (k * Math.PI) / 5 - Math.PI / 2;
                const r = k % 2 === 0 ? rOuter : rInner;
                const sx = Math.cos(a) * r;
                const sy = Math.sin(a) * r;
                if (k === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fillStyle = fillCol;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
        };

        // White stars on all 4 colored Start tiles
        for (const startIdx of [0, 13, 26, 39]) {
            const [col, row] = MAIN_PATH[startIdx];
            drawBoardStar(col, row, '#ffffff', 'rgba(40, 20, 10, 0.45)');
        }

        // Bold colored stars on all 4 golden Safe tiles
        const starColors = [PLAYER_META.red.css, PLAYER_META.green.css, PLAYER_META.yellow.css, PLAYER_META.blue.css];
        STAR_PATH_INDICES.forEach((idx, sIdx) => {
            const [col, row] = MAIN_PATH[idx];
            drawBoardStar(col, row, starColors[sIdx % 4], '#5c3a0e');
        });

        // 5. Imperial Jeweled Center 4 Home Triangles + Gold Crest Ring
        const cMid = this.project(0, yT + 0.01, 0);
        const cTL = this.project(-1.5, yT + 0.01, -1.5);
        const cTR = this.project(1.5, yT + 0.01, -1.5);
        const cBR = this.project(1.5, yT + 0.01, 1.5);
        const cBL = this.project(-1.5, yT + 0.01, 1.5);

        const drawRoyalTri = (p1, p2, meta) => {
            const mx = (p1.x + p2.x) * 0.5;
            const my = (p1.y + p2.y) * 0.5;
            const tg = ctx.createLinearGradient(mx, my, cMid.x, cMid.y);
            tg.addColorStop(0, meta.css);
            tg.addColorStop(0.65, meta.light);
            tg.addColorStop(1, meta.dark);
            this.drawPoly([cMid, p1, p2], tg, fg[0], 1.8);
        };
        drawRoyalTri(cBL, cBR, PLAYER_META.red);
        drawRoyalTri(cTL, cBL, PLAYER_META.green);
        drawRoyalTri(cTL, cTR, PLAYER_META.yellow);
        drawRoyalTri(cTR, cBR, PLAYER_META.blue);
        this.drawPoly([cTL, cTR, cBR, cBL], null, fg[0], 2.2);

        // Subtle Golden Royal Ring at Center Home
        ctx.beginPath();
        ctx.arc(cMid.x, cMid.y, Math.max(8, 0.62 * cMid.scale), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 244, 196, 0.22)';
        ctx.fill();
        ctx.strokeStyle = fg[0];
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 6. Four Royal Jeweled Home Yards with Curved Outer Corners, Gold Double Trim & Rounded Ivory Sanctuary
        const yardOrigins = { green: [0, 0], yellow: [9, 0], blue: [9, 9], red: [0, 9] };
        const yardRadii = {
            green:  [0.52, 0.08, 0.08, 0.08],
            yellow: [0.08, 0.52, 0.08, 0.08],
            blue:   [0.08, 0.08, 0.52, 0.08],
            red:    [0.08, 0.08, 0.08, 0.52]
        };
        for (const color of LUDO_COLORS) {
            const meta = PLAYER_META[color];
            const [ox, oy] = yardOrigins[color];
            const x0 = ox - 7.5, x1 = ox + 6 - 7.5;
            const z0 = oy - 7.5, z1 = oy + 6 - 7.5;
            const yR = yardRadii[color];

            const yPts = buildRoundedRect3D(x0, z0, x1, z1, yT + 0.012, yR, 6);
            const yTL = this.project(x0, yT + 0.012, z0);
            const yBR = this.project(x1, yT + 0.012, z1);
            const ycx = (yTL.x + yBR.x) * 0.5;
            const ycy = (yTL.y + yBR.y) * 0.5;
            const yRad = Math.hypot(yBR.x - yTL.x, yBR.y - yTL.y) * 0.58;

            const yg = ctx.createRadialGradient(ycx - yRad * 0.2, ycy - yRad * 0.2, yRad * 0.08, ycx, ycy, yRad);
            yg.addColorStop(0, meta.light);
            yg.addColorStop(0.48, meta.css);
            yg.addColorStop(1, meta.dark);
            this.drawPoly(yPts, yg, fg[0], 2.4);

            // Delicate inner gold curved pinstripe
            const pin = 0.22;
            const pinR = yR.map(r => Math.max(0.06, r - 0.14));
            const pinPts = buildRoundedRect3D(x0 + pin, z0 + pin, x1 - pin, z1 - pin, yT + 0.013, pinR, 6);
            this.drawPoly(pinPts, null, 'rgba(255, 243, 176, 0.55)', 1.1);

            // Glossy Rounded Ivory/Pearl Inner Sanctuary Box with Drop Shadow & Gold Rim
            const pad = 0.88;
            const inPts = buildRoundedRect3D(x0 + pad, z0 + pad, x1 - pad, z1 - pad, yT + 0.015, 0.45, 6);
            const inTL = this.project(x0 + pad, yT + 0.015, z0 + pad);
            const inBR = this.project(x1 - pad, yT + 0.015, z1 - pad);
            const cardGrad = ctx.createLinearGradient(inTL.x, inTL.y, inBR.x, inBR.y);
            if (th.id === 'neon') {
                cardGrad.addColorStop(0, '#132145');
                cardGrad.addColorStop(1, '#091128');
            } else {
                cardGrad.addColorStop(0, '#ffffff');
                cardGrad.addColorStop(1, '#f4ecd8');
            }
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            this.drawPoly(inPts, cardGrad, fg[0], 2.0);
            ctx.restore();

            // 4 Recessed Golden-Rimmed Jeweled Token Pedestals
            const [bcCol, bcRow] = BASE_CENTERS[color];
            const cw = this.gridToWorld(bcCol, bcRow);
            for (const [dx, dy] of BASE_OFFSETS) {
                const sp = this.project(cw.x + dx, yT + 0.018, cw.z + dy);
                const rPx = Math.max(8, 0.56 * sp.scale);

                // Golden bezel ring
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, rPx + 2.6, 0, Math.PI * 2);
                ctx.fillStyle = fg[1];
                ctx.fill();
                ctx.strokeStyle = fg[0];
                ctx.lineWidth = 1.2;
                ctx.stroke();

                // Glossy jeweled socket
                const pg = ctx.createRadialGradient(sp.x - rPx * 0.28, sp.y - rPx * 0.28, rPx * 0.1, sp.x, sp.y, rPx);
                pg.addColorStop(0, meta.light);
                pg.addColorStop(0.55, meta.css);
                pg.addColorStop(1, meta.dark);
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, rPx, 0, Math.PI * 2);
                ctx.fillStyle = pg;
                ctx.fill();

                // Inner specular ring
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, rPx * 0.76, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.lineWidth = 1.1;
                ctx.stroke();
            }
        }

        // 7. Depth-sorted 3D Objects (Pawns + 3D Dice)
        const drawList = [];
        for (const pawn of this.logic.pawns) {
            const st = this.pawnStates.get(pawn.id);
            if (!st) continue;
            const p = this.project(st.x, st.y, st.z);
            drawList.push({ type: 'pawn', depth: p.depth, pawn, st });
        }
        const dp = this.project(this.dicePos.x, this.dicePos.y, this.dicePos.z);
        drawList.push({ type: 'dice', depth: dp.depth });

        drawList.sort((a, b) => b.depth - a.depth);
        for (const item of drawList) {
            if (item.type === 'pawn') {
                this.drawTurnedPawn(item.pawn, item.st, this.highlightedIds.has(item.pawn.id));
            } else {
                this.draw3DDice();
            }
        }
    }
}

// Unified Factory: tries Three.js WebGL first, falls back silently to True 3D-Projected Canvas
function Ludo3DRenderer(container, logic) {
    if (typeof THREE !== 'undefined') {
        try {
            return new LudoWebGLRenderer(container, logic);
        } catch (e) {
            console.warn('[Ludo3D] WebGL unavailable, engaging 3D Canvas fallback:', e.message);
        }
    }
    return new LudoCanvas3DRenderer(container, logic);
}

window.LudoWebGLRenderer = LudoWebGLRenderer;
window.LudoCanvas3DRenderer = LudoCanvas3DRenderer;
window.Ludo3DRenderer = Ludo3DRenderer;
