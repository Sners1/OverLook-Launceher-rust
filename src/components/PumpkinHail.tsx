import { useMemo } from "react";

export function PumpkinHail() {
    const pumpkins = useMemo(() => Array.from({ length: 18 }, (_, index) => ({
        id: index,
        left: Math.random() * 100,
        size: Math.random() * 26 + 20,
        duration: Math.random() * 7 + 7,
        delay: Math.random() * 10,
        drift: Math.random() * 160 - 80,
        spin: Math.random() * 540 - 270,
        opacity: Math.random() * 0.5 + 0.45,
    })), []);

    return (
        <div className="pumpkin-hail" aria-hidden="true">
            {pumpkins.map((pumpkin) => (
                <svg
                    key={pumpkin.id}
                    className="pumpkin-hail-item"
                    viewBox="0 0 64 64"
                    style={{
                        left: `${pumpkin.left}%`,
                        width: pumpkin.size,
                        animationDuration: `${pumpkin.duration}s`,
                        animationDelay: `-${pumpkin.delay}s`,
                        "--pumpkin-drift": `${pumpkin.drift}px`,
                        "--pumpkin-spin": `${pumpkin.spin}deg`,
                        "--pumpkin-opacity": pumpkin.opacity,
                    } as React.CSSProperties}
                >
                    <path className="pumpkin-hail-stem" d="M31 13c0-6 2-9 6-11-1 5 0 8 2 11z" />
                    <ellipse className="pumpkin-hail-body" cx="32" cy="38" rx="25" ry="22" />
                    <path className="pumpkin-hail-face" d="M19 33l8 5-8 2zm26 0l-8 5 8 2zM23 45c4 5 14 5 18 0-1 7-5 10-9 10s-8-3-9-10z" />
                </svg>
            ))}
        </div>
    );
}
