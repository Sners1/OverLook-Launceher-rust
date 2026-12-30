export function HalloweenLayer() {
    const bats = [
        { left: '6%', top: '14%', size: 34, delay: '0s', duration: '12s' },
        { left: '18%', top: '30%', size: 22, delay: '2.5s', duration: '15s' },
        { left: '72%', top: '12%', size: 30, delay: '1.2s', duration: '13s' },
        { left: '86%', top: '34%', size: 20, delay: '3.6s', duration: '16s' },
        { left: '48%', top: '8%', size: 18, delay: '4.2s', duration: '14s' },
    ];

    const pumpkins = [
        { left: '4%', size: 56, delay: '0s' },
        { left: '88%', size: 44, delay: '1.8s' },
        { left: '76%', size: 32, delay: '3s' },
    ];

    return (
        <div className="halloween-layer" aria-hidden="true">
            <div className="halloween-moon" />
            {bats.map((bat, index) => (
                <svg
                    key={`bat-${index}`}
                    className="halloween-bat"
                    viewBox="0 0 64 32"
                    style={{
                        left: bat.left,
                        top: bat.top,
                        width: bat.size,
                        animationDelay: bat.delay,
                        animationDuration: bat.duration,
                    }}
                >
                    <path d="M32 8c2-4 6-6 10-6-1 3 0 6 2 8 3-4 7-5 11-4-4 3-6 7-6 11-4-3-9-2-12 1-2 2-3 5-3 9h-4c0-4-1-7-3-9-3-3-8-4-12-1 0-4-2-8-6-11 4-1 8 0 11 4 2-2 3-5 2-8 4 0 8 2 10 6z" />
                </svg>
            ))}
            {pumpkins.map((pumpkin, index) => (
                <svg
                    key={`pumpkin-${index}`}
                    className="halloween-pumpkin"
                    viewBox="0 0 64 56"
                    style={{
                        left: pumpkin.left,
                        width: pumpkin.size,
                        animationDelay: pumpkin.delay,
                    }}
                >
                    <path className="halloween-pumpkin-stem" d="M30 12c0-6 2-9 6-11-1 4 0 8 2 11z" />
                    <ellipse cx="32" cy="34" rx="25" ry="20" />
                    <path className="halloween-pumpkin-face" d="M20 29l7 5-7 2zm24 0l-7 5 7 2zm-18 12c4 4 8 4 12 0-1 5-3 7-6 7s-5-2-6-7z" />
                </svg>
            ))}
        </div>
    );
}
