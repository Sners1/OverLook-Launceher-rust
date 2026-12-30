import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X, Upload, Loader, HelpCircle } from "lucide-react";
import { DEFAULT_ICON, isAprilFoolsVersion } from "../utils";
import type { ModpackHit, LoaderVersion } from "../types";
import { AnimatedModal } from "../components/AnimatedModal";
import { LoaderIcon } from "../components/LoaderIcon";

interface Props {
    open: boolean;
    allVersions: any[];
    supportedVersions: { forge: string[]; fabric: string[]; neoforge: string[] };
    targetGroup: string | null;
    onClose: () => void;
    onCreate: (params: {
        name: string;
        version: string;
        loader: string;
        loaderVersion: string;
        group: string | null;
    }) => Promise<void>;
    onInstallModpack: (projectId: string, title: string, iconUrl: string, instanceName: string) => Promise<void>;
    onImport: () => Promise<void>;
    onError: (msg: string) => void;
    onOpenHelp: () => void;
    uiMode: string;
}

export function CreateInstanceModal({
                                        open, allVersions, supportedVersions, targetGroup,
                                        onClose, onCreate, onInstallModpack, onImport, onError, onOpenHelp, uiMode
                                    }: Props) {
    const [createTab, setCreateTab] = useState("vanilla");
    const [newInstanceName, setNewInstanceName] = useState("");
    const [newInstanceVersion, setNewInstanceVersion] = useState("");
    const [newInstanceLoader, setNewInstanceLoader] = useState("Vanilla");
    const [newInstanceLoaderVersion, setNewInstanceLoaderVersion] = useState("");
    const [createLoaderVersions, setCreateLoaderVersions] = useState<LoaderVersion[]>([]);

    const [showSnapshots, setShowSnapshots] = useState(false);
    const [showAlphas, setShowAlphas] = useState(false);
    const [showBetas, setShowBetas] = useState(false);
    const [showAprilFools, setShowAprilFools] = useState(false);

    const [modpackQuery, setModpackQuery] = useState("");
    const [modpackResults, setModpackResults] = useState<ModpackHit[]>([]);
    const [modpackLoading, setModpackLoading] = useState(false);
    const [modpackOffset, setModpackOffset] = useState(0);
    const [hasMoreModpacks, setHasMoreModpacks] = useState(false);
    const [loadingMoreModpacks, setLoadingMoreModpacks] = useState(false);
    const [installingModpack, setInstallingModpack] = useState<string | null>(null);

    const filteredVersions = allVersions.filter(v => {
        const april = isAprilFoolsVersion(v.id, v.releaseTime);
        if (april) return showAprilFools;
        if (v.type === "snapshot" && !showSnapshots) return false;
        if (v.type === "old_alpha" && !showAlphas) return false;
        if (v.type === "old_beta" && !showBetas) return false;
        return true;
    });

    useEffect(() => {
        if (!open) return;
        if (filteredVersions.length === 0) return;
        const current = filteredVersions.find((v: any) => v.id === newInstanceVersion);
        if (current) return;
        const first = filteredVersions.find((v: any) => v.type === "release");
        setNewInstanceVersion(first ? first.id : filteredVersions[0].id);
    }, [open, allVersions, showSnapshots, showAlphas, showBetas, showAprilFools]);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        if (newInstanceLoader !== 'Vanilla' && newInstanceVersion) {
            setNewInstanceLoaderVersion("");
            setCreateLoaderVersions([]);
            const fetchVersions = async () => {
                try {
                    const res = await invoke<string[]>("get_loader_versions", { loader: newInstanceLoader, mcVersion: newInstanceVersion });
                    if (cancelled) return;
                    if (res && Array.isArray(res)) {
                        const list = res.map(v => ({ version: v, recommended: false }));
                        if (newInstanceLoader === 'Forge') {
                            try {
                                const promos = await fetch(`https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json`).then(r => r.json());
                                const rec = promos.promos[`${newInstanceVersion}-recommended`];
                                if (rec) {
                                    const idx = list.findIndex(l => l.version === rec);
                                    if (idx !== -1) list[idx].recommended = true;
                                }
                            } catch (e) {}
                        }
                        setCreateLoaderVersions(list);
                    }
                } catch (e) {
                    if (!cancelled) console.error(e);
                }
            };
            fetchVersions();
        }
        return () => { cancelled = true; };
    }, [newInstanceLoader, newInstanceVersion, open]);

    useEffect(() => {
        if (!open || createTab !== 'modrinth') return;
        const t = setTimeout(() => {
            searchModpacks(!modpackQuery.trim(), modpackQuery, false);
        }, 500);
        return () => clearTimeout(t);
    }, [modpackQuery, createTab, open]);

    useEffect(() => {
        if (!open) {
            setCreateTab("vanilla");
            setNewInstanceName("");
            setNewInstanceLoaderVersion("");
            setModpackQuery("");
            setModpackResults([]);
            setInstallingModpack(null);
        }
    }, [open]);

    const searchModpacks = async (initial: boolean, query: string, isLoadMore: boolean = false) => {
        if (isLoadMore) {
            setLoadingMoreModpacks(true);
        } else {
            setModpackLoading(true);
            setModpackOffset(0);
        }
        const currentOffset = isLoadMore ? modpackOffset : 0;
        try {
            const res = await invoke<string>("search_modrinth_modpacks", { query, isInitial: initial, offset: currentOffset });
            const data = JSON.parse(res);
            const hits = data.hits || [];
            if (isLoadMore) setModpackResults(prev => [...prev, ...hits]);
            else setModpackResults(hits);
            setModpackOffset(currentOffset + hits.length);
            setHasMoreModpacks(hits.length > 0);
        } catch (e) {
            console.error("Modpack search error:", e);
            if (String(e).includes("NETWORK_ERROR") || String(e).includes("connection") || String(e).includes("timeout")) {
                onError("NETWORK_ERROR");
            } else {
                onError(String(e));
            }
            if (!isLoadMore) setModpackResults([]);
        } finally {
            setModpackLoading(false);
            setLoadingMoreModpacks(false);
        }
    };

    const handleCreate = async () => {
        if (!newInstanceName.trim() || !newInstanceVersion || !newInstanceLoader) return;
        if (newInstanceLoader !== 'Vanilla') {
            try {
                const versions = await invoke<string[]>('get_loader_versions', { loader: newInstanceLoader, mcVersion: newInstanceVersion });
                if (!versions || versions.length === 0) {
                    const hint = newInstanceVersion === '1.14' || newInstanceVersion === '1.14.1'
                        ? ' Forge для 1.14 выпускался только с 1.14.2 — используйте 1.14.4.'
                        : '';
                    onError(`${newInstanceLoader} не существует для Minecraft ${newInstanceVersion}.${hint}`);
                    return;
                }
            } catch (e) {
                console.warn("Ошибка проверки загрузчика:", e);
            }
        }
        await onCreate({
            name: newInstanceName,
            version: newInstanceVersion,
            loader: newInstanceLoader,
            loaderVersion: newInstanceLoaderVersion,
            group: targetGroup,
        });
    };

    const handleInstallModpack = async (pack: ModpackHit) => {
        const instanceName = newInstanceName.trim() || pack.title;
        setInstallingModpack(pack.project_id);
        onInstallModpack(pack.project_id, pack.title, pack.icon_url, instanceName);
        setNewInstanceName("");
        setModpackQuery("");
        setModpackResults([]);
        setInstallingModpack(null);
    };

    if (!open) return null;

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="create-modal">
            <div className="modal-header">
                <h2>Новый экземпляр</h2>
                <button className="close-icon" onClick={onClose}><X size={24}/></button>
            </div>
            <div className="create-body">
                <div className="create-sidebar">
                    <button className={createTab === 'vanilla' ? 'active' : ''} onClick={() => setCreateTab('vanilla')}>Vanilla</button>
                    <button className={createTab === 'import' ? 'active' : ''} onClick={() => setCreateTab('import')}>Импорт</button>
                    <button className={createTab === 'modrinth' ? 'active' : ''} onClick={() => setCreateTab('modrinth')}>Modrinth</button>
                    <button className={createTab === 'curseforge' ? 'active' : ''} onClick={() => setCreateTab('curseforge')}>CurseForge</button>
                </div>
                <div className="create-main">
                    {createTab === 'vanilla' && (
                        <>
                            <div className="form-group">
                                <label>Название инстанса:</label>
                                <input type="text" value={newInstanceName} onChange={(e) => setNewInstanceName(e.target.value)} className="text-input" placeholder="Мой крутой модпак" />
                            </div>
                            <div className="instance-selectors-row">
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Версия:</label>
                                    <select value={newInstanceVersion} onChange={(e) => {
                                        const newVer = e.target.value;
                                        setNewInstanceVersion(newVer);
                                        if (newInstanceLoader === "Forge" && !supportedVersions.forge.includes(newVer)) setNewInstanceLoader("Vanilla");
                                        if (newInstanceLoader === "Fabric" && !supportedVersions.fabric.includes(newVer)) setNewInstanceLoader("Vanilla");
                                        if (newInstanceLoader === "NeoForge" && !supportedVersions.neoforge.includes(newVer)) setNewInstanceLoader("Vanilla");
                                    }} className="text-input">
                                        {filteredVersions.map(v => (
                                            <option key={v.id} value={v.id}>{v.type === 'release' ? v.id : `${v.id} (${v.type === 'snapshot' ? 'снапшот' : v.type === 'old_beta' ? 'бета' : 'альфа'})`}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Загрузчик:</label>
                                    <select value={newInstanceLoader} onChange={(e) => setNewInstanceLoader(e.target.value)} className="text-input">
                                        <option value="Vanilla">Vanilla</option>
                                        <option value="Forge" disabled={!supportedVersions.forge.includes(newInstanceVersion)}>Forge</option>
                                        <option value="Fabric" disabled={!supportedVersions.fabric.includes(newInstanceVersion)}>Fabric</option>
                                        <option value="NeoForge" disabled={!supportedVersions.neoforge.includes(newInstanceVersion)}>NeoForge</option>
                                    </select>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, opacity: 0.9 }}>
                                        <LoaderIcon loader={newInstanceLoader} size={22} />
                                        <span style={{ fontSize: '0.85rem' }}>{newInstanceLoader}</span>
                                    </div>
                                </div>
                            </div>
                            {newInstanceLoader !== 'Vanilla' && (
                                <div className="form-group" style={{ marginTop: '10px' }}>
                                    <label>Версия загрузчика:</label>
                                    <select value={newInstanceLoaderVersion} onChange={(e) => setNewInstanceLoaderVersion(e.target.value)} className="text-input">
                                        <option value="">Автоматически (Рекомендуемая)</option>
                                        {createLoaderVersions.map(v => (
                                            <option key={v.version} value={v.version}>
                                                {v.version} {v.recommended ? '⭐' : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="checkbox-grid" style={{ marginTop: '15px' }}>
                                <label><input type="checkbox" checked={showSnapshots} onChange={(e) => setShowSnapshots(e.target.checked)} /> Показывать снапшоты</label>
                                <label><input type="checkbox" checked={showAlphas} onChange={(e) => setShowAlphas(e.target.checked)} /> Показывать альфы</label>
                                <label><input type="checkbox" checked={showBetas} onChange={(e) => setShowBetas(e.target.checked)} /> Показывать беты</label>
                                <label><input type="checkbox" checked={showAprilFools} onChange={(e) => setShowAprilFools(e.target.checked)} /> 🤣 Шуточные версии</label>
                            </div>
                            <div className="create-placeholder" style={{ marginTop: '15px', minHeight: '80px' }}>
                                <p>Выберите версию и загрузчик</p>
                            </div>
                        </>
                    )}
                    {createTab === 'import' && (
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '20px' }}>
                            <p style={{ textAlign: 'center', opacity: 0.7 }}>Выберите ZIP-архив со сборкой (созданный лаунчером).</p>
                            <button className="save-btn" onClick={onImport} style={{ width: 'auto', padding: '12px 30px' }}>
                                <Upload size={20} /> Выбрать файл...
                            </button>
                        </div>
                    )}
                    {createTab === 'modrinth' && (
                        <>
                            <div className="form-group">
                                <label>Название инстанса (опционально):</label>
                                <input type="text" value={newInstanceName} onChange={(e) => setNewInstanceName(e.target.value)} className="text-input" placeholder="По умолчанию — имя модпака" />
                            </div>
                            <div className="modrinth-search-bar">
                                <input
                                    type="text"
                                    placeholder="Поиск модпаков на Modrinth..."
                                    value={modpackQuery}
                                    onChange={(e) => setModpackQuery(e.target.value)}
                                    className="text-input"
                                />
                                <button className="configure-btn" onClick={onOpenHelp} title="Проблемы с Modrinth?" style={{ padding: '0 10px', background: 'var(--primary-color)', color: 'white' }}>
                                    <HelpCircle size={16}/>
                                </button>
                            </div>
                            <div
                                className="modrinth-results"
                                style={{ flex: 1, maxHeight: 'none', minHeight: 0 }}
                                onScroll={(e) => {
                                    const target = e.currentTarget;
                                    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 50) {
                                        if (!loadingMoreModpacks && hasMoreModpacks) {
                                            searchModpacks(false, modpackQuery, true);
                                        }
                                    }
                                }}
                            >
                                {modpackLoading && <p style={{ textAlign: 'center' }}>Загрузка...</p>}
                                {!modpackLoading && modpackResults.length === 0 && <p style={{ textAlign: 'center', opacity: 0.5 }}>Ничего не найдено</p>}
                                {modpackResults.map((pack) => (
                                    <div key={pack.project_id} className="mod-item">
                                        <img src={pack.icon_url || DEFAULT_ICON} alt="icon" className="mod-icon" onError={(e) => { e.currentTarget.src = DEFAULT_ICON; }} />
                                        <div className="mod-info">
                                            <b>{pack.title}</b>
                                            <p>{pack.description}</p>
                                        </div>
                                        <button
                                            className="configure-btn"
                                            onClick={() => handleInstallModpack(pack)}
                                            disabled={installingModpack !== null}
                                        >
                                            {installingModpack === pack.project_id ? '...' : 'Установить'}
                                        </button>
                                    </div>
                                ))}
                                {loadingMoreModpacks && <p style={{ textAlign: 'center' }}><Loader size={16} className="spin" /> Загрузка...</p>}
                            </div>
                        </>
                    )}
                    {createTab === 'curseforge' && (
                        <div className="create-placeholder">
                            <p>В разработке</p>
                        </div>
                    )}
                </div>
            </div>
            <div className="modal-actions">
                {createTab === 'vanilla' && (
                    <button className="save-btn" onClick={handleCreate} disabled={!newInstanceName.trim() || !newInstanceVersion || !newInstanceLoader}>Создать</button>
                )}
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}