import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Volume2, Download, RefreshCw, CheckCircle2, AlertTriangle, FileSearch, Eraser, ListTree, Package } from "lucide-react";

interface Props {
    defaultVersion?: string;
    instanceId?: string | null;
    showAlert?: (msg: string, type?: "info" | "error" | "success", title?: string) => void;
}

interface AssetStatus {
    version: string;
    index_id: string;
    index_present: boolean;
    expected: number;
    present: number;
    missing: number;
    assets_dir: string;
    version_json: string;
}

export function SoundRepair({ defaultVersion = "", instanceId = null, showAlert }: Props) {
    const [version, setVersion] = useState(defaultVersion);
    const [status, setStatus] = useState<AssetStatus | null>(null);
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState("");
    const [logReport, setLogReport] = useState<any>(null);
    const [versions, setVersions] = useState<string[]>([]);
    const [debugInfo, setDebugInfo] = useState<any>(null);

    useEffect(() => {
        if (defaultVersion) setVersion(defaultVersion);
    }, [defaultVersion]);

    useEffect(() => {
        invoke<string[]>("get_installed_versions")
            .then(list => {
                const sorted = (list || []).slice().sort();
                setVersions(sorted);
                setVersion(current => current || defaultVersion || sorted[0] || "");
            })
            .catch(() => {});
    }, [defaultVersion]);

    useEffect(() => {
        const unlisten = listen<{ version: string; percent: number; done: number; total: number }>("asset-repair-progress", (event) => {
            setProgress(Math.max(0, Math.min(100, event.payload.percent || 0)));
            setMessage(`${event.payload.done} / ${event.payload.total} файлов`);
        });
        return () => { unlisten.then(fn => fn()); };
    }, []);

    const verify = async () => {
        if (!version.trim()) {
            showAlert?.("Укажите версию, например 1.21.1", "error");
            return;
        }
        setBusy(true);
        setMessage("Проверяю ассеты...");
        try {
            const data = await invoke<AssetStatus>("verify_minecraft_assets", {
                version: version.trim(),
                instanceId: instanceId || null
            });
            setStatus(data);
            setMessage(data.missing === 0
                ? `Все ${data.expected} файлов звуков на месте`
                : `Не хватает ${data.missing} из ${data.expected} файлов`);
        } catch (e) {
            setStatus(null);
            setMessage(String(e));
            showAlert?.(String(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const repair = async () => {
        if (!version.trim()) {
            showAlert?.("Укажите версию, например 1.21.1", "error");
            return;
        }
        setBusy(true);
        setProgress(0);
        setMessage("Скачиваю индекс ассетов...");
        try {
            const report = await invoke<{ total: number; downloaded: number; skipped: number; failed: number; bytes: number; index_id: string }>(
                "repair_minecraft_assets",
                { version: version.trim(), instanceId: instanceId || null }
            );
            const mb = (report.bytes / 1024 / 1024).toFixed(1);
            setProgress(100);
            setMessage(`Готово: скачано ${report.downloaded}, уже было ${report.skipped}, ошибок ${report.failed} (${mb} МБ)`);
            showAlert?.(`Звуки Minecraft восстановлены: ${report.downloaded} новых файлов`, "success", "Ассеты");
            verify();
        } catch (e) {
            setMessage(String(e));
            showAlert?.(String(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const checkLog = async () => {
        setBusy(true);
        try {
            const data = await invoke<any>("diagnose_minecraft_sound", { instanceId: instanceId || null, version: version.trim() || null });
            setLogReport(data);
        } catch (e) {
            setMessage(String(e));
        } finally {
            setBusy(false);
        }
    };

    const resetNatives = async () => {
        if (!version.trim()) {
            showAlert?.("Укажите версию, например 1.21.1", "error");
            return;
        }
        setBusy(true);
        try {
            const text = await invoke<string>("reset_minecraft_natives", {
                version: version.trim(),
                instanceId: instanceId || null
            });
            setMessage(text);
            showAlert?.(text, "success", "Natives");
        } catch (e) {
            setMessage(String(e));
            showAlert?.(String(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const repairIndexes = async () => {
        setBusy(true);
        setMessage("Скачиваю индексы ассетов для всех версий...");
        try {
            const report = await invoke<any>("repair_all_asset_indexes");
            const list = (report.downloaded || []).join(", ");
            setMessage(
                `Проверено версий: ${report.checked}. Скачано индексов: ${report.downloaded?.length || 0}` +
                (list ? ` (${list})` : "") +
                `. Уже было: ${report.already}. Ошибок: ${report.failed?.length || 0}`
            );
            showAlert?.("Индексы ассетов обновлены", "success", "Звук Minecraft");
        } catch (e) {
            setMessage(String(e));
            showAlert?.(String(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const extractNatives = async () => {
        if (!version.trim()) {
            showAlert?.("Выберите версию", "error");
            return;
        }
        setBusy(true);
        setMessage("Распаковываю библиотеки в ASCII-папку...");
        try {
            const text = await invoke<string>("repair_natives", {
                version: version.trim(),
                instanceId: instanceId || null
            });
            setMessage(text);
            showAlert?.(text, "success", "Natives");
        } catch (e) {
            setMessage(String(e));
            showAlert?.(String(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const showPaths = async () => {
        setBusy(true);
        try {
            const data = await invoke<any>("debug_asset_paths");
            setDebugInfo(data);
        } catch (e) {
            setMessage(String(e));
        } finally {
            setBusy(false);
        }
    };

    const ok = status && status.missing === 0 && status.expected > 0;

    return (
        <div className="sound-repair">
            <div className="sound-repair-head">
                <Volume2 size={16} />
                <b>Звук Minecraft</b>
                <span className="dg-hint">Ассеты со звуками лежат в .minecraft/assets</span>
            </div>

            <div className="sound-repair-row">
                {versions.length > 0 ? (
                    <select
                        className="text-input"
                        value={version}
                        onChange={(event) => setVersion(event.target.value)}
                        disabled={busy}
                    >
                        {versions.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                ) : (
                    <input
                        className="text-input"
                        placeholder="Версия, например 1.21.1"
                        value={version}
                        onChange={(event) => setVersion(event.target.value)}
                        disabled={busy}
                    />
                )}
                <button className="configure-btn" disabled={busy} onClick={verify}>
                    <RefreshCw size={15} /> Проверить
                </button>
                <button className="save-btn" disabled={busy} onClick={repair}>
                    <Download size={15} /> Перекачать звуки
                </button>
                <button className="configure-btn" disabled={busy} onClick={checkLog}>
                    <FileSearch size={15} /> Лог игры
                </button>
                <button className="configure-btn" disabled={busy} onClick={resetNatives}>
                    <Eraser size={15} /> Сбросить natives
                </button>
                <button className="configure-btn" disabled={busy} onClick={repairIndexes}>
                    <ListTree size={15} /> Починить индексы (все версии)
                </button>
                <button className="save-btn" disabled={busy} onClick={extractNatives}>
                    <Package size={15} /> Распаковать natives
                </button>
                <button className="configure-btn" disabled={busy} onClick={showPaths}>
                    <FileSearch size={15} /> Показать пути
                </button>
            </div>

            {busy && (
                <div className="progress-bar-sweep" style={{ marginTop: 10 }}>
                    <div className="progress-bar-sweep-fill" style={{ width: `${progress}%` }}>
                        <span className="progress-bar-sweep-shine" />
                    </div>
                </div>
            )}

            {message && (
                <div className={`sound-repair-msg ${ok ? "ok" : status ? "warn" : ""}`}>
                    {ok ? <CheckCircle2 size={14} /> : status ? <AlertTriangle size={14} /> : null}
                    {message}
                </div>
            )}

            {logReport && (
                <div className="sound-repair-log">
                    <div className="sound-repair-verdict">
                        {logReport.openal_ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                        {logReport.verdict}
                    </div>
                    {(logReport.findings || []).map((line: string, index: number) => (
                        <div key={index} className="sound-repair-logline">{line}</div>
                    ))}
                    <div className="dg-hint" style={{ marginTop: 6 }}>{logReport.log_path}</div>
                </div>
            )}

            {debugInfo && (
                <div className="sound-repair-log">
                    <div className="sound-repair-verdict">Пути, которые видит лаунчер</div>
                    <div className="sound-repair-logline">APPDATA: {debugInfo.appdata}</div>
                    <div className="sound-repair-logline">.minecraft: {debugInfo.minecraft_dir}</div>
                    <div className="sound-repair-logline">assets: {debugInfo.assets_dir}</div>
                    {(debugInfo.versions || []).map((item: any) => (
                        <div key={item.version} className="sound-repair-logline">
                            {item.version} → индекс {item.index_id || "?"} {item.index_present ? "✓ есть" : "✗ НЕТ"}
                        </div>
                    ))}
                </div>
            )}

            {status && (
                <div className="sound-repair-stats">
                    <span>Индекс: <b>{status.index_id}</b></span>
                    <span>Файлов: <b>{status.present} / {status.expected}</b></span>
                    <span>Папка: <b>{status.assets_dir}</b></span>
                </div>
            )}
        </div>
    );
}

export default SoundRepair;
