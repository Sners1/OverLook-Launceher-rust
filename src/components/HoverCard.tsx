import { useState } from "react";
import { motion } from "framer-motion";

interface Props {
    children: React.ReactNode;
    isModern: boolean;
    enabled: boolean;
    jelly?: boolean;
}

export function HoverCard({ children, isModern, enabled, jelly = false }: Props) {
    const [hoverSide, setHoverSide] = useState<'top' | 'bottom' | 'left' | 'right' | null>(null);
    const [isHovered, setIsHovered] = useState(false);

    const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isModern || !enabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const distX = Math.abs(x - centerX) / centerX;
        const distY = Math.abs(y - centerY) / centerY;
        if (distX > distY) setHoverSide(x < centerX ? 'left' : 'right');
        else setHoverSide(y < centerY ? 'top' : 'bottom');
        setIsHovered(true);
    };

    const handleMouseLeave = () => { setIsHovered(false); setHoverSide(null); };

    const variants = jelly ? {
        top: { scaleY: 0.85, scaleX: 1.1 },
        bottom: { scaleY: 1.15, scaleX: 0.9 },
        left: { scaleX: 1.15, scaleY: 0.9 },
        right: { scaleX: 1.15, scaleY: 0.9 },
    } : {
        top: { scaleY: 0.92, scaleX: 1.04 },
        bottom: { y: -12, scale: 1.03 },
        left: { x: 12, scale: 1.03 },
        right: { x: -12, scale: 1.03 },
    };

    const animate = isHovered && hoverSide ? (variants as any)[hoverSide] : { scale: 1, x: 0, y: 0, scaleY: 1, scaleX: 1 };

    if (!isModern || !enabled) return <>{children}</>;

    return (
        <motion.div
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            animate={animate}
            transition={{ type: "spring", stiffness: 400, damping: 15 }}
            style={{ willChange: 'transform', zIndex: isHovered ? 10 : 1, height: '100%' }}
        >
            {children}
        </motion.div>
    );
}