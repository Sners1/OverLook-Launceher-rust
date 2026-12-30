import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { ProfileQr } from "../types";

interface Props {
    open: boolean;
    instanceId: string;
    onClose: () => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

export function ProfileQrModal({ open, instanceId, onClose, showAlert }: Props) {
    const [qr, setQr] = useState<ProfileQr | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open || !instanceId) return;
        setQr(null);
        setLoading(true);
        invoke<ProfileQr>("export_profile_qr", { instanceId })
            .then(setQr)
            .catch(e => showAlert(String(e), 'error'))
            .finally(() => setLoading(false));
    }, [open, instanceId]);

    if (!open) return null;

    const copy = async () => {
        if (!qr) return;
        try {
            await navigator.clipboard.writeText(qr.payload);
            showAlert('Код профиля скопирован', 'success');
        } catch {
            showAlert('Не удалось скопировать код', 'error');
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
                <h2>QR-код профиля</h2>
                {loading && <div className="dg-hint">Генерация QR-кода...</div>}
                {qr && (
                    <>
                        <div style={{ display: 'flex', justifyContent: 'center', padding: 12, background: '#fff', borderRadius: 12 }} dangerouslySetInnerHTML={{ __html: qr.svg }} />
                        <div className="dg-hint" style={{ marginTop: 10 }}>
                            Модов в профиле: {qr.mods_count}{qr.truncated ? ' (часть списка не поместилась в QR)' : ''}
                        </div>
                        <textarea readOnly value={qr.payload} className="text-input" style={{ width: '100%', height: 110, marginTop: 10, resize: 'vertical', fontFamily: 'monospace', fontSize: 11 }} />
                        <div className="modal-actions" style={{ marginTop: 12 }}>
                            <button className="save-btn" onClick={copy}>Скопировать код</button>
                            <a className="configure-btn" style={{ textDecoration: 'none', textAlign: 'center' }} href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.svg)}`} download="overlook-profile.svg">Скачать SVG</a>
                            <button className="default-btn" onClick={onClose}>Закрыть</button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
