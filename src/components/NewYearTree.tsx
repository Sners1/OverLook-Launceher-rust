export function NewYearTree() {
    const bulbs = [
        { x: 104, y: 132, c: '#ff4d4d' },
        { x: 124, y: 141, c: '#ffd43b' },
        { x: 144, y: 144, c: '#4dabf7' },
        { x: 164, y: 140, c: '#69db7c' },
        { x: 182, y: 131, c: '#c084fc' },
        { x: 82, y: 204, c: '#ff8fab' },
        { x: 105, y: 217, c: '#ffd43b' },
        { x: 130, y: 224, c: '#4dabf7' },
        { x: 155, y: 223, c: '#69db7c' },
        { x: 180, y: 215, c: '#ff4d4d' },
        { x: 202, y: 203, c: '#c084fc' },
        { x: 60, y: 294, c: '#4dabf7' },
        { x: 88, y: 311, c: '#ffd43b' },
        { x: 118, y: 321, c: '#ff4d4d' },
        { x: 148, y: 324, c: '#69db7c' },
        { x: 178, y: 319, c: '#c084fc' },
        { x: 208, y: 307, c: '#ff8fab' },
        { x: 228, y: 293, c: '#4dabf7' }
    ];

    const ornaments = [
        { x: 126, y: 104, r: 8, fill: 'url(#nyOrnGold)' },
        { x: 156, y: 124, r: 9, fill: 'url(#nyOrnRed)' },
        { x: 104, y: 182, r: 10, fill: 'url(#nyOrnBlue)' },
        { x: 140, y: 198, r: 11, fill: 'url(#nyOrnPurple)' },
        { x: 178, y: 180, r: 9, fill: 'url(#nyOrnGreen)' },
        { x: 80, y: 272, r: 12, fill: 'url(#nyOrnRed)' },
        { x: 126, y: 294, r: 10, fill: 'url(#nyOrnGold)' },
        { x: 172, y: 288, r: 11, fill: 'url(#nyOrnBlue)' },
        { x: 214, y: 302, r: 9, fill: 'url(#nyOrnPurple)' }
    ];

    const sparkles = [
        { x: 70, y: 120, r: 2.2 },
        { x: 210, y: 145, r: 1.8 },
        { x: 48, y: 230, r: 2.4 },
        { x: 238, y: 245, r: 2 },
        { x: 140, y: 250, r: 1.6 },
        { x: 92, y: 330, r: 2.1 },
        { x: 196, y: 338, r: 1.9 },
        { x: 34, y: 300, r: 1.7 },
        { x: 250, y: 310, r: 2.3 },
        { x: 140, y: 70, r: 1.5 }
    ];

    const snowflakes = [
        { x: 58, y: 210, s: 13 },
        { x: 224, y: 230, s: 12 },
        { x: 92, y: 130, s: 10 },
        { x: 196, y: 150, s: 11 },
        { x: 140, y: 250, s: 9 },
        { x: 40, y: 310, s: 12 },
        { x: 245, y: 315, s: 13 }
    ];

    return (
        <div className="ny-tree-wrap">
            <style>{`
                .ny-tree-wrap {
                    position: fixed;
                    right: 24px;
                    bottom: 0;
                    width: clamp(190px, 24vw, 300px);
                    height: clamp(270px, 37vw, 420px);
                    z-index: 0;
                    pointer-events: none;
                    overflow: visible;
                    animation: nyTreeIn 0.9s ease-out;
                }
                @keyframes nyTreeIn {
                    from { opacity: 0; transform: translateY(26px) scale(0.96); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .ny-tree-svg {
                    width: 100%;
                    height: 100%;
                    overflow: visible;
                    filter: drop-shadow(0 18px 34px rgba(0,0,0,0.62));
                }
                .ny-hue {
                    animation: nyHue 9s linear infinite;
                }
                @keyframes nyHue {
                    from { filter: hue-rotate(0deg); }
                    to { filter: hue-rotate(360deg); }
                }
                .ny-garland-wire {
                    fill: none;
                    stroke: rgba(255,255,255,0.22);
                    stroke-width: 2;
                    stroke-linecap: round;
                }
                .ny-garland-flow {
                    fill: none;
                    stroke: rgba(255,215,0,0.38);
                    stroke-width: 2;
                    stroke-linecap: round;
                    stroke-dasharray: 6 10;
                    animation: nyFlow 2.8s linear infinite;
                }
                @keyframes nyFlow {
                    to { stroke-dashoffset: -160; }
                }
                .ny-tinsel {
                    fill: none;
                    stroke: #fde68a;
                    stroke-width: 2.5;
                    stroke-linecap: round;
                    stroke-dasharray: 3 9;
                    opacity: 0.78;
                    animation: nyTinsel 2.2s linear infinite;
                }
                @keyframes nyTinsel {
                    to { stroke-dashoffset: -96; }
                }
                .ny-bulb {
                    transform-box: fill-box;
                    transform-origin: center;
                    animation: nyBulb 1.6s ease-in-out infinite;
                }
                @keyframes nyBulb {
                    0%, 100% { opacity: 1; filter: drop-shadow(0 0 7px currentColor); transform: scale(1); }
                    50% { opacity: 0.28; filter: drop-shadow(0 0 1px currentColor); transform: scale(0.82); }
                }
                .ny-ornament {
                    transform-box: fill-box;
                    transform-origin: top center;
                    animation: nyBob 4.5s ease-in-out infinite;
                }
                @keyframes nyBob {
                    0%, 100% { transform: rotate(-2deg) translateY(0); }
                    50% { transform: rotate(2deg) translateY(2px); }
                }
                .ny-sparkle {
                    transform-box: fill-box;
                    transform-origin: center;
                    animation: nySparkle 2.2s ease-in-out infinite;
                }
                @keyframes nySparkle {
                    0%, 100% { opacity: 0.15; transform: scale(0.5); }
                    50% { opacity: 1; transform: scale(1.2); }
                }
                .ny-gift-shine {
                    transform-box: fill-box;
                    transform-origin: center;
                    animation: nyShine 3.4s ease-in-out infinite;
                }
                @keyframes nyShine {
                    0%, 100% { opacity: 0.08; transform: translateX(-10px); }
                    50% { opacity: 0.35; transform: translateX(10px); }
                }
                .ny-star-top {
                    transform-box: view-box;
                    transform-origin: 140px 34px;
                    animation: nyStarTop 2s ease-in-out infinite;
                }
                @keyframes nyStarTop {
                    0%, 100% { transform: scale(1) rotate(0deg); filter: drop-shadow(0 0 10px #fde68a); }
                    50% { transform: scale(1.08) rotate(8deg); filter: drop-shadow(0 0 24px #fbbf24); }
                }
                .ny-rays {
                    transform-box: view-box;
                    transform-origin: 140px 34px;
                    animation: nyRay 2.6s ease-in-out infinite;
                }
                @keyframes nyRay {
                    0%, 100% { opacity: 0.25; transform: scale(0.9); }
                    50% { opacity: 0.75; transform: scale(1.15); }
                }
            `}</style>
            <svg className="ny-tree-svg" viewBox="0 0 280 400" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <linearGradient id="nyGreenTop" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#86efac" />
                        <stop offset="100%" stopColor="#16a34a" />
                    </linearGradient>
                    <linearGradient id="nyGreenMid" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4ade80" />
                        <stop offset="100%" stopColor="#15803d" />
                    </linearGradient>
                    <linearGradient id="nyGreenBottom" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22c55e" />
                        <stop offset="100%" stopColor="#14532d" />
                    </linearGradient>
                    <linearGradient id="nyTrunk" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7c5a3a" />
                        <stop offset="100%" stopColor="#3e2723" />
                    </linearGradient>
                    <linearGradient id="nySnowGround" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="100%" stopColor="#c7d8f5" />
                    </linearGradient>
                    <linearGradient id="nyStar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fff7ae" />
                        <stop offset="100%" stopColor="#f59e0b" />
                    </linearGradient>
                    <linearGradient id="nyGiftRed" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ff8fa3" />
                        <stop offset="100%" stopColor="#c9184a" />
                    </linearGradient>
                    <linearGradient id="nyGiftGold" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffe066" />
                        <stop offset="100%" stopColor="#d97706" />
                    </linearGradient>
                    <linearGradient id="nyGiftBlue" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#93c5fd" />
                        <stop offset="100%" stopColor="#1d4ed8" />
                    </linearGradient>
                    <radialGradient id="nyOrnGold" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="25%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#b45309" />
                    </radialGradient>
                    <radialGradient id="nyOrnRed" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="25%" stopColor="#ff8fa3" />
                        <stop offset="100%" stopColor="#be123c" />
                    </radialGradient>
                    <radialGradient id="nyOrnBlue" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="25%" stopColor="#93c5fd" />
                        <stop offset="100%" stopColor="#1e40af" />
                    </radialGradient>
                    <radialGradient id="nyOrnPurple" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="25%" stopColor="#d8b4fe" />
                        <stop offset="100%" stopColor="#6b21a8" />
                    </radialGradient>
                    <radialGradient id="nyOrnGreen" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="25%" stopColor="#86efac" />
                        <stop offset="100%" stopColor="#166534" />
                    </radialGradient>
                </defs>

                <ellipse cx="140" cy="378" rx="124" ry="18" fill="url(#nySnowGround)" opacity="0.95" />

                <rect x="126" y="330" width="28" height="46" rx="7" fill="url(#nyTrunk)" />

                <path d="M140,170 L250,330 Q140,305 30,330 Z" fill="url(#nyGreenBottom)" />
                <path d="M30,330 Q140,305 250,330" stroke="#ffffff" strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.92" />
                <path className="ny-tinsel" d="M34,326 Q140,302 246,326" />

                <path d="M140,105 L220,235 Q140,215 60,235 Z" fill="url(#nyGreenMid)" />
                <path d="M60,235 Q140,215 220,235" stroke="#ffffff" strokeWidth="8" fill="none" strokeLinecap="round" opacity="0.92" />
                <path className="ny-tinsel" d="M64,231 Q140,212 216,231" />

                <path d="M140,45 L190,150 Q140,135 90,150 Z" fill="url(#nyGreenTop)" />
                <path d="M90,150 Q140,135 190,150" stroke="#ffffff" strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.92" />
                <path className="ny-tinsel" d="M94,146 Q140,132 186,146" />

                <g className="ny-hue">
                    <path className="ny-garland-wire" d="M96,126 Q140,146 184,126" />
                    <path className="ny-garland-flow" d="M96,126 Q140,146 184,126" />
                    <path className="ny-garland-wire" d="M68,196 Q140,226 212,196" />
                    <path className="ny-garland-flow" d="M68,196 Q140,226 212,196" />
                    <path className="ny-garland-wire" d="M44,286 Q140,326 236,286" />
                    <path className="ny-garland-flow" d="M44,286 Q140,326 236,286" />

                    {bulbs.map((b, i) => (
                        <circle
                            key={`b-${i}`}
                            className="ny-bulb"
                            cx={b.x}
                            cy={b.y}
                            r="4.2"
                            fill="currentColor"
                            style={{ color: b.c, animationDelay: `${(i % 7) * 0.18}s` }}
                        />
                    ))}
                </g>

                {ornaments.map((o, i) => (
                    <g key={`o-${i}`} className="ny-ornament" style={{ animationDelay: `${i * 0.35}s` }}>
                        <circle cx={o.x} cy={o.y} r={o.r} fill={o.fill} />
                        <circle cx={o.x - o.r * 0.28} cy={o.y - o.r * 0.32} r={o.r * 0.22} fill="#ffffff" opacity="0.78" />
                    </g>
                ))}

                <g>
                    <rect x="34" y="336" width="58" height="40" rx="7" fill="url(#nyGiftRed)" />
                    <rect x="29" y="328" width="68" height="14" rx="5" fill="#be123c" />
                    <rect x="59" y="328" width="8" height="48" fill="#fde68a" opacity="0.92" />
                    <rect x="34" y="351" width="58" height="7" fill="#fde68a" opacity="0.78" />
                    <ellipse cx="54" cy="326" rx="10" ry="6" fill="#ffb3c1" />
                    <ellipse cx="72" cy="326" rx="10" ry="6" fill="#ffb3c1" />
                    <circle cx="63" cy="326" r="4" fill="#ff4d6d" />
                    <rect className="ny-gift-shine" x="40" y="340" width="12" height="32" rx="6" fill="#ffffff" opacity="0.18" />
                </g>

                <g>
                    <rect x="188" y="342" width="62" height="36" rx="7" fill="url(#nyGiftGold)" />
                    <rect x="183" y="334" width="72" height="13" rx="5" fill="#b45309" />
                    <rect x="215" y="334" width="8" height="44" fill="#ff4d6d" opacity="0.9" />
                    <rect x="188" y="356" width="62" height="7" fill="#ff4d6d" opacity="0.72" />
                    <ellipse cx="210" cy="332" rx="10" ry="6" fill="#fecdd3" />
                    <ellipse cx="228" cy="332" rx="10" ry="6" fill="#fecdd3" />
                    <circle cx="219" cy="332" r="4" fill="#e11d48" />
                    <rect className="ny-gift-shine" x="196" y="346" width="12" height="28" rx="6" fill="#ffffff" opacity="0.18" />
                </g>

                <g>
                    <rect x="104" y="352" width="52" height="28" rx="6" fill="url(#nyGiftBlue)" />
                    <rect x="100" y="345" width="60" height="11" rx="4" fill="#1e40af" />
                    <rect x="126" y="345" width="7" height="35" fill="#93c5fd" opacity="0.9" />
                    <rect x="104" y="362" width="52" height="6" fill="#93c5fd" opacity="0.72" />
                    <ellipse cx="123" cy="343" rx="8" ry="5" fill="#bfdbfe" />
                    <ellipse cx="137" cy="343" rx="8" ry="5" fill="#bfdbfe" />
                    <circle cx="130" cy="343" r="3.5" fill="#2563eb" />
                    <rect className="ny-gift-shine" x="110" y="355" width="10" height="22" rx="5" fill="#ffffff" opacity="0.18" />
                </g>

                {sparkles.map((s, i) => (
                    <circle
                        key={`s-${i}`}
                        className="ny-sparkle"
                        cx={s.x}
                        cy={s.y}
                        r={s.r}
                        fill="#ffffff"
                        style={{ animationDelay: `${i * 0.24}s` }}
                    />
                ))}

                {snowflakes.map((f, i) => (
                    <text
                        key={`f-${i}`}
                        className="ny-sparkle"
                        x={f.x}
                        y={f.y}
                        fill="#ffffff"
                        fontSize={f.s}
                        textAnchor="middle"
                        style={{ animationDelay: `${i * 0.31}s` }}
                    >
                        ❄
                    </text>
                ))}

                <g className="ny-rays" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" opacity="0.55">
                    <line x1="140" y1="34" x2="140" y2="4" />
                    <line x1="140" y1="34" x2="170" y2="16" />
                    <line x1="140" y1="34" x2="176" y2="34" />
                    <line x1="140" y1="34" x2="170" y2="52" />
                    <line x1="140" y1="34" x2="140" y2="64" />
                    <line x1="140" y1="34" x2="110" y2="52" />
                    <line x1="140" y1="34" x2="104" y2="34" />
                    <line x1="140" y1="34" x2="110" y2="16" />
                </g>

                <g className="ny-star-top">
                    <polygon
                        points="140,8 146,26 165,26 150,37 156,55 140,44 124,55 130,37 115,26 134,26"
                        fill="url(#nyStar)"
                    />
                    <circle cx="140" cy="34" r="5" fill="#fffbeb" opacity="0.9" />
                </g>
            </svg>
        </div>
    );
}