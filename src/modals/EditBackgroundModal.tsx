import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { BackgroundPreview } from "../components/BackgroundPreview";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    path: string | null;
    initialScale: number;
    initialPosX: number;
    initialPosY: number;
    onApply: (scale: number, posX: number, posY: number) => void;
    onClose: () => void;
    uiMode: string;
}

export function EditBackgroundModal({ path, initialScale, initialPosX, initialPosY, onApply, onClose, uiMode }: Props) {
    const [scale, setScale] = useState(initialScale);
    const [posX, setPosX] = useState(initialPosX);
    const [posY, setPosY] = useState(initialPosY);

    useEffect(() => {
        setScale(initialScale);
        setPosX(initialPosX);
        setPosY(initialPosY);
    }, [path, initialScale, initialPosX, initialPosY]);

    if (!path) return null;

    return (
        <AnimatedModal open={!!path} onClose={onClose} uiMode={uiMode} className="settings-modal" style={{ width: '600px', zIndex: 2000 }}>
            <div className="modal-header">
                <h2>Редактирование фона</h2>
                <button className="close-icon" onClick={onClose}><X size={24}/></button>
            </div>
            <div className="settings-body">
                <BackgroundPreview path={path} scale={scale} posX={posX} posY={posY} />
                <div className="setting-group">
                    <label>Масштаб: {scale}%</label>
                    <input type="range" min="50" max="300" step="5" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="slider-row" style={{ width: '100%' }} />
                </div>
                <div className="setting-group">
                    <label>Сдвиг по X: {posX}%</label>
                    <input type="range" min="0" max="100" step="1" value={posX} onChange={(e) => setPosX(Number(e.target.value))} className="slider-row" style={{ width: '100%' }} />
                </div>
                <div className="setting-group">
                    <label>Сдвиг по Y: {posY}%</label>
                    <input type="range" min="0" max="100" step="1" value={posY} onChange={(e) => setPosY(Number(e.target.value))} className="slider-row" style={{ width: '100%' }} />
                </div>
                <div className="modal-actions">
                    <button className="save-btn" onClick={() => onApply(scale, posX, posY)}>Применить</button>
                    <button className="default-btn" onClick={onClose}>Отмена</button>
                </div>
            </div>
        </AnimatedModal>
    );
}