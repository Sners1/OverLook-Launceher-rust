import { useEffect, useRef, useState } from "react";
import type { ModpackProgress } from "../types";
import { formatSpeed } from "../utils";

interface Props {
    progress: ModpackProgress | null;
    progressStyle: string;
    showSpeed: boolean;
    onCancel: () => void;
    renderBackground: () => React.ReactNode;
}

export function renderProgressBar(percent: number, style: string, width: number = 30) {
    const p = Math.min(100, Math.max(0, percent));
    if (style === "pulse") {
        return (
            <div className="progress-bar-pulse">
                <div className="progress-bar-pulse-fill" style={{ width: `${p}%` }}>
                    <div className="progress-bar-pulse-wave"></div>
                </div>
            </div>
        );
    }
    if (style === "liquid") {
        return (
            <div className="progress-bar-liquid">
                <div className="progress-bar-liquid-fill" style={{ width: `${p}%` }}>
                    <div className="progress-bar-liquid-wave" />
                    <div className="progress-bar-liquid-gloss" />
                </div>
            </div>
        );
    }
    if (style === "bar") {
        return (
            <div className="progress-bar-solid">
                <div className="progress-bar-solid-fill" style={{ width: `${p}%` }} />
            </div>
        );
    }
    if (style === "neon") {
        return (
            <div className="progress-bar-neon">
                <div className="progress-bar-neon-fill" style={{ width: `${p}%` }}>
                    <span className="progress-bar-neon-head" />
                </div>
                <span className="progress-bar-neon-label">{Math.round(p)}%</span>
            </div>
        );
    }
    if (style === "segments") {
        const total = 28;
        const active = Math.round((p / 100) * total);
        return (
            <div className="progress-bar-segments">
                {Array.from({ length: total }).map((_, index) => (
                    <span
                        key={index}
                        className={`progress-seg ${index < active ? "on" : ""}`}
                        style={{ animationDelay: `${index * 0.035}s` }}
                    />
                ))}
            </div>
        );
    }
    if (style === "sweep") {
        return (
            <div className="progress-bar-sweep">
                <div className="progress-bar-sweep-fill" style={{ width: `${p}%` }}>
                    <span className="progress-bar-sweep-shine" />
                </div>
            </div>
        );
    }
    if (style === "orbit") {
        const circumference = 2 * Math.PI * 42;
        return (
            <div className="progress-bar-orbit">
                <svg viewBox="0 0 100 100" className="progress-orbit-svg">
                    <circle cx="50" cy="50" r="42" className="progress-orbit-track" />
                    <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="progress-orbit-fill"
                        style={{ strokeDasharray: circumference, strokeDashoffset: circumference - (circumference * p) / 100 }}
                    />
                </svg>
                <span className="progress-orbit-label">{Math.round(p)}%</span>
            </div>
        );
    }
    const filled = Math.floor((p / 100) * width);
    return <span className="ascii-bar">[{ '#'.repeat(filled) }{ ' '.repeat(width - filled) }]</span>;
}

export function ModpackProgressWindow({ progress, progressStyle, showSpeed, onCancel, renderBackground }: Props) {
    const [showCancelConfirm, setShowCancelConfirm] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const startedAtRef = useRef(Date.now());
    const lastPercentRef = useRef(0);
    const etaRef = useRef("");
    const [eta, setEta] = useState("");

    useEffect(() => {
        if (!progress) return;
        if (progress.percent < lastPercentRef.current - 5 || progress.percent <= 1) {
            startedAtRef.current = Date.now();
        }
        lastPercentRef.current = progress.percent;
        if (progress.percent <= 1 || progress.percent >= 99.5) {
            etaRef.current = "";
            setEta("");
            return;
        }
        const elapsed = (Date.now() - startedAtRef.current) / 1000;
        if (elapsed < 2) return;
        const total = elapsed / (progress.percent / 100);
        const left = Math.max(0, Math.round(total - elapsed));
        const text = Number.isFinite(left) ? (left < 60 ? `~${left} сек` : `~${Math.floor(left / 60)} мин ${left % 60} сек`) : "";
        if (text !== etaRef.current) {
            etaRef.current = text;
            setEta(text);
        }
    }, [progress?.percent, progress?.message]);
    const [isCancelling, setIsCancelling] = useState(false);

    if (!progress) return <div className="container">Ожидание...</div>;

    return (
        <div className="container" style={{ padding: 20, height: '100vh', width: '100vw', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            {renderBackground()}
            <div className="modal-content" style={{ width: '100%', maxWidth: 'none', maxHeight: 'none', position: 'relative', zIndex: 1 }}>
                <div className="progress-body">
                    <div className="progress-percent">{progress.percent.toFixed(1)}% <span style={{ opacity: 0.65, fontSize: '0.55em' }}>{eta}</span></div>
                    <div className="progress-bar-container">{renderProgressBar(progress.percent, progressStyle)}</div>
                    {progress.total > 0 && (
                        <div className="progress-category">
                            <div className="progress-category-label">
                                <span>Моды: {progress.current} / {progress.total}</span>
                                {showSpeed && progress.speed_bps > 0 && (
                                    <span className="progress-speed">{formatSpeed(progress.speed_bps)}</span>
                                )}
                            </div>
                            <div className="progress-bar-container small">{renderProgressBar(progress.category_percent, progressStyle, 20)}</div>
                        </div>
                    )}
                    <div className="progress-message">{progress.message}</div>
                    <button className="details-toggle" onClick={() => setDetailsOpen(!detailsOpen)}>
                        {detailsOpen ? '▲' : '▼'} Подробности
                    </button>
                    {detailsOpen && (
                        <div className="progress-details">
                            <div>Фаза: {progress.phase}</div>
                            {progress.current_file && <div>Файл: {progress.current_file}</div>}
                        </div>
                    )}
                    <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'center' }}>
                        <button className="cancel-btn" style={{ padding: '8px 30px', fontSize: '1rem', borderRadius: '6px', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 'bold' }} onClick={() => setShowCancelConfirm(true)}>
                            Отмена
                        </button>
                    </div>
                </div>
            </div>
            {showCancelConfirm && (
                <div className="modal-overlay" style={{ zIndex: 4000 }}>
                    <div className="modal-content confirm-modal">
                        <h3>Прервать установку?</h3>
                        <p>Это удалит уже скачанные данные. Вы уверены?</p>
                        <div className="modal-actions">
                            <button className="save-btn" style={{ background: '#d32f2f' }} onClick={async () => { setIsCancelling(true); await onCancel(); }} disabled={isCancelling}>Да</button>
                            <button className="default-btn" onClick={() => setShowCancelConfirm(false)}>Нет</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}