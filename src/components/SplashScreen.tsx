import { useEffect, useState } from "react";
import "../styles/splash.css";

interface Props {
    onFinish: () => void;
}

const LOADING_TEXTS = [
    "Инициализация...",
    "Проверка целостности...",
    "Загрузка ресурсов...",
    "Почти готово..."
];

export function SplashScreen({ onFinish }: Props) {
    const [pupilPos, setPupilPos] = useState({ x: 0, y: 0 });
    const [isHiding, setIsHiding] = useState(false);
    const [textIndex, setTextIndex] = useState(0);

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            const cx = window.innerWidth / 2;
            const cy = window.innerHeight / 2;
            const dx = e.clientX - cx;
            const dy = e.clientY - cy;

            const maxOffset = 8;
            const distance = Math.min(Math.sqrt(dx * dx + dy * dy), 200);
            const angle = Math.atan2(dy, dx);

            const moveX = Math.cos(angle) * (distance / 200) * maxOffset;
            const moveY = Math.sin(angle) * (distance / 200) * maxOffset;

            setPupilPos({ x: moveX, y: moveY });
        };

        window.addEventListener("mousemove", handleMouseMove);

        const textTimer = setInterval(() => {
            setTextIndex((prev) => (prev + 1) % LOADING_TEXTS.length);
        }, 1500);

        const hideTimer = setTimeout(() => {
            setIsHiding(true);
        }, 2200);

        return () => {
            window.removeEventListener("mousemove", handleMouseMove);
            clearInterval(textTimer);
            clearTimeout(hideTimer);
        };
    }, []);

    return (
        <div className={`premium-splash ${isHiding ? 'hide' : ''}`} onAnimationEnd={() => { if (isHiding) onFinish(); }}>
            <div className="premium-splash-content">
                <div className={`premium-eye-wrapper ${isHiding ? 'closing' : ''}`}>
                    <svg viewBox="0 0 200 100" className="premium-eye-svg">
                        <defs>
                            <clipPath id="eye-clip">
                                <path d="M 10,50 Q 100,-30 190,50 Q 100,130 10,50 Z" />
                            </clipPath>
                        </defs>
                        <path className="eye-outline" d="M 10,50 Q 100,-30 190,50 Q 100,130 10,50 Z" />
                        <g clipPath="url(#eye-clip)">
                            <circle className="eye-pupil" cx="100" cy="50" r="22" style={{ transform: `translate(${pupilPos.x}px, ${pupilPos.y}px)` }} />
                            <circle className="eye-highlight" cx="90" cy="40" r="5" style={{ transform: `translate(${pupilPos.x}px, ${pupilPos.y}px)` }} />
                            <rect className="eye-scanline" x="0" y="0" width="200" height="2" />
                        </g>
                    </svg>
                </div>

                <div className="premium-logo-wrapper">
                    <h1 className="premium-logo">Overlook</h1>
                    <p className="premium-slogan">Смотри. Не упускай.</p>
                </div>

                <div className="premium-loading-text-container">
                    <span className="premium-loading-text" key={textIndex}>{LOADING_TEXTS[textIndex]}</span>
                </div>
            </div>
        </div>
    );
}