import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { X, FileArchive, AlertTriangle, CheckCircle2, ArrowLeft, Upload, RotateCcw } from "lucide-react";

interface PreviewFile {
    path: string;
    url: string;
    required: boolean;
    kind: string;
}

interface PreviewConflict {
    path: string;
    reason: string;
}

interface Preview {
    format: string;
    name: string;
    version: string;
    loader: string;
    loader_version: string;
    files: PreviewFile[];
    conflicts: PreviewConflict[];
    overrides: number;
    warnings: string[];
    raw_index: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onImported: (instanceId: string, name: string) => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

const formatLabels: Record<string, string> = {
    modrinth: "Modrinth (.mrpack)",
    curseforge: "CurseForge",
    prism: "Prism / MultiMC",
    overlook: "Overlook Launcher",
    unknown: "Неизвестный",
};

export function ImportWizard({ open, onClose, onImported, showAlert }: Props) {
    const [sourcePath, setSourcePath] = useState("");
    const [preview, setPreview] = useState<Preview | null>(null);
    const [loading, setLoading] = useState(false);
    const [applying, setApplying] = useState(false);
    const [name, setName] = useState("");
    const [log, setLog] = useState<string[]>([]);
    const [createdId, setCreatedId] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setSourcePath("");
        setPreview(null);
        setName("");
        setLog([]);
        setCreatedId(null);
        setApplying(false);
    }, [open]);

    if (!open) return null;

    const chooseFile = async () => {
        const selected = await openDialog({ multiple: false, filters: [{ name: "Архивы", extensions: ["zip", "mrpack"] }] });
        if (!selected) return;
        setLoading(true);
        setLog([`Выбран файл: ${selected}`]);
        try {
            const data = await invoke<Preview>("preview_import", { sourcePath: String(selected) });
            setSourcePath(String(selected));
            setPreview(data);
            setName(data.name);
            setLog(prev => [...prev, `Формат: ${formatLabels[data.format] || data.format}`, `Версия: ${data.version} · ${data.loader}`, `Файлов: ${data.files.length} · overrides: ${data.overrides}`]);
        } catch (e) {
            setPreview(null);
            setLog(prev => [...prev, `Ошибка: ${e}`]);
            showAlert(String(e), 'error');
        } finally {
            setLoading(false);
        }
    };

    const apply = async () => {
        if (!sourcePath || !preview || applying) return;
        setApplying(true);
        const lines: string[] = [`Применяю импорт «${name || preview.name}»...`];
        setLog(lines);
        try {
            const result = await invoke<any>("apply_import", { sourcePath, name: name || preview.name, format: preview.format });
            setCreatedId(result.instance_id);
            setLog([...lines, ...(result.log || []), `Готово. Файлов: ${result.files_written}, ошибок: ${result.files_failed}`]);
            onImported(result.instance_id, result.name);
        } catch (e) {
            setLog([...lines, `Ошибка: ${e}`]);
            showAlert(`Импорт не выполнен: ${e}`, 'error');
        } finally {
            setApplying(false);
        }
    };

    const rollback = async () => {
        if (!createdId) return;
        try {
            await invoke("cancel_import", { instanceId: createdId });
            setLog(prev => [...prev, "Импорт отменён, созданная сборка удалена."]);
            setCreatedId(null);
            setPreview(null);
            setSourcePath("");
        } catch (e) {
            showAlert(`Не удалось откатить импорт: ${e}`, 'error');
        }
    };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9550 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: 'min(860px, 95vw)', maxHeight: '90vh', overflowY: 'auto' }} onMouseDown={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}><FileArchive size={22}/> Мастер импорта</h2>
                    <button className="close-icon" onClick={onClose}><X size={22}/></button>
                </div>
                <p className="dg-hint" style={{ marginTop: 8 }}>Поддерживаются Modrinth (.mrpack), CurseForge, Prism/MultiMC и архивы Overlook. Формат определяется автоматически.</p>

                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                    <button className="save-btn" onClick={chooseFile} disabled={loading || applying}><Upload size={16}/> {loading ? 'Анализирую...' : 'Выбрать архив'}</button>
                    {sourcePath && <span className="dg-hint" style={{ alignSelf: 'center', wordBreak: 'break-all' }}>{sourcePath}</span>}
                </div>

                {preview && (
                    <>
                        <div style={{ marginTop: 14, padding: 14, borderRadius: 12, border: '1px solid var(--border-color)', background: 'var(--bg-color)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                            <div><div className="dg-hint">Формат</div><b>{formatLabels[preview.format] || preview.format}</b></div>
                            <div><div className="dg-hint">Версия Minecraft</div><b>{preview.version}</b></div>
                            <div><div className="dg-hint">Загрузчик</div><b>{preview.loader} {preview.loader_version}</b></div>
                            <div><div className="dg-hint">Файлов / overrides</div><b>{preview.files.length} / {preview.overrides}</b></div>
                        </div>

                        {preview.warnings.length > 0 && (
                            <div style={{ marginTop: 12, padding: 10, borderRadius: 10, border: '1px solid #ffbf69', background: 'rgba(255,191,105,.08)', fontSize: '.82rem' }}>
                                {preview.warnings.map((warn, index) => <div key={index}><AlertTriangle size={13} style={{ verticalAlign: 'middle' }}/> {warn}</div>)}
                            </div>
                        )}

                        {preview.conflicts.length > 0 && (
                            <div style={{ marginTop: 12, padding: 10, borderRadius: 10, border: '1px solid #ff5a5a', background: 'rgba(255,90,90,.08)', fontSize: '.82rem' }}>
                                <b>Проблемы импорта:</b>
                                {preview.conflicts.slice(0, 20).map((item, index) => <div key={index}>{item.path} — {item.reason}</div>)}
                            </div>
                        )}

                        <div className="setting-group" style={{ marginTop: 14 }}>
                            <label>Название новой сборки:</label>
                            <input className="text-input" value={name} onChange={(event) => setName(event.target.value)} />
                        </div>

                        <div style={{ marginTop: 12, padding: 10, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-color)', maxHeight: 180, overflowY: 'auto', fontSize: '.78rem', fontFamily: 'Consolas, monospace' }}>
                            {log.map((line, index) => <div key={index}>{line}</div>)}
                        </div>

                        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                            <button className="save-btn" onClick={apply} disabled={applying}><CheckCircle2 size={16}/> {applying ? 'Импортирую...' : 'Импортировать'}</button>
                            {createdId && <button className="configure-btn" onClick={rollback}><RotateCcw size={16}/> Откатить импорт</button>}
                            <button className="default-btn" onClick={() => { setPreview(null); setSourcePath(""); setCreatedId(null); }}><ArrowLeft size={16}/> Другой архив</button>
                        </div>
                    </>
                )}
            </div>
        </div>,
        document.body
    );
}
