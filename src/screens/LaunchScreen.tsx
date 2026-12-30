import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Info, Folder, RefreshCw, HelpCircle, Menu, Settings, User } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import type { Account, EffectsState } from "../types";
import { EffectLayer } from "../components/EffectLayer";
import { SettingsModal } from "../modals/SettingsModal";
import { DeleteConfirmModal } from "../modals/DeleteConfirmModal";
import { LiveConsole } from "../components/LiveConsole";
import { LoaderIcon, loaderFromVersion } from "../components/LoaderIcon";
import { useDismissOnOutside } from "../utils";

interface DisplayOption {
    value: string;
    label: string;
    installed: boolean;
}

interface Props {
    effects: EffectsState;
    overlayOpacity: number;
    launcherSettings: any;
    accounts: Account[];
    activeAccountId: string | null;
    displayOptions: DisplayOption[];
    selectedVersion: string;
    isLaunching: boolean;
    progress: number;
    message: string;
    backendLog: string;
    settingsTab: "minecraft" | "launcher" | "modern";
    onSettingsTabChange: (t: "minecraft" | "launcher" | "modern") => void;
    theme: string;
    onThemeChange: (t: string) => void;
    overlayOpacityValue: number;
    onOverlayOpacityChange: (v: number) => void;
    launcherSettingsValue: any;
    onLauncherSettingsChange: (ls: any) => void;
    effectsValue: EffectsState;
    onEffectsChange: (e: EffectsState) => void;
    savedBackgrounds: any[];
    onSavedBackgroundsChange: (bg: any[]) => void;
    onBrowseBackground: () => Promise<void>;
    customBg: string;
    onCustomBgChange: (bg: string) => void;
    language: string;
    onLanguageChange: (l: string) => void;
    filters: any;
    onFiltersChange: (f: any) => void;
    ram: number;
    onRamChange: (r: number) => void;
    memoryInfo: any;
    renderBackground: () => React.ReactNode;
    onOpenHome: () => void;
    onOpenAccountsWindow: () => void;
    onOpenCrashMenu: () => void;
    onSetActiveAccount: (uuid: string) => Promise<void>;
    onSelectedVersionChange: (v: string) => void;
    onLaunch: () => Promise<void>;
    onCancelLaunch: () => Promise<void>;
    onCreateOffline: () => Promise<void>;
    onCreateOverlook: () => Promise<void>;
    onEditOffline: (acc: Account) => Promise<void>;
    onDeleteAccount: (acc: Account) => void;
    onSaveSettings: () => void;
    logUser: (action: string) => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
    uiMode: string;
}

export function LaunchScreen(props: Props) {
    const {
        effects, overlayOpacity, launcherSettings,
        accounts, activeAccountId, displayOptions, selectedVersion,
        isLaunching, progress, message, backendLog,
        settingsTab, onSettingsTabChange,
        theme, onThemeChange, onOverlayOpacityChange, onLauncherSettingsChange,
        onEffectsChange, savedBackgrounds, onSavedBackgroundsChange,
        onBrowseBackground, customBg, onCustomBgChange, language, onLanguageChange,
        filters, onFiltersChange, ram, onRamChange, memoryInfo,
        renderBackground, onOpenHome, onOpenAccountsWindow, onOpenCrashMenu,
        onSetActiveAccount, onSelectedVersionChange, onLaunch, onCancelLaunch,
        onDeleteAccount, onSaveSettings, logUser, showAlert, uiMode
    } = props;

    const [showAccountDropdown, setShowAccountDropdown] = useState(false);
    const [showVersionDropdown, setShowVersionDropdown] = useState(false);
    const [bottomDropdown, setBottomDropdown] = useState<string | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [showDetails, setShowDetails] = useState(false);
    const [deleteAccount, setDeleteAccount] = useState<Account | null>(null);

    const isModern = uiMode === 'modern';

    const filledBlocks = Math.floor((progress / 100) * 25);
    const asciiBar = `[${'#'.repeat(filledBlocks)}${' '.repeat(25 - filledBlocks)}] ${progress}%`;

    const handleSelectAccount = async (uuid: string) => {
        await onSetActiveAccount(uuid);
        setShowAccountDropdown(false);
    };

    const handleSelectVersion = (value: string) => {
        onSelectedVersionChange(value);
        setShowVersionDropdown(false);
    };

    useDismissOnOutside(showAccountDropdown, () => setShowAccountDropdown(false), '.account-selector');
    useDismissOnOutside(showVersionDropdown, () => setShowVersionDropdown(false), '.custom-select');
    useDismissOnOutside(!!bottomDropdown, () => setBottomDropdown(null), '.dropdown-wrapper');

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setShowAccountDropdown(false);
            setShowVersionDropdown(false);
            setBottomDropdown(null);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    return (
        <div className="container" onContextMenu={(e) => e.preventDefault()}>
            {renderBackground()}
            <EffectLayer effects={effects} area="launch" />

            <div className="content-overlay" style={{
                "--overlay-opacity": overlayOpacity,
                backdropFilter: `blur(${launcherSettings.overlayBlur || 0}px)`,
                WebkitBackdropFilter: `blur(${launcherSettings.overlayBlur || 0}px)`,
                position: 'relative', zIndex: 1
            } as React.CSSProperties}>
                <div className="top-nav">
                    <button className="back-btn" onClick={onOpenHome}>← Назад</button>
                    <h2>Overlook Launcher</h2>
                </div>

                <motion.div
                    className="form-container"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                >
                    <div className="form-group account-selector" onClick={() => { setShowVersionDropdown(false); setBottomDropdown(null); setShowAccountDropdown(!showAccountDropdown); }}>
                        <label>Аккаунт:</label>
                        <div className="select-selected">
                            {accounts.find(a => a.id === activeAccountId)?.name || "Выберите аккаунт"}
                            <ChevronDown size={16} className="arrow" />
                        </div>
                        <AnimatePresence>
                            {showAccountDropdown && (
                                <motion.div
                                    className="select-items"
                                    onClick={(e) => e.stopPropagation()}
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.15 }}
                                >
                                    {accounts.map(acc => (
                                        <div
                                            key={acc.id}
                                            className={`select-item ${activeAccountId === acc.id ? 'active' : ''}`}
                                            onClick={() => handleSelectAccount(acc.id)}
                                        >
                                            {acc.name} ({acc.type === 'overlook' ? 'OverLook' : 'Офлайн'})
                                        </div>
                                    ))}
                                    <div
                                        className="select-item"
                                        style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}
                                        onClick={() => { onOpenAccountsWindow(); setShowAccountDropdown(false); }}
                                    >
                                        Управление аккаунтами...
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="form-group">
                        <label>Версия игры:</label>
                        <div className="custom-select" onClick={() => { setShowAccountDropdown(false); setBottomDropdown(null); setShowVersionDropdown(!showVersionDropdown); }}>
                            <div className="select-selected">
                                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <LoaderIcon loader={loaderFromVersion(selectedVersion)} size={18} />
                                    {displayOptions.find(o => o.value === selectedVersion)?.label || "Выберите версию"}
                                </span>
                                <span className="arrow">▼</span>
                            </div>
                            <AnimatePresence>
                                {showVersionDropdown && (
                                    <motion.div
                                        className="select-items"
                                        initial={{ opacity: 0, y: -10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -10 }}
                                        transition={{ duration: 0.15 }}
                                    >
                                        <div className="version-quick-filters" onClick={(e) => e.stopPropagation()}>
                                            <button type="button" className={filters.snapshots ? 'active' : ''} onClick={() => onFiltersChange({ ...filters, snapshots: !filters.snapshots })}>Снапшоты</button>
                                            <button type="button" className={filters.betas ? 'active' : ''} onClick={() => onFiltersChange({ ...filters, betas: !filters.betas })}>Беты</button>
                                            <button type="button" className={filters.alphas ? 'active' : ''} onClick={() => onFiltersChange({ ...filters, alphas: !filters.alphas })}>Альфы</button>
                                            <button type="button" className={filters.oldReleases ? 'active' : ''} onClick={() => onFiltersChange({ ...filters, oldReleases: !filters.oldReleases })}>Старые</button>
                                            <button type="button" className={filters.aprilFools ? 'active' : ''} onClick={() => onFiltersChange({ ...filters, aprilFools: !filters.aprilFools })}>🤣 Шуточные</button>
                                        </div>
                                        {displayOptions.map((opt) => (
                                            <div
                                                key={opt.value}
                                                className={`select-item ${opt.value === selectedVersion ? 'active' : ''} ${opt.installed ? 'installed' : ''}`}
                                                onClick={(e) => { e.stopPropagation(); handleSelectVersion(opt.value); }}
                                            >
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <LoaderIcon loader={loaderFromVersion(opt.value)} size={16} />
                                                    {opt.label} {opt.installed ? '✓' : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </motion.div>

                {isLaunching && (
                    <motion.div
                        className="main-loading"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                    >
                        <div className="spinner"></div>
                        <div className="main-percentage">{progress}%</div>
                    </motion.div>
                )}
                {!isLaunching && <p className="status-text">{message}</p>}

                <motion.div
                    className="button-row"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2, duration: 0.4 }}
                >
                    <motion.button
                        className="play-btn"
                        onClick={onLaunch}
                        disabled={!selectedVersion}
                        whileHover={isModern ? { scale: 1.05, boxShadow: "0 0 30px var(--glow-color)" } : { scale: 1.02 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        Играть
                    </motion.button>
                    {isLaunching && (
                        <>
                            <button className="play-btn cancel-btn" onClick={onCancelLaunch}>Отмена</button>
                            <button className="details-btn" onClick={() => setShowDetails(true)}>Подробнее</button>
                        </>
                    )}
                </motion.div>

                <div className="bottom-bar">
                    <div className="dropdown-wrapper">
                        <button className="icon-btn" onClick={() => { setShowAccountDropdown(false); setShowVersionDropdown(false); setBottomDropdown(bottomDropdown === 'info' ? null : 'info'); }}><Info size={20} /></button>
                        {bottomDropdown === 'info' && (
                            <div className="dropdown-menu info-menu">
                                <p>Создано <b>Sners1</b></p>
                                <div className="info-link"><span>@Snerzikxxx</span><button onClick={() => navigator.clipboard.writeText("@Snerzikxxx")}>Copy</button></div>
                                <div className="info-link"><span>t.me/Snerzikxxx</span><button onClick={() => navigator.clipboard.writeText("https://t.me/Snerzikxxx")}>Copy</button></div>
                                <p className="info-footer">In TG</p>
                            </div>
                        )}
                    </div>

                    <div className="dropdown-wrapper">
                        <button className="icon-btn" onClick={() => { setShowAccountDropdown(false); setShowVersionDropdown(false); setBottomDropdown(bottomDropdown === 'folder' ? null : 'folder'); }}><Folder size={20} /></button>
                        {bottomDropdown === 'folder' && (
                            <div className="dropdown-menu">
                                <button onClick={() => { invoke("open_minecraft_folder", { subfolder: "mods" }); setBottomDropdown(null); }}>Открыть mods</button>
                                <button onClick={() => { invoke("open_minecraft_folder", { subfolder: null }); setBottomDropdown(null); }}>Открыть корень</button>
                            </div>
                        )}
                    </div>

                    <button className="icon-btn" onClick={() => window.location.reload()}><RefreshCw size={20} /></button>
                    <button className="icon-btn" onClick={onOpenCrashMenu} title="Логи и диагностика"><HelpCircle size={20} /></button>

                    <div className="dropdown-wrapper">
                        <button className="icon-btn" onClick={() => { setShowAccountDropdown(false); setShowVersionDropdown(false); setBottomDropdown(bottomDropdown === 'menu' ? null : 'menu'); }}><Menu size={20} /></button>
                        {bottomDropdown === 'menu' && (
                            <div className="dropdown-menu">
                                <button onClick={() => { setShowSettings(true); setBottomDropdown(null); }}><Settings size={16}/> Настройки</button>
                                <button onClick={() => { onOpenAccountsWindow(); setBottomDropdown(null); }}><User size={16}/> Аккаунты</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <SettingsModal
                open={showSettings}
                onClose={() => setShowSettings(false)}
                settingsTab={settingsTab}
                onTabChange={onSettingsTabChange}
                theme={theme}
                onThemeChange={onThemeChange}
                overlayOpacity={overlayOpacity}
                onOverlayOpacityChange={onOverlayOpacityChange}
                launcherSettings={launcherSettings}
                onLauncherSettingsChange={onLauncherSettingsChange}
                effects={effects}
                onEffectsChange={onEffectsChange}
                savedBackgrounds={savedBackgrounds}
                onSavedBackgroundsChange={onSavedBackgroundsChange}
                onBrowseBackground={onBrowseBackground}
                customBg={customBg}
                onCustomBgChange={onCustomBgChange}
                language={language}
                onLanguageChange={onLanguageChange}
                filters={filters}
                onFiltersChange={onFiltersChange}
                ram={ram}
                onRamChange={onRamChange}
                memoryInfo={memoryInfo}
                mcVersion={selectedVersion}
                onSave={() => { onSaveSettings(); setShowSettings(false); }}
                logUser={logUser}
                showAlert={showAlert}
                uiMode={uiMode}
            />

            <DeleteConfirmModal
                open={!!deleteAccount}
                type={deleteAccount ? 'account' : null}
                count={1}
                name={deleteAccount?.name || ""}
                onConfirm={async () => {
                    if (!deleteAccount) return;
                    try {
                        await onDeleteAccount(deleteAccount);
                        setDeleteAccount(null);
                        onOpenAccountsWindow();
                    } catch (e) {
                        showAlert(String(e), 'error');
                    }
                }}
                onClose={() => setDeleteAccount(null)}
                uiMode={uiMode}
            />

            {showDetails && (
                <div className="modal-overlay" onClick={() => setShowDetails(false)}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <h2>Детали загрузки</h2>
                        <div className="modal-ascii">{asciiBar}</div>
                        <div style={{ marginTop: '10px' }}>
                            <LiveConsole text={backendLog} height={280} emptyText="Ждём логи запуска..." />
                        </div>
                        <button className="close-btn" onClick={() => setShowDetails(false)}>Закрыть</button>
                    </div>
                </div>
            )}
        </div>
    );
}