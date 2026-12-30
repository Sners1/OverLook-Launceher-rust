import type { EffectsState } from "../types";

interface Props {
    effects: EffectsState;
    area: string;
}

export function EffectLayer({ effects, area }: Props) {
    if (!effects.enabled) return null;
    const showParticles = effects.particles.includes(area);
    const showPixels = effects.pixels.includes(area);
    const showGlow = effects.glow.includes(area);
    if (!showParticles && !showPixels && !showGlow) return null;

    const particles = Array.from({ length: 18 }).map((_, i) => {
        const left = (i * 37) % 100;
        const delay = (i * 0.4) % 6;
        const dur = 5 + (i % 5);
        const size = 4 + (i % 6);
        return { left, delay, dur, size, i };
    });

    return (
        <div className="fx-layer" aria-hidden="true">
            {showGlow && <div className="fx-glow" />}
            {showParticles && particles.map((p) => (
                <span
                    key={`p${p.i}`}
                    className="fx-particle"
                    style={{
                        left: `${p.left}%`,
                        width: `${p.size}px`,
                        height: `${p.size}px`,
                        animationDelay: `${p.delay}s`,
                        animationDuration: `${p.dur}s`,
                    }}
                />
            ))}
            {showPixels && particles.map((p) => (
                <span
                    key={`px${p.i}`}
                    className="fx-pixel"
                    style={{
                        left: `${p.left}%`,
                        top: `${(p.i * 13) % 100}%`,
                        animationDelay: `${p.delay * 0.7}s`,
                        animationDuration: `${p.dur * 0.8}s`,
                    }}
                />
            ))}
        </div>
    );
}