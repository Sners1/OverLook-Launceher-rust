import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { X, Upload, User } from "lucide-react";
import type { Account, SkinInfo } from "../types";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    account: Account | null;
    onClose: () => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
    uiMode: string;
}

export function SkinModal({ open, account, onClose, showAlert, uiMode }: Props) {
    const [model, setModel] = useState("classic");
    const [skinPreview, setSkinPreview] = useState<string | null>(null);
    const [capePreview, setCapePreview] = useState<string | null>(null);
    const [refreshKey, setRefreshKey] = useState(Date.now());
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (!open || !account) return;
        setSkinPreview(null);
        setCapePreview(null);
        invoke<string>("get_skin_model", { accountId: account.id }).then(setModel).catch(() => {});
    }, [open, account?.id]);

    if (!open || !account) return null;

    const chooseModel = async (value: string) => {
        setModel(value);
        await invoke("set_skin_model", { accountId: account.id, model: value }).catch(() => {});
    };

    const upload = async (kind: "skin" | "cape") => {
        try {
            const selected = await openDialog({ multiple: false, filters: [{ name: "PNG", extensions: ["png"] }] });
            if (!selected) return;
            setUploading(true);
            const info = await invoke<SkinInfo>("validate_skin_file", { sourcePath: String(selected), kind });
            if (kind === "skin") setSkinPreview(info.data_url);
            else setCapePreview(info.data_url);
            if (account.type === "elyby") {
                if (kind === "skin") await invoke("upload_ely_skin", { accountId: account.id, path: info.path, model });
                else await invoke("upload_ely_cape", { accountId: account.id, path: info.path });
                setRefreshKey(Date.now());
                showAlert(kind === "skin" ? "Скин загружен на Ely.by и применён" : "Плащ загружен на Ely.by и применён", 'success');
            } else {
                showAlert(kind === "skin" ? `Скин ${info.width}x${info.height} сохранён локально` : `Плащ ${info.width}x${info.height} сохранён локально`, 'success');
            }
        } catch (e) {
            showAlert(String(e), 'error');
        } finally {
            setUploading(false);
        }
    };

    const bodyUrl = account.type === "elyby"
        ? `https://skinsystem.ely.by/renders/body/${account.id}?model=${model === "slim" ? "alex" : "steve"}&t=${refreshKey}`
        : null;

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="skin-modal" style={{ width: 720, padding: 24 }}>
            <div className="modal-header">
                <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}><User size={24}/> Скин и плащ — {account.name}</h2>
                <button className="close-icon" onClick={onClose}><X size={24}/></button>
            </div>
            <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, background: 'var(--bg-color)', border: '1px solid var(--border-color)', borderRadius: 14, padding: 18 }}>
                    {bodyUrl ? (
                        <img src={bodyUrl} alt="body render" style={{ height: 290, objectFit: 'contain' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    ) : skinPreview ? (
                        <img src={skinPreview} alt="skin" style={{ width: 256, imageRendering: 'pixelated', filter: 'drop-shadow(0 10px 20px rgba(0,0,0,.45))' }} />
                    ) : (
                        <div className="dg-hint">Загрузите PNG 64x64, чтобы увидеть превью</div>
                    )}
                    {capePreview && <img src={capePreview} alt="cape" style={{ width: 160, imageRendering: 'pixelated' }} />}
                    <div className="dg-hint">Превью Ely.by: body-render</div>
                </div>
                <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="setting-group">
                        <label>Модель скина:</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button className={`configure-btn ${model !== 'slim' ? 'active' : ''}`} onClick={() => chooseModel('classic')}>Стив (classic)</button>
                            <button className={`configure-btn ${model === 'slim' ? 'active' : ''}`} onClick={() => chooseModel('slim')}>Алекс (slim)</button>
                        </div>
                    </div>
                    <button className="save-btn" onClick={() => upload('skin')} disabled={uploading}><Upload size={16}/> {uploading ? 'Загружаю...' : 'Загрузить скин PNG 64x64'}</button>
                    <button className="configure-btn" onClick={() => upload('cape')} disabled={uploading}><Upload size={16}/> Загрузить плащ PNG 64x32</button>
                    <div className="dg-hint">Для Ely.by-аккаунта файл загружается на сервер Ely.by и применяется к аккаунту. Для офлайн-аккаунта сохраняется локальное превью.</div>
                </div>
            </div>
        </AnimatedModal>
    );
}
