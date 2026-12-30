import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, HardDrive, RefreshCw, Trash2 } from "lucide-react";

interface ProcessMemory {
    pid: number;
    name: string;
    memory_mb: number;
    cpu: number;
}

interface MemoryReport {
    processes: ProcessMemory[];
    total_mb: number;
    own_mb: number;
    process_count: number;
}

interface StorageEntry {
    key: string;
    kb: number;
}

function storageBreakdown(): StorageEntry[] {
    const entries: StorageEntry[] = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            const value = localStorage.getItem(key) || "";
            entries.push({ key, kb: (value.length * 2) / 1024 });
        }
    } catch {}
    return entries.sort((a, b) => b.kb - a.kb).slice(0, 8);
}

export function MemoryPanel() {
    const [report, setReport] = useState<MemoryReport | null>(null);
    const [storage, setStorage] = useState<StorageEntry[]>([]);
    const [heap, setHeap] = useState<number>(0);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");

    const refresh = async () => {
        setBusy(true);
        try {
            const data = await invoke<MemoryReport>("get_launcher_memory");
            setReport(data);
            setStorage(storageBreakdown());
            const perf = (performance as any).memory;
            setHeap(perf ? perf.usedJSHeapSize / 1024 / 1024 : 0);
        } catch (e) {
            setMessage(String(e));
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        refresh();
    }, []);

    const clearCaches = async () => {
        setBusy(true);
        try {
            const text = await invoke<string>("clear_launcher_caches");
            setMessage(text);
            refresh();
        } catch (e) {
            setMessage(String(e));
        } finally {
            setBusy(false);
        }
    };

    const totalStorage = storage.reduce((sum, entry) => sum + entry.kb, 0);

    return (
        <div className="memory-panel">
            <div className="memory-head">
                <Activity size={16} />
                <b>Память лаунчера</b>
                <button className="configure-btn" disabled={busy} onClick={refresh} style={{ marginLeft: "auto" }}>
                    <RefreshCw size={14} /> Обновить
                </button>
                <button className="configure-btn" disabled={busy} onClick={clearCaches}>
                    <Trash2 size={14} /> Очистить кэш
                </button>
            </div>

            {report && (
                <>
                    <div className="memory-total">
                        <div>
                            <span>Всего процессов</span>
                            <b>{report.total_mb.toFixed(0)} МБ</b>
                        </div>
                        <div>
                            <span>Процессов</span>
                            <b>{report.process_count}</b>
                        </div>
                        <div>
                            <span>JS-куча</span>
                            <b>{heap.toFixed(0)} МБ</b>
                        </div>
                        <div>
                            <span>localStorage</span>
                            <b>{totalStorage.toFixed(1)} КБ</b>
                        </div>
                    </div>

                    <div className="memory-list">
                        {report.processes.map(process => (
                            <div key={process.pid} className="memory-row">
                                <span className="memory-name">{process.name}</span>
                                <span className="memory-pid">PID {process.pid}</span>
                                <div className="memory-bar">
                                    <i style={{ width: `${Math.min(100, (process.memory_mb / Math.max(1, report.total_mb)) * 100)}%` }} />
                                </div>
                                <b>{process.memory_mb.toFixed(0)} МБ</b>
                            </div>
                        ))}
                    </div>

                    <div className="memory-storage">
                        <div className="memory-storage-title"><HardDrive size={13} /> Крупнейшие записи настроек</div>
                        {storage.map(entry => (
                            <div key={entry.key} className="memory-row">
                                <span className="memory-name">{entry.key}</span>
                                <b>{entry.kb.toFixed(1)} КБ</b>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {message && <div className="sound-repair-msg">{message}</div>}
        </div>
    );
}

export default MemoryPanel;
