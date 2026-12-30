import { Power, Minimize2 } from "lucide-react";
import { AnimatedModal } from "../components/AnimatedModal";
import { invoke } from "@tauri-apps/api/core";

interface Props {
    open: boolean;
    onClose: () => void;
    uiMode: string;
}

export function CloseConfirmModal({ open, onClose, uiMode }: Props) {
    if (!open) return null;

    const handleQuit = () => {
        invoke("quit_app");
    };

    const handleTray = async () => {
        await invoke("hide_window");
        onClose();
    };

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '420px', zIndex: 10000 }}>
            <h3 style={{ color: 'var(--primary-color)', marginTop: 0 }}>Закрыть лаунчер?</h3>
            <p style={{ opacity: 0.9, marginBottom: '20px', textAlign: 'left' }}>
                Вы можете полностью выйти или свернуть в системный трей — лаунчер продолжит работать в фоне и запускать сборки по ярлыкам.
            </p>
            <div className="modal-actions" style={{ flexDirection: 'column' }}>
                <button
                    className="save-btn"
                    style={{
                        background: '#d32f2f',
                        boxShadow: uiMode === 'modern' ? '0 0 15px rgba(211, 47, 47, 0.4)' : 'none'
                    }}
                    onClick={handleQuit}
                >
                    <Power size={16} /> Закрыть лаунчер
                </button>
                <button
                    className="save-btn"
                    style={{ background: 'var(--primary-color)' }}
                    onClick={handleTray}
                >
                    <Minimize2 size={16} /> Свернуть в трей
                </button>
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}