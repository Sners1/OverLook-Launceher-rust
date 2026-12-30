import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Search, ArrowDown, RefreshCw, AlertTriangle, X } from "lucide-react";

type Sev = 'fatal' | 'error' | 'warn' | 'info';
type Filter = 'all' | 'warn' | 'error' | 'fatal';

interface Props {
    text: string;
    height?: number | string;
    emptyText?: string;
    onRefresh?: () => void;
}

function classify(line: string): Sev {
    const u = line.toUpperCase();
    if (u.includes('[FATAL]') || u.includes('FATAL')) return 'fatal';
    if (u.includes('[ERROR]') || u.includes('ERROR') || u.includes('EXCEPTION')) return 'error';
    if (u.includes('[WARN]') || u.includes('WARN')) return 'warn';
    return 'info';
}

const sevClass: Record<Sev, string> = {
    fatal: 'log-fatal',
    error: 'log-error',
    warn: 'log-warn',
    info: 'log-info'
};

export function LiveConsole({ text, height = '100%', emptyText = 'Пусто (лог появится после запуска игры)', onRefresh }: Props) {
    const [filter, setFilter] = useState<Filter>('all');
    const [query, setQuery] = useState('');
    const [autoScroll, setAutoScroll] = useState(true);
    const [copied, setCopied] = useState<string | null>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const copyTimer = useRef<any>(null);

    const allRows = useMemo(() => {
        if (!text) return [] as { text: string; i: number; sev: Sev }[];
        return text.split('\n').map((line, i) => ({ text: line, i, sev: classify(line) }));
    }, [text]);

    const counts = useMemo(() => {
        let error = 0, warn = 0, fatal = 0;
        for (const r of allRows) {
            if (r.sev === 'fatal') { fatal++; error++; }
            else if (r.sev === 'error') error++;
            else if (r.sev === 'warn') warn++;
        }
        return { error, warn, fatal, total: allRows.length };
    }, [allRows]);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return allRows.filter(r => {
            if (filter === 'warn' && r.sev !== 'warn') return false;
            if (filter === 'error' && r.sev !== 'error' && r.sev !== 'fatal') return false;
            if (filter === 'fatal' && r.sev !== 'fatal') return false;
            if (q && !r.text.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [allRows, filter, query]);

    useEffect(() => {
        if (!autoScroll) return;
        const el = boxRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [rows.length, autoScroll]);

    useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

    const handleScroll = () => {
        const el = boxRef.current;
        if (!el) return;
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        setAutoScroll(atBottom);
    };

    const flashCopied = (kind: string) => {
        setCopied(kind);
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(null), 1600);
    };

    const copyAll = async () => {
        try { await navigator.clipboard.writeText(text); flashCopied('all'); } catch {}
    };

    const copyErrors = async () => {
        const errs = allRows.filter(r => r.sev === 'error' || r.sev === 'fatal').map(r => r.text).join('\n');
        try { await navigator.clipboard.writeText(errs); flashCopied('errors'); } catch {}
    };

    const jumpToError = () => {
        const target = rows.find(r => r.sev === 'error' || r.sev === 'fatal');
        if (!target || !boxRef.current) return;
        setAutoScroll(false);
        const node = boxRef.current.querySelector(`[data-li="${target.i}"]`);
        if (node) node.scrollIntoView({ block: 'center' });
    };

    const scrollBottom = () => {
        const el = boxRef.current;
        if (el) el.scrollTop = el.scrollHeight;
        setAutoScroll(true);
    };

    const renderLine = (line: string) => {
        const q = query.trim();
        if (!q) return line;
        const lower = line.toLowerCase();
        const ql = q.toLowerCase();
        const parts: React.ReactNode[] = [];
        let pos = 0;
        let key = 0;
        while (true) {
            const idx = lower.indexOf(ql, pos);
            if (idx === -1) {
                parts.push(line.slice(pos));
                break;
            }
            if (idx > pos) parts.push(line.slice(pos, idx));
            parts.push(<mark key={key++} className="lc-mark">{line.slice(idx, idx + q.length)}</mark>);
            pos = idx + q.length;
        }
        return parts;
    };

    const chip = (id: Filter, label: string, count?: number) => (
        <button
            className={`lc-chip ${filter === id ? 'active' : ''} lc-chip-${id}`}
            onClick={() => setFilter(id)}
        >
            {label}{typeof count === 'number' ? ` · ${count}` : ''}
        </button>
    );

    return (
        <div className="lc-root" style={{ height }}>
            <style>{`
                .lc-root { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
                .lc-toolbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
                .lc-chip {
                    background: var(--bg-color);
                    border: 1px solid var(--border-color);
                    color: var(--text-color);
                    padding: 4px 10px;
                    border-radius: 999px;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: background 0.15s, border-color 0.15s, color 0.15s;
                }
                .lc-chip:hover { border-color: var(--primary-color); }
                .lc-chip.active { background: var(--primary-color); color: var(--btn-text); border-color: var(--primary-color); }
                .lc-chip-warn.active { background: #ff9800; border-color: #ff9800; color: #111; }
                .lc-chip-error.active { background: #ff3333; border-color: #ff3333; color: #fff; }
                .lc-chip-fatal.active { background: #b71c1c; border-color: #b71c1c; color: #fff; }
                .lc-search {
                    display: flex; align-items: center; gap: 6px;
                    background: var(--input-bg);
                    border: 1px solid var(--border-color);
                    border-radius: 8px;
                    padding: 4px 8px;
                    flex: 1; min-width: 140px;
                }
                .lc-search input {
                    background: transparent; border: none; outline: none;
                    color: var(--input-text); font-size: 0.85rem; width: 100%;
                }
                .lc-search button { background: none; border: none; color: var(--text-muted); cursor: pointer; display: flex; }
                .lc-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
                .lc-btn {
                    display: inline-flex; align-items: center; gap: 5px;
                    background: var(--panel-hover);
                    border: 1px solid var(--border-color);
                    color: var(--text-color);
                    padding: 4px 10px; border-radius: 6px;
                    font-size: 0.75rem; font-weight: 600; cursor: pointer;
                    transition: background 0.15s, border-color 0.15s;
                }
                .lc-btn:hover { border-color: var(--primary-color); }
                .lc-btn.danger { color: #ff6b6b; }
                .lc-auto { display: inline-flex; align-items: center; gap: 5px; font-size: 0.75rem; color: var(--text-muted); cursor: pointer; user-select: none; }
                .lc-auto input { width: 14px; height: 14px; cursor: pointer; }
                .lc-stats { font-size: 0.72rem; color: var(--text-muted); display: flex; gap: 10px; flex-wrap: wrap; }
                .lc-stats b { color: var(--text-color); }
                .lc-stats .lc-err { color: #ff6b6b; }
                .lc-stats .lc-warn { color: #ffb74d; }
                .lc-mark { background: #ffd43b; color: #111; border-radius: 2px; padding: 0 1px; }
                .lc-box { flex: 1; min-height: 120px; }
                .lc-empty { opacity: 0.5; text-align: center; padding: 20px 0; }
            `}</style>

            <div className="lc-toolbar">
                {chip('all', 'Все', counts.total)}
                {chip('warn', 'WARN', counts.warn)}
                {chip('error', 'ERROR', counts.error)}
                {chip('fatal', 'FATAL', counts.fatal)}
                <div className="lc-search">
                    <Search size={14} />
                    <input
                        type="text"
                        placeholder="Поиск в логе..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    {query && <button onClick={() => setQuery('')} title="Очистить"><X size={14} /></button>}
                </div>
            </div>

            <div className="lc-actions">
                <button className="lc-btn" onClick={copyAll}><Copy size={13} /> {copied === 'all' ? 'Скопировано' : 'Копировать всё'}</button>
                <button className="lc-btn danger" onClick={copyErrors} disabled={counts.error === 0}><AlertTriangle size={13} /> {copied === 'errors' ? 'Скопировано' : 'Только ошибки'}</button>
                {counts.error > 0 && <button className="lc-btn danger" onClick={jumpToError}>К первой ошибке</button>}
                <button className="lc-btn" onClick={scrollBottom}><ArrowDown size={13} /> Вниз</button>
                {onRefresh && <button className="lc-btn" onClick={onRefresh}><RefreshCw size={13} /> Обновить</button>}
                <label className="lc-auto">
                    <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} />
                    Автоскролл
                </label>
            </div>

            <div className="lc-stats">
                <span>Строк: <b>{rows.length}</b>{rows.length !== counts.total ? ` / ${counts.total}` : ''}</span>
                <span className="lc-err">Ошибок: <b>{counts.error}</b></span>
                <span className="lc-warn">Warn: <b>{counts.warn}</b></span>
            </div>

            <div ref={boxRef} className="log-container lc-box" onScroll={handleScroll}>
                {rows.length === 0 ? (
                    <div className="lc-empty">{text ? 'Ничего не найдено по фильтрам' : emptyText}</div>
                ) : (
                    rows.map(r => (
                        <div key={r.i} data-li={r.i} className={`log-line ${sevClass[r.sev]}`}>
                            {renderLine(r.text)}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}