import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Plus, Copy, Trash2, RotateCcw, Folder, Search, ArrowLeft, ShieldAlert, ShieldOff, X } from "lucide-react";
import type { Instance, MemoryInfo, SearchResult, LoaderVersion, ServerEntry, InstanceStats, ModVersionInfo, ModAlternative } from "../types";
import { isAprilFoolsVersion, getJavaMajorVersion, isGcAvailable, getGcRequirementText, getFolderForTab, formatPlaytime, formatBytes, validateJvmArgs, useDismissOnOutside } from "../utils";
import { SoundRepair } from "../components/SoundRepair";
import { InstanceIcon } from "../components/Icons";
import { ScreenshotThumb, ScreenshotViewerImage } from "../components/ScreenshotThumb";
import { ModIcon } from "../components/ModIcon";
import { ModAlternativesModal } from "../components/ModAlternativesModal";
import { ModGraphPanel } from "../components/ModGraphPanel";
import { ModDependenciesPanel } from "../components/ModDependenciesPanel";
import { DeleteConfirmModal } from "../modals/DeleteConfirmModal";
import { DependencyWarningModal } from "../modals/DependencyWarningModal";
import { DiagnosticsPanel } from "../components/DiagnosticsPanel";
import { LiveConsole } from "../components/LiveConsole";

interface Props {
    instance: Instance;
    instanceAbsPath: string;
    instanceLogs: string;
    installedFiles: any[];
    screenshots: string[];
    memoryInfo: MemoryInfo | null;
    allVersions: any[];
    supportedVersions: { forge: string[]; fabric: string[]; neoforge: string[] };
    availableLoaderVersions: LoaderVersion[];

    renderBackground: () => React.ReactNode;
    fetchLogs: (id: string) => Promise<void>;
    fetchScreenshots: (id: string) => Promise<void>;
    loadFiles: (id: string, folder: string) => Promise<void>;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
    logUser: (action: string) => void;
    onInstanceUpdated: (updated: Instance) => void;
    stats?: InstanceStats;
    onLaunchSafe?: (inst: Instance) => Promise<void>;
    uiMode: string;
    versionFilters: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean };
    onVersionFiltersChange: (filters: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean }) => void;
}

type TabId = "general" | "version" | "mods" | "worlds" | "resources" | "shaders" | "screenshots" | "servers" | "settings" | "logs";

export function InstanceWindow(props: Props) {
    const {
        instance: initialInstance, instanceAbsPath, instanceLogs, installedFiles, screenshots,
        memoryInfo, allVersions, supportedVersions, availableLoaderVersions,
        renderBackground, fetchLogs, fetchScreenshots, loadFiles, showAlert, logUser, onInstanceUpdated, stats, onLaunchSafe, uiMode,
        versionFilters, onVersionFiltersChange
    } = props;

    const [instance, setInstance] = useState<Instance>(initialInstance);
    const [tab, setTab] = useState<TabId>("general");
    const [localSearch, setLocalSearch] = useState("");
    const [searchMode, setSearchMode] = useState(false);
    const [modrinthQuery, setModrinthQuery] = useState("");
    const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
    const [modrinthLoading, setModrinthLoading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'mods' | 'screenshot', ids: string[], names: string[] } | null>(null);
    const [dependencyWarning, setDependencyWarning] = useState<{ filename: string; action: 'disable' | 'delete' } | null>(null);
    const [confirmResetIcon, setConfirmResetIcon] = useState(false);
    const [viewingScreenshot, setViewingScreenshot] = useState<string | null>(null);
    const [servers, setServers] = useState<ServerEntry[]>([]);
    const [newServerName, setNewServerName] = useState("");
    const [newServerIp, setNewServerIp] = useState("");
    const [isVerifying, setIsVerifying] = useState(false);
    const [diskSize, setDiskSize] = useState<number>(0);
    const [modMenu, setModMenu] = useState<{ x: number; y: number; file: string } | null>(null);
    const [versionDialog, setVersionDialog] = useState<{ file: string; versions: ModVersionInfo[]; loading: boolean; error: string } | null>(null);
    const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);
    const [alternatives, setAlternatives] = useState<{ file: string; items: ModAlternative[]; loading: boolean } | null>(null);
    const [showGraph, setShowGraph] = useState(false);
    const [showDeps, setShowDeps] = useState(false);
    const [installedRefs, setInstalledRefs] = useState<{ project_id: string; source: string; title: string; filename: string }[]>([]);
    const [searchOffset, setSearchOffset] = useState(0);
    const [hasMoreSearch, setHasMoreSearch] = useState(false);
    const [loadingMoreSearch, setLoadingMoreSearch] = useState(false);
    const searchTokenRef = useRef(0);
    const activeTabRef = useRef<TabId>("general");

    const isModern = uiMode === 'modern';

    useEffect(() => {
        setInstance(initialInstance);
    }, [initialInstance]);

    useEffect(() => {
        activeTabRef.current = tab;
        if (tab === 'general') {
            invoke<number>("get_instance_size", { id: instance.id }).then(setDiskSize).catch(() => setDiskSize(0));
        }
        if (tab === 'logs') {
            fetchLogs(instance.id);
            const interval = setInterval(() => fetchLogs(instance.id), 1000);
            return () => clearInterval(interval);
        }
        if (tab === 'screenshots') {
            fetchScreenshots(instance.id);
        }
        if (['mods', 'shaders', 'resources', 'worlds'].includes(tab)) {
            loadFiles(instance.id, getFolderForTab(tab));
            if (tab === 'mods') {
                invoke<{ project_id: string; source: string; title: string; filename: string }[]>("get_installed_mod_refs", { instanceId: instance.id })
                    .then(setInstalledRefs)
                    .catch(() => setInstalledRefs([]));
            }
        }
        if (tab === 'servers') {
            invoke<ServerEntry[]>("get_servers", { instanceId: instance.id }).then(setServers).catch(console.error);
        }
    }, [tab]);

    const currentJava = getJavaMajorVersion(instance.version);
    const gcInvalid = !!instance.gc && !isGcAvailable(instance.gc, currentJava);
    const isWorldsTab = tab === 'worlds';
    const normalizeForMatch = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

    const installedMatchKeys = new Set<string>();
    installedFiles.forEach((f: any) => {
        installedMatchKeys.add(normalizeForMatch(f.clean));
        installedMatchKeys.add(normalizeForMatch(f.raw.replace(/\.disabled$/, '')));
    });
    installedRefs.forEach((ref) => {
        installedMatchKeys.add(normalizeForMatch(ref.project_id));
        installedMatchKeys.add(normalizeForMatch(ref.title));
    });

    const genericSuffixes = ["shaders", "shader", "mod", "mods", "api", "fabric", "forge", "neoforge", "quilt", "port", "unofficial", "official", "reforged", "edition"];
    const isResultInstalled = (result: SearchResult) => {
        const titleKey = normalizeForMatch(result.title);
        if (!titleKey) return false;
        if (installedRefs.some((ref) => ref.project_id === result.id)) return true;
        if (installedRefs.some((ref) => {
            const refKey = normalizeForMatch(ref.title);
            if (!refKey) return false;
            if (refKey === titleKey) return true;
            let trimmed = titleKey;
            for (const suffix of genericSuffixes) {
                if (trimmed.endsWith(suffix) && trimmed.length > suffix.length) {
                    trimmed = trimmed.slice(0, trimmed.length - suffix.length);
                }
            }
            return trimmed === refKey;
        })) return true;
        for (const key of installedMatchKeys) {
            if (!key) continue;
            if (key === titleKey) return true;
            let trimmed = titleKey;
            for (const suffix of genericSuffixes) {
                if (trimmed.endsWith(suffix) && trimmed.length > suffix.length) {
                    trimmed = trimmed.slice(0, trimmed.length - suffix.length);
                }
            }
            if (key === trimmed) return true;
        }
        return false;
    };

    const filteredFiles = installedFiles.filter((f: any) =>
        f.raw.toLowerCase().includes(localSearch.toLowerCase()) ||
        f.clean.toLowerCase().includes(localSearch.toLowerCase())
    );

    const saveInstance = async () => {
        if (instance.wallpaper_preset !== undefined) {
            try { await invoke("set_instance_wallpaper", { id: instance.id, preset: instance.wallpaper_preset || "" }); } catch {}
        }
        await invoke("update_instance_config", {
            id: instance.id,
            newName: instance.name,
            ram: instance.ram,
            javaPath: instance.java_path,
            group: instance.group,
            version: instance.version,
            loader: instance.loader,
            loaderVersion: instance.loader_version || "",
            gc: instance.gc || "",
            jvmArgs: instance.jvm_args || "",
            notes: instance.notes || ""
        });
        logUser(`save instance config: ${instance.name}`);
        onInstanceUpdated(instance);
        await getCurrentWindow().close();
    };

    const closeWindow = async () => {
        await getCurrentWindow().close();
    };

    const handleBrowseIcon = async () => {
        const selected = await open({ multiple: false, filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] });
        if (selected) {
            const newPath = await invoke<string>("save_instance_icon", { id: instance.id, sourcePath: selected });
            setInstance({ ...instance, icon: newPath });
        }
    };

    const handleResetIcon = async () => {
        const newPath = await invoke<string>("reset_instance_icon", { id: instance.id });
        setInstance({ ...instance, icon: newPath });
        setConfirmResetIcon(false);
    };

    const addServer = async () => {
        if (!newServerName.trim() || !newServerIp.trim()) return;
        const updated = [...servers, { name: newServerName.trim(), ip: newServerIp.trim(), accept_textures: true }];
        await invoke("save_servers", { instanceId: instance.id, servers: updated });
        setServers(updated);
        setNewServerName("");
        setNewServerIp("");
    };

    const removeServer = async (index: number) => {
        const updated = servers.filter((_, i) => i !== index);
        await invoke("save_servers", { instanceId: instance.id, servers: updated });
        setServers(updated);
    };

    const toggleModFile = async (filename: string) => {
        try {
            await invoke("toggle_file", { id: instance.id, folder: getFolderForTab(tab), filename });
            await loadFiles(instance.id, getFolderForTab(tab));
        } catch (e) {
            showAlert(`Ошибка переключения: ${e}`, 'error');
        }
    };

    useDismissOnOutside(!!modMenu, () => setModMenu(null), '.mod-context-menu');
    useDismissOnOutside(!!versionDialog, () => setVersionDialog(null), '.mod-version-modal');

    const selectTab = (next: TabId) => {
        setModMenu(null);
        setVersionDialog(null);
        setSearchMode(false);
        setSearchResults([]);
        setModrinthQuery("");
        setLocalSearch("");
        setSearchOffset(0);
        setHasMoreSearch(false);
        searchTokenRef.current += 1;
        activeTabRef.current = next;
        setTab(next);
    };

    const openAlternatives = async (filename: string) => {
        setModMenu(null);
        setAlternatives({ file: filename, items: [], loading: true });
        try {
            const items = await invoke<ModAlternative[]>("suggest_mod_alternatives", { instanceId: instance.id, filename });
            setAlternatives({ file: filename, items, loading: false });
        } catch (e) {
            setAlternatives({ file: filename, items: [], loading: false });
            showAlert(String(e), 'error');
        }
    };

    const searchAlternative = (query: string) => {
        setAlternatives(null);
        selectTab('mods');
        activeTabRef.current = 'mods';
        setSearchMode(true);
        setModrinthQuery(query);
        searchAll(false, query);
    };

    const openModVersions = async (filename: string) => {
        setModMenu(null);
        setVersionDialog({ file: filename, versions: [], loading: true, error: "" });
        try {
            const versions = await invoke<ModVersionInfo[]>("get_mod_versions", {
                instanceId: instance.id,
                filename,
                mcVersion: instance.version,
                loader: instance.loader,
            });
            setVersionDialog({ file: filename, versions, loading: false, error: "" });
        } catch (e) {
            setVersionDialog({ file: filename, versions: [], loading: false, error: String(e) });
        }
    };

    const installModVersion = async (versionId: string) => {
        if (!versionDialog) return;
        setInstallingVersionId(versionId);
        try {
            await invoke("install_modrinth_version", {
                instanceId: instance.id,
                oldFilename: versionDialog.file,
                versionId,
                mcVersion: instance.version,
                loader: instance.loader,
            });
            await loadFiles(instance.id, 'mods');
            setVersionDialog(null);
            showAlert("Версия мода установлена", 'success');
        } catch (e) {
            showAlert(`Ошибка установки версии: ${e}`, 'error');
        } finally {
            setInstallingVersionId(null);
        }
    };

    const searchAll = async (initial: boolean = false, query: string = "") => {
        const token = ++searchTokenRef.current;
        const searchTab = activeTabRef.current;
        setModrinthLoading(true);
        setSearchOffset(0);
        try {
            const projectType = searchTab === 'mods' ? 'mod' : (searchTab === 'shaders' ? 'shader' : 'resourcepack');
            const [modrinthRes, curseforgeRes] = await Promise.all([
                invoke<string>("search_modrinth", {
                    query, mcVersion: instance.version, loader: instance.loader, projectType, isInitial: initial, offset: 0
                }).catch(() => '{"hits":[]}'),
                invoke<string>("search_curseforge", {
                    query, mcVersion: instance.version, loader: instance.loader, projectType, isInitial: initial, offset: 0
                }).catch(() => '{"data":[]}'),
            ]);
            const modrinthData = JSON.parse(modrinthRes);
            const curseforgeData = JSON.parse(curseforgeRes);
            const combined: SearchResult[] = [];
            const seen = new Set<string>();
            for (const mod of (modrinthData.hits || [])) {
                const key = (mod.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (key && !seen.has(key)) {
                    seen.add(key);
                    combined.push({ source: 'modrinth', id: mod.project_id, title: mod.title, description: mod.description || '', icon: mod.icon_url || '', downloads: mod.downloads || 0 });
                }
            }
            for (const mod of (curseforgeData.data || [])) {
                const key = (mod.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (key && !seen.has(key)) {
                    seen.add(key);
                    combined.push({ source: 'curseforge', id: String(mod.id), title: mod.name, description: mod.summary || '', icon: mod.logo?.thumbnailUrl || '', downloads: mod.downloadCount || 0 });
                }
            }
            combined.sort((a, b) => b.downloads - a.downloads);
            if (token === searchTokenRef.current && activeTabRef.current === searchTab) {
                setSearchResults(combined);
                setHasMoreSearch(combined.length >= 20);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setModrinthLoading(false);
        }
    };

    const loadMoreSearch = async () => {
        if (loadingMoreSearch || !hasMoreSearch) return;
        const token = searchTokenRef.current;
        const searchTab = activeTabRef.current;
        const offset = searchOffset + 20;
        setLoadingMoreSearch(true);
        try {
            const projectType = searchTab === 'mods' ? 'mod' : (searchTab === 'shaders' ? 'shader' : 'resourcepack');
            const [modrinthRes, curseforgeRes] = await Promise.all([
                invoke<string>("search_modrinth", {
                    query: modrinthQuery, mcVersion: instance.version, loader: instance.loader, projectType, isInitial: false, offset
                }).catch(() => '{"hits":[]}'),
                invoke<string>("search_curseforge", {
                    query: modrinthQuery, mcVersion: instance.version, loader: instance.loader, projectType, isInitial: false, offset
                }).catch(() => '{"data":[]}'),
            ]);
            const modrinthData = JSON.parse(modrinthRes);
            const curseforgeData = JSON.parse(curseforgeRes);
            const combined: SearchResult[] = [];
            const seen = new Set(searchResults.map(item => (item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
            for (const mod of (modrinthData.hits || [])) {
                const key = (mod.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (key && !seen.has(key)) {
                    seen.add(key);
                    combined.push({ source: 'modrinth', id: mod.project_id, title: mod.title, description: mod.description || '', icon: mod.icon_url || '', downloads: mod.downloads || 0 });
                }
            }
            for (const mod of (curseforgeData.data || [])) {
                const key = (mod.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (key && !seen.has(key)) {
                    seen.add(key);
                    combined.push({ source: 'curseforge', id: String(mod.id), title: mod.name, description: mod.summary || '', icon: mod.logo?.thumbnailUrl || '', downloads: mod.downloadCount || 0 });
                }
            }
            if (token === searchTokenRef.current && activeTabRef.current === searchTab) {
                const merged = [...searchResults, ...combined];
                setSearchResults(merged);
                setSearchOffset(offset);
                setHasMoreSearch(combined.length >= 20);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingMoreSearch(false);
        }
    };

    const installMod = async (result: SearchResult) => {
        logUser(`install mod: ${result.title}`);
        try {
            const projectType = tab === 'mods' ? 'mod' : (tab === 'shaders' ? 'shader' : 'resourcepack');
            if (result.source === 'modrinth') {
                await invoke("install_modrinth_mod", { projectId: result.id, mcVersion: instance.version, loader: instance.loader, instanceId: instance.id, projectType });
            } else {
                await invoke("install_curseforge_mod", { modId: parseInt(result.id), mcVersion: instance.version, loader: instance.loader, instanceId: instance.id, projectType });
            }
            if (projectType === 'mod') {
                setInstalledRefs(prev => prev.some(ref => ref.project_id === result.id) ? prev : [...prev, { project_id: result.id, source: result.source, title: result.title, filename: result.title }]);
            }
            await new Promise(r => setTimeout(r, 800));
            loadFiles(instance.id, getFolderForTab(tab));
            if (projectType === 'mod') {
                invoke<{ project_id: string; source: string; title: string; filename: string }[]>("get_installed_mod_refs", { instanceId: instance.id })
                    .then(setInstalledRefs)
                    .catch(() => {});
            }
        } catch (e) {
            showAlert(`Ошибка установки: ${e}`, 'error');
        }
    };

    const handleVerify = async () => {
        if (isVerifying) return;
        setIsVerifying(true);
        try {
            await invoke("verify_instance_files", { instanceId: instance.id });
        } catch (e) {
            showAlert(`Ошибка подготовки: ${e}`, 'error');
        } finally {
            setIsVerifying(false);
            loadFiles(instance.id, getFolderForTab(tab));
        }
    };

    return (
        <div className="container" style={{ padding: 20, height: '100vh', width: '100vw', overflowY: 'auto', display: 'block' }} onContextMenu={(e) => e.preventDefault()}>
            {renderBackground()}
            <div className={`settings-layout ${isModern ? 'glass-panel' : ''}`} style={{ height: 'calc(100vh - 40px)', minHeight: 0, position: 'relative', zIndex: 1, padding: isModern ? '15px' : '0', borderRadius: isModern ? '16px' : '0' }}>
                <div className="settings-sidebar" style={{ background: isModern ? 'transparent' : '' }}>
                    <button className={tab === 'general' ? 'active' : ''} onClick={() => selectTab('general')}>Общие</button>
                    <button className={tab === 'version' ? 'active' : ''} onClick={() => selectTab('version')}>Версия</button>
                    <button className={tab === 'mods' ? 'active' : ''} onClick={() => selectTab('mods')}>Моды</button>
                    <button className={tab === 'worlds' ? 'active' : ''} onClick={() => selectTab('worlds')}>Миры</button>
                    <button className={tab === 'resources' ? 'active' : ''} onClick={() => selectTab('resources')}>Ресурспаки</button>
                    <button className={tab === 'shaders' ? 'active' : ''} onClick={() => selectTab('shaders')}>Шейдеры</button>
                    <button className={tab === 'screenshots' ? 'active' : ''} onClick={() => selectTab('screenshots')}>Скриншоты</button>
                    <button className={tab === 'servers' ? 'active' : ''} onClick={() => selectTab('servers')}>Сервера</button>
                    <button className={tab === 'settings' ? 'active' : ''} onClick={() => selectTab('settings')}>Настройки</button>
                    <button className={tab === 'logs' ? 'active' : ''} onClick={() => selectTab('logs')}>Журнал</button>
                </div>
                <div className="settings-content" style={{ background: isModern ? 'transparent' : '', height: '100%', minHeight: 0 }}>
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={tab}
                            initial={isModern ? { opacity: 0, y: 10 } : {}}
                            animate={isModern ? { opacity: 1, y: 0 } : {}}
                            exit={isModern ? { opacity: 0, y: -10 } : {}}
                            transition={{ duration: 0.2 }}
                            style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
                        >
                            {tab === 'general' && (
                                <div className="settings-body">
                                    <div className="setting-group">
                                        <label>Название:</label>
                                        <input type="text" value={instance.name} onChange={(e) => setInstance({ ...instance, name: e.target.value })} className="text-input" />
                                    </div>
                                    <div className="setting-group">
                                        <label>Группа:</label>
                                        <input type="text" value={instance.group} onChange={(e) => setInstance({ ...instance, group: e.target.value })} className="text-input" />
                                    </div>
                                    <div className="setting-group">
                                        <label>Заметки:</label>
                                        <textarea value={instance.notes || ""} onChange={(e) => setInstance({ ...instance, notes: e.target.value })} className="text-input" rows={3} placeholder="Заметки о сборке..." />
                                    </div>
                                    <div className="setting-group">
                                        <label>Иконка:</label>
                                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                            <div style={{ width: '48px', height: '48px', borderRadius: '8px', overflow: 'hidden', background: '#333' }}>
                                                <InstanceIcon path={instance.icon || undefined} />
                                            </div>
                                            <button className="configure-btn" onClick={handleBrowseIcon}>Обзор...</button>
                                            <button className="configure-btn reset-btn" onClick={() => setConfirmResetIcon(true)}><RotateCcw size={16}/></button>
                                        </div>
                                    </div>
                                    <div className="setting-group">
                                        <SoundRepair
                                            defaultVersion={instance.version}
                                            instanceId={instance.id}
                                            showAlert={showAlert}
                                        />
                                    </div>
                                    <div className="instance-stats-card">
                                        <div><span>Запусков</span><b>{stats?.launches || 0}</b></div>
                                        <div><span>В игре</span><b>{formatPlaytime(stats?.playtimeSeconds || 0)}</b></div>
                                        <div><span>Размер</span><b>{formatBytes(diskSize)}</b></div>
                                        <div><span>Последний запуск</span><b>{stats?.lastPlayed ? new Date(stats.lastPlayed).toLocaleDateString("ru-RU") : "—"}</b></div>
                                    </div>
                                    <div className="modal-actions">
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="save-btn" onClick={saveInstance}>Сохранить</motion.button>
                                        {onLaunchSafe && (
                                            <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={() => onLaunchSafe(instance)}>
                                                <ShieldOff size={16}/> Без модов
                                            </motion.button>
                                        )}
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="default-btn" onClick={closeWindow}>Отмена</motion.button>
                                    </div>
                                </div>
                            )}

                            {tab === 'version' && (
                                <div className="settings-body">
                                    <div className="instance-selectors-row">
                                        <div className="form-group" style={{ flex: 1 }}>
                                            <label>Версия Майнкрафта:</label>
                                            <select value={instance.version} onChange={(e) => {
                                                const newVer = e.target.value;
                                                const newJava = getJavaMajorVersion(newVer);
                                                let gc = instance.gc || "";
                                                if (gc && !isGcAvailable(gc, newJava)) gc = "";
                                                let loader = instance.loader;
                                                if (loader === "Forge" && !supportedVersions.forge.includes(newVer)) loader = "Vanilla";
                                                if (loader === "Fabric" && !supportedVersions.fabric.includes(newVer)) loader = "Vanilla";
                                                if (loader === "NeoForge" && !supportedVersions.neoforge.includes(newVer)) loader = "Vanilla";
                                                setInstance({ ...instance, version: newVer, loader, gc, loader_version: "" });
                                            }} className="text-input">
                                                {allVersions
                                                    .filter(v => {
                                                        const april = isAprilFoolsVersion(v.id, v.releaseTime);
                                                        if (april) return versionFilters.aprilFools;
                                                        if (v.type === "release") return versionFilters.oldReleases || new Date(v.releaseTime).getTime() >= new Date("2014-06-26").getTime();
                                                        if (v.type === "snapshot") return versionFilters.snapshots;
                                                        if (v.type === "old_beta") return versionFilters.betas;
                                                        if (v.type === "old_alpha") return versionFilters.alphas;
                                                        return false;
                                                    })
                                                    .map(v => {
                                                        const april = isAprilFoolsVersion(v.id, v.releaseTime);
                                                        const suffix = april ? " · шуточная" : v.type === "snapshot" ? " · снапшот" : v.type === "old_beta" ? " · бета" : v.type === "old_alpha" ? " · альфа" : "";
                                                        return (
                                                            <option key={v.id} value={v.id}>{april ? "🤣 " : ""}{v.id}{suffix}</option>
                                                        );
                                                    })}
                                            </select>
                                        </div>
                                        <div className="form-group" style={{ flex: 1 }}>
                                            <label>Загрузчик:</label>
                                            <select value={instance.loader} onChange={(e) => setInstance({ ...instance, loader: e.target.value, loader_version: "" })} className="text-input">
                                                <option value="Vanilla">Vanilla</option>
                                                <option value="Forge" disabled={!supportedVersions.forge.includes(instance.version)}>Forge</option>
                                                <option value="Fabric" disabled={!supportedVersions.fabric.includes(instance.version)}>Fabric</option>
                                                <option value="NeoForge" disabled={!supportedVersions.neoforge.includes(instance.version)}>NeoForge</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div className="version-type-toggles">
                                        <span className="version-type-title">Показывать версии:</span>
                                        <label><input type="checkbox" checked={versionFilters.snapshots} onChange={() => onVersionFiltersChange({ ...versionFilters, snapshots: !versionFilters.snapshots })} /> Снапшоты</label>
                                        <label><input type="checkbox" checked={versionFilters.betas} onChange={() => onVersionFiltersChange({ ...versionFilters, betas: !versionFilters.betas })} /> Беты</label>
                                        <label><input type="checkbox" checked={versionFilters.alphas} onChange={() => onVersionFiltersChange({ ...versionFilters, alphas: !versionFilters.alphas })} /> Альфы</label>
                                        <label><input type="checkbox" checked={versionFilters.oldReleases} onChange={() => onVersionFiltersChange({ ...versionFilters, oldReleases: !versionFilters.oldReleases })} /> Релизы до 1.7.10</label>
                                        <label><input type="checkbox" checked={versionFilters.aprilFools} onChange={() => onVersionFiltersChange({ ...versionFilters, aprilFools: !versionFilters.aprilFools })} /> 🤣 Шуточные</label>
                                    </div>
                                    {instance.loader !== 'Vanilla' && (
                                        <div className="form-group" style={{ marginTop: '15px' }}>
                                            <label>Версия загрузчика:</label>
                                            <select value={instance.loader_version || ""} onChange={(e) => setInstance({ ...instance, loader_version: e.target.value })} className="text-input">
                                                <option value="">Автоматически (Рекомендуемая)</option>
                                                {availableLoaderVersions.map(v => (
                                                    <option key={v.version} value={v.version}>{v.version} {v.recommended ? '⭐' : ''}</option>
                                                ))}
                                            </select>
                                            <div className="gc-hint">⭐ - Рекомендуемая версия для вашей сборки.</div>
                                        </div>
                                    )}
                                    <div className="instance-stats-card">
                                        <div><span>Запусков</span><b>{stats?.launches || 0}</b></div>
                                        <div><span>В игре</span><b>{formatPlaytime(stats?.playtimeSeconds || 0)}</b></div>
                                        <div><span>Размер</span><b>{formatBytes(diskSize)}</b></div>
                                        <div><span>Последний запуск</span><b>{stats?.lastPlayed ? new Date(stats.lastPlayed).toLocaleDateString("ru-RU") : "—"}</b></div>
                                    </div>
                                    <div className="modal-actions">
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="save-btn" onClick={saveInstance}>Сохранить</motion.button>
                                        {onLaunchSafe && (
                                            <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={() => onLaunchSafe(instance)}>
                                                <ShieldOff size={16}/> Без модов
                                            </motion.button>
                                        )}
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="default-btn" onClick={closeWindow}>Отмена</motion.button>
                                    </div>
                                </div>
                            )}

                            {['mods', 'shaders', 'resources', 'worlds'].includes(tab) && (
                                <div className="settings-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                                    {!searchMode ? (
                                        <>
                                            <div style={{ display: 'flex', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                                                {tab !== 'worlds' && (
                                                    <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="save-btn" onClick={() => { setSearchMode(true); searchAll(true, ""); }}>
                                                        <Plus size={16}/> Скачать {tab === 'mods' ? 'мод' : (tab === 'shaders' ? 'шейдер' : 'ресурспак')}
                                                    </motion.button>
                                                )}
                                                <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={handleVerify} disabled={isVerifying} title="Подготовить модпак">
                                                    <ShieldAlert size={16} className={isVerifying ? "spin" : ""} /> {isVerifying ? 'Подготовка...' : 'Подготовить'}
                                                </motion.button>
                                                <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={() => setShowDeps(true)} style={{ background: 'var(--panel-hover)' }}>
                                                    Зависимости
                                                </motion.button>
                                                <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={() => setShowGraph(true)} style={{ background: 'var(--panel-hover)' }}>
                                                    Граф
                                                </motion.button>
                                            </div>

                                            <div className="modrinth-search-bar">
                                                <input
                                                    type="text"
                                                    placeholder={isWorldsTab ? "Поиск миров..." : "Поиск в установленных..."}
                                                    value={localSearch}
                                                    onChange={(e) => setLocalSearch(e.target.value)}
                                                    className="text-input"
                                                />
                                            </div>

                                            {filteredFiles.length > 0 && (
                                                <div className="mods-counter">
                                                    {isWorldsTab
                                                        ? `Найдено: ${filteredFiles.length}`
                                                        : `Найдено: ${filteredFiles.length} • Включено: ${filteredFiles.filter((f: any) => !f.raw.endsWith('.disabled')).length} • Выключено: ${filteredFiles.filter((f: any) => f.raw.endsWith('.disabled')).length}`}
                                                </div>
                                            )}

                                            {selectedFiles.size > 0 && (
                                                <div style={{ display: 'flex', gap: '10px', padding: '10px', background: 'var(--primary-color)', borderRadius: '8px', marginBottom: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                    <span style={{ color: 'white', fontWeight: 'bold' }}>Выделено: {selectedFiles.size}</span>
                                                    <button className="configure-btn" onClick={() => setSelectedFiles(new Set(filteredFiles.map((f: any) => f.raw)))} style={{ background: 'white', color: 'black' }}>Выбрать все ({filteredFiles.length})</button>
                                                    <button className="configure-btn" onClick={async () => {
                                                        for (const file of Array.from(selectedFiles)) {
                                                            try { await invoke("toggle_file", { id: instance.id, folder: getFolderForTab(tab), filename: file }); } catch {}
                                                        }
                                                        setSelectedFiles(new Set());
                                                        loadFiles(instance.id, getFolderForTab(tab));
                                                    }} style={{ background: 'white', color: 'black' }}>Вкл/Выкл</button>
                                                    <button className="configure-btn" onClick={() => setDeleteConfirm({ type: 'mods', ids: Array.from(selectedFiles), names: Array.from(selectedFiles) })} style={{ background: '#d32f2f', color: 'white' }}>Удалить</button>
                                                    <button className="configure-btn" onClick={() => setSelectedFiles(new Set())} style={{ background: 'transparent', color: 'white', border: '1px solid white' }}>Отмена</button>
                                                </div>
                                            )}

                                            <div className="installed-files-list" style={{ flex: 1, overflowY: 'auto' }}>
                                                {filteredFiles.length === 0 && <p style={{ opacity: 0.5, textAlign: 'center' }}>Пусто</p>}
                                                {filteredFiles.map((file: any) => {
                                                    const isEnabled = !file.raw.endsWith(".disabled");
                                                    const isSelected = selectedFiles.has(file.raw);
                                                    return (
                                                        <div key={file.raw} className={`file-item ${isSelected ? 'selected' : ''}`} onContextMenu={(e) => {
                                                            if (tab !== 'mods') return;
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                            setModMenu({ x: e.clientX, y: e.clientY, file: file.raw });
                                                        }}>
                                                            {isWorldsTab ? (
                                                                <span>{file.raw}</span>
                                                            ) : (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%' }}>
                                                                    <ModIcon instanceId={instance.id} filename={file.raw} />
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isSelected}
                                                                        onChange={(e) => {
                                                                            const next = new Set(selectedFiles);
                                                                            if (e.target.checked) next.add(file.raw); else next.delete(file.raw);
                                                                            setSelectedFiles(next);
                                                                        }}
                                                                    />
                                                                    <label className="file-checkbox" style={{ flex: 1, margin: 0 }}>
                                                                        <input type="checkbox" checked={isEnabled} onChange={() => {
                                                                            if (isEnabled) setDependencyWarning({ filename: file.raw, action: 'disable' });
                                                                            else toggleModFile(file.raw);
                                                                        }} />
                                                                        <span style={{ opacity: isEnabled ? 1 : 0.5 }}>{file.raw.replace(".disabled", "")}</span>
                                                                    </label>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="modrinth-search-bar">
                                                <button className="configure-btn" onClick={() => { setSearchMode(false); setModrinthQuery(""); setSearchResults([]); }} style={{ padding: '0 10px' }}>
                                                    <ArrowLeft size={16}/>
                                                </button>
                                                <input
                                                    type="text"
                                                    placeholder="Поиск (пусто = популярные)..."
                                                    value={modrinthQuery}
                                                    onChange={(e) => setModrinthQuery(e.target.value)}
                                                    onKeyDown={(e) => { if (e.key === 'Enter') searchAll(!modrinthQuery.trim(), modrinthQuery); }}
                                                    className="text-input"
                                                />
                                                <button className="configure-btn" onClick={() => searchAll(!modrinthQuery.trim(), modrinthQuery)} disabled={modrinthLoading}>
                                                    <Search size={16}/>
                                                </button>
                                            </div>
                                            <div className="modrinth-results" style={{ flex: 1, overflowY: 'auto' }}>
                                                {modrinthLoading && <p>Загрузка...</p>}
                                                {!modrinthLoading && searchResults.length === 0 && <p style={{ textAlign: 'center', opacity: 0.5 }}>Ничего не найдено</p>}
                                                {searchResults.map((mod) => {
                                                    const isInstalled = isResultInstalled(mod);
                                                    return (
                                                        <motion.div
                                                            key={`${mod.source}-${mod.id}`}
                                                            className={`mod-item ${isModern ? 'glass-panel' : ''}`}
                                                            whileHover={isModern ? { scale: 1.01, boxShadow: "0 0 15px var(--glow-color)" } : {}}
                                                        >
                                                            <img src={mod.icon || "https://mcheads.ru/heads/medium/front/powq.png"} alt="icon" className="mod-icon" onError={(e) => { e.currentTarget.src = "https://mcheads.ru/heads/medium/front/powq.png"; }} />
                                                            <div className="mod-info">
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                    <b>{mod.title}</b>
                                                                    <span className={`source-badge source-${mod.source}`}>{mod.source === 'modrinth' ? 'Modrinth' : 'CurseForge'}</span>
                                                                </div>
                                                                <p>{mod.description}</p>
                                                            </div>
                                                            <motion.button whileHover={isModern ? { scale: 1.05 } : {}} whileTap={{ scale: 0.95 }} className="configure-btn" onClick={() => installMod(mod)} disabled={isInstalled} style={isInstalled ? { opacity: 0.5, cursor: 'not-allowed' } : {}}>
                                                                {isInstalled ? 'Установлен' : 'Скачать'}
                                                            </motion.button>
                                                        </motion.div>
                                                    );
                                                })}
                                                {hasMoreSearch && (
                                                    <button className="configure-btn" onClick={loadMoreSearch} disabled={loadingMoreSearch} style={{ margin: '10px auto', minWidth: 180 }}>
                                                        {loadingMoreSearch ? 'Загружаю...' : 'Показать ещё'}
                                                    </button>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}

                            {tab === 'screenshots' && (
                                <div className="settings-body" style={{ flex: 1, overflowY: 'auto' }}>
                                    <div className="screenshot-grid">
                                        {screenshots.length === 0 && <p style={{ opacity: 0.5 }}>Нет скриншотов</p>}
                                        {screenshots.map(shot => (
                                            <ScreenshotThumb
                                                key={shot}
                                                absPath={instanceAbsPath}
                                                filename={shot}
                                                onClick={() => setViewingScreenshot(shot)}
                                                onContextMenu={(e) => {
                                                    e.preventDefault();
                                                    setDeleteConfirm({ type: 'screenshot', ids: [shot], names: [shot] });
                                                }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            )}

                            {tab === 'servers' && (
                                <div className="settings-body" style={{ flex: 1, overflowY: 'auto' }}>
                                    <div className="setting-group">
                                        <label>Добавить сервер:</label>
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                            <input
                                                type="text"
                                                placeholder="Название"
                                                value={newServerName}
                                                onChange={(e) => setNewServerName(e.target.value)}
                                                className="text-input"
                                                style={{ flex: 1, minWidth: '120px' }}
                                            />
                                            <input
                                                type="text"
                                                placeholder="IP или домен"
                                                value={newServerIp}
                                                onChange={(e) => setNewServerIp(e.target.value)}
                                                className="text-input"
                                                style={{ flex: 2, minWidth: '180px' }}
                                            />
                                            <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="save-btn" onClick={addServer} style={{ flex: '0 0 auto', padding: '0 20px' }}>
                                                <Plus size={16}/> Добавить
                                            </motion.button>
                                        </div>
                                    </div>

                                    <div className="installed-files-list" style={{ marginTop: '12px' }}>
                                        {servers.length === 0 && <p style={{ opacity: 0.5, textAlign: 'center' }}>Нет серверов</p>}
                                        {servers.map((srv, idx) => (
                                            <div key={idx} className="file-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <div>
                                                    <b>{srv.name}</b> <span style={{ opacity: 0.7, marginLeft: '8px' }}>{srv.ip}</span>
                                                </div>
                                                <button className="delete-btn" onClick={() => removeServer(idx)}><Trash2 size={16}/></button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {tab === 'settings' && (
                                <div className="settings-body" style={{ flex: 1, overflowY: 'auto' }}>
                                    <div className="setting-group">
                                        <label>Память (ОЗУ):</label>
                                        {memoryInfo && (
                                            <div style={{ fontSize: '0.85rem', marginBottom: '6px', opacity: 0.85 }}>
                                                Всего: <b>{memoryInfo.total_ram_mb} МБ</b> · Рекомендуется для {instance.loader}: <b style={{ color: 'var(--primary-color)' }}>{memoryInfo.recommended_mb} МБ</b>
                                            </div>
                                        )}
                                        <div className="slider-row">
                                            <input
                                                type="range"
                                                min={memoryInfo ? memoryInfo.min_mb : 1024}
                                                max={memoryInfo ? memoryInfo.safe_max_mb : 16384}
                                                step="512"
                                                value={instance.ram}
                                                onChange={(e) => setInstance({ ...instance, ram: Number(e.target.value) })}
                                            />
                                            <span className="slider-val">{instance.ram} МБ</span>
                                        </div>
                                        {memoryInfo && (
                                            <button className="configure-btn" onClick={() => setInstance({ ...instance, ram: memoryInfo.recommended_mb })} style={{ marginTop: '6px' }}>
                                                Применить рекомендованное
                                            </button>
                                        )}
                                        {memoryInfo && instance.ram > memoryInfo.safe_max_mb && (
                                            <div className="gc-hint gc-hint-danger">⚠ Превышает безопасный лимит ({memoryInfo.safe_max_mb} МБ). Возможны краши.</div>
                                        )}
                                    </div>
                                    <div className="setting-group">
                                        <label>Java (путь):</label>
                                        <input type="text" value={instance.java_path} onChange={(e) => setInstance({ ...instance, java_path: e.target.value })} className="text-input" placeholder="Автоматически" />
                                    </div>
                                    <div className="setting-group">
                                        <label>Сборщик мусора (GC):</label>
                                        <select value={instance.gc || ""} onChange={(e) => setInstance({ ...instance, gc: e.target.value })} className="text-input">
                                            <option value="">По умолчанию (Java выбирает сама)</option>
                                            <option value="g1gc">G1GC (универсальный)</option>
                                            <option value="zgc" disabled={currentJava < 15}>ZGC {currentJava < 15 ? `— недоступно (требует Java 15+, у вас Java ${currentJava})` : "(Java 15+)"}</option>
                                            <option value="parallel">Parallel (универсальный)</option>
                                            <option value="serial">Serial (универсальный, медленный)</option>
                                            <option value="shenandoah" disabled={currentJava < 12}>Shenandoah {currentJava < 12 ? `— недоступно (требует Java 12+, у вас Java ${currentJava})` : "(Java 12+)"}</option>
                                        </select>
                                        <div className={`gc-hint ${gcInvalid ? "gc-hint-danger" : ""}`}>
                                            {gcInvalid
                                                ? `⚠ ${instance.gc!.toUpperCase()} ${getGcRequirementText(instance.gc!)}. У Minecraft ${instance.version} используется Java ${currentJava}. Флаг будет проигнорирован при запуске.`
                                                : `Версия Minecraft ${instance.version} → Java ${currentJava}.`}
                                        </div>
                                    </div>
                                    <div className="setting-group">
                                        <label>Доп. JVM аргументы:</label>
                                        <input type="text" value={instance.jvm_args || ""} onChange={(e) => setInstance({ ...instance, jvm_args: e.target.value })} className="text-input" placeholder="-XX:+UseStringDeduplication -Dfml.readTimeout=180" />
                                        {validateJvmArgs(instance.jvm_args || "", currentJava).some(i => i.severity === 'error') && (
                                            <div className="gc-hint gc-hint-danger">
                                                {validateJvmArgs(instance.jvm_args || "", currentJava).filter(i => i.severity === 'error').map(i => `${i.arg}: ${i.message}`).join(' ')}
                                            </div>
                                        )}
                                    </div>
                                    <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '15px', marginTop: '15px' }}>
                                        <DiagnosticsPanel
                                            version={instance.version}
                                            loader={instance.loader}
                                            ram={instance.ram}
                                            instanceId={instance.id}
                                            javaPath={instance.java_path}
                                            showAlert={showAlert}
                                        />
                                    </div>
                                    <div className="instance-stats-card">
                                        <div><span>Запусков</span><b>{stats?.launches || 0}</b></div>
                                        <div><span>В игре</span><b>{formatPlaytime(stats?.playtimeSeconds || 0)}</b></div>
                                        <div><span>Размер</span><b>{formatBytes(diskSize)}</b></div>
                                        <div><span>Последний запуск</span><b>{stats?.lastPlayed ? new Date(stats.lastPlayed).toLocaleDateString("ru-RU") : "—"}</b></div>
                                    </div>
                                    <div className="modal-actions">
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="save-btn" onClick={saveInstance}>Сохранить</motion.button>
                                        {onLaunchSafe && (
                                            <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="configure-btn" onClick={() => onLaunchSafe(instance)}>
                                                <ShieldOff size={16}/> Без модов
                                            </motion.button>
                                        )}
                                        <motion.button whileHover={isModern ? { scale: 1.02 } : {}} whileTap={{ scale: 0.98 }} className="default-btn" onClick={closeWindow}>Отмена</motion.button>
                                    </div>
                                </div>
                            )}

                            {tab === 'logs' && (
                                <div className="logs-wrapper" style={{ flex: 1, minHeight: 0 }}>
                                    <LiveConsole text={instanceLogs} onRefresh={() => fetchLogs(instance.id)} />
                                </div>
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>

            {modMenu && (
                <div className="mod-context-menu" style={{ left: modMenu.x, top: modMenu.y }} onMouseDown={(e) => e.stopPropagation()}>
                    <button onClick={() => openModVersions(modMenu.file)}>Выбрать версию</button>
                    <button onClick={() => openAlternatives(modMenu.file)}>Найти замену</button>
                    <button onClick={() => { setModMenu(null); setShowDeps(true); }}>Зависимости</button>
                    <button onClick={() => { setModMenu(null); setShowGraph(true); }}>Граф зависимостей</button>
                    <button onClick={async () => {
                        const file = modMenu.file;
                        setModMenu(null);
                        await toggleModFile(file);
                    }}>{modMenu.file.endsWith('.disabled') ? 'Включить' : 'Отключить'}</button>
                    <button className="danger" onClick={() => {
                        setDeleteConfirm({ type: 'mods', ids: [modMenu.file], names: [modMenu.file] });
                        setModMenu(null);
                    }}>Удалить</button>
                </div>
            )}

            <ModAlternativesModal
                open={!!alternatives}
                filename={alternatives?.file || ""}
                items={alternatives?.items || []}
                loading={alternatives?.loading || false}
                onSearch={searchAlternative}
                onClose={() => setAlternatives(null)}
            />

            <ModDependenciesPanel
                open={showDeps}
                instanceId={instance.id}
                onClose={() => setShowDeps(false)}
                onOpenGraph={() => { setShowDeps(false); setShowGraph(true); }}
                onOpenBestiary={() => { setShowDeps(false); invoke("open_error_site").catch(() => {}); }}
            />

            <ModGraphPanel
                open={showGraph}
                instanceId={instance.id}
                onClose={() => setShowGraph(false)}
                onOpenBestiary={() => { setShowGraph(false); invoke("open_error_site").catch(() => {}); }}
            />

            {versionDialog && (
                <div className="mod-version-overlay" onMouseDown={() => setVersionDialog(null)}>
                    <div className="mod-version-modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="mod-version-head">
                            <div>
                                <h3>Выбрать версию</h3>
                                <p>{versionDialog.file.replace('.disabled', '')}</p>
                            </div>
                            <button className="close-icon" onClick={() => setVersionDialog(null)}><X size={20}/></button>
                        </div>
                        {versionDialog.loading && <div className="mod-version-empty">Загрузка версий...</div>}
                        {!versionDialog.loading && versionDialog.error && <div className="mod-version-error">{versionDialog.error}</div>}
                        {!versionDialog.loading && !versionDialog.error && versionDialog.versions.length === 0 && (
                            <div className="mod-version-empty">Нет версий для Minecraft {instance.version} / {instance.loader}</div>
                        )}
                        {!versionDialog.loading && !versionDialog.error && versionDialog.versions.length > 0 && (
                            <div className="mod-version-list">
                                {versionDialog.versions.map(version => (
                                    <button key={version.id} className="mod-version-item" disabled={!!installingVersionId} onClick={() => installModVersion(version.id)}>
                                        <span className="mod-version-number">{version.version_number}</span>
                                        <span className="mod-version-name">{version.name || version.version_number}</span>
                                        <span className="mod-version-meta">{version.game_versions.join(', ')} · {version.loaders.join(', ')}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <DeleteConfirmModal
                open={!!deleteConfirm}
                type={deleteConfirm?.type || null}
                count={deleteConfirm?.ids.length || 0}
                name={deleteConfirm?.names[0] || ""}
                onConfirm={async () => {
                    if (!deleteConfirm) return;
                    if (deleteConfirm.type === 'mods') {
                        for (const file of deleteConfirm.ids) {
                            try { await invoke("delete_mod_file", { instanceId: instance.id, filename: file }); } catch {}
                            try { await invoke("remove_installed_mod_ref", { instanceId: instance.id, filename: file }); } catch {}
                        }
                        setInstalledRefs(prev => prev.filter(ref => !deleteConfirm.ids.includes(ref.filename)));
                        setSelectedFiles(new Set());
                        loadFiles(instance.id, getFolderForTab(tab));
                    } else if (deleteConfirm.type === 'screenshot') {
                        await invoke("delete_screenshot", { instanceId: instance.id, filename: deleteConfirm.ids[0] });
                        fetchScreenshots(instance.id);
                        setViewingScreenshot(null);
                    }
                    setDeleteConfirm(null);
                }}
                onClose={() => setDeleteConfirm(null)}
                uiMode={uiMode}
            />

            <DependencyWarningModal
                warning={dependencyWarning}
                onConfirm={async () => {
                    if (!dependencyWarning) return;
                    if (dependencyWarning.action === 'delete') {
                        await invoke("delete_mod_file", { instanceId: instance.id, filename: dependencyWarning.filename });
                        loadFiles(instance.id, getFolderForTab(tab));
                    } else {
                        toggleModFile(dependencyWarning.filename);
                    }
                    setDependencyWarning(null);
                }}
                onClose={() => setDependencyWarning(null)}
                uiMode={uiMode}
            />

            {confirmResetIcon && (
                <div className="modal-overlay">
                    <div className="modal-content confirm-modal">
                        <h3>Вы уверены?</h3>
                        <p>Иконка будет сброшена на стандартный блок травы.</p>
                        <div className="modal-actions">
                            <button className="save-btn" onClick={handleResetIcon}>Да</button>
                            <button className="default-btn" onClick={() => setConfirmResetIcon(false)}>Нет</button>
                        </div>
                    </div>
                </div>
            )}

            {viewingScreenshot && (
                <div className="screenshot-viewer" onClick={() => setViewingScreenshot(null)}>
                    <div className="screenshot-viewer-content" onClick={e => e.stopPropagation()}>
                        <ScreenshotViewerImage absPath={instanceAbsPath} filename={viewingScreenshot} />
                        <div className="screenshot-controls">
                            <button className="save-btn" onClick={() => invoke("open_path", { path: `${instanceAbsPath}/screenshots/${viewingScreenshot}` })}><Folder size={16}/> Открыть в системе</button>
                            <button className="save-btn" onClick={() => navigator.clipboard.writeText(viewingScreenshot)}><Copy size={16}/> Скопировать имя</button>
                            <button className="default-btn" style={{ background: '#d32f2f', color: 'white' }} onClick={() => setDeleteConfirm({ type: 'screenshot', ids: [viewingScreenshot], names: [viewingScreenshot] })}><Trash2 size={16}/> Удалить</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}