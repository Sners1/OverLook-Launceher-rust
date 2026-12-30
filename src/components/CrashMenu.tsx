import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { HelpCircle } from "lucide-react";

interface Props {
    open: boolean;
    onClose: () => void;
    onBundleCreated: (path: string) => void;
    onError: (message: string) => void;
}

export function CrashMenu({ open, onClose, onBundleCreated, onError }: Props) {
    if (!open) return null;
    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9000 }}>
            <div className="modal-content confirm-modal" style={{ width: '480px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><HelpCircle size={22}/> Логи и диагностика</h3>
                <p>Выберите действие:</p>
                <div className="modal-actions" style={{ flexDirection: 'column' }}>
                    <button className="save-btn" onClick={() => { invoke("open_launcher_log"); }}>Открыть launcher.log</button>
                    <button className="save-btn" onClick={() => { invoke("open_launcher_log_dir"); }}>Открыть папку с launcher.log</button>
                    <button className="save-btn" onClick={async () => {
                        try {
                            const path = await invoke<string>("save_crash_bundle", { instanceId: null });
                            onBundleCreated(path);
                        } catch (e) {
                            onError(`Не удалось собрать пакет: ${e}`);
                        }
                    }}>Собрать пакет диагностики</button>
                    <button className="default-btn" onClick={onClose}>Закрыть</button>
                </div>
            </div>
        </div>,
        document.body
    );
}