import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type AchievementToast = {
    id: string;
    title: string;
    description: string;
    art: string;
};

interface Props {
    queue: AchievementToast[];
    onDone: (id: string) => void;
}

export function AchievementToaster({ queue, onDone }: Props) {
    const [current, setCurrent] = useState<AchievementToast | null>(null);
    const [leaving, setLeaving] = useState(false);
    const [sparks, setSparks] = useState<{ id: number; x: number; y: number; dx: number; dy: number; delay: number }[]>([]);
    const queueRef = useRef(queue);
    queueRef.current = queue;

    useEffect(() => {
        if (current || queueRef.current.length === 0) return;
        const next = queueRef.current[0];
        setCurrent(next);
        setLeaving(false);
        setSparks(Array.from({ length: 16 }).map((_, index) => ({
            id: index,
            x: 50 + (Math.random() - 0.5) * 20,
            y: 55 + (Math.random() - 0.5) * 20,
            dx: (Math.random() - 0.5) * 220,
            dy: -30 - Math.random() * 140,
            delay: Math.random() * 0.35,
        })));
        try { getCurrentWindow().requestUserAttention(2).catch(() => {}); } catch {}
    }, [queue, current]);

    useEffect(() => {
        if (!current) return;
        const hide = setTimeout(() => setLeaving(true), 4200);
        const done = setTimeout(() => {
            onDone(current.id);
            setCurrent(null);
            setLeaving(false);
        }, 4900);
        return () => { clearTimeout(hide); clearTimeout(done); };
    }, [current]);

    if (!current) return null;

    return createPortal(
        <div className={`achievement-toast ${leaving ? "leaving" : ""}`}>
            <div className="achievement-toast-glow" />
            <div className="achievement-toast-ray" />
            <div className="achievement-toast-sparks">
                {sparks.map((spark) => (
                    <span key={spark.id} style={{ left: `${spark.x}%`, top: `${spark.y}%`, "--dx": `${spark.dx}px`, "--dy": `${spark.dy}px`, animationDelay: `${spark.delay}s` } as React.CSSProperties} />
                ))}
            </div>
            <img className="achievement-toast-art" src={current.art} alt="" />
            <div className="achievement-toast-body">
                <div className="achievement-toast-label">Достижение получено</div>
                <div className="achievement-toast-title">{current.title}</div>
                <div className="achievement-toast-desc">{current.description}</div>
            </div>
        </div>,
        document.body
    );
}
