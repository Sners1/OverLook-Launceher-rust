import { useState, useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { Home, Plus, Folder, Settings, User, HelpCircle, LayoutGrid, List, Info, Play, X, FolderOpen, Download, Copy, Trash2, Link, Pencil, Image as ImageIcon, ChevronRight, ChevronDown, ShieldOff, Timer, QrCode, Tag } from "lucide-react";
import type { Account, EffectsState, Instance, InstanceStats } from "../types";
import { formatPlaytime, useDismissOnOutside } from "../utils";
import { EffectLayer } from "../components/EffectLayer";
import { GroupIcon, InstanceIcon } from "../components/Icons";
import { HoverCard } from "../components/HoverCard";
import { CreateInstanceModal } from "../modals/CreateInstanceModal";
import { isTestVariant } from "../test/variant";
import { accentFromName } from "../test/accent";
import { CreateGroupModal } from "../modals/CreateGroupModal";
import { RenameGroupModal } from "../modals/RenameGroupModal";
import { DeleteConfirmModal } from "../modals/DeleteConfirmModal";
import { AddToGroupModal } from "../modals/AddToGroupModal";
import { TiltCard } from "../components/TiltCard";
import { ProfileQrModal } from "../components/ProfileQrModal";
import { LoaderIcon } from "../components/LoaderIcon";

interface Props {
    effects: EffectsState;
    overlayOpacity: number;
    launcherSettings: any;
    instances: Instance[];
    groupedInstances: Record<string, Instance[]>;
    orderedGroupNames: string[];
    allGroupNames: string[];
    collapsedGroups: string[];
    groupIcons: Record<string, string>;
    groupColors: Record<string, string>;
    groupViewMode: "list" | "grid";
    launchingInstanceId: string | null;
    accounts: Account[];
    activeAccountId: string | null;
    allVersions: any[];
    supportedVersions: { forge: string[]; fabric: string[]; neoforge: string[] };

    renderBackground: () => React.ReactNode;
    logUser: (action: string) => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;

    onOpenHome: () => void;
    onOpenHelp: () => void;
    onOpenCrashMenu: () => void;
    onOpenInstanceSettings: (inst: Instance) => void;
    onOpenSettingsWindow: () => Promise<void>;
    onLaunchInstance: (inst: Instance) => Promise<void>;
    onLaunchInstanceSafe: (inst: Instance) => Promise<void>;
    onCancelLaunch: () => Promise<void>;
    instanceStats: Record<string, InstanceStats>;
    onCreateInstance: (params: { name: string; version: string; loader: string; loaderVersion: string; group: string | null }) => Promise<void>;
    onInstallModpack: (projectId: string, title: string, iconUrl: string, instanceName: string) => Promise<void>;
    onImportInstance: () => Promise<void>;
    onOpenImportWizard: () => void;
    onImportInstancePath: (path: string) => Promise<void>;
    onImportProfile: (payload: string) => Promise<void>;
    onCopyInstance: (id: string) => Promise<void>;
    onExportInstance: (id: string, name: string) => Promise<void>;
    onDeleteInstance: (id: string) => void;
    onCreateShortcut: (id: string) => Promise<void>;
    onSetGroupIcon: (groupName: string) => Promise<void>;
    onSetGroupColor: (groupName: string, color: string) => void;
    onRenameGroup: (oldName: string, newName: string) => Promise<void>;
    onDeleteGroup: (groupName: string) => void;
    onAddToGroup: (groupId: string, groupName: string) => Promise<void>;
    onCreateGroup: (name: string) => void;
    onSetInstanceFavorite: (id: string, favorite: boolean) => Promise<void>;
    onSetInstanceTags: (id: string, tags: string[]) => Promise<void>;
    onMoveGroup: (from: string, to: string) => void;
    onMoveInstance: (id: string, targetId: string) => Promise<void>;
    onSetActiveAccount: (uuid: string) => Promise<void>;
    onOpenAccountsWindow: () => void;
    onCreateOffline: () => Promise<void>;
    onCreateOverlook: () => Promise<void>;
    onEditOffline: (acc: Account) => Promise<void>;
    onDeleteAccount: (acc: Account) => void;
    onGroupViewModeChange: (mode: "list" | "grid") => void;
    onCollapsedGroupsChange: (groups: string[]) => void;
    uiMode: string;
    versionFilters: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean };
    onVersionFiltersChange: (filters: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean }) => void;
}

type ContextMenu = { x: number; y: number; instanceId: string | null } | null;
type GroupContextMenu = { x: number; y: number; groupName: string } | null;

export function InstancesScreen(props: Props) {
    const {
        effects, overlayOpacity, launcherSettings, instances, groupedInstances,
        orderedGroupNames, allGroupNames, collapsedGroups, groupIcons, groupColors, groupViewMode,
        launchingInstanceId, allVersions, supportedVersions,
        renderBackground, logUser, showAlert,
        onOpenHome, onOpenHelp, onOpenCrashMenu, onOpenInstanceSettings, onOpenSettingsWindow,
        onLaunchInstance, onLaunchInstanceSafe, onCancelLaunch, instanceStats, onCreateInstance, onInstallModpack, onImportInstance, onOpenImportWizard, onImportInstancePath, onImportProfile,
        onCopyInstance, onExportInstance, onDeleteInstance, onCreateShortcut, onSetGroupIcon,
        onSetGroupColor, onRenameGroup, onDeleteGroup, onAddToGroup, onCreateGroup, onOpenAccountsWindow,
        onSetInstanceFavorite, onSetInstanceTags, onMoveGroup, onMoveInstance,
        onDeleteAccount, onGroupViewModeChange, onCollapsedGroupsChange, uiMode
    } = props;

    const [contextMenu, setContextMenu] = useState<ContextMenu>(null);
    const [groupContextMenu, setGroupContextMenu] = useState<GroupContextMenu>(null);
    const [showCreateInstance, setShowCreateInstance] = useState(false);
    const [targetGroup, setTargetGroup] = useState<string | null>(null);
    const [showCreateGroup, setShowCreateGroup] = useState(false);
    const [renameGroupName, setRenameGroupName] = useState<string | null>(null);
    const [showAddToGroup, setShowAddToGroup] = useState(false);
    const [addToGroupInstanceId, setAddToGroupInstanceId] = useState<string | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'instance' | 'group' | 'account', ids: string[], names: string[] } | null>(null);
    const [instanceSearch, setInstanceSearch] = useState("");
    const [filterLoader, setFilterLoader] = useState("all");
    const [filterVersion, setFilterVersion] = useState("all");
    const [filterSize, setFilterSize] = useState("all");
    const [filterTag, setFilterTag] = useState("all");
    const [onlyFavorites, setOnlyFavorites] = useState(false);
    const [draggedGroup, setDraggedGroup] = useState<string | null>(null);
    const [dragOverGroupOrder, setDragOverGroupOrder] = useState<string | null>(null);
    const [qrInstanceId, setQrInstanceId] = useState<string | null>(null);
    const [dragActive, setDragActive] = useState(false);
    const [draggedInstanceId, setDraggedInstanceId] = useState<string | null>(null);
    const [dragOverGroup, setDragOverGroup] = useState<string | null>(null);

    const handleInstanceDrop = async (groupName: string) => {
        if (!draggedInstanceId) return;
        await onAddToGroup(draggedInstanceId, groupName);
        setDraggedInstanceId(null);
        setDragOverGroup(null);
    };

    const instanceDragProps = (inst: Instance) => ({
        draggable: true,
        onDragStart: (event: React.DragEvent) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', inst.id);
            setDraggedInstanceId(inst.id);
        },
        onDragEnd: () => { setDraggedInstanceId(null); setDragOverGroup(null); }
    });

    const groupDropProps = (groupName: string) => ({
        onDragOver: (event: React.DragEvent) => {
            if (!draggedInstanceId) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setDragOverGroup(groupName);
        },
        onDragLeave: () => setDragOverGroup(current => current === groupName ? null : current),
        onDrop: (event: React.DragEvent) => {
            event.preventDefault();
            handleInstanceDrop(groupName);
        }
    });

    const isModern = uiMode === 'modern';
    const totalPlaytime = instances.reduce((sum, inst) => sum + (instanceStats[inst.id]?.playtimeSeconds || 0), 0);
    const showGroupColors = isModern && (launcherSettings.modernGroupColors ?? true);
    const allTags = Array.from(new Set(instances.flatMap(inst => inst.tags || []))).sort();
    const availableLoaders = Array.from(new Set(instances.map(inst => inst.loader))).sort();
    const availableVersions = Array.from(new Set(instances.map(inst => inst.version))).sort();
    const passesFilters = (inst: Instance) => {
        if (onlyFavorites && !inst.favorite) return false;
        if (filterLoader !== "all" && inst.loader !== filterLoader) return false;
        if (filterVersion !== "all" && inst.version !== filterVersion) return false;
        if (filterTag !== "all" && !(inst.tags || []).includes(filterTag)) return false;
        if (filterSize !== "all") {
            const approx = (inst as any).size_bytes ?? 0;
            if (filterSize === "small" && approx > 1024 * 1024 * 1024) return false;
            if (filterSize === "medium" && (approx <= 1024 * 1024 * 1024 || approx > 5 * 1024 * 1024 * 1024)) return false;
            if (filterSize === "large" && approx <= 5 * 1024 * 1024 * 1024) return false;
        }
        return true;
    };
    const filterInstance = (inst: Instance) => {
        if (!passesFilters(inst)) return false;
        const query = instanceSearch.trim().toLowerCase();
        if (!query) return true;
        return inst.name.toLowerCase().includes(query) || inst.version.toLowerCase().includes(query) || inst.loader.toLowerCase().includes(query) || (inst.tags || []).some(tag => tag.includes(query));
    };
    const instanceDropProps = (inst: Instance) => ({
        onDragOver: (event: React.DragEvent) => {
            if (!draggedInstanceId || draggedInstanceId === inst.id) return;
            event.preventDefault();
            event.stopPropagation();
        },
        onDrop: async (event: React.DragEvent) => {
            if (!draggedInstanceId || draggedInstanceId === inst.id) return;
            event.preventDefault();
            event.stopPropagation();
            await onMoveInstance(draggedInstanceId, inst.id);
            setDraggedInstanceId(null);
            setDragOverGroup(null);
        }
    });

    const groupDragProps = (groupName: string) => ({
        draggable: true,
        onDragStart: (event: React.DragEvent) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('application/x-group', groupName);
            setDraggedGroup(groupName);
        },
        onDragEnd: () => { setDraggedGroup(null); setDragOverGroupOrder(null); },
        onDragOver: (event: React.DragEvent) => {
            if (!draggedGroup) return;
            event.preventDefault();
            setDragOverGroupOrder(groupName);
        },
        onDrop: (event: React.DragEvent) => {
            if (!draggedGroup) return;
            event.preventDefault();
            onMoveGroup(draggedGroup, groupName);
            setDraggedGroup(null);
            setDragOverGroupOrder(null);
        }
    });
    const tiltOn = isModern && (launcherSettings.modernTiltCards ?? true);
    const springOn = isModern && (launcherSettings.modernHoverSpring ?? true);
    const jellyOn = isModern && !!launcherSettings.modernJelly;

    const handleContextMenu = (e: React.MouseEvent, instanceId: string | null) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, instanceId });
    };

    const handleGroupContextMenu = (e: React.MouseEvent, groupName: string) => {
        e.preventDefault();
        e.stopPropagation();
        setGroupContextMenu({ x: e.clientX, y: e.clientY, groupName });
    };

    useDismissOnOutside(!!contextMenu, () => setContextMenu(null), '.context-menu');
    useDismissOnOutside(!!groupContextMenu, () => setGroupContextMenu(null), '.context-menu');

    useEffect(() => {
        let unlisten: (() => void) | undefined;
        getCurrentWebview().onDragDropEvent((event) => {
            if (event.payload.type === 'enter' || event.payload.type === 'over') {
                setDragActive(true);
                return;
            }
            if (event.payload.type === 'drop') {
                setDragActive(false);
                const archives = event.payload.paths.filter(path => /\.(zip|mrpack)$/i.test(path));
                (async () => {
                    for (const path of archives) {
                        await onImportInstancePath(path);
                    }
                })();
                return;
            }
            setDragActive(false);
        }).then(fn => { unlisten = fn; }).catch(() => {});
        return () => { if (unlisten) unlisten(); };
    }, [onImportInstancePath]);

    useEffect(() => {
        const handleOutsideClick = (e: MouseEvent) => {
            if (!(e.target as HTMLElement).closest('.context-menu')) {
                setContextMenu(null);
                setGroupContextMenu(null);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const toggleGroupCollapse = (groupName: string) => {
        onCollapsedGroupsChange(
            collapsedGroups.includes(groupName)
                ? collapsedGroups.filter(g => g !== groupName)
                : [...collapsedGroups, groupName]
        );
    };

    const handleAddToGroupSelect = async (groupName: string) => {
        if (!addToGroupInstanceId) return;
        await onAddToGroup(addToGroupInstanceId, groupName);
        setShowAddToGroup(false);
        setAddToGroupInstanceId(null);
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.05 } }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 15 },
        show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
    };

    return (
        <div className="container prism-layout" onContextMenu={(e) => e.preventDefault()}>
            {renderBackground()}
            <EffectLayer effects={effects} area="instances" />

            <div className="prism-overlay" style={{
                "--overlay-opacity": overlayOpacity,
                backdropFilter: `blur(${launcherSettings.overlayBlur || 0}px)`,
                WebkitBackdropFilter: `blur(${launcherSettings.overlayBlur || 0}px)`,
                position: 'relative', zIndex: 1
            } as React.CSSProperties}>
                <div className="prism-topbar">
                    <button className="icon-btn" onClick={onOpenHome}><Home size={18}/></button>
                    <button className="prism-btn" onClick={() => { setTargetGroup(null); setShowCreateInstance(true); }}><Plus size={16}/> Добавить</button>
                    <button className="prism-btn" onClick={() => invoke("open_instances_root")}><Folder size={16}/> Папки</button>
                    <button className="prism-btn" onClick={onOpenImportWizard}><Download size={16}/> Мастер импорта</button>
                    <button className="prism-btn" onClick={async () => {
                        const code = prompt("Вставьте код профиля (OVERLOOK1:...):");
                        if (!code) return;
                        try { await onImportProfile(code); } catch (e) { showAlert(String(e), 'error'); }
                    }}><Download size={16}/> Импорт по коду</button>
                    <button className="prism-btn" onClick={onOpenSettingsWindow}><Settings size={16}/> Параметры</button>
                    <button className="prism-btn" onClick={onOpenAccountsWindow}><User size={16}/> Аккаунты</button>
                    <input
                        className="instances-search"
                        value={instanceSearch}
                        onChange={(e) => setInstanceSearch(e.target.value)}
                        placeholder="Поиск сборок..."
                    />
                    <div className="topbar-spacer" />
                    <button className="prism-btn" onClick={onOpenCrashMenu} title="Логи и диагностика"><HelpCircle size={16}/></button>
                    <button className="prism-btn" onClick={() => onCollapsedGroupsChange(allGroupNames)} title="Свернуть все группы"><ChevronDown size={16}/></button>
                    <button className="prism-btn" onClick={() => onCollapsedGroupsChange([])} title="Развернуть все группы"><ChevronRight size={16}/></button>
                    <button className="prism-btn" onClick={() => onGroupViewModeChange(groupViewMode === "list" ? "grid" : "list")} title={groupViewMode === "list" ? "Показать плиткой" : "Показать списком"}>
                        {groupViewMode === "list" ? <LayoutGrid size={16}/> : <List size={16}/>}
                    </button>
                    <button className="prism-btn" onClick={onOpenHelp}><Info size={16}/> Справка</button>
                </div>
                <div className="instances-filter-bar">
                    <button className={`prism-btn ${onlyFavorites ? 'active' : ''}`} onClick={() => setOnlyFavorites(value => !value)} title="Только избранные">★ Избранное</button>
                    <select className="text-input" value={filterLoader} onChange={(e) => setFilterLoader(e.target.value)}>
                        <option value="all">Все загрузчики</option>
                        {availableLoaders.map(loader => <option key={loader} value={loader}>{loader}</option>)}
                    </select>
                    <select className="text-input" value={filterVersion} onChange={(e) => setFilterVersion(e.target.value)}>
                        <option value="all">Все версии</option>
                        {availableVersions.map(version => <option key={version} value={version}>{version}</option>)}
                    </select>
                    <select className="text-input" value={filterTag} onChange={(e) => setFilterTag(e.target.value)}>
                        <option value="all">Все теги</option>
                        {allTags.map(tag => <option key={tag} value={tag}>{tag}</option>)}
                    </select>
                    <select className="text-input" value={filterSize} onChange={(e) => setFilterSize(e.target.value)}>
                        <option value="all">Любой размер</option>
                        <option value="small">до 1 ГБ</option>
                        <option value="medium">1–5 ГБ</option>
                        <option value="large">больше 5 ГБ</option>
                    </select>
                    {(filterLoader !== "all" || filterVersion !== "all" || filterTag !== "all" || filterSize !== "all" || onlyFavorites) && (
                        <button className="prism-btn" onClick={() => { setFilterLoader("all"); setFilterVersion("all"); setFilterTag("all"); setFilterSize("all"); setOnlyFavorites(false); }}>Сбросить</button>
                    )}
                </div>

                <motion.div
                    className="prism-main"
                    onContextMenu={(e) => handleContextMenu(e, null)}
                    variants={containerVariants}
                    initial="hidden"
                    animate="show"
                >
                    {groupViewMode === "grid" ? (
                        <div className="group-grid">
                            {orderedGroupNames.filter(groupName => !instanceSearch.trim() && filterLoader === "all" && filterVersion === "all" && filterSize === "all" && filterTag === "all" && !onlyFavorites ? true : (groupedInstances[groupName] || []).some(filterInstance)).map(groupName => {
                                const groupInsts = (groupedInstances[groupName] || []).filter(filterInstance);
                                const isCollapsed = collapsedGroups.includes(groupName);
                                const icon = groupIcons[groupName];
                                const color = groupColors[groupName];
                                return (
                                    <motion.div
                                        key={groupName}
                                        className={`group-card ${isCollapsed ? 'collapsed' : 'expanded'} ${dragOverGroup === groupName ? 'drop-target' : ''}`}
                                        onContextMenu={(e) => handleGroupContextMenu(e, groupName)}
                                        variants={itemVariants}
                                        {...(groupDropProps(groupName) as any)}
                                        {...(groupDragProps(groupName) as any)}
                                        style={{ ...(showGroupColors && color ? { borderLeft: `4px solid ${color}` } : {}), outline: dragOverGroupOrder === groupName ? '2px dashed var(--primary-color)' : undefined }}
                                    >
                                        <div className="group-card-header" onClick={() => toggleGroupCollapse(groupName)}>
                                            <GroupIcon path={icon} name={groupName} />
                                            <div className="group-card-info">
                                                <span className="group-card-name">{groupName}</span>
                                            </div>
                                            <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                                {isCollapsed ? <ChevronRight size={14} className="group-chevron" /> : <ChevronDown size={14} className="group-chevron" />}
                                            </div>
                                        </div>
                                        <AnimatePresence initial={false}>
                                            {!isCollapsed && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: "auto", opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.3, ease: "easeInOut" }}
                                                    style={{ overflow: "hidden" }}
                                                >
                                                    <div className="instance-grid group-card-instances">
                                                        {groupInsts.map(inst => (
                                                            <TiltCard key={inst.id} enabled={tiltOn} maxTilt={4} className="instance-card-tilt">
                                                                <HoverCard isModern={isModern} enabled={springOn} jelly={jellyOn}>
                                                                    <motion.div
                                                                        className="instance-card"
                                                                        {...(isTestVariant ? { "data-accent": accentFromName(inst.name) } : {})}
                                                                        {...(instanceDragProps(inst) as any)}
                                                                        {...(instanceDropProps(inst) as any)}
                                                                        onContextMenu={(e) => handleContextMenu(e, inst.id)}
                                                                        onDoubleClick={() => onLaunchInstance(inst)}
                                                                        whileHover={isModern ? { boxShadow: "0 0 20px var(--glow-color)" } : { scale: 1.01 }}
                                                                        whileTap={{ scale: 0.98 }}
                                                                    >
                                                                        <InstanceIcon path={inst.icon || undefined} />
                                                                        <button className={`instance-fav ${inst.favorite ? 'active' : ''}`} onClick={(event) => { event.stopPropagation(); onSetInstanceFavorite(inst.id, !inst.favorite); }} title="В избранное">★</button>
                                                                        <div className="instance-info">
                                                                            <span className="instance-name">{inst.name}</span>
                                                                            <span className="instance-details" style={{ display: 'flex', alignItems: 'center', gap: 5 }}><LoaderIcon loader={inst.loader} size={13} /> {inst.version} • {inst.loader}</span>
                                                                            {(inst.tags || []).length > 0 && <span className="instance-tags">{(inst.tags || []).map(tag => <span key={tag} className="instance-tag">{tag}</span>)}</span>}
                                                                        </div>
                                                                    </motion.div>
                                                                </HoverCard>
                                                            </TiltCard>
                                                        ))}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </motion.div>
                                );
                            })}
                        </div>
                    ) : (
                        orderedGroupNames.map(groupName => {
                            const groupInsts = (groupedInstances[groupName] || []).filter(filterInstance);
                            const isCollapsed = collapsedGroups.includes(groupName);
                            const color = groupColors[groupName];
                            return (
                                <motion.div key={groupName} className={`instance-group ${dragOverGroup === groupName ? 'drop-target' : ''}`} variants={itemVariants} {...(groupDropProps(groupName) as any)}>
                                    <h3 className="group-title" draggable onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-group', groupName); setDraggedGroup(groupName); }} onDragEnd={() => setDraggedGroup(null)} onDragOver={(event) => { if (!draggedGroup) return; event.preventDefault(); setDragOverGroupOrder(groupName); }} onDrop={(event) => { if (!draggedGroup) return; event.preventDefault(); onMoveGroup(draggedGroup, groupName); setDraggedGroup(null); setDragOverGroupOrder(null); }} onContextMenu={(e) => handleGroupContextMenu(e, groupName)} style={{ ...(showGroupColors && color ? { borderLeft: `4px solid ${color}`, paddingLeft: '10px' } : {}), outline: dragOverGroupOrder === groupName ? '2px dashed var(--primary-color)' : undefined }}>
                                        <div onClick={() => toggleGroupCollapse(groupName)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                            {isCollapsed ? <ChevronRight size={14} className="group-chevron" /> : <ChevronDown size={14} className="group-chevron" />}
                                        </div>
                                        <span className="group-title-text" onClick={() => toggleGroupCollapse(groupName)}>{groupName}</span>
                                        <span className="group-count-label">{groupInsts.length}</span>
                                    </h3>
                                    <AnimatePresence initial={false}>
                                        {!isCollapsed && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: "auto", opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                transition={{ duration: 0.3, ease: "easeInOut" }}
                                                style={{ overflow: "hidden" }}
                                            >
                                                <div className="instance-grid">
                                                    {groupInsts.map(inst => (
                                                        <TiltCard key={inst.id} enabled={tiltOn} maxTilt={4} className="instance-card-tilt">
                                                            <HoverCard isModern={isModern} enabled={springOn} jelly={jellyOn}>
                                                                <motion.div
                                                                    className="instance-card"
                                                                    {...(isTestVariant ? { "data-accent": accentFromName(inst.name) } : {})}
                                                                    {...(instanceDragProps(inst) as any)}
                                                                    {...(instanceDropProps(inst) as any)}
                                                                    onContextMenu={(e) => handleContextMenu(e, inst.id)}
                                                                    onDoubleClick={() => onLaunchInstance(inst)}
                                                                    whileHover={isModern ? { boxShadow: "0 0 20px var(--glow-color)" } : { scale: 1.01 }}
                                                                    whileTap={{ scale: 0.98 }}
                                                                >
                                                                    <InstanceIcon path={inst.icon || undefined} />
                                                                    <button className={`instance-fav ${inst.favorite ? 'active' : ''}`} onClick={(event) => { event.stopPropagation(); onSetInstanceFavorite(inst.id, !inst.favorite); }} title="В избранное">★</button>
                                                                    <div className="instance-info">
                                                                        <span className="instance-name">{inst.name}</span>
                                                                        <span className="instance-details" style={{ display: 'flex', alignItems: 'center', gap: 5 }}><LoaderIcon loader={inst.loader} size={13} /> {inst.version} • {inst.loader}</span>
                                                                        {(inst.tags || []).length > 0 && <span className="instance-tags">{(inst.tags || []).map(tag => <span key={tag} className="instance-tag">{tag}</span>)}</span>}
                                                                    </div>
                                                                </motion.div>
                                                            </HoverCard>
                                                        </TiltCard>
                                                    ))}
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </motion.div>
                            );
                        })
                    )}
                </motion.div>

                <div className="instances-total-time">
                    <Timer size={15} /> Всего в сборках: <b>{formatPlaytime(totalPlaytime)}</b>
                </div>

                {groupContextMenu && createPortal(
                    <div className="context-menu" style={{ top: groupContextMenu.y, left: groupContextMenu.x, position: 'fixed' }}>
                        <button onClick={() => {
                            setTargetGroup(groupContextMenu.groupName);
                            setShowCreateInstance(true);
                            setGroupContextMenu(null);
                        }}><Plus size={14}/> Создать экземпляр</button>
                        <div className="context-divider"></div>
                        <button onClick={() => {
                            setRenameGroupName(groupContextMenu.groupName);
                            setGroupContextMenu(null);
                        }}><Pencil size={14}/> Переименовать</button>
                        <button onClick={() => {
                            onSetGroupIcon(groupContextMenu.groupName);
                            setGroupContextMenu(null);
                        }}><ImageIcon size={14}/> Сменить иконку</button>
                        <div style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid var(--border-color)' }}>
                            <span style={{ fontSize: '0.9rem' }}>Цвет:</span>
                            <input
                                type="color"
                                value={groupColors[groupContextMenu.groupName] || '#4CAF50'}
                                onChange={(e) => onSetGroupColor(groupContextMenu.groupName, e.target.value)}
                                style={{ width: '30px', height: '30px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                            />
                        </div>
                        <div className="context-divider"></div>
                        <button onClick={() => {
                            setDeleteConfirm({ type: 'group', ids: [groupContextMenu.groupName], names: [groupContextMenu.groupName] });
                            setGroupContextMenu(null);
                        }} className="context-danger"><Trash2 size={14}/> Расформировать</button>
                    </div>,
                    document.body
                )}

                {contextMenu && createPortal(
                    <div className="context-menu" style={{ top: contextMenu.y, left: contextMenu.x, position: 'fixed' }}>
                        {contextMenu.instanceId ? (
                            <>
                                {launchingInstanceId === contextMenu.instanceId ? (
                                    <button onClick={async () => { await onCancelLaunch(); setContextMenu(null); }} className="context-danger"><X size={14}/> Остановить</button>
                                ) : (
                                    <button onClick={() => {
                                        const inst = instances.find(i => i.id === contextMenu.instanceId);
                                        if (inst) onLaunchInstance(inst);
                                        setContextMenu(null);
                                    }} className="context-play"><Play size={14}/> Запустить</button>
                                )}
                                <button onClick={() => {
                                    const inst = instances.find(i => i.id === contextMenu.instanceId);
                                    if (inst) onLaunchInstanceSafe(inst);
                                    setContextMenu(null);
                                }}><ShieldOff size={14}/> Запустить без модов</button>
                                <div className="context-divider"></div>
                                <button onClick={() => {
                                    const inst = instances.find(i => i.id === contextMenu.instanceId);
                                    if (inst) onOpenInstanceSettings(inst);
                                    setContextMenu(null);
                                }}><Settings size={14}/> Изменить...</button>
                                <button onClick={() => {
                                    setAddToGroupInstanceId(contextMenu.instanceId);
                                    setShowAddToGroup(true);
                                    setContextMenu(null);
                                }}><FolderOpen size={14}/> Добавить в группу...</button>
                                <button onClick={() => { invoke("open_instance_folder", { id: contextMenu.instanceId }); setContextMenu(null); }}><Folder size={14}/> Папка</button>
                                <button onClick={() => {
                                    const inst = instances.find(i => i.id === contextMenu.instanceId);
                                    if (inst) onExportInstance(inst.id, inst.name);
                                    setContextMenu(null);
                                }}><Download size={14}/> Экспортировать...</button>
                                <button onClick={() => {
                                    const inst = instances.find(i => i.id === contextMenu.instanceId);
                                    if (!inst) return;
                                    const input = prompt("Теги через запятую:", (inst.tags || []).join(", "));
                                    if (input === null) return;
                                    onSetInstanceTags(inst.id, input.split(",").map(tag => tag.trim()).filter(Boolean));
                                    setContextMenu(null);
                                }}><Tag size={14}/> Теги...</button>
                                <button onClick={() => { setQrInstanceId(contextMenu.instanceId!); setContextMenu(null); }}><QrCode size={14}/> QR-профиль...</button>
                                <button onClick={() => { onCopyInstance(contextMenu.instanceId!); setContextMenu(null); }}><Copy size={14}/> Копировать...</button>
                                <div className="context-divider"></div>
                                <button onClick={() => {
                                    setDeleteConfirm({ type: 'instance', ids: [contextMenu.instanceId!], names: [instances.find(i => i.id === contextMenu.instanceId)?.name || ""] });
                                    setContextMenu(null);
                                }} className="context-danger"><Trash2 size={14}/> Удалить</button>
                                <button onClick={() => { onCreateShortcut(contextMenu.instanceId!); setContextMenu(null); }}><Link size={14}/> Создать ярлык</button>
                            </>
                        ) : (
                            <>
                                <button onClick={() => { setTargetGroup(null); setShowCreateInstance(true); setContextMenu(null); }}><Plus size={14}/> Создать экземпляр</button>
                                <button onClick={() => { setShowCreateGroup(true); setContextMenu(null); }}><FolderOpen size={14}/> Создать группу...</button>
                                <button onClick={() => { onOpenSettingsWindow(); setContextMenu(null); }}><ImageIcon size={14}/> Сменить фон...</button>
                            </>
                        )}
                    </div>,
                    document.body
                )}

                <ProfileQrModal
                    open={!!qrInstanceId}
                    instanceId={qrInstanceId || ""}
                    onClose={() => setQrInstanceId(null)}
                    showAlert={showAlert}
                />

                <CreateInstanceModal
                    open={showCreateInstance}
                    allVersions={allVersions}
                    supportedVersions={supportedVersions}
                    targetGroup={targetGroup}
                    onClose={() => { setShowCreateInstance(false); setTargetGroup(null); }}
                    onCreate={async (params) => {
                        await onCreateInstance(params);
                        setShowCreateInstance(false);
                        setTargetGroup(null);
                    }}
                    onInstallModpack={async (projectId, title, iconUrl, instanceName) => {
                        await onInstallModpack(projectId, title, iconUrl, instanceName);
                        setShowCreateInstance(false);
                    }}
                    onImport={async () => {
                        await onImportInstance();
                        setShowCreateInstance(false);
                    }}
                    onError={(msg) => showAlert(msg, 'error')}
                    uiMode={uiMode}
                    onOpenHelp={onOpenHelp}
                />

                <CreateGroupModal
                    open={showCreateGroup}
                    onConfirm={(name) => {
                        if (!name) { setShowCreateGroup(false); return; }
                        if (allGroupNames.includes(name)) {
                            showAlert("Группа с таким названием уже существует", 'error');
                            return;
                        }
                        logUser(`create group: ${name}`);
                        onCreateGroup(name);
                        setShowCreateGroup(false);
                    }}
                    onClose={() => setShowCreateGroup(false)}
                    uiMode={uiMode}
                />

                <RenameGroupModal
                    open={!!renameGroupName}
                    defaultName={renameGroupName || ""}
                    onConfirm={async (newName) => {
                        if (!renameGroupName || !newName || renameGroupName === newName) {
                            setRenameGroupName(null);
                            return;
                        }
                        if (allGroupNames.some(g => g === newName && g !== renameGroupName)) {
                            showAlert("Группа с таким названием уже существует", 'error');
                            return;
                        }
                        await onRenameGroup(renameGroupName, newName);
                        setRenameGroupName(null);
                    }}
                    onClose={() => setRenameGroupName(null)}
                />

                <DeleteConfirmModal
                    open={!!deleteConfirm}
                    type={deleteConfirm?.type || null}
                    count={deleteConfirm?.ids.length || 0}
                    name={deleteConfirm?.names[0] || ""}
                    onConfirm={async () => {
                        if (!deleteConfirm) return;
                        if (deleteConfirm.type === 'instance') {
                            onDeleteInstance(deleteConfirm.ids[0]);
                        } else if (deleteConfirm.type === 'group') {
                            onDeleteGroup(deleteConfirm.ids[0]);
                        } else if (deleteConfirm.type === 'account') {
                            onDeleteAccount({ id: deleteConfirm.ids[0], name: deleteConfirm.names[0] } as Account);
                        }
                        setDeleteConfirm(null);
                    }}
                    onClose={() => setDeleteConfirm(null)}
                    uiMode={uiMode}
                />

                {dragActive && (
                    <div className="instances-drop-zone">
                        <div className="instances-drop-icon">📦</div>
                        <div className="instances-drop-title">Отпусти .zip или .mrpack</div>
                        <div className="instances-drop-hint">Сборка будет импортирована автоматически</div>
                    </div>
                )}

                <AddToGroupModal
                    open={showAddToGroup}
                    groups={allGroupNames}
                    onSelect={handleAddToGroupSelect}
                    onClose={() => { setShowAddToGroup(false); setAddToGroupInstanceId(null); }}
                    uiMode={uiMode}
                />
            </div>
        </div>
    );
}