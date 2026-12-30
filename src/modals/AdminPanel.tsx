import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { X, ShieldCheck, Database, FileText, FolderOpen, HardDriveDownload, Activity, Terminal, Trash2, RefreshCw, Gauge, Settings2, ListChecks, Layers, Trophy, Plus, Minus } from "lucide-react";
import { UiDiagnosticsPanel } from "./UiDiagnosticsPanel";
import { achievementArt, createCustomAchievement, deleteCustomAchievement, getAllAchievements, grantAchievement, loadAchievementState, logAdminAction, revokeAchievement, saveAchievementState, type AchievementState } from "../achievements";

interface Props {
    open: boolean;
    onClose: () => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

interface Overview {
    instances: number;
    mods_total: number;
    instances_bytes: number;
    cache_bytes: number;
    logs_bytes: number;
    launcher_bytes: number;
    data_dir: string;
}

interface Audit {
    id: string;
    name: string;
    version: string;
    loader: string;
    mods: number;
    disabled_mods: number;
    duplicates: number;
    bytes: number;
    version_installed: boolean;
}

const mb = (value: number) => `${(value / 1024 / 1024).toFixed(1)} МБ`;

export function AdminPanel({ open, onClose, showAlert }: Props) {
    const [busy, setBusy] = useState("");
    const [result, setResult] = useState("");
    const [overview, setOverview] = useState<Overview | null>(null);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [configText, setConfigText] = useState("");
    const [showConfig, setShowConfig] = useState(false);
    const [achievements, setAchievements] = useState<AchievementState>(() => loadAchievementState());
    const [newAchievement, setNewAchievement] = useState({ title: "", description: "", icon: "custom", target: 1 });
    const [showUiDiagnostics, setShowUiDiagnostics] = useState(false);
    const [adminActions, setAdminActions] = useState<string[]>([]);

    const refresh = async () => {
        try {
            const [stats, list] = await Promise.all([
                invoke<Overview>("get_launcher_overview"),
                invoke<Audit[]>("audit_instances"),
            ]);
            setOverview(stats);
            setAudits(list);
        } catch (e) {
            showAlert(`Не удалось получить статистику: ${e}`, 'error');
        }
    };

    useEffect(() => {
        if (!open) return;
        setResult("");
        setShowConfig(false);
        setAchievements(loadAchievementState());
        invoke<string[]>("read_admin_actions").then(setAdminActions).catch(() => setAdminActions([]));
        refresh();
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

    const sectionStyle: React.CSSProperties = { marginTop: 16, padding: 14, border: '1px solid var(--border-color)', borderRadius: 12, background: 'var(--bg-color)' };
    const titleStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10, fontSize: '0.9rem' };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9800 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: 'min(1040px, 96vw)', maxHeight: '92vh', overflowY: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}><ShieldCheck size={22}/> Админ-панель Overlook</h2>
                    <button className="close-icon" onClick={onClose}><X size={22}/></button>
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><Gauge size={16}/> Обзор лаунчера <button className="configure-btn" style={{ marginLeft: 'auto', padding: '3px 8px' }} onClick={refresh}><RefreshCw size={13}/></button></div>
                    {overview ? (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                            <div className="dg-card"><b>{overview.instances}</b><span className="dg-hint">сборок</span></div>
                            <div className="dg-card"><b>{overview.mods_total}</b><span className="dg-hint">модов</span></div>
                            <div className="dg-card"><b>{mb(overview.instances_bytes)}</b><span className="dg-hint">сборки</span></div>
                            <div className="dg-card"><b>{mb(overview.launcher_bytes)}</b><span className="dg-hint">данные лаунчера</span></div>
                            <div className="dg-card"><b>{mb(overview.cache_bytes)}</b><span className="dg-hint">кэш</span></div>
                            <div className="dg-card"><b>{mb(overview.logs_bytes)}</b><span className="dg-hint">логи</span></div>
                        </div>
                    ) : <div className="dg-hint">Считаю...</div>}
                    {overview && <div className="dg-hint" style={{ marginTop: 8, wordBreak: 'break-all' }}>{overview.data_dir}</div>}
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><ListChecks size={16}/> Аудит сборок</div>
                    {audits.length === 0 && <div className="dg-hint">Сборки не найдены.</div>}
                    {audits.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                            {audits.map((item) => (
                                <div key={item.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '7px 9px', borderRadius: 9, border: '1px solid var(--border-color)' }}>
                                    <b style={{ minWidth: 140 }}>{item.name}</b>
                                    <span className="dg-hint">{item.version} · {item.loader}</span>
                                    <span className="dg-hint">{item.mods} вкл / {item.disabled_mods} выкл</span>
                                    <span className="dg-hint">{mb(item.bytes)}</span>
                                    {item.duplicates > 0 && <span className="dg-kind corrupted">дубли: {item.duplicates}</span>}
                                    {!item.version_installed && <span className="dg-kind missing">версия не установлена</span>}
                                    <button className="configure-btn" style={{ marginLeft: 'auto', padding: '3px 8px' }} disabled={!!busy} onClick={() => run(`enable-${item.id}`, `Включить все моды в ${item.name}`, async () => {
                                        const changed = await invoke<number>('set_all_mods', { instanceId: item.id, enabled: true });
                                        await refresh();
                                        return `включено ${changed}`;
                                    })}>Вкл. моды</button>
                                    <button className="configure-btn" style={{ padding: '3px 8px' }} disabled={!!busy} onClick={() => run(`disable-${item.id}`, `Отключить все моды в ${item.name}`, async () => {
                                        const changed = await invoke<number>('set_all_mods', { instanceId: item.id, enabled: false });
                                        await refresh();
                                        return `отключено ${changed}`;
                                    })}>Выкл. моды</button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><Settings2 size={16}/> Обслуживание</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('cache', 'Очистка кэша', async () => {
                            const freed = await invoke<number>('clear_launcher_cache');
                            await refresh();
                            return `освобождено ${mb(freed)}`;
                        })}><Trash2 size={16}/> Очистить кэш</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('logs', 'Очистка старых логов', async () => {
                            const removed = await invoke<number>('cleanup_old_logs', { days: 7 });
                            await refresh();
                            return `удалено ${removed} файлов`;
                        })}><Trash2 size={16}/> Логи старше 7 дней</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('data', 'Открыть папку данных', async () => {
                            await invoke('open_launcher_data_dir');
                            return 'папка открыта';
                        })}><FolderOpen size={16}/> Папка данных</button>
                        <button className="configure-btn" disabled={!!busy} onClick={async () => {
                            try {
                                const raw = await invoke<string>('read_config_raw');
                                setConfigText(raw);
                                setShowConfig(true);
                            } catch (e) {
                                showAlert(String(e), 'error');
                            }
                        }}><FileText size={16}/> Редактор config.json</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('integrity', 'Проверка целостности лаунчера', async () => {
                            const report = await invoke<any>('check_launcher_integrity');
                            return report.ok ? `OK, проверено ${report.checked ?? '—'} файлов` : `Найдены изменения: ${(report.issues || []).length}`;
                        })}><ShieldCheck size={16}/> Целостность лаунчера</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('dedup', 'Дедупликация библиотек', async () => {
                            const report = await invoke<any>('deduplicate_libraries');
                            await refresh();
                            return `связано ${report.linked}, сэкономлено ${(Number(report.saved_bytes || 0) / 1024 / 1024).toFixed(1)} МБ`;
                        })}><Database size={16}/> Дедупликация</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('report', 'HTML-отчёт диагностики', async () => {
                            const path = await invoke<string>('generate_diagnostics_report', { version: '1.21.1', loader: 'Vanilla', ram: 4096, instanceId: null, javaPath: null });
                            return path;
                        })}><FileText size={16}/> HTML-отчёт</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('bundle', 'Пакет диагностики', async () => {
                            const path = await invoke<string>('save_crash_bundle', { instanceId: null });
                            return path;
                        })}><HardDriveDownload size={16}/> Пакет диагностики</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('logdir', 'Открыть папку логов', async () => {
                            await invoke('open_launcher_log_dir');
                            return 'папка открыта';
                        })}><FolderOpen size={16}/> Папка логов</button>
                        <button className="configure-btn" disabled={!!busy} onClick={() => run('help', 'Открыть бестиарий', async () => {
                            await invoke('open_help_site');
                            return 'страница открыта';
                        })}><Activity size={16}/> Бестиарий</button>
                        <button className="configure-btn" onClick={() => setShowUiDiagnostics(true)}><ListChecks size={16}/> Диагностика UI</button>
                    </div>
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><Layers size={16}/> Проверка внешних API</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {[
                            { label: 'Modrinth', url: 'https://api.modrinth.com/v2/project/sodium' },
                            { label: 'Mojang manifest', url: 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json' },
                            { label: 'Fabric meta', url: 'https://meta.fabricmc.net/v2/versions/game' },
                            { label: 'Ely.by', url: 'https://authserver.ely.by/auth/authenticate' },
                        ].map((item) => (
                            <button key={item.label} className="configure-btn" disabled={!!busy} onClick={() => run(`api-${item.label}`, `API ${item.label}`, async () => {
                                const text = await invoke<string>('fetch_remote_json', { url: item.url });
                                return `ответ ${text.length} байт`;
                            })}>{item.label}</button>
                        ))}
                    </div>
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><Trophy size={16}/> Достижения</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 10 }}>
                        <input className="text-input" placeholder="Название" value={newAchievement.title} onChange={(e) => setNewAchievement({ ...newAchievement, title: e.target.value })} />
                        <input className="text-input" placeholder="Описание" value={newAchievement.description} onChange={(e) => setNewAchievement({ ...newAchievement, description: e.target.value })} />

                        <input className="text-input" type="number" min={1} placeholder="Цель" value={newAchievement.target} onChange={(e) => setNewAchievement({ ...newAchievement, target: Number(e.target.value) || 1 })} />
                    </div>
                    <button className="save-btn" style={{ marginBottom: 10 }} onClick={() => {
                        const next = createCustomAchievement(achievements, newAchievement);
                        setAchievements(next);
                        saveAchievementState(next);
                        logAdminAction(`create achievement: ${newAchievement.title}`);
                        invoke("log_admin_action", { action: `create achievement: ${newAchievement.title}` }).catch(() => {});
                        setResult(`Создано достижение «${newAchievement.title}»`);
                        setNewAchievement({ title: "", description: "", icon: "custom", target: 1 });
                    }}><Plus size={15}/> Создать достижение</button>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                        {getAllAchievements(achievements).map((achievement) => {
                            const unlocked = !!achievements.unlocked[achievement.id];
                            return (
                                <div key={achievement.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', borderRadius: 9, border: '1px solid var(--border-color)' }}>
                                    <img src={achievement.art || achievementArt.custom} alt="" style={{ width: 34, height: 34, borderRadius: 7, objectFit: 'cover', border: '1px solid var(--border-color)' }} />
                                    <div style={{ flex: 1 }}>
                                        <b style={{ fontSize: '0.84rem' }}>{achievement.title}</b>
                                        <div className="dg-hint">{achievement.description}</div>
                                    </div>
                                    <span className="dg-hint">{unlocked ? "выдано" : "не выдано"}</span>
                                    <button className="configure-btn" style={{ padding: '3px 8px' }} onClick={() => {
                                        const next = unlocked ? revokeAchievement(achievements, achievement.id) : grantAchievement(achievements, achievement.id);
                                        setAchievements(next);
                                        saveAchievementState(next);
                                        logAdminAction(`${unlocked ? 'revoke' : 'grant'} achievement: ${achievement.id}`);
                                        invoke("log_admin_action", { action: `${unlocked ? 'revoke' : 'grant'} achievement: ${achievement.id}` }).catch(() => {});
                                        setResult(`${unlocked ? 'Забрано' : 'Выдано'} достижение «${achievement.title}»`);
                                    }}>{unlocked ? <Minus size={13}/> : <Plus size={13}/>} {unlocked ? 'Забрать' : 'Выдать'}</button>
                                    {achievement.custom && (
                                        <button className="configure-btn" style={{ padding: '3px 8px', color: '#ff8b82' }} onClick={() => {
                                            const next = deleteCustomAchievement(achievements, achievement.id);
                                            setAchievements(next);
                                            saveAchievementState(next);
                                            logAdminAction(`delete achievement: ${achievement.id}`);
                                            invoke("log_admin_action", { action: `delete achievement: ${achievement.id}` }).catch(() => {});
                                            setResult(`Удалено достижение «${achievement.title}»`);
                                        }}><Trash2 size={13}/></button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div style={sectionStyle}>
                    <div style={titleStyle}><Terminal size={16}/> Журнал админских действий</div>
                    {adminActions.length === 0 && <div className="dg-hint">Действий пока нет.</div>}
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 180, overflowY: "auto", fontSize: "0.76rem", fontFamily: "Consolas, monospace" }}>
                        {adminActions.map((line, index) => <div key={index}>{line}</div>)}
                    </div>
                    <button className="configure-btn" style={{ marginTop: 8 }} onClick={() => invoke<string[]>("read_admin_actions").then(setAdminActions).catch(() => {})}>Обновить журнал</button>
                </div>

                <UiDiagnosticsPanel open={showUiDiagnostics} onClose={() => setShowUiDiagnostics(false)} showAlert={showAlert} />

                {showConfig && (
                    <div style={sectionStyle}>
                        <div style={titleStyle}><FileText size={16}/> config.json</div>
                        <textarea value={configText} onChange={(e) => setConfigText(e.target.value)} className="text-input" style={{ width: '100%', minHeight: 220, fontFamily: 'Consolas, monospace', fontSize: '0.8rem' }} />
                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                            <button className="save-btn" onClick={() => run('saveconfig', 'Сохранение config.json', async () => {
                                await invoke('write_config_raw', { content: configText });
                                return 'сохранено';
                            })}>Сохранить</button>
                            <button className="default-btn" onClick={() => setShowConfig(false)}>Закрыть редактор</button>
                        </div>
                    </div>
                )}

                <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-color)', minHeight: 70, fontSize: '0.82rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, opacity: 0.75 }}><Terminal size={14}/> Результат</div>
                    {result || 'Выберите действие.'}
                </div>
            </div>
        </div>,
        document.body
    );
}
