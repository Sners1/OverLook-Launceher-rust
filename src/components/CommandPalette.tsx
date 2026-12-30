import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Search, CornerDownLeft } from "lucide-react";
import type { Instance } from "../types";

interface Props {
    open: boolean;
    instances: Instance[];
    onClose: () => void;
    onOpenSettings: () => void;
    onOpenInstances: () => void;
    onOpenHome: () => void;
    onOpenTools: () => void;
    onOpenAchievements: () => void;
    onLaunchInstance: (inst: Instance) => void;
    onSearchMods: (query: string) => void;
    settings: any;
    onSettingsChange: (next: any) => void;
}

interface Item {
    id: string;
    title: string;
    subtitle?: string;
    run: () => void;
}

export function CommandPalette({ open, instances, onClose, onOpenSettings, onOpenInstances, onOpenHome, onOpenTools, onOpenAchievements, onLaunchInstance, onSearchMods, settings, onSettingsChange }: Props) {
    const [query, setQuery] = useState("");
    const [index, setIndex] = useState(0);

    useEffect(() => {
        if (!open) return;
        setQuery("");
        setIndex(0);
    }, [open]);

    const items = useMemo<Item[]>(() => {
        const base: Item[] = [
            { id: "home", title: "Главное меню", subtitle: "Навигация", run: onOpenHome },
            { id: "instances", title: "Режим сборок", subtitle: "Навигация", run: onOpenInstances },
            { id: "settings", title: "Настройки лаунчера", subtitle: "Настройки", run: onOpenSettings },
            { id: "tools", title: "Инструменты и диагностика", subtitle: "Сервис", run: onOpenTools },
            { id: "achievements", title: "Достижения", subtitle: "Профиль", run: onOpenAchievements },
            { id: "toggle-terminal", title: `Терминал: ${settings.terminalMode ? "включён" : "выключен"}`, subtitle: "Настройки", run: () => onSettingsChange({ ...settings, terminalMode: !settings.terminalMode }) },
            { id: "toggle-sound", title: `Звуки: ${settings.soundEnabled ? "включены" : "выключены"}`, subtitle: "Настройки", run: () => onSettingsChange({ ...settings, soundEnabled: !settings.soundEnabled }) },
            ...(((import.meta as any).env?.VITE_OVERLOOK_VARIANT || "admin") !== "user"
                ? [{ id: "toggle-rpc", title: `Discord RPC: ${settings.discordRpcEnabled !== false ? "включён" : "выключен"}`, subtitle: "Настройки", run: () => onSettingsChange({ ...settings, discordRpcEnabled: settings.discordRpcEnabled === false }) }]
                : []),
            { id: "toggle-wireframe", title: `Чертёж: ${settings.wireframe ? "включён" : "выключен"}`, subtitle: "Настройки", run: () => onSettingsChange({ ...settings, wireframe: !settings.wireframe }) },
            { id: "theme-dev", title: "Тема: Dev", subtitle: "Тема", run: () => onSettingsChange({ ...settings, theme: "dev" }) },
            { id: "theme-dark", title: "Тема: Тёмная", subtitle: "Тема", run: () => onSettingsChange({ ...settings, theme: "dark" }) },
            { id: "theme-light", title: "Тема: Светлая", subtitle: "Тема", run: () => onSettingsChange({ ...settings, theme: "light" }) },
        ];
        const instanceItems = instances.map((inst) => ({
            id: `inst-${inst.id}`,
            title: inst.name,
            subtitle: `Запустить · ${inst.version} · ${inst.loader}`,
            run: () => onLaunchInstance(inst),
        }));
        const searchItem: Item = {
            id: "search-mods",
            title: `Найти мод: «${query.trim() || "популярные"}»`,
            subtitle: "Поиск Modrinth / CurseForge",
            run: () => onSearchMods(query.trim()),
        };
        const all = [...base, ...instanceItems];
        if (query.trim()) all.unshift(searchItem);
        const text = query.trim().toLowerCase();
        if (!text) return all;
        return all.filter((item) => item.title.toLowerCase().includes(text) || (item.subtitle || "").toLowerCase().includes(text));
    }, [instances, query, settings]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setIndex(value => Math.min(items.length - 1, value + 1)); }
            if (event.key === "ArrowUp") { event.preventDefault(); setIndex(value => Math.max(0, value - 1)); }
            if (event.key === "Enter") { event.preventDefault(); items[index]?.run(); onClose(); }
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, items, index]);

    if (!open) return null;

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9900, alignItems: "flex-start", paddingTop: "10vh" }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: "min(640px, 94vw)", padding: 14 }} onMouseDown={(event) => event.stopPropagation()}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid var(--border-color)", paddingBottom: 10 }}>
                    <Search size={18} />
                    <input autoFocus className="text-input" style={{ border: "none", background: "transparent" }} value={query} onChange={(event) => { setQuery(event.target.value); setIndex(0); }} placeholder="Команда, настройка, сборка, мод..." />
                </div>
                <div style={{ maxHeight: 380, overflowY: "auto", marginTop: 8 }}>
                    {items.map((item, itemIndex) => (
                        <button key={item.id} onMouseEnter={() => setIndex(itemIndex)} onClick={() => { item.run(); onClose(); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "9px 10px", border: "none", borderRadius: 8, background: itemIndex === index ? "var(--panel-hover)" : "transparent", color: "var(--text-color)", cursor: "pointer", textAlign: "left" }}>
                            <div><div style={{ fontSize: "0.88rem", fontWeight: 600 }}>{item.title}</div>{item.subtitle && <div style={{ fontSize: "0.72rem", opacity: 0.65 }}>{item.subtitle}</div>}</div>
                            {itemIndex === index && <CornerDownLeft size={14} style={{ opacity: 0.6 }} />}
                        </button>
                    ))}
                    {items.length === 0 && <div className="dg-hint" style={{ padding: 12 }}>Ничего не найдено.</div>}
                </div>
            </div>
        </div>,
        document.body
    );
}
