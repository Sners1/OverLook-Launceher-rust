import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { Bug } from "lucide-react";

interface Props {
    open: boolean;
    bundlePath: string | null;
    onClose: () => void;
}

export function CrashPopup({ open, bundlePath, onClose }: Props) {
    if (!open) return null;
    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9000 }}>
            <div className="modal-content confirm-modal crash-modal-danger" style={{ width: '480px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Bug size={22}/> У вас что-то сломалось</h3>
                <p>Для самостоятельного решения проблемы — откройте логи и соберите диагностику.</p>
                {bundlePath && (
                    <p style={{ fontSize: '0.85rem', opacity: 0.7, wordBreak: 'break-all' }}>
                        Пакет диагностики сохранён: <code>{bundlePath}</code>
                    </p>
                )}
                <div className="modal-actions" style={{ flexDirection: 'column' }}>
                    <button className="save-btn" onClick={() => { invoke("open_launcher_log"); }}>Открыть launcher.log</button>
                    <button className="save-btn" onClick={() => { invoke("open_launcher_log_dir"); }}>Открыть папку с launcher.log</button>
                    <button className="default-btn" onClick={onClose}>Закрыть</button>
                </div>
            </div>
        </div>,
        document.body
    );
}