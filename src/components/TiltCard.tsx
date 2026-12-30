import { useRef, useState } from "react";

interface Props {
    children: React.ReactNode;
    enabled: boolean;
    maxTilt?: number;
    className?: string;
}

export function TiltCard({ children, enabled, maxTilt = 5, className = "" }: Props) {
    const ref = useRef<HTMLDivElement>(null);
    const [style, setStyle] = useState<React.CSSProperties>({});

    if (!enabled) return <div className={className} style={{ height: '100%' }}>{children}</div>;

    const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const rotY = (px - 0.5) * 2 * maxTilt;
        const rotX = -(py - 0.5) * 2 * maxTilt;
        setStyle({
            transform: `perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            transition: 'transform 0.08s ease-out',
        });
    };

    const handleLeave = () => {
        setStyle({
            transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg)',
            transition: 'transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
        });
    };

    return (
        <div
            ref={ref}
            className={className}
            onMouseMove={handleMove}
            onMouseLeave={handleLeave}
            style={{ ...style, willChange: 'transform', height: '100%' }}
        >
            {children}
        </div>
    );
}