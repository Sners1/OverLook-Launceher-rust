import { useEffect, useRef } from "react";

export function CursorGlow({ enabled }: { enabled: boolean }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!enabled) return;
        let rafId = 0;
        let tx = window.innerWidth / 2;
        let ty = window.innerHeight / 2;
        let cx = tx;
        let cy = ty;

        const onMove = (e: MouseEvent) => { tx = e.clientX; ty = e.clientY; };

        const loop = () => {
            cx += (tx - cx) * 0.12;
            cy += (ty - cy) * 0.12;
            if (ref.current) {
                ref.current.style.transform = `translate3d(${cx - 300}px, ${cy - 300}px, 0)`;
            }
            rafId = requestAnimationFrame(loop);
        };

        window.addEventListener("mousemove", onMove);
        rafId = requestAnimationFrame(loop);

        return () => {
            window.removeEventListener("mousemove", onMove);
            cancelAnimationFrame(rafId);
        };
    }, [enabled]);

    if (!enabled) return null;
    return <div ref={ref} className="cursor-glow" aria-hidden="true" />;
}