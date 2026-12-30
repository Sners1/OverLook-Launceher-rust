const BULB_COLORS = ["#ff4757", "#ffd166", "#4ade80", "#60a5fa", "#f472b6", "#fb923c", "#a78bfa"];

const BULBS = [
    { x: 42, y: 31 },
    { x: 92, y: 43 },
    { x: 142, y: 52 },
    { x: 192, y: 57 },
    { x: 242, y: 57 },
    { x: 292, y: 51 },
    { x: 342, y: 42 },
    { x: 392, y: 33 },
    { x: 442, y: 29 },
    { x: 492, y: 33 },
    { x: 542, y: 42 },
    { x: 592, y: 51 },
    { x: 642, y: 57 },
    { x: 692, y: 57 },
    { x: 742, y: 51 },
    { x: 792, y: 42 },
    { x: 842, y: 33 },
    { x: 892, y: 29 },
    { x: 942, y: 33 },
    { x: 992, y: 42 },
    { x: 1042, y: 51 },
    { x: 1092, y: 57 },
    { x: 1142, y: 57 },
    { x: 1192, y: 51 },
];

export function NewYearGarland() {
    return (
        <div className="ny-garland-layer" aria-hidden="true">
            <svg className="ny-garland ny-garland-back" viewBox="0 0 1200 70" preserveAspectRatio="none">
                <path className="ny-garland-wire" d="M-10 12 C90 64 220 64 320 26 S540 48 640 26 S860 58 960 26 S1160 44 1210 20" />
                {BULBS.filter((_, index) => index % 2 === 0).map((bulb, index) => (
                    <circle
                        key={`back-${index}`}
                        className="ny-garland-bulb"
                        cx={bulb.x}
                        cy={bulb.y}
                        r="3.4"
                        fill="currentColor"
                        style={{ color: BULB_COLORS[index % BULB_COLORS.length], animationDelay: `${index * 0.28}s` }}
                    />
                ))}
            </svg>

            <svg className="ny-garland ny-garland-front" viewBox="0 0 1200 70" preserveAspectRatio="none">
                <path className="ny-garland-wire" d="M-10 18 C90 70 220 70 320 32 S540 54 640 32 S860 64 960 32 S1160 50 1210 26" />
                {BULBS.map((bulb, index) => (
                    <g key={`front-${index}`}>
                        <circle cx={bulb.x} cy={bulb.y - 4} r="2.2" fill="#7c5a2e" />
                        <circle
                            className="ny-garland-bulb"
                            cx={bulb.x}
                            cy={bulb.y}
                            r="5"
                            fill="currentColor"
                            style={{ color: BULB_COLORS[index % BULB_COLORS.length], animationDelay: `${index * 0.17}s` }}
                        />
                    </g>
                ))}
            </svg>
        </div>
    );
}
