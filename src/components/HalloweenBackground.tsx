const BATS = [
    { left: '8%', top: '16%', size: 38, delay: '0s', duration: '13s' },
    { left: '20%', top: '29%', size: 24, delay: '2.4s', duration: '16s' },
    { left: '67%', top: '11%', size: 32, delay: '1.1s', duration: '14s' },
    { left: '84%', top: '32%', size: 21, delay: '3.2s', duration: '17s' },
    { left: '45%', top: '7%', size: 19, delay: '4.4s', duration: '15s' },
];

const PUMPKINS = [
    { left: '3%', size: 76, delay: '0s' },
    { left: '89%', size: 54, delay: '1.4s' },
    { left: '78%', size: 38, delay: '2.7s' },
];

export function HalloweenBackground() {
    return (
        <div className="halloween-bg-scene" aria-hidden="true">
            <div className="halloween-bg-sky" />
            <div className="halloween-bg-moon">
                <span className="halloween-bg-crater crater-one" />
                <span className="halloween-bg-crater crater-two" />
                <span className="halloween-bg-crater crater-three" />
            </div>
            <div className="halloween-bg-stars">
                <span /><span /><span /><span /><span /><span /><span /><span />
            </div>

            {BATS.map((bat, index) => (
                <svg
                    key={`bg-bat-${index}`}
                    className="halloween-bg-bat"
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

            <svg className="halloween-bg-house" viewBox="0 0 520 360" preserveAspectRatio="xMidYMax meet">
                <path className="halloween-bg-house-body" d="M92 342V176l62-52 58 48v170z" />
                <path className="halloween-bg-house-roof" d="M70 190l84-74 84 74z" />
                <path className="halloween-bg-house-tower" d="M326 342V154l54-42 52 42v188z" />
                <path className="halloween-bg-house-roof" d="M310 160l70-58 70 58z" />
                <rect className="halloween-bg-window glow-a" x="126" y="222" width="54" height="44" rx="5" />
                <rect className="halloween-bg-window glow-b" x="360" y="202" width="40" height="50" rx="4" />
                <path className="halloween-bg-door" d="M186 342v-74c0-22 34-22 34 0v74z" />
                <path className="halloween-bg-branch" d="M472 342v-94m0 24-34-24m34 10 27-21" />
                <path className="halloween-bg-branch" d="M40 342v-84m0 21 30-24m-30 8-24-20" />
            </svg>

            <div className="halloween-bg-graves">
                <span className="grave grave-one" />
                <span className="grave grave-two" />
                <span className="grave grave-three" />
            </div>

            {PUMPKINS.map((pumpkin, index) => (
                <svg
                    key={`bg-pumpkin-${index}`}
                    className="halloween-bg-pumpkin"
                    viewBox="0 0 64 56"
                    style={{ left: pumpkin.left, width: pumpkin.size, animationDelay: pumpkin.delay }}
                >
                    <path className="halloween-bg-pumpkin-stem" d="M30 12c0-6 2-9 6-11-1 4 0 8 2 11z" />
                    <ellipse cx="32" cy="34" rx="25" ry="20" />
                    <path className="halloween-bg-pumpkin-face" d="M20 29l7 5-7 2zm24 0l-7 5 7 2zm-18 12c4 4 8 4 12 0-1 5-3 7-6 7s-5-2-6-7z" />
                </svg>
            ))}

            <div className="halloween-bg-fog fog-one" />
            <div className="halloween-bg-fog fog-two" />
        </div>
    );
}
