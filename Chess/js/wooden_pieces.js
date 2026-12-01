/**
 * Handcrafted Wooden Staunton Chess Pieces (Boxwood Light & Walnut/Ebony Dark)
 * Crisp custom SVG chessmen with warm wood shading, carved collar rings, and golden highlights.
 */

(function () {
    let uidCounter = 0;

    function getWoodenPieceSVG(code) {
        if (!code || code.length < 2) return '';
        const isWhite = code[0] === 'w';
        const type = code[1];
        const uid = 'wp' + (++uidCounter);

        // Boxwood / Maple (White) vs Burnished Walnut / Ebony (Black)
        const c1 = isWhite ? '#fff8e7' : '#855736';
        const c2 = isWhite ? '#ebd09a' : '#4a2914';
        const c3 = isWhite ? '#b98645' : '#1b0d05';
        const stroke = isWhite ? '#3d210b' : '#0b0502';
        const trim = isWhite ? '#8c5a20' : '#d6a456';
        const shine = isWhite ? 'rgba(255,255,255,0.68)' : 'rgba(255,219,153,0.34)';

        const defs = `
            <defs>
                <linearGradient id="${uid}g" x1="0.18" y1="0.08" x2="0.88" y2="0.95">
                    <stop offset="0%" stop-color="${c1}"/>
                    <stop offset="52%" stop-color="${c2}"/>
                    <stop offset="100%" stop-color="${c3}"/>
                </linearGradient>
                <linearGradient id="${uid}b" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stop-color="${c3}"/>
                    <stop offset="32%" stop-color="${c1}"/>
                    <stop offset="70%" stop-color="${c2}"/>
                    <stop offset="100%" stop-color="${c3}"/>
                </linearGradient>
            </defs>
        `;

        let body = '';
        if (type === 'P') {
            body = `
                <ellipse cx="32" cy="56" rx="18" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <path d="M17,54 L47,54 C47,49 43,46 39,44 L36,30 C39,28 40,26 40,25 L24,25 C24,26 25,28 28,30 L25,44 C21,46 17,49 17,54 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <circle cx="32" cy="18" r="8.5" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2"/>
                <ellipse cx="29" cy="15" rx="2.6" ry="1.8" fill="${shine}"/>
                <rect x="23" y="25" width="18" height="3.2" rx="1.6" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.4"/>
                <rect x="16" y="51.5" width="32" height="4.5" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
                <line x1="21" y1="47.5" x2="43" y2="47.5" stroke="${trim}" stroke-width="1.2" opacity="0.8"/>
            `;
        } else if (type === 'R') {
            body = `
                <ellipse cx="32" cy="56.5" rx="20" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <path d="M16,54 L48,54 L46,46 L41,42 L40,23 L45,19 L45,10 L39,10 L39,14 L35,14 L35,10 L29,10 L29,14 L25,14 L25,10 L19,10 L19,19 L24,23 L23,42 L18,46 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="21" y="21" width="22" height="3.2" rx="1.4" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.3"/>
                <rect x="19" y="43" width="26" height="3.2" rx="1.4" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.3"/>
                <rect x="14.5" y="51.5" width="35" height="4.8" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
                <line x1="26" y1="26" x2="26" y2="41" stroke="${shine}" stroke-width="2.4" stroke-linecap="round"/>
            `;
        } else if (type === 'N') {
            body = `
                <ellipse cx="32" cy="56.5" rx="20" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <path d="M16,54 L48,54 L47,47 L43,44 C45,35 46,24 40,17 C36,12 31,11 27,11 L24,7 L23,13 C18,16 14,22 14,27 C14,31 18,32 22,30 L28,27 C28,32 23,36 19,41 L16,47 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M36,16 C40,21 41,30 39,40" fill="none" stroke="${trim}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
                <circle cx="24" cy="19" r="2.1" fill="${isWhite ? '#2b1406' : '#f7d58b'}"/>
                <path d="M18,24 C20,23 22,22 24,22" fill="none" stroke="${shine}" stroke-width="1.8" stroke-linecap="round"/>
                <rect x="14.5" y="51.5" width="35" height="4.8" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
            `;
        } else if (type === 'B') {
            body = `
                <ellipse cx="32" cy="56.5" rx="19.5" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <path d="M16,54 L48,54 L46,47 L40,43 L37,29 C41,25 41,17 32,11 C23,17 23,25 27,29 L24,43 L18,47 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <circle cx="32" cy="8.5" r="3.4" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.8"/>
                <line x1="28.5" y1="18" x2="36.5" y2="24" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>
                <rect x="23" y="29" width="18" height="3.2" rx="1.6" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.3"/>
                <rect x="19" y="44" width="26" height="3.2" rx="1.5" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.3"/>
                <rect x="14.5" y="51.5" width="35" height="4.8" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
                <path d="M27.5,16 C26.5,19 26.5,23 28,26" fill="none" stroke="${shine}" stroke-width="2" stroke-linecap="round"/>
            `;
        } else if (type === 'Q') {
            body = `
                <ellipse cx="32" cy="56.5" rx="20.5" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <path d="M15,54 L49,54 L46,45 L42,41 L49,17 L39,26 L32,12 L25,26 L15,17 L22,41 L18,45 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <circle cx="14.5" cy="15" r="3" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <circle cx="24" cy="11.5" r="3" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <circle cx="32" cy="9.5" r="3.3" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <circle cx="40" cy="11.5" r="3" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <circle cx="49.5" cy="15" r="3" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <rect x="20" y="39.5" width="24" height="3.4" rx="1.6" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.4"/>
                <rect x="14" y="51.5" width="36" height="4.8" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
                <circle cx="32" cy="33" r="2.2" fill="${trim}"/>
            `;
        } else if (type === 'K') {
            body = `
                <ellipse cx="32" cy="56.5" rx="20.5" ry="4.2" fill="rgba(0,0,0,0.28)"/>
                <!-- Royal Cross Finial -->
                <rect x="30" y="5" width="4" height="12" rx="1.5" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <rect x="26" y="8" width="12" height="3.8" rx="1.5" fill="url(#${uid}g)" stroke="${stroke}" stroke-width="1.6"/>
                <!-- Crown & Body -->
                <path d="M15,54 L49,54 L46,45 L42,41 L46,24 C46,18 40,16 32,18 C24,16 18,18 18,24 L22,41 L18,45 Z"
                      fill="url(#${uid}g)" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M32,18 L32,39" stroke="${trim}" stroke-width="1.8" opacity="0.8"/>
                <rect x="20" y="39.5" width="24" height="3.4" rx="1.6" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.4"/>
                <rect x="14" y="51.5" width="36" height="4.8" rx="2.2" fill="url(#${uid}b)" stroke="${stroke}" stroke-width="1.6"/>
                <path d="M22,24 C22,21 25,20 28,21" fill="none" stroke="${shine}" stroke-width="2.2" stroke-linecap="round"/>
            `;
        }

        return `<svg viewBox="0 0 64 64" class="chess-piece-svg" aria-hidden="true">${defs}${body}</svg>`;
    }

    window.getWoodenPieceSVG = getWoodenPieceSVG;
})();
