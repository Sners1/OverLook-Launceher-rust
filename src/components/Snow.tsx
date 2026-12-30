import { useEffect, useState, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

interface Props {
    snowdrifts?: boolean;
    snowdriftsStatic?: boolean;
    speed?: number;
}

interface Drift {
    id: number;
    left: number;
    width: number;
    base: number;
    max: number;
    h: number;
}

interface Puff {
    id: number;
    left: number;
    size: number;
    dx: number;
    dur: number;
}

export function Snow({ snowdrifts = false, snowdriftsStatic = false, speed = 100 }: Props) {
    const [flakes, setFlakes] = useState<{ id: number; left: number; animationDuration: number; animationDelay: number; size: number; opacity: number }[]>([]);
    const [drifts, setDrifts] = useState<Drift[]>([]);
    const [stripH, setStripH] = useState(0);
    const [shaking, setShaking] = useState(false);
    const [puffs, setPuffs] = useState<Puff[]>([]);

    const phaseRef = useRef<'idle' | 'shake'>('idle');
    const shakeTimer = useRef<any>(null);
    const unlistenRef = useRef<(() => void) | null>(null);
    const moveRef = useRef({ x: 0, y: 0, init: false });
    const dirRef = useRef(0);
    const revRef = useRef({ count: 0, t: 0 });
    const speedRef = useRef(100);

    useEffect(() => {
        const newFlakes = Array.from({ length: 70 }).map((_, i) => ({
            id: i,
            left: Math.random() * 100,
            animationDuration: Math.random() * 6 + 5,
            animationDelay: Math.random() * 12,
            size: Math.random() * 9 + 3,
            opacity: Math.random() * 0.7 + 0.3
        }));
        setFlakes(newFlakes);
    }, []);

    useEffect(() => {
        speedRef.current = Math.max(50, Math.min(200, Number(speed) || 100));
    }, [speed]);

    useEffect(() => {
        if (shakeTimer.current) clearTimeout(shakeTimer.current);
        if (unlistenRef.current) {
            unlistenRef.current();
            unlistenRef.current = null;
        }

        dirRef.current = 0;
        revRef.current = { count: 0, t: 0 };
        phaseRef.current = 'idle';
        setShaking(false);
        setPuffs([]);

        if (!snowdrifts) {
            setDrifts([]);
            setStripH(0);
            return;
        }

        const initDrifts: Drift[] = Array.from({ length: 9 }).map((_, i) => {
            const base = snowdriftsStatic ? 16 + Math.random() * 8 : 8 + Math.random() * 5;
            return {
                id: i,
                left: i * 11.5 - 4 + Math.random() * 3,
                width: 16 + Math.random() * 8,
                base,
                max: 30 + Math.random() * 20,
                h: base
            };
        });
        setDrifts(initDrifts);
        setStripH(snowdriftsStatic ? 10 : 4);

        if (snowdriftsStatic) {
            return () => {
                if (shakeTimer.current) clearTimeout(shakeTimer.current);
            };
        }

        const growInterval = setInterval(() => {
            if (phaseRef.current !== 'idle') return;
            const mult = speedRef.current / 100;
            setDrifts(prev => prev.map(d => ({
                ...d,
                h: Math.min(d.max, d.h + (0.12 + Math.random() * 0.22) * mult)
            })));
            setStripH(prev => Math.min(18, prev + 0.05 * mult));
        }, 1000);

        let cancelled = false;

        const triggerShake = () => {
            if (phaseRef.current === 'shake') return;
            phaseRef.current = 'shake';
            setShaking(true);
            setPuffs(Array.from({ length: 12 }).map((_, i) => ({
                id: i,
                left: Math.random() * 100,
                size: 4 + Math.random() * 5,
                dx: (Math.random() - 0.5) * 60,
                dur: 0.6 + Math.random() * 0.3
            })));
            shakeTimer.current = setTimeout(() => {
                setDrifts(prev => prev.map(d => ({ ...d, h: d.base })));
                setStripH(4);
                setShaking(false);
                setPuffs([]);
                phaseRef.current = 'idle';
                revRef.current = { count: 0, t: 0 };
            }, 750);
        };

        const setup = async () => {
            try {
                const win = getCurrentWindow();
                const pos = await win.outerPosition();
                moveRef.current = { x: pos.x, y: pos.y, init: true };

                const unbind = await win.onMoved(({ payload }) => {
                    if (cancelled) return;
                    const prev = moveRef.current;
                    if (!prev.init) {
                        moveRef.current = { x: payload.x, y: payload.y, init: true };
                        return;
                    }

                    const dx = payload.x - prev.x;
                    const dy = payload.y - prev.y;
                    moveRef.current = { x: payload.x, y: payload.y, init: true };

                    const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
                    if (Math.abs(delta) < 3) return;

                    const dir = delta > 0 ? 1 : -1;
                    const now = performance.now();

                    if (dirRef.current !== 0 && dir !== dirRef.current) {
                        if (now - revRef.current.t > 420) revRef.current.count = 0;
                        revRef.current.count += 1;
                        revRef.current.t = now;
                        if (revRef.current.count >= 3) triggerShake();
                    } else if (revRef.current.count === 0) {
                        revRef.current.t = now;
                    }

                    dirRef.current = dir;
                });

                if (cancelled) {
                    unbind();
                    return;
                }
                unlistenRef.current = unbind;
            } catch {}
        };

        setup();

        return () => {
            cancelled = true;
            clearInterval(growInterval);
            if (shakeTimer.current) clearTimeout(shakeTimer.current);
            if (unlistenRef.current) {
                unlistenRef.current();
                unlistenRef.current = null;
            }
        };
    }, [snowdrifts, snowdriftsStatic]);

    return (
        <>
            <style>{`
                .snowflake-custom {
                    position: fixed;
                    top: -10vh;
                    border-radius: 50%;
                    background: radial-gradient(circle at 35% 30%, #ffffff 0%, #eaf4ff 55%, rgba(214, 232, 255, 0.35) 100%);
                    box-shadow: 0 0 6px rgba(255, 255, 255, 0.75), 0 0 14px rgba(186, 230, 253, 0.35);
                    pointer-events: none;
                    z-index: 80;
                    animation-name: snowFallCustom;
                    animation-timing-function: linear;
                    animation-iteration-count: infinite;
                    animation-fill-mode: backwards;
                    will-change: transform;
                }
                @keyframes snowFallCustom {
                    0% { transform: translate3d(0, -10vh, 0) scale(0.85); opacity: 0; }
                    8% { opacity: var(--flake-opacity, 0.8); }
                    35% { transform: translate3d(18px, 32vh, 0) scale(1); }
                    65% { transform: translate3d(-14px, 66vh, 0) scale(0.95); }
                    100% { transform: translate3d(10px, 108vh, 0) scale(0.8); opacity: 0; }
                }
                .snow-strip {
                    position: fixed;
                    bottom: 0;
                    left: -2vw;
                    width: 104vw;
                    pointer-events: none;
                    z-index: 79;
                    background: linear-gradient(180deg, rgba(255,255,255,0) 0%, #f4f8ff 45%, #dbe7f7 100%);
                    border-radius: 50% 50% 0 0 / 100% 100% 0 0;
                    transition: height 0.9s linear;
                }
                .snowdrift {
                    position: fixed;
                    bottom: 0;
                    pointer-events: none;
                    z-index: 79;
                    background: linear-gradient(180deg, #ffffff 0%, #eef4fc 55%, #cfdef2 100%);
                    border-radius: 50% 50% 0 0 / 100% 100% 0 0;
                    box-shadow: 0 -4px 14px rgba(190,210,255,0.35);
                    transform-origin: bottom center;
                    transition: height 0.9s linear;
                }
                .snowdrift.shaking,
                .snow-strip.shaking {
                    animation: driftCrumble 0.72s cubic-bezier(0.34, 1.2, 0.64, 1) forwards;
                }
                @keyframes driftCrumble {
                    0% { transform: scaleY(1) scaleX(1); opacity: 1; }
                    18% { transform: scaleY(1.1) scaleX(0.96); }
                    45% { transform: scaleY(0.5) scaleX(1.04) translateY(5px); opacity: 0.9; }
                    100% { transform: scaleY(0.04) scaleX(1.08) translateY(12px); opacity: 0; }
                }
                .snow-puff {
                    position: fixed;
                    bottom: 12px;
                    border-radius: 50%;
                    background: #ffffff;
                    pointer-events: none;
                    z-index: 81;
                    animation-name: nyPuff;
                    animation-timing-function: ease-out;
                    animation-fill-mode: forwards;
                }
                @keyframes nyPuff {
                    0% { transform: translate(0, 0); opacity: 0.95; }
                    100% { transform: translate(var(--dx), -64px); opacity: 0; }
                }
            `}</style>
            {flakes.map(f => (
                <div
                    key={f.id}
                    className="snowflake-custom"
                    style={{
                        left: `${f.left}vw`,
                        animationDuration: `${f.animationDuration}s`,
                        animationDelay: `${f.animationDelay}s`,
                        fontSize: `${f.size}px`,
                        opacity: f.opacity
                    }}
                >
                    ❅
                </div>
            ))}
            {snowdrifts && stripH > 0 && (
                <div className={`snow-strip ${shaking ? 'shaking' : ''}`} style={{ height: `${stripH}px` }} />
            )}
            {drifts.map(d => (
                <div
                    key={d.id}
                    className={`snowdrift ${shaking ? 'shaking' : ''}`}
                    style={{
                        left: `${d.left}vw`,
                        width: `${d.width}vw`,
                        height: `${d.h}px`
                    }}
                />
            ))}
            {puffs.map(p => (
                <span
                    key={p.id}
                    className="snow-puff"
                    style={{
                        left: `${p.left}vw`,
                        width: `${p.size}px`,
                        height: `${p.size}px`,
                        ['--dx' as any]: `${p.dx}px`,
                        animationDuration: `${p.dur}s`
                    }}
                />
            ))}
        </>
    );
}