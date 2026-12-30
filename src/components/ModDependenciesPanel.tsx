import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { ArrowLeft, X } from "lucide-react";
import type { ModGraph, ModGraphNode } from "../types";

interface Props {
    open: boolean;
    instanceId: string;
    onClose: () => void;
    onOpenGraph: () => void;
    onOpenBestiary: () => void;
}

export function ModDependenciesPanel({ open, instanceId, onClose, onOpenGraph, onOpenBestiary }: Props) {
    const [graph, setGraph] = useState<ModGraph | null>(null);
    const [icons, setIcons] = useState<Record<string, string>>({});
    const [focusId, setFocusId] = useState<string | null>(null);
    const [history, setHistory] = useState<string[]>([]);
    const [query, setQuery] = useState("");
    const [sideQuery, setSideQuery] = useState("");
    const listRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;
        setGraph(null);
        setFocusId(null);
        setHistory([]);
        setQuery("");
        setSideQuery("");
        invoke<ModGraph>("get_mod_graph", { instanceId })
            .then((data) => {
                setGraph(data);
                data.nodes.forEach((node) => {
                    invoke<string | null>("get_mod_icon", { instanceId, filename: node.filename })
                        .then((icon) => { if (icon) setIcons(prev => ({ ...prev, [node.id]: icon })); })
                        .catch(() => {});
                });
            })
            .catch(() => setGraph({ nodes: [], edges: [] }));
    }, [open, instanceId]);

    const nodeMap = useMemo(() => {
        const map: Record<string, ModGraphNode> = {};
        graph?.nodes.forEach((node) => { map[node.id] = node; });
        return map;
    }, [graph]);

    const navigate = (id: string) => {
        setFocusId(current => {
            if (current && current !== id) setHistory(prev => [...prev.slice(-49), current]);
            return id;
        });
        setSideQuery("");
        listRef.current?.scrollTo({ top: 0 });
    };

    const goBack = () => {
        setHistory(prev => {
            if (prev.length === 0) return prev;
            setFocusId(prev[prev.length - 1]);
            return prev.slice(0, -1);
        });
        setSideQuery("");
    };

    if (!open) return null;

    const focus = focusId ? nodeMap[focusId] : null;
    const edges = focus ? graph?.edges.filter(edge => edge.from === focus.id || edge.to === focus.id) || [] : [];
    const dependencies = edges.filter(edge => edge.from === focus?.id && edge.kind === "dependency").map(edge => edge.to);
    const dependents = edges.filter(edge => edge.to === focus?.id && edge.kind === "dependency").map(edge => edge.from);
    const conflicts = edges.filter(edge => edge.kind === "conflict").map(edge => edge.from === focus?.id ? edge.to : edge.from);
    const unique = (list: string[]) => Array.from(new Set(list));
    const filterList = (list: string[]) => {
        const text = sideQuery.trim().toLowerCase();
        if (!text) return list;
        return list.filter(id => (nodeMap[id]?.name || id).toLowerCase().includes(text));
    };
    const allNodes = (graph?.nodes || []).filter(node => {
        const text = query.trim().toLowerCase();
        return !text || node.name.toLowerCase().includes(text) || node.id.toLowerCase().includes(text);
    });

    const renderNode = (id: string, kind?: string) => {
        const node = nodeMap[id];
        if (!node) return null;
        return (
            <button key={`${kind || 'node'}-${id}`} className={`mod-dep-row ${kind === 'conflict' ? 'conflict' : ''}`} onClick={() => navigate(id)}>
                {icons[id] ? <img src={icons[id]} alt="" /> : <span className="mod-dep-fallback">{node.name.slice(0, 2).toUpperCase()}</span>}
                <span className="mod-dep-name">{node.name}</span>
                <span className="mod-dep-loader">{node.loader}</span>
            </button>
        );
    };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9500 }} onMouseDown={onClose}>
            <div className="dep-modal" onMouseDown={(event) => event.stopPropagation()}>
                <style>{`
                    .dep-modal { width: min(1080px, 96vw); height: min(760px, 92vh); display: flex; flex-direction: column; background: linear-gradient(145deg, rgba(16,26,34,.97), rgba(8,13,19,.98)); border: 1px solid rgba(120,180,210,.2); border-radius: 20px; overflow: hidden; color: #dceaf3; }
                    .dep-head { display: flex; align-items: center; gap: 10px; padding: 14px 18px; border-bottom: 1px solid rgba(120,180,210,.14); }
                    .dep-head h2 { margin: 0; font-size: 1.05rem; flex: 1; }
                    .dep-search { width: 220px; padding: 7px 10px; border-radius: 9px; border: 1px solid rgba(120,180,210,.24); background: rgba(5,10,15,.75); color: #dceaf3; font-size: .8rem; }
                    .dep-btn { padding: 7px 10px; border-radius: 9px; border: 1px solid rgba(120,180,210,.24); background: rgba(255,255,255,.05); color: #dceaf3; cursor: pointer; font-size: .78rem; display: inline-flex; align-items: center; gap: 6px; }
                    .dep-body { flex: 1; display: flex; min-height: 0; }
                    .dep-list { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
                    .dep-side { width: 340px; flex-shrink: 0; border-left: 1px solid rgba(120,180,210,.14); padding: 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; background: rgba(9,15,21,.85); }
                    .dep-section-title { font-size: .7rem; text-transform: uppercase; letter-spacing: 1.2px; color: #67d7ff; font-weight: 800; margin-top: 6px; }
                    .mod-dep-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(120,180,210,.16); background: rgba(255,255,255,.035); color: #dceaf3; cursor: pointer; text-align: left; }
                    .mod-dep-row:hover { border-color: rgba(103,215,255,.45); background: rgba(103,215,255,.08); }
                    .mod-dep-row.conflict { border-color: rgba(255,90,90,.4); }
                    .mod-dep-row img, .mod-dep-fallback { width: 30px; height: 30px; border-radius: 7px; object-fit: cover; background: rgba(103,215,255,.12); display: grid; place-items: center; font-size: .7rem; }
                    .mod-dep-name { flex: 1; font-size: .84rem; }
                    .mod-dep-loader { font-size: .68rem; color: #8fa9b8; }
                    .dep-empty { color: #8fa9b8; font-size: .8rem; padding: 10px; }
                `}</style>
                <div className="dep-head">
                    <button className="dep-btn" onClick={goBack} disabled={history.length === 0}><ArrowLeft size={14}/> Назад</button>
                    <h2>{focus ? focus.name : "Зависимости модов"}</h2>
                    <input className="dep-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти мод..." />
                    <button className="dep-btn" onClick={onOpenGraph}>Граф</button>
                    <button className="dep-btn" onClick={onClose}><X size={14}/></button>
                </div>
                <div className="dep-body">
                    <div className="dep-list" ref={listRef}>
                        {!graph && <div className="dep-empty">Загружаю...</div>}
                        {graph && !focus && (
                            <>
                                <div className="dep-section-title">Все моды · {allNodes.length}</div>
                                {allNodes.map(node => renderNode(node.id, 'all'))}
                                {allNodes.length === 0 && <div className="dep-empty">Ничего не найдено.</div>}
                            </>
                        )}
                        {graph && focus && (
                            <>
                                <div className="dep-section-title">Зависит от · {dependencies.length}</div>
                                {unique(dependencies).length === 0 && <div className="dep-empty">Нет установленных зависимостей.</div>}
                                {unique(dependencies).map(id => renderNode(id, 'dep'))}
                                <div className="dep-section-title">Зависимые моды · {dependents.length}</div>
                                {unique(dependents).length === 0 && <div className="dep-empty">Ничего не зависит.</div>}
                                {unique(dependents).map(id => renderNode(id, 'rev'))}
                                <div className="dep-section-title">Конфликты · {conflicts.length}</div>
                                {unique(conflicts).length === 0 && <div className="dep-empty">Явных конфликтов не объявлено.</div>}
                                {unique(conflicts).map(id => renderNode(id, 'conflict'))}
                            </>
                        )}
                    </div>
                    <aside className="dep-side">
                        <div className="dep-section-title">Фильтр списков</div>
                        <input className="dep-search" style={{ width: '100%' }} value={sideQuery} onChange={(event) => setSideQuery(event.target.value)} placeholder="Имя мода..." />
                        {focus ? (
                            <>
                                <div className="dep-section-title">Текущий мод</div>
                                <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, borderRadius: 10, border: '1px solid rgba(120,180,210,.16)', background: 'rgba(255,255,255,.035)' }}>
                                    {icons[focus.id] ? <img src={icons[focus.id]} alt="" style={{ width: 40, height: 40, borderRadius: 8 }} /> : <span className="mod-dep-fallback">{focus.name.slice(0, 2).toUpperCase()}</span>}
                                    <div><b style={{ fontSize: '.86rem' }}>{focus.name}</b><div style={{ fontSize: '.7rem', color: '#8fa9b8', wordBreak: 'break-all' }}>{focus.filename}</div></div>
                                </div>
                                <div className="dep-section-title">Быстрый переход</div>
                                {filterList(unique(dependencies)).map(id => renderNode(id, 'side-dep'))}
                                {filterList(unique(dependents)).map(id => renderNode(id, 'side-rev'))}
                                {filterList(unique(conflicts)).map(id => renderNode(id, 'side-conflict'))}
                                <button className="dep-btn" style={{ marginTop: 'auto', justifyContent: 'center' }} onClick={onOpenBestiary}>Как исправить конфликты</button>
                            </>
                        ) : (
                            <div className="dep-empty">Выберите мод слева, чтобы перейти к его зависимостям и зависимым модам без открытия графа.</div>
                        )}
                    </aside>
                </div>
            </div>
        </div>,
        document.body
    );
}
