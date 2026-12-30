import { useEffect, useState } from "react";

export function ChristmasLayer() {
    const [snowflakes, setSnowflakes] = useState<any[]>([]);

    useEffect(() => {
        const flakes = Array.from({ length: 50 }).map((_, i) => ({
            id: i,
            left: Math.random() * 100,
            delay: Math.random() * 5,
            duration: Math.random() * 5 + 5,
            size: Math.random() * 4 + 2,
        }));
        setSnowflakes(flakes);
    }, []);

    return (
        <div className="christmas-layer" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
            {snowflakes.map(f => (
                <div
                    key={f.id}
                    className="snowflake"
                    style={{
                        position: 'absolute',
                        left: `${f.left}%`,
                        top: '-10px',
                        width: f.size,
                        height: f.size,
                        background: '#fff',
                        borderRadius: '50%',
                        opacity: 0.8,
                        animation: `snowfall ${f.duration}s linear infinite`,
                        animationDelay: `${f.delay}s`,
                    }}
                />
            ))}
            <div className="garland" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '30px', background: 'linear-gradient(to bottom, #ff0000, #00ff00, #0000ff)', opacity: 0.6, filter: 'blur(2px)' }} />
        </div>
    );
}