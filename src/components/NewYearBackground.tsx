import { NewYearTree } from "./NewYearTree";

const STARS = [
    { x: 8, y: 12, s: 2 }, { x: 18, y: 24, s: 1.5 }, { x: 27, y: 9, s: 2.2 },
    { x: 36, y: 19, s: 1.4 }, { x: 44, y: 7, s: 1.8 }, { x: 53, y: 15, s: 2 },
    { x: 62, y: 10, s: 1.3 }, { x: 71, y: 21, s: 1.9 }, { x: 79, y: 8, s: 1.6 },
    { x: 88, y: 17, s: 2.1 }, { x: 94, y: 28, s: 1.4 }, { x: 12, y: 37, s: 1.2 },
    { x: 23, y: 31, s: 1.7 }, { x: 34, y: 40, s: 1.3 }, { x: 48, y: 33, s: 1.8 },
    { x: 57, y: 42, s: 1.2 }, { x: 68, y: 35, s: 1.5 }, { x: 83, y: 39, s: 1.7 },
    { x: 6, y: 52, s: 1.4 }, { x: 91, y: 47, s: 1.6 }, { x: 55, y: 6, s: 1.1 },
];

const FLAKES = Array.from({ length: 34 }).map((_, index) => ({
    x: (index * 37) % 100,
    delay: (index * 0.73) % 9,
    dur: 10 + (index % 7) * 1.8,
    size: 2 + (index % 5),
    drift: (index % 2 === 0 ? 1 : -1) * (18 + (index % 4) * 10),
}));

const TREES = Array.from({ length: 26 }).map((_, index) => ({
    x: index * 4 + (index % 3),
    h: 42 + ((index * 17) % 40),
    o: 0.25 + ((index * 7) % 40) / 100,
}));

const LANTERNS = [
    { x: 12, y: 78, d: 0 }, { x: 28, y: 86, d: 1.2 }, { x: 44, y: 80, d: 2.1 },
    { x: 63, y: 88, d: 0.6 }, { x: 78, y: 82, d: 1.7 }, { x: 92, y: 90, d: 2.6 },
];

export function NewYearBackground() {
    return (
        <div className="ny-bg-scene" aria-hidden="true">
            <div className="ny-bg-sky" />
            <div className="ny-bg-aurora ny-bg-aurora-a" />
            <div className="ny-bg-aurora ny-bg-aurora-b" />
            <div className="ny-bg-glow" />
            <div className="ny-bg-moon">
                <span className="ny-bg-moon-crater ny-bg-moon-crater-a" />
                <span className="ny-bg-moon-crater ny-bg-moon-crater-b" />
                <span className="ny-bg-moon-crater ny-bg-moon-crater-c" />
            </div>
            <div className="ny-bg-shooting ny-bg-shooting-a" />
            <div className="ny-bg-shooting ny-bg-shooting-b" />

            {STARS.map((star, index) => (
                <span
                    key={`star-${index}`}
                    className="ny-bg-star"
                    style={{
                        left: `${star.x}%`,
                        top: `${star.y}%`,
                        width: `${star.s}px`,
                        height: `${star.s}px`,
                        animationDelay: `${index * 0.35}s`,
                    }}
                />
            ))}

            <svg className="ny-bg-forest" viewBox="0 0 1200 220" preserveAspectRatio="none">
                {TREES.map((tree, index) => (
                    <polygon
                        key={`tree-${index}`}
                        points={`${tree.x * 12},220 ${tree.x * 12 + 22},${220 - tree.h} ${tree.x * 12 + 44},220`}
                        fill="#07192c"
                        opacity={tree.o}
                    />
                ))}
            </svg>

            {FLAKES.map((flake, index) => (
                <span
                    key={`flake-${index}`}
                    className="ny-bg-flake"
                    style={{
                        left: `${flake.x}%`,
                        width: `${flake.size}px`,
                        height: `${flake.size}px`,
                        animationDelay: `${flake.delay}s`,
                        animationDuration: `${flake.dur}s`,
                        ["--ny-drift" as any]: `${flake.drift}px`,
                    }}
                />
            ))}

            <div className="ny-bg-hill ny-bg-hill-back" />
            <div className="ny-bg-hill ny-bg-hill-mid" />
            <div className="ny-bg-hill ny-bg-hill-front" />

            {LANTERNS.map((lantern, index) => (
                <span
                    key={`lantern-${index}`}
                    className="ny-bg-lantern"
                    style={{ left: `${lantern.x}%`, top: `${lantern.y}%`, animationDelay: `${lantern.d}s` }}
                />
            ))}

            <NewYearTree />
        </div>
    );
}
