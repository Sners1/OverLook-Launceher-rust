import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ShieldCheck, RefreshCw, DownloadCloud, CheckCircle2, AlertTriangle, XCircle, Info, Database, QrCode, FileText, Activity } from "lucide-react";
import type { IntegrityReport, PreflightReport, IntegrityFileIssue, DedupReport, LauncherIntegrityReport } from "../types";
import { ProfileQrModal } from "./ProfileQrModal";

interface Props {
    version: string;
    loader: string;
    ram: number;
    instanceId?: string | null;
    javaPath?: string;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

const statusColor: Record<string, string> = {
    ok: '#10b981',
    warn: '#ff9800',
    error: '#ff3333',
    info: '#60a5fa'
};

const solutions: Record<string, string> = {
    java: 'Проверьте путь к Java в настройках сборки. Для Minecraft 1.17+ нужна Java 17+, для 1.20.5+ — Java 21+.',
    ram: 'Закройте браузер и фон��вые программы или уменьшите выделенную память.',
    disk: 'Освободите место на диске игры: удалите старые сборки, логи и кэш.',
    mods: 'Добавьте моды в папку mods или запустите ванильную версию.',
    integrity: 'Нажмите «Перекачать» для повреждённых файлов или запустите игру для докачки.',
    launcher: 'Пересоздайте эталон целостности или переустановите лаунчер.',
};

function Gauge({ status, label, detail, onClick }: { status: string; label: string; detail: string; onClick?: () => void }) {
    const color = statusColor[status] || statusColor.info;
    const percent = status === 'ok' ? 100 : status === 'warn' ? 62 : status === 'error' ? 24 : 50;
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    return (
        <div className={`dg-gauge ${status === 'error' ? 'clickable' : ''}`} onClick={onClick} title={detail}>
            <svg width={92} height={92} viewBox="0 0 92 92">
                <circle cx={46} cy={46} r={radius} fill="none" stroke="var(--border-color)" strokeWidth={8} />
                <circle cx={46} cy={46} r={radius} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
                    strokeDasharray={`${circumference * percent / 100} ${circumference}`} transform="rotate(-90 46 46)" />
            </svg>
            <div className="dg-gauge-label">{label}</div>
            <div className="dg-gauge-status" style={{ color }}>{status === 'ok' ? 'OK' : status === 'warn' ? 'ВНИМАНИЕ' : status === 'error' ? 'ОШИБКА' : 'ИНФО'}</div>
        </div>
    );
}

function StatusIcon({ status }: { status: string }) {
    if (status === 'ok') return <CheckCircle2 size={16} color={statusColor.ok} />;
    if (status === 'warn') return <AlertTriangle size={16} color={statusColor.warn} />;
    if (status === 'error') return <XCircle size={16} color={statusColor.error} />;
    return <Info size={16} color={statusColor.info} />;
}

export function DiagnosticsPanel({ version, loader, ram, instanceId, javaPath, showAlert }: Props) {
    const [preflight, setPreflight] = useState<PreflightReport | null>(null);
    const [loadingPre, setLoadingPre] = useState(false);
    const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
    const [loadingInt, setLoadingInt] = useState(false);
    const [repairing, setRepairing] = useState(false);
    const [repairDone, setRepairDone] = useState(0);
    const [repairTotal, setRepairTotal] = useState(0);
    const [dedup, setDedup] = useState<DedupReport | null>(null);
    const [dedupLoading, setDedupLoading] = useState(false);
    const [launcherCheck, setLauncherCheck] = useState<LauncherIntegrityReport | null>(null);
    const [launcherLoading, setLauncherLoading] = useState(false);
    const [showQr, setShowQr] = useState(false);
    const [solution, setSolution] = useState<{ id: string; label: string; detail: string } | null>(null);
    const [reportLoading, setReportLoading] = useState(false);

    const baseVersion = version.split('-')[0] || version;

    const runPreflight = async () => {
        if (!baseVersion) return;
        setLoadingPre(true);
        try {
            const res = await invoke<PreflightReport>('preflight_check', {
                version: baseVersion,
                loader: loader || 'Vanilla',
                ram,
                instanceId: instanceId ?? null,
                javaPath: javaPath || null
            });
            setPreflight(res);
        } catch (e) {
            showAlert(`Ошибка предзапуска: ${e}`, 'error');
        } finally {
            setLoadingPre(false);
        }
    };

    const runIntegrity = async () => {
        if (!baseVersion || loadingInt) return;
        setLoadingInt(true);
        setIntegrity(null);
        try {
            const res = await invoke<IntegrityReport>('check_integrity', {
                version: baseVersion,
                loader: loader || 'Vanilla',
                instanceId: instanceId ?? null
            });
            setIntegrity(res);
            if (res.ok) showAlert(`Целостность подтверждена: ${res.total_checked} файлов`, 'success');
        } catch (e) {
            showAlert(`Ошибка проверки целостности: ${e}`, 'error');
        } finally {
            setLoadingInt(false);
        }
    };

    useEffect(() => {
        setIntegrity(null);
        runPreflight();
    }, [baseVersion, loader, ram, instanceId, javaPath]);

    const issues: IntegrityFileIssue[] = integrity ? [...integrity.missing_files, ...integrity.corrupted_files] : [];
    const repairable = issues.filter(i => i.url && i.url.length > 0);

    const repair = async () => {
        if (repairing || repairable.length === 0) return;
        setRepairing(true);
        setRepairDone(0);
        setRepairTotal(repairable.length);
        let failed = 0;
        for (const item of repairable) {
            try {
                await invoke('download_game_file', { url: item.url, path: item.path });
            } catch {
                failed++;
            }
            setRepairDone(prev => prev + 1);
        }
        setRepairing(false);
        if (failed === 0) showAlert('Все повреждённые файлы перекачаны', 'success');
        else showAlert(`Перекачано с ошибками: ${failed} из ${repairable.length}`, 'error');
        await runIntegrity();
    };

    const fileName = (p: string) => p.split(/[\\/]/).pop() || p;

    const runDedup = async () => {
        setDedupLoading(true);
        try {
            const res = await invoke<DedupReport>('deduplicate_libraries');
            setDedup(res);
            showAlert(`Дедупликация: связано ${res.linked} файлов, сэкономлено ${(res.saved_bytes / 1024 / 1024).toFixed(1)} МБ`, 'success');
        } catch (e) {
            showAlert(`Ошибка дедупликации: ${e}`, 'error');
        } finally {
            setDedupLoading(false);
        }
    };

    const runLauncherCheck = async () => {
        setLauncherLoading(true);
        try {
            const res = await invoke<LauncherIntegrityReport>('check_launcher_integrity');
            setLauncherCheck(res);
            showAlert(res.ok ? (res.baseline_created ? 'Эталон целостности создан' : 'Целостность лаунчера подтверждена') : 'Обнаружены изменения в файлах лаунчера', res.ok ? 'success' : 'error');
        } catch (e) {
            showAlert(`Ошибка проверки лаунчера: ${e}`, 'error');
        } finally {
            setLauncherLoading(false);
        }
    };

    return (
        <div className="dg-root">
            <style>{`
                .dg-root { display: flex; flex-direction: column; gap: 10px; }
                .dg-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
                .dg-title { display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--text-color); }
                .dg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
                .dg-card {
                    background: var(--bg-color);
                    border: 1px solid var(--border-color);
                    border-left: 3px solid var(--border-color);
                    border-radius: 8px;
                    padding: 10px;
                    display: flex; flex-direction: column; gap: 4px;
                }
                .dg-card-top { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 0.85rem; color: var(--text-color); }
                .dg-card-detail { font-size: 0.75rem; color: var(--text-muted); line-height: 1.4; word-break: break-word; }
                .dg-banner { padding: 8px 12px; border-radius: 8px; font-size: 0.8rem; font-weight: 600; }
                .dg-banner.bad { background: rgba(255,51,51,0.12); border: 1px solid #ff3333; color: #ff6b6b; }
                .dg-banner.good { background: rgba(16,185,129,0.1); border: 1px solid #10b981; color: #34d399; }
                .dg-section { border-top: 1px solid var(--border-color); padding-top: 10px; display: flex; flex-direction: column; gap: 8px; }
                .dg-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
                .dg-list {
                    background: var(--bg-color);
                    border: 1px solid var(--border-color);
                    border-radius: 8px;
                    padding: 8px;
                    max-height: 140px;
                    overflow-y: auto;
                    display: flex; flex-direction: column; gap: 4px;
                }
                .dg-issue { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: var(--text-color); }
                .dg-issue .dg-kind { font-size: 0.65rem; font-weight: 700; padding: 1px 6px; border-radius: 4px; text-transform: uppercase; }
                .dg-kind.missing { background: rgba(255,152,0,0.2); color: #ffb74d; }
                .dg-kind.corrupted { background: rgba(255,51,51,0.2); color: #ff6b6b; }
                .dg-kind.manifest { background: rgba(96,165,250,0.2); color: #93c5fd; }
                .dg-hint { font-size: 0.72rem; color: var(--text-muted); }
                .dg-progress { font-size: 0.75rem; color: var(--primary-color); font-weight: 600; }
                .dg-gauges { display: flex; flex-wrap: wrap; gap: 8px; }
                .dg-gauge-wrap { flex: 1; min-width: 118px; display: flex; flex-direction: column; align-items: center; gap: 4px; background: var(--bg-color); border: 1px solid var(--border-color); border-radius: 12px; padding: 8px; }
                .dg-gauge { display: flex; flex-direction: column; align-items: center; gap: 2px; border-radius: 10px; }
                .dg-gauge.clickable { cursor: pointer; animation: gaugePulse 1.6s ease-in-out infinite; }
                .dg-gauge-label { font-weight: 700; font-size: 0.82rem; color: var(--text-color); }
                .dg-gauge-status { font-size: 0.65rem; font-weight: 800; letter-spacing: 1px; }
                @keyframes gaugePulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,51,51,0.35); } 50% { box-shadow: 0 0 0 7px rgba(255,51,51,0); } }
            `}</style>

            <div className="dg-head">
                <div className="dg-title"><ShieldCheck size={16} /> Диагностика запуска</div>
                <button className="configure-btn" onClick={runPreflight} disabled={loadingPre} style={{ height: 30, padding: '0 10px', fontSize: '0.8rem' }}>
                    <RefreshCw size={13} className={loadingPre ? 'spin' : ''} /> Обновить
                </button>
            </div>

            {preflight && (
                <div className="dg-gauges">
                    {preflight.checks.map(c => (
                        <div key={c.id} className="dg-gauge-wrap">
                            <Gauge status={c.status} label={c.label} detail={c.detail} onClick={c.status === 'error' ? () => setSolution(c) : undefined} />
                            <div className="dg-card-detail">{c.detail}</div>
                        </div>
                    ))}
                </div>
            )}

            {preflight && !preflight.can_launch && (
                <div className="dg-banner bad">Есть критические проблемы — запуск почти наверняка упадёт. Исправь красные пункты.</div>
            )}

            <div className="dg-section">
                <div className="dg-row">
                    <button className="configure-btn" onClick={runIntegrity} disabled={loadingInt || !baseVersion}>
                        <ShieldCheck size={14} className={loadingInt ? 'spin' : ''} />
                        {loadingInt ? 'Считаю SHA-1...' : 'Проверить целостность (SHA-1)'}
                    </button>
                    {integrity && repairable.length > 0 && (
                        <button className="save-btn" style={{ flex: '0 0 auto', padding: '8px 14px', background: '#ff9800', color: '#111' }} onClick={repair} disabled={repairing}>
                            <DownloadCloud size={14} /> {repairing ? `Качаю ${repairDone}/${repairTotal}` : `Перекачать (${repairable.length})`}
                        </button>
                    )}
                </div>

                {integrity && integrity.ok && (
                    <div className="dg-banner good">Все файлы целы. Проверено: {integrity.total_checked}</div>
                )}

                {integrity && !integrity.ok && (
                    <>
                        <div className="dg-banner bad">
                            Проблем: {issues.length} (отсутствует {integrity.missing_files.length}, повреждено {integrity.corrupted_files.length}) из {integrity.total_checked}
                        </div>
                        <div className="dg-list">
                            {issues.slice(0, 30).map((it, idx) => (
                                <div key={idx} className="dg-issue" title={it.path}>
                                    <span className={`dg-kind ${it.kind}`}>{it.kind === 'missing' ? 'нет' : it.kind === 'corrupted' ? 'битый' : 'манифест'}</span>
                                    <span style={{ wordBreak: 'break-all' }}>{fileName(it.path)}</span>
                                </div>
                            ))}
                            {issues.length > 30 && <div className="dg-hint">…и ещё {issues.length - 30}</div>}
                        </div>
                        {issues.some(i => !i.url) && (
                            <div className="dg-hint">Файлы без ссылки (манифест) не качаются автоматически — запусти игру один раз, лаунчер скачает их сам.</div>
                        )}
                        {repairing && <div className="dg-progress">Перекачка: {repairDone} / {repairTotal}</div>}
                    </>
                )}

                {!integrity && !loadingInt && (
                    <div className="dg-hint">Глубокая проверка сверяет SHA-1 каждой библиотеки и client.jar с манифестом Mojang/Forge/Fabric/NeoForge.</div>
                )}

            </div>
            <div className="dg-section">
                <div className="dg-title"><Database size={16} /> Обслуживание лаунчера</div>
                <div className="dg-row">
                    <button className="configure-btn" onClick={runDedup} disabled={dedupLoading}>
                        <Database size={14} className={dedupLoading ? 'spin' : ''} />
                        {dedupLoading ? 'Связываю библиотеки...' : 'Дедуплицировать библиотеки'}
                    </button>
                    <button className="configure-btn" onClick={runLauncherCheck} disabled={launcherLoading}>
                        <ShieldCheck size={14} className={launcherLoading ? 'spin' : ''} />
                        {launcherLoading ? 'Проверяю лаунчер...' : 'Проверить целостность лаунчера'}
                    </button>
                    {instanceId && (
                        <button className="configure-btn" onClick={() => setShowQr(true)}>
                            <QrCode size={14} /> QR-профиль
                        </button>
                    )}
                    <button className="configure-btn" onClick={async () => {
                        setReportLoading(true);
                        try {
                            const path = await invoke<string>('generate_diagnostics_report', { version: baseVersion, loader: loader || 'Vanilla', ram, instanceId: instanceId ?? null, javaPath: javaPath || null });
                            await invoke('open_path', { path });
                            showAlert(`Отчёт сохранён: ${path}`, 'success');
                        } catch (e) {
                            showAlert(`Ошибка отчёта: ${e}`, 'error');
                        } finally {
                            setReportLoading(false);
                        }
                    }} disabled={reportLoading}>
                        <FileText size={14} className={reportLoading ? 'spin' : ''} /> {reportLoading ? 'Формирую отчёт...' : 'HTML-отчёт для саппорта'}
                    </button>
                </div>
                {dedup && (
                    <div className="dg-banner good">
                        Сканировано: {dedup.scanned}, уникальных JAR: {dedup.unique}, связано: {dedup.linked}, пропущено: {dedup.skipped}. Экономия: {(dedup.saved_bytes / 1024 / 1024).toFixed(1)} МБ.
                    </div>
                )}
                {launcherCheck && (
                    <div className={`dg-banner ${launcherCheck.ok ? 'good' : 'bad'}`}>
                        {launcherCheck.ok ? 'Лаунчер и sidecar соответствуют эталону.' : 'Файлы лаунчера отличаются от эталона.'}
                    </div>
                )}
                {launcherCheck && (
                    <div className="dg-list">
                        {launcherCheck.checks.map((c, idx) => (
                            <div key={idx} className="dg-issue" title={c.path}>
                                <StatusIcon status={c.status} />
                                <span><b>{c.label}:</b> {c.detail}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            {instanceId && (
                <ProfileQrModal open={showQr} instanceId={instanceId} onClose={() => setShowQr(false)} showAlert={showAlert} />
            )}
            {solution && (
                <div className="modal-overlay" style={{ zIndex: 9600, position: 'fixed', inset: 0 }} onClick={() => setSolution(null)}>
                    <div className="modal-content" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}><Activity size={20}/> Решение: {solution.label}</h3>
                        <p style={{ opacity: 0.85 }}>{solution.detail}</p>
                        <div className="dg-banner bad" style={{ marginBottom: 12 }}>{solutions[solution.id] || 'Проверьте параметры запуска и повторите pre-flight.'}</div>
                        <div className="modal-actions">
                            <button className="save-btn" onClick={() => { invoke('open_error_site').catch(() => {}); }}>Открыть бестиарий</button>
                            <button className="default-btn" onClick={() => setSolution(null)}>Понятно</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}