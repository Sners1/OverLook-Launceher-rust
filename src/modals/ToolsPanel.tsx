import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { SoundRepair } from "../components/SoundRepair";
import { MemoryPanel } from "../components/MemoryPanel";
import { X, ShieldCheck, Database, FileText, FolderOpen, HardDriveDownload, Activity, Terminal, Wrench, Cpu, Wifi, Lock, Bug } from "lucide-react";

interface Props {
    open: boolean;
    onClose: () => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

export function ToolsPanel({ open, onClose, showAlert }: Props) {
    const [busy, setBusy] = useState("");
    const [result, setResult] = useState("");
    const [health, setHealth] = useState<any>(null);
    const [healthLoading, setHealthLoading] = useState(false);

    const runHealth = async () => {
        setHealthLoading(true);
        try {
            const data = await invoke<any>("core_health_check");
            setHealth(data);
        } catch (e) {
            setHealth({ error: String(e) });
        } finally {
            setHealthLoading(false);
        }
    };

    useEffect(() => {
        if (!open) return;
        runHealth();
    }, [open]);

    if (!open) return null;

    const run = async (key: string, label: string, action: () => Promise<string>) => {
        if (busy) return;
        setBusy(key);
        setResult(`Выполняю: ${label}...`);
        try {
            const text = await action();
            setResult(`${label}: ${text}`);
        } catch (e) {
            setResult(`${label}: ошибка — ${e}`);
            showAlert(`${label}: ${e}`, 'error');
        } finally {
            setBusy("");
        }
    };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9800 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: 'min(760px, 94vw)', maxHeight: '88vh', overflowY: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}><Wrench size={22}/> Инструменты и диагностика</h2>
                    <button className="close-icon" onClick={onClose}><X size={22}/></button>
                </div>
                <p className="dg-hint" style={{ marginTop: 8 }}>Проверка файлов, обслуживание и сбор отчётов для поддержки. Всё выполняется локально.</p>

                <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-color)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10 }}><Cpu size={16}/> Health-check ядра <button className="configure-btn" style={{ marginLeft: 'auto', padding: '3px 8px' }} onClick={runHealth} disabled={healthLoading}>{healthLoading ? 'Проверяю...' : 'Повторить'}</button></div>
                    {!health && <div className="dg-hint">Выполняю проверку...</div>}
                    {health?.error && <div className="dg-hint">Ошибка проверки: {health.error}</div>}
                    {health && !health.error && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                            <div className="dg-card" style={{ borderLeftColor: health.dotnet_installed ? '#10b981' : '#60a5fa' }}><div className="dg-card-top"><Cpu size={14}/> .NET</div><div className="dg-card-detail">{health.dotnet_version}</div></div>
                            <div className="dg-card" style={{ borderLeftColor: health.data_writable ? '#10b981' : '#ff3333' }}><div className="dg-card-top"><Lock size={14}/> Права записи</div><div className="dg-card-detail">{health.data_writable ? 'Папка данных доступна для записи' : 'Нет прав на запись в папку данных'}</div></div>
                            <div className="dg-card" style={{ borderLeftColor: health.network_ok ? '#10b981' : '#ff3333' }}><div className="dg-card-top"><Wifi size={14}/> Сеть</div><div className="dg-card-detail">{health.network_detail}</div></div>
                            <div className="dg-card" style={{ borderLeftColor: '#ffbf69' }}><div className="dg-card-top"><Bug size={14}/> Антивирус</div><div className="dg-card-detail">{health.antivirus}</div></div>
                            <div className="dg-card" style={{ borderLeftColor: health.sidecar_present ? '#10b981' : '#ff3333' }}><div className="dg-card-top"><ShieldCheck size={14}/> Ядро запуска</div><div className="dg-card-detail">{health.sidecar_present ? 'sidecar найден' : 'sidecar не найден рядом с лаунчером'}</div></div>
                        </div>
                    )}
                </div>
                <div style={{ marginTop: 16 }}>
                    <SoundRepair showAlert={showAlert} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <MemoryPanel />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 14 }}>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('integrity', 'Проверка целостности лаунчера', async () => {
                        const report = await invoke<any>('check_launcher_integrity');
                        return report.ok ? `OK, проверено ${report.checked ?? '—'} файлов` : `Найдены изменения: ${(report.issues || []).length}`;
                    })}><ShieldCheck size={16}/> Проверить лаунчер</button>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('dedup', 'Дедупликация библиотек', async () => {
                        const report = await invoke<any>('deduplicate_libraries');
                        return `связано ${report.linked}, сэкономлено ${(Number(report.saved_bytes || 0) / 1024 / 1024).toFixed(1)} МБ`;
                    })}><Database size={16}/> Дедупликация</button>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('report', 'HTML-отчёт диагностики', async () => {
                        const path = await invoke<string>('generate_diagnostics_report', { version: '1.21.1', loader: 'Vanilla', ram: 4096, instanceId: null, javaPath: null });
                        return path;
                    })}><FileText size={16}/> HTML-отчёт</button>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('bundle', 'Пакет диагностики', async () => {
                        const path = await invoke<string>('save_crash_bundle', { instanceId: null });
                        return path;
                    })}><HardDriveDownload size={16}/> Собрать пакет</button>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('logs', 'Открыть папку логов', async () => {
                        await invoke('open_launcher_log_dir');
                        return 'папка открыта';
                    })}><FolderOpen size={16}/> Папка логов</button>
                    <button className="configure-btn" disabled={!!busy} onClick={() => run('help', 'Открыть бестиарий', async () => {
                        await invoke('open_help_site');
                        return 'страница открыта';
                    })}><Activity size={16}/> Бестиарий</button>
                </div>
                <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-color)', minHeight: 90, fontSize: '0.82rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, opacity: 0.75 }}><Terminal size={14}/> Результат</div>
                    {result || 'Выберите действие.'}
                </div>
            </div>
        </div>,
        document.body
    );
}
