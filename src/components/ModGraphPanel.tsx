import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import type { ModGraph, ModGraphNode } from "../types";

interface Props {
    open: boolean;
    instanceId: string;
    onClose: () => void;
    onOpenBestiary: () => void;
}

export function ModGraphPanel({ open, instanceId, onClose, onOpenBestiary }: Props) {
    const [graph, setGraph] = useState<ModGraph | null>(null);
    const [icons, setIcons] = useState<Record<string, string>>({});
    const [focusId, setFocusId] = useState<string | null>(null);
    const [history, setHistory] = useState<string[]>([]);
    const [query, setQuery] = useState("");
    const [sideQuery, setSideQuery] = useState("");
    const [overviewScroll, setOverviewScroll] = useState(0);
    const [sideScroll, setSideScroll] = useState(0);
    const [loading, setLoading] = useState(false);
    const svgRef = useRef<SVGSVGElement | null>(null);

    useEffect(() => {
        if (!open) return;
        setGraph(null);
        setFocusId(null);
        setHistory([]);
        setIcons({});
        setQuery("");
        setLoading(true);
        invoke<ModGraph>("get_mod_graph", { instanceId })
            .then((data) => {
                setGraph(data);
                const degree: Record<string, number> = {};
                data.nodes.forEach((node) => { degree[node.id] = 0; });
                data.edges.forEach((edge) => {
                    degree[edge.from] = (degree[edge.from] || 0) + 1;
                    degree[edge.to] = (degree[edge.to] || 0) + 1;
                });
                const hub = data.nodes.slice().sort((a, b) => (degree[b.id] || 0) - (degree[a.id] || 0))[0];
                setFocusId(hub ? hub.id : null);
                data.nodes.forEach((node) => {
                    invoke<string | null>("get_mod_icon", { instanceId, filename: node.filename })
                        .then((icon) => { if (icon) setIcons(prev => ({ ...prev, [node.id]: icon })); })
                        .catch(() => {});
                });
            })
            .catch(() => setGraph({ nodes: [], edges: [] }))
            .finally(() => setLoading(false));
    }, [open, instanceId]);

    const navigateTo = (id: string | null) => {
        setFocusId(current => {
            if (current && id && current !== id) {
                setHistory(prev => [...prev.slice(-49), current]);
            }
            return id;
        });
        setSideQuery("");
        setSideScroll(0);
    };

    const goBack = () => {
        setHistory(prev => {
            if (prev.length === 0) return prev;
            const next = prev.slice(0, -1);
            setFocusId(prev[prev.length - 1]);
            return next;
        });
        setSideQuery("");
        setSideScroll(0);
    };

    const nodeMap = useMemo(() => {
        const map: Record<string, ModGraphNode> = {};
        graph?.nodes.forEach((node) => { map[node.id] = node; });
        return map;
    }, [graph]);

    const focus = focusId ? nodeMap[focusId] : null;
    const focusEdges = useMemo(() => {
        if (!graph || !focusId) return [];
        return graph.edges.filter((edge) => edge.from === focusId || edge.to === focusId);
    }, [graph, focusId]);
    const dependencies = focusEdges.filter((edge) => edge.from === focusId && edge.kind === "dependency");
    const dependents = focusEdges.filter((edge) => edge.to === focusId && edge.kind === "dependency");
    const conflicts = focusEdges.filter((edge) => edge.kind === "conflict");
    const filteredNodes = useMemo(() => (graph?.nodes || []).filter((node) => {
        const text = query.trim().toLowerCase();
        return !text || node.name.toLowerCase().includes(text) || node.id.toLowerCase().includes(text);
    }), [graph, query]);
    const conflictEdges = useMemo(() => graph?.edges.filter((edge) => edge.kind === "conflict") || [], [graph]);

    const overviewRowHeight = 42;
    const overviewVisible = Math.ceil(420 / overviewRowHeight) + 4;
    const overviewStart = Math.max(0, Math.floor(overviewScroll / overviewRowHeight) - 2);
    const overviewSlice = filteredNodes.slice(overviewStart, overviewStart + overviewVisible);

    const sideFilter = (id: string) => {
        const text = sideQuery.trim().toLowerCase();
        if (!text) return true;
        return (nodeMap[id]?.name || id).toLowerCase().includes(text);
    };
    const dependenciesFiltered = dependencies.filter((edge) => sideFilter(edge.to));
    const dependentsFiltered = dependents.filter((edge) => sideFilter(edge.from));
    const conflictsFiltered = conflicts.filter((edge) => sideFilter(edge.from === focusId ? edge.to : edge.from));
    const sideRowHeight = 34;
    const sideVisible = Math.ceil(240 / sideRowHeight) + 2;
    const sideStart = Math.max(0, Math.floor(sideScroll / sideRowHeight) - 1);

    const renderSideList = (items: { key: string; id: string; conflict?: boolean }[]) => {
        const start = sideStart;
        const slice = items.slice(start, start + sideVisible);
        return (
            <div className="graph-chip-row graph-chip-scroll" style={{ maxHeight: 240, overflowY: 'auto', position: 'relative' }} onScroll={(event) => setSideScroll(event.currentTarget.scrollTop)}>
                {items.length === 0 && <span className="graph-empty">Пусто.</span>}
                <div style={{ height: items.length * sideRowHeight, position: 'relative', width: '100%' }}>
                    {slice.map((item, index) => (
                        <span key={item.key} className={`graph-chip ${item.conflict ? 'conflict' : ''}`} style={{ position: 'absolute', top: (start + index) * sideRowHeight, left: 0, right: 0, height: sideRowHeight - 4, display: 'flex', alignItems: 'center' }} onClick={() => navigateTo(item.id)}>
                            {nodeMap[item.id]?.name || item.id}
                        </span>
                    ))}
                </div>
            </div>
        );
    };

    if (!open) return null;

    const width = 900;
    const height = 620;
    const cx = width / 2;
    const cy = height / 2;

    const neighbors: { node: ModGraphNode; kind: string; dx: number; dy: number; x: number; y: number }[] = [];
    if (focus) {
        const ring = [...dependencies.map((edge) => ({ id: edge.to, kind: "dependency" })), ...dependents.map((edge) => ({ id: edge.from, kind: "dependent" })), ...conflicts.map((edge) => ({ id: edge.from === focus.id ? edge.to : edge.from, kind: "conflict" }))];
        const unique = new Map<string, string>();
        ring.forEach((item) => { if (item.id !== focus.id) unique.set(item.id, item.kind); });
        const list = Array.from(unique.entries());
        const radiusX = Math.min(340, 170 + list.length * 12);
        const radiusY = Math.min(230, 130 + list.length * 8);
        list.forEach(([id, kind], index) => {
            const angle = (Math.PI * 2 * index) / Math.max(1, list.length) - Math.PI / 2;
            const x = cx + Math.cos(angle) * radiusX;
            const y = cy + Math.sin(angle) * radiusY;
            neighbors.push({ node: nodeMap[id], kind, dx: x - cx, dy: y - cy, x, y });
        });
    }

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9500 }} onMouseDown={onClose}>
            <div className="graph-modal" onMouseDown={(e) => e.stopPropagation()}>
                <style>{`
                    .graph-modal { width: min(1240px, 96vw); height: min(780px, 92vh); display: flex; flex-direction: column; background: linear-gradient(145deg, rgba(16,26,34,.97), rgba(8,13,19,.98)); border: 1px solid rgba(120,180,210,.2); border-radius: 22px; box-shadow: 0 30px 90px rgba(0,0,0,.65); overflow: hidden; color: #dceaf3; }
                    .graph-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 20px; border-bottom: 1px solid rgba(120,180,210,.14); }
                    .graph-head h2 { margin: 0; font-size: 1.1rem; }
                    .graph-head p { margin: 4px 0 0; color: #8fa9b8; font-size: .76rem; }
                    .graph-head-tools { display: flex; align-items: center; gap: 8px; }
                    .graph-search { width: 210px; padding: 7px 10px; border-radius: 9px; border: 1px solid rgba(120,180,210,.24); background: rgba(5,10,15,.75); color: #dceaf3; font-size: .8rem; }
                    .graph-close { width: 32px; height: 32px; border-radius: 9px; border: 1px solid rgba(120,180,210,.22); background: rgba(255,255,255,.05); color: #dceaf3; cursor: pointer; font-size: 1.1rem; }
                    .graph-body { flex: 1; display: flex; min-height: 0; }
                    .graph-canvas { position: relative; flex: 1; min-width: 0; background: radial-gradient(circle at 50% 50%, rgba(103,215,255,.075), transparent 58%), #070b10; }
                    .graph-canvas svg { display: block; width: 100%; height: 100%; }
                    .graph-legend { position: absolute; left: 14px; top: 12px; display: flex; gap: 14px; padding: 7px 11px; border: 1px solid rgba(120,180,210,.16); border-radius: 9px; background: rgba(8,13,19,.85); font-size: .7rem; color: #9fb6c4; }
                    .graph-legend span { display: flex; align-items: center; gap: 6px; }
                    .graph-legend i { width: 18px; height: 2px; display: inline-block; border-radius: 2px; }
                    .graph-side { width: 320px; flex-shrink: 0; border-left: 1px solid rgba(120,180,210,.14); padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; background: rgba(9,15,21,.85); }
                    .graph-side-title { font-size: .7rem; text-transform: uppercase; letter-spacing: 1.4px; color: #67d7ff; font-weight: 800; margin-top: 2px; }
                    .graph-node-card { display: flex; gap: 11px; align-items: center; padding: 10px; border: 1px solid rgba(120,180,210,.16); border-radius: 12px; background: rgba(255,255,255,.035); }
                    .graph-node-card img, .graph-fallback { width: 42px; height: 42px; border-radius: 9px; object-fit: cover; background: rgba(103,215,255,.1); display: grid; place-items: center; color: #67d7ff; font-weight: 800; }
                    .graph-node-card b { display: block; font-size: .86rem; line-height: 1.25; }
                    .graph-node-card span { color: #8fa9b8; font-size: .7rem; }
                    .graph-file { color: #7f97a6; font-size: .7rem; word-break: break-all; }
                    .graph-chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
                    .graph-chip { padding: 4px 8px; border-radius: 7px; border: 1px solid rgba(120,180,210,.18); background: rgba(103,215,255,.07); color: #dceaf3; font-size: .7rem; cursor: pointer; }
                    .graph-chip:hover { border-color: rgba(103,215,255,.5); }
                    .graph-chip.conflict { border-color: rgba(255,90,90,.42); background: rgba(255,90,90,.12); color: #ff9a9a; }
                    .graph-empty { color: #8fa9b8; font-size: .78rem; line-height: 1.55; }
                    .graph-bestiary { margin-top: auto; padding: 8px 10px; border-radius: 9px; border: 1px solid rgba(103,215,255,.3); background: rgba(103,215,255,.08); color: #67d7ff; font-size: .75rem; font-weight: 700; cursor: pointer; }
                    .graph-node-label { fill: #cfe3ee; font-size: 10px; font-weight: 600; text-anchor: middle; }
                    .graph-focus-label { fill: #ffffff; font-size: 12px; font-weight: 700; text-anchor: middle; }
                    .graph-overview { position: absolute; inset: 52px 16px 16px; overflow-y: auto; }
                    .graph-overview button { display: flex; align-items: center; gap: 8px; padding: 8px 11px; border-radius: 10px; border: 1px solid rgba(120,180,210,.2); background: rgba(255,255,255,.04); color: #dceaf3; cursor: pointer; box-sizing: border-box; }
                    .graph-chip-scroll { max-height: 240px; overflow-y: auto; }
                    .graph-back { padding: 5px 9px; border-radius: 8px; border: 1px solid rgba(120,180,210,.24); background: rgba(255,255,255,.05); color: #dceaf3; cursor: pointer; font-size: .76rem; }
                `}</style>
                <div className="graph-head">
                    <div>
                        <h2>Граф зависимостей</h2>
                        <p>{graph?.nodes.length || 0} модов · {graph?.edges.filter(e => e.kind === "dependency").length || 0} зависимостей · {conflictEdges.length} конфликтов</p>
                    </div>
                    <div className="graph-head-tools">
                        <input className="graph-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти мод..." />
                        <button className="graph-close" onClick={onClose}>×</button>
                    </div>
                </div>
                <div className="graph-body">
                    <div className="graph-canvas">
                        <div className="graph-legend">
                            <span><i style={{ background: '#67d7ff' }} /> зависимость</span>
                            <span><i style={{ background: '#ff5a5a' }} /> конфликт</span>
                            <span><i style={{ background: 'rgba(120,180,210,.35)' }} /> связь</span>
                        </div>
                        {loading && <div style={{ padding: 24, color: '#8fa9b8' }}>Строю граф...</div>}
                        {!loading && graph && graph.nodes.length === 0 && <div style={{ padding: 24, color: '#8fa9b8' }}>В этой сборке нет модов.</div>}
                        {!loading && graph && graph.nodes.length > 0 && !focus && (
                            <div className="graph-overview" onScroll={(event) => setOverviewScroll(event.currentTarget.scrollTop)}>
                                {filteredNodes.length === 0 && <div className="graph-empty">Ничего не найдено.</div>}
                                <div style={{ height: filteredNodes.length * overviewRowHeight, position: 'relative', width: '100%' }}>
                                    {overviewSlice.map((node, index) => (
                                        <button key={node.id} style={{ position: 'absolute', top: (overviewStart + index) * overviewRowHeight, left: 0, right: 0, height: overviewRowHeight - 6 }} onClick={() => navigateTo(node.id)}>
                                            {icons[node.id] ? <img src={icons[node.id]} alt="" style={{ width: 26, height: 26, borderRadius: 6 }} /> : <span style={{ width: 26, height: 26, display: 'grid', placeItems: 'center', borderRadius: 6, background: 'rgba(103,215,255,.12)' }}>{node.name.slice(0, 2)}</span>}
                                            {node.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {!loading && graph && focus && (
                            <div style={{ position: 'absolute', inset: 0, overflow: 'auto' }}>
                            <svg ref={svgRef} width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" onClick={() => navigateTo(null)}>
                                <defs>
                                    <marker id="graph-arrow-dep" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                        <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(103,215,255,.6)" />
                                    </marker>
                                    <marker id="graph-arrow-conf" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff5a5a" />
                                    </marker>
                                </defs>
                                {neighbors.map((item) => {
                                    const isConflict = item.kind === "conflict";
                                    const target = item.kind === "dependency" ? { x: item.x, y: item.y } : { x: item.x, y: item.y };
                                    return (
                                        <line key={`line-${item.node.id}`} x1={cx} y1={cy} x2={target.x} y2={target.y} stroke={isConflict ? '#ff5a5a' : 'rgba(103,215,255,.42)'} strokeWidth={isConflict ? 2.2 : 1.3} strokeDasharray={isConflict ? undefined : '6 5'} markerEnd={isConflict ? 'url(#graph-arrow-conf)' : 'url(#graph-arrow-dep)'} />
                                    );
                                })}
                                <g>
                                    <circle cx={cx} cy={cy} r={38} fill="#0d1820" stroke="#67d7ff" strokeWidth={3} />
                                    {icons[focus.id] ? <image href={icons[focus.id]} x={cx - 30} y={cy - 30} width={60} height={60} preserveAspectRatio="xMidYMid slice" /> : <text x={cx} y={cy + 4} textAnchor="middle" className="graph-focus-label">{focus.name.slice(0, 2).toUpperCase()}</text>}
                                    <rect x={cx - 110} y={cy + 46} width={220} height={20} rx={10} fill="rgba(8,13,19,.9)" stroke="rgba(120,180,210,.22)" />
                                    <text x={cx} y={cy + 60} className="graph-focus-label">{focus.name.length > 28 ? focus.name.slice(0, 27) + '…' : focus.name}</text>
                                </g>
                                {neighbors.map((item) => (
                                    <g key={item.node.id} transform={`translate(${item.x},${item.y})`} style={{ cursor: 'pointer' }} onClick={(event) => { event.stopPropagation(); setFocusId(item.node.id); }}>
                                        <title>{item.node.name}</title>
                                        <circle r={26} fill="#0d1820" stroke={item.kind === 'conflict' ? '#ff5a5a' : item.kind === 'dependent' ? '#7ef0c4' : '#30566a'} strokeWidth={item.kind === 'conflict' ? 2.4 : 1.5} />
                                        {icons[item.node.id] ? <image href={icons[item.node.id]} x={-21} y={-21} width={42} height={42} preserveAspectRatio="xMidYMid slice" /> : <text y={4} textAnchor="middle" fill="#9fc4d8" fontSize={9}>{item.node.name.slice(0, 2).toUpperCase()}</text>}
                                        <rect x={-70} y={32} width={140} height={18} rx={9} fill="rgba(8,13,19,.88)" stroke="rgba(120,180,210,.16)" />
                                        <text y={45} className="graph-node-label">{item.node.name.length > 21 ? item.node.name.slice(0, 20) + '…' : item.node.name}</text>
                                    </g>
                                ))}
                            </svg>
                            </div>
                        )}
                    </div>
                    <aside className="graph-side">
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button className="graph-back" onClick={goBack} disabled={history.length === 0}>← Назад</button>
                            <button className="graph-back" onClick={() => navigateTo(focusId)}>Обновить</button>
                        </div>
                        <div className="graph-side-title">Информация</div>
                        {!focus && <div className="graph-empty">Выберите мод в списке или кликните по узлу графа.</div>}
                        {focus && (
                            <>
                                <div className="graph-node-card">
                                    {icons[focus.id] ? <img src={icons[focus.id]} alt="" /> : <div className="graph-fallback">{focus.name.slice(0, 2).toUpperCase()}</div>}
                                    <div><b>{focus.name}</b><span>{focus.loader}</span></div>
                                </div>
                                <div className="graph-file">{focus.filename}</div>
                                <input className="graph-search" style={{ width: '100%' }} value={sideQuery} onChange={(event) => setSideQuery(event.target.value)} placeholder="Фильтр списков..." />
                                <div className="graph-side-title">Зависит от · {dependenciesFiltered.length}/{dependencies.length}</div>
                                {renderSideList(dependenciesFiltered.map((edge) => ({ key: `dep-${edge.to}`, id: edge.to })))}
                                <div className="graph-side-title">Зависимые моды · {dependentsFiltered.length}/{dependents.length}</div>
                                {renderSideList(dependentsFiltered.map((edge) => ({ key: `rev-${edge.from}`, id: edge.from })))}
                                <div className="graph-side-title">Конфликты · {conflictsFiltered.length}/{conflicts.length}</div>
                                {renderSideList(conflictsFiltered.map((edge) => {
                                    const otherId = edge.from === focus.id ? edge.to : edge.from;
                                    return { key: `conf-${otherId}`, id: otherId, conflict: true };
                                }))}
                                <button className="graph-bestiary" onClick={onOpenBestiary}>Как исправить конфликты</button>
                            </>
                        )}
                    </aside>
                </div>
            </div>
        </div>,
        document.body
    );
}
