import { useState } from "react";
import { Sparkles, Box, Image as ImageIcon, Pencil, Trash2, Monitor, Snowflake, Grid, Moon, Zap, Camera, Palette } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { BgAsset, EffectsState, MemoryInfo } from "../types";
import { EFFECT_AREAS, useFileDataUrl, useDismissOnOutside } from "../utils";
import { EditBackgroundModal } from "./EditBackgroundModal";
import { AnimatedModal } from "../components/AnimatedModal";
import { DiagnosticsPanel } from "../components/DiagnosticsPanel";
import { playSound } from "../sound";
import { isTestVariant } from "../test/variant";
import { EffectsPanel } from "../test/EffectsPanel";
import { SoundRepair } from "../components/SoundRepair";
import { ModernTab } from "../test/ModernTab";

interface Props {
    open: boolean;
    hideTabs?: boolean;
    hideMinecraftTab?: boolean;
    onClose: () => void;
    settingsTab: "minecraft" | "launcher" | "modern";
    onTabChange: (tab: "minecraft" | "launcher" | "modern") => void;
    theme: string;
    onThemeChange: (t: string) => void;
    overlayOpacity: number;
    onOverlayOpacityChange: (v: number) => void;
    launcherSettings: any;
    onLauncherSettingsChange: (ls: any) => void;
    effects: EffectsState;
    onEffectsChange: (e: EffectsState) => void;
    savedBackgrounds: BgAsset[];
    onSavedBackgroundsChange: (bg: BgAsset[]) => void;
    onBrowseBackground: () => Promise<void>;
    customBg: string;
    onCustomBgChange: (bg: string) => void;
    language: string;
    onLanguageChange: (l: string) => void;
    filters: any;
    onFiltersChange: (f: any) => void;
    ram: number;
    onRamChange: (r: number) => void;
    memoryInfo: MemoryInfo | null;
    mcVersion?: string;
    onSave: () => void;
    logUser: (action: string) => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
    uiMode: string;
}

export function SettingsModal(props: Props) {
    if (!props.open) return null;

    const dynamicStyle = props.uiMode === 'modern' ? {} : {
        backgroundColor: `rgba(var(--overlay-rgb), ${props.overlayOpacity})`,
        backdropFilter: `blur(${props.launcherSettings.overlayBlur || 0}px)`,
        WebkitBackdropFilter: `blur(${props.launcherSettings.overlayBlur || 0}px)`,
        width: '100%', maxWidth: '600px', height: '100%', maxHeight: '800px'
    };

    const handleSaveAndClose = () => {
        props.onSave();
        if (props.hideTabs) {
            getCurrentWindow().close().catch(() => {});
        } else {
            props.onClose();
        }
    };

    return (
        <AnimatedModal open={props.open} onClose={props.onClose} uiMode={props.uiMode} className="settings-modal" style={dynamicStyle}>
            <div className="modal-header" style={{ flexShrink: 0 }}>
                <h2>Настройки</h2>
            </div>

            {!props.hideTabs && (
                <div className="settings-tabs" style={{ flexShrink: 0, flexWrap: 'wrap' }}>
                    {!props.hideMinecraftTab && (
                        <button className={props.settingsTab === 'minecraft' ? 'active' : ''} onClick={() => props.onTabChange('minecraft')}>Minecraft</button>
                    )}
                    <button className={props.settingsTab === 'launcher' ? 'active' : ''} onClick={() => props.onTabChange('launcher')}>Лаунчер</button>
                    {props.launcherSettings.uiMode === 'modern' && (
                        <button className={props.settingsTab === 'modern' ? 'active' : ''} onClick={() => props.onTabChange('modern')}>Modern UI</button>
                    )}
                </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', paddingRight: '5px', paddingBottom: '20px' }}>
                {props.settingsTab === 'minecraft' && !props.hideMinecraftTab && <MinecraftSettingsTab {...props} onSaveAndClose={handleSaveAndClose} />}
                {props.settingsTab === 'launcher' && <LauncherSettingsTab {...props} onSaveAndClose={handleSaveAndClose} />}
                {props.settingsTab === 'modern' && (isTestVariant ? <ModernTab launcherSettings={props.launcherSettings} onLauncherSettingsChange={props.onLauncherSettingsChange} onSaveAndClose={handleSaveAndClose} onThemeChange={props.onThemeChange} theme={props.theme} /> : <ModernSettingsTab {...props} onSaveAndClose={handleSaveAndClose} />)}
            </div>
        </AnimatedModal>
    );
}

function MinecraftSettingsTab(props: Props & { onSaveAndClose: () => void }) {
    const rawVersion = props.mcVersion || "";
    const detectedLoader = rawVersion.includes('-neoforge') ? 'NeoForge'
        : rawVersion.includes('-forge') ? 'Forge'
            : rawVersion.includes('-fabric') ? 'Fabric'
                : 'Vanilla';

    return (
        <div className="settings-body">
            <div className="setting-row">
                <label>Папка игры:</label>
                <div className="path-input">%APPDATA%\.minecraft</div>
            </div>
            <div className="setting-group">
                <label>Список версий:</label>
                <div className="checkbox-grid">
                    <label><input type="checkbox" checked={props.filters.server} readOnly onClick={() => props.onFiltersChange({ ...props.filters, server: !props.filters.server })} /> Загружать с сервера</label>
                    <label><input type="checkbox" checked={props.filters.mods} readOnly onClick={() => props.onFiltersChange({ ...props.filters, mods: !props.filters.mods })} /> Модификации</label>
                    <label><input type="checkbox" checked={props.filters.alphas} readOnly onClick={() => props.onFiltersChange({ ...props.filters, alphas: !props.filters.alphas })} /> Альфы</label>
                    <label><input type="checkbox" checked={props.filters.experimental} readOnly onClick={() => props.onFiltersChange({ ...props.filters, experimental: !props.filters.experimental })} /> Экспериментальные</label>
                    <label><input type="checkbox" checked={props.filters.installed} readOnly onClick={() => props.onFiltersChange({ ...props.filters, installed: !props.filters.installed })} /> Только установленные</label>
                    <label><input type="checkbox" checked={props.filters.snapshots} readOnly onClick={() => props.onFiltersChange({ ...props.filters, snapshots: !props.filters.snapshots })} /> Снапшоты</label>
                    <label><input type="checkbox" checked={props.filters.betas} readOnly onClick={() => props.onFiltersChange({ ...props.filters, betas: !props.filters.betas })} /> Беты</label>
                    <label><input type="checkbox" checked={props.filters.oldReleases} readOnly onClick={() => props.onFiltersChange({ ...props.filters, oldReleases: !props.filters.oldReleases })} /> Релизы до 1.7.10</label>
                    <label><input type="checkbox" checked={props.filters.aprilFools || false} readOnly onClick={() => props.onFiltersChange({ ...props.filters, aprilFools: !props.filters.aprilFools })} /> 🤣 Шуточные версии</label>
                </div>
            </div>
            <div className="setting-group">
                <label>Память (ОЗУ):</label>
                {props.memoryInfo && (
                    <div style={{ fontSize: '0.85rem', marginBottom: '6px', opacity: 0.85 }}>
                        Всего ОЗУ: <b>{props.memoryInfo.total_ram_mb} МБ</b> · Архитектура: <b>{props.memoryInfo.arch}</b> ·
                        Рекомендуется: <b style={{ color: 'var(--primary-color)' }}>{props.memoryInfo.recommended_mb} МБ</b>
                    </div>
                )}
                <div className="slider-row">
                    <input
                        type="range"
                        min={props.memoryInfo ? props.memoryInfo.min_mb : 1024}
                        max={props.memoryInfo ? props.memoryInfo.safe_max_mb : 16384}
                        step="512"
                        value={props.ram}
                        onChange={(e) => props.onRamChange(Number(e.target.value))}
                    />
                    <span className="slider-val">{props.ram} МБ</span>
                </div>
                {props.memoryInfo && (
                    <div style={{ display: 'flex', gap: '8px', marginTop: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <button className="configure-btn" onClick={() => props.onRamChange(props.memoryInfo!.recommended_mb)}>
                            Применить рекомендованное ({props.memoryInfo.recommended_mb} МБ)
                        </button>
                        {props.memoryInfo.warning && (
                            <span style={{ fontSize: '0.8rem', color: '#ff9800' }}>⚠ {props.memoryInfo.warning}</span>
                        )}
                    </div>
                )}
                {props.memoryInfo && props.ram > props.memoryInfo.safe_max_mb && (
                    <div className="gc-hint gc-hint-danger">
                        ⚠ {props.ram} МБ превышает безопасный лимит {props.memoryInfo.safe_max_mb} МБ. Игра или система могут упасть.
                    </div>
                )}
                {props.memoryInfo && props.ram < props.memoryInfo.min_mb && (
                    <div className="gc-hint gc-hint-danger">
                        ⚠ {props.ram} МБ ниже минимума {props.memoryInfo.min_mb} МБ. Игра может вылетать по OOM.
                    </div>
                )}
            </div>
            {rawVersion && (
                <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '15px', marginTop: '15px' }}>
                    <DiagnosticsPanel
                        version={rawVersion}
                        loader={detectedLoader}
                        ram={props.ram}
                        instanceId={null}
                        javaPath=""
                        showAlert={props.showAlert}
                    />
                </div>
            )}
            <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '15px', marginTop: '15px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
                    <span>Проверять и докачивать звуки Minecraft перед запуском:</span>
                    <input
                        type="checkbox"
                        checked={props.launcherSettings.autoRepairAssets !== false}
                        onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, autoRepairAssets: e.target.checked })}
                        style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                    />
                </label>
                <div className="dg-hint" style={{ marginTop: 6 }}>
                    Если файлы звуков отсутствуют или повреждены, лаунчер докачает их перед стартом игры.
                </div>
                <div style={{ marginTop: 12 }}>
                    <SoundRepair defaultVersion={rawVersion || ""} showAlert={props.showAlert} />
                </div>
            </div>

            <div className="modal-actions">
                <button className="save-btn" onClick={props.onSaveAndClose}>Сохранить</button>
                <button className="default-btn" onClick={() => { props.onRamChange(4096); props.onFiltersChange({ server: true, mods: true, alphas: false, experimental: false, installed: false, snapshots: false, betas: false, oldReleases: false, aprilFools: false }); }}>По умолчанию</button>
            </div>
        </div>
    );
}

function LauncherSettingsTab(props: Props & { onSaveAndClose: () => void }) {
    const [editingBgPath, setEditingBgPath] = useState<string | null>(null);
    const [editingBgName, setEditingBgName] = useState<string | null>(null);

    useDismissOnOutside(!!editingBgName, () => setEditingBgName(null), '.bg-name-container, .bg-item input');

    const isAdminBuild = ((import.meta as any).env?.VITE_OVERLOOK_VARIANT || "admin") !== "user";
    const bgLocked = false;
    const customTheme = props.launcherSettings.customTheme || {
        bg: '#101418', text: '#f8fafc', muted: '#94a3b8', panel: '#17202a', hover: '#22303d',
        border: '#314154', primary: '#38bdf8', primaryHover: '#0ea5e9'
    };
    const updateCustomTheme = (key: string, value: string) => {
        props.onLauncherSettingsChange({ ...props.launcherSettings, customTheme: { ...customTheme, [key]: value } });
    };

    const toggleLauncherSetting = (key: string) => {
        props.onLauncherSettingsChange({ ...props.launcherSettings, [key]: !props.launcherSettings[key] });
    };

    const toggleEffectArea = (effectKey: 'particles' | 'pixels' | 'glow', areaId: string) => {
        const list = props.effects[effectKey];
        const next = list.includes(areaId) ? list.filter(a => a !== areaId) : [...list, areaId];
        props.onEffectsChange({ ...props.effects, [effectKey]: next });
    };

    const applyBg = (value: string) => {
        if (bgLocked) return;
        props.onCustomBgChange(value);
    };

    const browseBg = async () => {
        if (bgLocked) return;
        await props.onBrowseBackground();
    };

    const removeSavedBg = (pathToRemove: string) => {
        props.onSavedBackgroundsChange(props.savedBackgrounds.filter(bg => bg.path !== pathToRemove));
        if (props.customBg === pathToRemove) applyBg("");
    };

    return (
        <div className="settings-body">
            <div className="setting-row">
                <label>Режим отображения:</label>
                <select value={props.launcherSettings.viewMode || 'cards'} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, viewMode: e.target.value })}>
                    <option value="cards">Карточки</option>
                    <option value="compact">Компакт</option>
                    <option value="dense">Плотный список</option>
                </select>
            </div>

            <div className="setting-row">
                <label>Режим «Терминал»:</label>
                <input type="checkbox" checked={!!props.launcherSettings.terminalMode} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, terminalMode: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} />
            </div>

            <div className="setting-row">
                <label>Тёплый старт (предзагрузка метаданных в фоне):</label>
                <input type="checkbox" checked={props.launcherSettings.warmStart !== false} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, warmStart: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} />
            </div>

            <div className="setting-row">
                <label>Пасхалки и сезонные реакции:</label>
                <input type="checkbox" checked={props.launcherSettings.easterEggs !== false} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, easterEggs: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} />
            </div>

            <div className="setting-row">
                <label>Тема лаунчера:</label>
                <select value={props.theme} onChange={(e) => props.onThemeChange(e.target.value)}>
                    {isTestVariant && <option value="overlook">OverLook (фирменная) 🌿</option>}
                    <option value="dev">Dev (Тёмная с зелёным)</option>
                    <option value="dark">Тёмная (Flat)</option>
                    <option value="light">Светлая (Дневная)</option>
                    {isTestVariant && <option value="cyberpunk">Киберпанк 🌆</option>}
                    {isTestVariant && <option value="retro">Ретро-консоль 📺</option>}
                    {isTestVariant && <option value="minimal">Минимализм ⬜</option>}
                    <option value="halloween">Хэллоуин 🎃</option>
                    <option value="ny">Новогодняя 🎄</option>
                    {isTestVariant && <option value="autumn">Осень 🍂</option>}
                    {isTestVariant && <option value="spring">Весна 🌸</option>}
                    <option value="custom">Своя тема 🎨</option>
                </select>
            </div>

            {props.theme === 'custom' && (
                <div className="custom-theme-editor">
                    <div className="custom-theme-title"><Palette size={16} /> Редактор темы</div>
                    <div className="custom-theme-grid">
                        <label>Фон<input type="color" value={customTheme.bg} onChange={(e) => updateCustomTheme('bg', e.target.value)} /></label>
                        <label>Текст<input type="color" value={customTheme.text} onChange={(e) => updateCustomTheme('text', e.target.value)} /></label>
                        <label>Панели<input type="color" value={customTheme.panel} onChange={(e) => updateCustomTheme('panel', e.target.value)} /></label>
                        <label>Границы<input type="color" value={customTheme.border} onChange={(e) => updateCustomTheme('border', e.target.value)} /></label>
                        <label>Акцент<input type="color" value={customTheme.primary} onChange={(e) => updateCustomTheme('primary', e.target.value)} /></label>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button className="configure-btn" onClick={() => {
                            const payload = JSON.stringify({ name: 'Overlook community theme', theme: customTheme }, null, 2);
                            const blob = new Blob([payload], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.href = url;
                            link.download = 'overlook-theme.json';
                            link.click();
                            URL.revokeObjectURL(url);
                        }}>Экспорт темы</button>
                        <label className="configure-btn" style={{ cursor: 'pointer' }}>
                            Импорт темы
                            <input type="file" accept="application/json" style={{ display: 'none' }} onChange={async (event) => {
                                const file = event.target.files?.[0];
                                if (!file) return;
                                try {
                                    const parsed = JSON.parse(await file.text());
                                    const theme = parsed.theme || parsed;
                                    props.onLauncherSettingsChange({ ...props.launcherSettings, customTheme: theme });
                                    props.onThemeChange('custom');
                                } catch (e) {
                                    props.showAlert(`Не удалось импортировать тему: ${e}`, 'error');
                                }
                            }} />
                        </label>
                    </div>
                    <div className="custom-theme-preview" style={{ background: customTheme.bg, color: customTheme.text, borderColor: customTheme.border }}>
                        <div className="custom-theme-preview-panel" style={{ background: customTheme.panel, borderColor: customTheme.border }}>
                            <b>Живой предпросмотр</b>
                            <span style={{ color: customTheme.muted }}>Так будет выглядеть интерфейс</span>
                            <button style={{ background: customTheme.primary, color: customTheme.bg }}>Кнопка</button>
                        </div>
                    </div>
                </div>
            )}

            <div className="setting-row">
                <label>Современный интерфейс (Modern UI)</label>
                <input
                    type="checkbox"
                    checked={props.launcherSettings.uiMode === 'modern'}
                    onChange={(e) => {
                        props.onLauncherSettingsChange({ ...props.launcherSettings, uiMode: e.target.checked ? 'modern' : 'classic' });
                        if (!e.target.checked && props.settingsTab === 'modern') {
                            props.onTabChange('minecraft');
                        }
                    }}
                    style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                />
            </div>

            <div className="setting-group">
                <label>Прозрачность панели:</label>
                <div className="slider-row">
                    <input type="range" min="0" max="1" step="0.01" value={props.overlayOpacity} onChange={(e) => props.onOverlayOpacityChange(Number(e.target.value))} />
                    <span className="slider-val">{Math.round(props.overlayOpacity * 100)}%</span>
                </div>
            </div>
            <div className="setting-group">
                <label>Размытие панели (меню):</label>
                <div className="slider-row">
                    <input type="range" min="0" max="20" step="1" value={props.launcherSettings.overlayBlur || 0} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, overlayBlur: Number(e.target.value) })} />
                    <span className="slider-val">{props.launcherSettings.overlayBlur || 0} px</span>
                </div>
            </div>
            <div className="setting-group">
                <label>Размытие фона (картинки):</label>
                <div className="slider-row">
                    <input type="range" min="0" max="20" step="1" value={props.launcherSettings.bgBlur || 0} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, bgBlur: Number(e.target.value) })} />
                    <span className="slider-val">{props.launcherSettings.bgBlur || 0} px</span>
                </div>
            </div>
            <div className="setting-group">
                <label>Стиль прогресс-бара установки:</label>
                <select value={props.launcherSettings.progressStyle || "ascii"} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, progressStyle: e.target.value })}>
                    <option value="ascii">ASCII ( [####    ] )</option>
                    <option value="pulse">Пульс-бар (Волна)</option>
                    <option value="bar">Прямоугольник</option>
                    <option value="liquid">Жидкий металл</option>
                    {isTestVariant && <option value="neon">Неоновая полоса</option>}
                    {isTestVariant && <option value="segments">Сегменты</option>}
                    {isTestVariant && <option value="sweep">Градиентный блик</option>}
                    {isTestVariant && <option value="orbit">Круговой индикатор</option>}
                </select>
            </div>

            <div className="setting-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
                    <span>Режим «Чертёж» (Wireframe):</span>
                    <button
                        className={`effect-toggle-btn ${props.launcherSettings.wireframe ? 'active' : ''}`}
                        onClick={() => props.onLauncherSettingsChange({ ...props.launcherSettings, wireframe: !props.launcherSettings.wireframe })}
                    >
                        {props.launcherSettings.wireframe ? 'Включён' : 'Выключен'}
                    </button>
                </label>
                <div className="dg-hint">Монохромные контуры, технические подписи и логирование кликов в launcher.log.</div>
            </div>
            {isTestVariant && (
                <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                    <EffectsPanel
                        launcherSettings={props.launcherSettings}
                        effects={props.effects}
                        onEffectsChange={props.onEffectsChange}
                        onLauncherSettingsChange={props.onLauncherSettingsChange}
                    />
                </div>
            )}

            {!isTestVariant && <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
                    <span>Эффекты и анимации:</span>
                    <button
                        className={`effect-toggle-btn ${props.effects.enabled ? 'active' : ''}`}
                        onClick={() => props.onEffectsChange({ ...props.effects, enabled: !props.effects.enabled })}
                    >
                        {props.effects.enabled ? 'Включено' : 'Выключено'}
                    </button>
                </label>

                {props.effects.enabled && (
                    <>
                        <div style={{ marginTop: '12px', marginBottom: '12px' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}><Sparkles size={14}/> Частицы</div>
                            <div className="effect-area-chips">
                                {EFFECT_AREAS.map(a => (
                                    <button
                                        key={`p-${a.id}`}
                                        className={`effect-toggle-btn ${props.effects.particles.includes(a.id) ? 'active' : ''}`}
                                        onClick={() => toggleEffectArea('particles', a.id)}
                                    >
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div style={{ marginBottom: '12px' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}><Box size={14}/> Пиксели</div>
                            <div className="effect-area-chips">
                                {EFFECT_AREAS.map(a => (
                                    <button
                                        key={`px-${a.id}`}
                                        className={`effect-toggle-btn ${props.effects.pixels.includes(a.id) ? 'active' : ''}`}
                                        onClick={() => toggleEffectArea('pixels', a.id)}
                                    >
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div style={{ marginBottom: '12px' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}><Sparkles size={14}/> Свечение</div>
                            <div className="effect-area-chips">
                                {EFFECT_AREAS.map(a => (
                                    <button
                                        key={`g-${a.id}`}
                                        className={`effect-toggle-btn ${props.effects.glow.includes(a.id) ? 'active' : ''}`}
                                        onClick={() => toggleEffectArea('glow', a.id)}
                                    >
                                        {a.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </>
                )}
            </div>}

            <div className="setting-group" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px', marginTop: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}>
                    <span style={{ display: 'flex', alignItems: 'center' }}>
                        Звуки интерфейса <span className="beta-badge">BETA</span>
                    </span>
                    <input
                        type="checkbox"
                        checked={props.launcherSettings.soundEnabled || false}
                        onChange={(e) => {
                            const enabled = e.target.checked;
                            props.onLauncherSettingsChange({ ...props.launcherSettings, soundEnabled: enabled });
                            if (enabled) {
                                setTimeout(() => playSound('success', { ...props.launcherSettings, soundEnabled: true }), 50);
                            }
                        }}
                        style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                    />
                </label>

                {props.launcherSettings.soundEnabled && (
                    <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div className="setting-row">
                            <label>Пресет:</label>
                            <select
                                value={props.launcherSettings.soundPreset || 'mechanical'}
                                onChange={(e) => {
                                    const preset = e.target.value;
                                    props.onLauncherSettingsChange({ ...props.launcherSettings, soundPreset: preset });
                                    setTimeout(() => playSound('click', { ...props.launcherSettings, soundPreset: preset }), 50);
                                }}
                            >
                                <option value="mechanical">Механический</option>
                                <option value="soft">Мягкий</option>
                                <option value="cyberpunk">Киберпанк</option>
                            </select>
                        </div>
                        <div className="slider-row">
                            <span style={{ fontSize: '0.9rem' }}>Громкость:</span>
                            <input
                                type="range"
                                min="0" max="1" step="0.05"
                                value={props.launcherSettings.soundVolume || 0.5}
                                onChange={(e) => {
                                    const volume = Number(e.target.value);
                                    props.onLauncherSettingsChange({ ...props.launcherSettings, soundVolume: volume });
                                }}
                                onMouseUp={() => playSound('click', props.launcherSettings)}
                            />
                            <span className="slider-val">{Math.round((props.launcherSettings.soundVolume || 0.5) * 100)}%</span>
                        </div>
                    </div>
                )}
            </div>

            <div className="setting-group">
                <label>Свой фон:</label>
                <div className="gc-hint" style={{ marginBottom: '10px' }}>
                    Свой фон имеет приоритет над тематическими фонами. Если фон не виден — проверьте «Живые обои» и режим «Чертёж».
                </div>
                <div style={{ opacity: bgLocked ? 0.45 : 1, pointerEvents: bgLocked ? 'none' : 'auto' }}>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                        <button className="configure-btn" onClick={() => applyBg("solid:#000000")} style={{ flex: 1 }}>Чёрный фон</button>
                        <button className="configure-btn" onClick={() => applyBg("solid:#ffffff")} style={{ flex: 1 }}>Белый фон</button>
                    </div>
                    <button className="configure-btn" onClick={browseBg} style={{ marginBottom: '10px' }}>Добавить фон...</button>
                    <div className="saved-bgs-list">
                        {props.savedBackgrounds.map(bg => (
                            <div key={bg.path} className="bg-item">
                                {editingBgName === bg.path ? (
                                    <input
                                        type="text"
                                        defaultValue={bg.name}
                                        onBlur={(e) => {
                                            const v = e.target.value.trim();
                                            if (v && v !== bg.name) {
                                                props.onSavedBackgroundsChange(props.savedBackgrounds.map(b => b.path === bg.path ? { ...b, name: v } : b));
                                            }
                                            setEditingBgName(null);
                                        }}
                                        autoFocus
                                        className="text-input"
                                        style={{ padding: '2px 5px', height: '24px' }}
                                    />
                                ) : (
                                    <div className="bg-name-container">
                                        <span title={bg.path} className="bg-path"><BackgroundThumb path={bg.path} /> {bg.name}</span>
                                        <button className="edit-bg-btn" onClick={() => setEditingBgName(bg.path)}><Pencil size={12}/></button>
                                    </div>
                                )}
                                <div className="bg-actions">
                                    <button onClick={() => applyBg(bg.path)} className="bg-apply-btn">Применить</button>
                                    <button onClick={() => setEditingBgPath(bg.path)} className="bg-apply-btn" style={{ background: '#ff9800' }}>Ред.</button>
                                    <button onClick={() => removeSavedBg(bg.path)} className="bg-del-btn"><Trash2 size={14}/></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="setting-row">
                <label>Язык (Language):</label>
                <select value={props.language} onChange={(e) => props.onLanguageChange(e.target.value)}>
                    <option value="ru">Русский</option>
                    <option value="ru_ru">Российский язык</option>
                    <option value="ru_mem">Русский (Мемный)</option>
                    <option value="en">English</option>
                </select>
            </div>
            <div className="setting-row">
                <label>Масштаб интерфейса:</label>
                <select value={props.launcherSettings.uiScale || 100} onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, uiScale: Number(e.target.value) })}>
                    <option value="90">90%</option>
                    <option value="100">100%</option>
                    <option value="110">110%</option>
                    <option value="125">125%</option>
                </select>
            </div>
            <div className="setting-group">
                <label>Поведение лаунчера:</label>
                <div className="checkbox-grid" style={{ gridTemplateColumns: "1fr" }}>
                    <label onClick={() => toggleLauncherSetting('closeOnLaunch')}><input type="checkbox" checked={props.launcherSettings.closeOnLaunch} readOnly /> Закрывать лаунчер при запуске игры</label>
                    <label onClick={() => toggleLauncherSetting('openLogs')}><input type="checkbox" checked={props.launcherSettings.openLogs} readOnly /> Открывать папку с логами после краша</label>
                    <label onClick={() => toggleLauncherSetting('showSpeed')}><input type="checkbox" checked={props.launcherSettings.showSpeed || false} readOnly /> Показывать скорость скачивания</label>
                    {isAdminBuild && (
                        <label onClick={() => toggleLauncherSetting('discordRpcEnabled')}><input type="checkbox" checked={props.launcherSettings.discordRpcEnabled !== false} readOnly /> Discord RPC: показывать активность</label>
                    )}
                </div>
                {isAdminBuild && props.launcherSettings.discordRpcEnabled !== false && (
                    <div className="setting-group" style={{ marginTop: 8 }}>
                        <label>Discord Application ID (свой):</label>
                        <input
                            type="text"
                            className="text-input"
                            placeholder="Оставьте пустым для стандартного ID"
                            value={props.launcherSettings.discordAppId || ""}
                            onChange={(e) => props.onLauncherSettingsChange({ ...props.launcherSettings, discordAppId: e.target.value })}
                        />
                        <div className="dg-hint" style={{ marginTop: 6 }}>
                            Свой ID нужен, если хотите своё название приложения и свои иконки в статусе. Создайте приложение на discord.com/developers и вставьте его Application ID.
                        </div>
                    </div>
                )}
                <div style={{ fontSize: '0.78rem', opacity: 0.7, marginTop: 6 }}>
                    Discord RPC передаёт только название сборки, версию, загрузчик и статус. Список друзей через RPC недоступен — Discord не отдаёт его лаунчерам. Приватность: отключите галочку, и активность будет скрыта.
                </div>
            </div>
            <div className="setting-row">
                <label>Сброс настроек:</label>
                <button className="configure-btn" onClick={() => { localStorage.clear(); sessionStorage.clear(); window.location.reload(); }}>Сбросить всё</button>
            </div>
            <div className="modal-actions">
                <button className="save-btn" onClick={props.onSaveAndClose}>Сохранить</button>
                <button className="default-btn" onClick={() => {
                    props.onThemeChange("dev");
                    props.onCustomBgChange("");
                    props.onLanguageChange("ru");
                    props.onOverlayOpacityChange(0.6);
                    props.onEffectsChange({ enabled: true, particles: ["home"], pixels: [], glow: ["home"] });
                    props.onLauncherSettingsChange({
                        closeOnLaunch: false,
                        openLogs: false,
                        progressStyle: "ascii",
                        wireframe: false,
                        showSpeed: false,
                        discordRpcEnabled: true,
                        overlayBlur: 8,
                        bgBlur: 0,
                        bgScale: 100,
                        bgPosX: 50,
                        bgPosY: 50,
                        uiMode: "classic",
                        soundEnabled: false,
                        soundVolume: 0.5,
                        soundPreset: "mechanical",
                        modernGroupColors: true,
                        modernHoverSpring: true,
                        modernParallax: true,
                        modernJelly: false,
                        modernSnow: true,
                        modernNewYearTree: false,
                        modernHalloweenBg: false,
                        modernCursorGlow: true,
                        modernTiltCards: true,
                        modernSnowdrifts: false,
                        modernSnowdriftsStatic: false,
                        modernSnowdriftSpeed: 100,
                        modernPerformanceMode: false,
                        uiScale: 100,
                        _savedBgBeforeTree: undefined
                    });
                }}>По умолчанию</button>
            </div>

            <EditBackgroundModal
                path={editingBgPath}
                initialScale={props.launcherSettings.bgScale || 100}
                initialPosX={props.launcherSettings.bgPosX ?? 50}
                initialPosY={props.launcherSettings.bgPosY ?? 50}
                onApply={(scale, posX, posY) => {
                    props.onLauncherSettingsChange({ ...props.launcherSettings, bgScale: scale, bgPosX: posX, bgPosY: posY });
                    setEditingBgPath(null);
                }}
                onClose={() => setEditingBgPath(null)}
                uiMode={props.uiMode}
            />
        </div>
    );
}

function ModernSettingsTab(props: Props & { onSaveAndClose: () => void }) {
    const newYearActive = !!(
        props.launcherSettings.modernSnow ||
        props.launcherSettings.modernSnowdrifts ||
        props.launcherSettings.modernSnowdriftsStatic ||
        props.launcherSettings.modernNewYearTree
    );
    const halloweenActive = !!props.launcherSettings.modernHalloweenBg;

    const toggle = (key: string) => {
        const newValue = !props.launcherSettings[key];
        if (key === 'modernHalloweenBg' && newValue && newYearActive) return;
        if ((key === 'modernSnow' || key === 'modernSnowdrifts' || key === 'modernNewYearTree') && newValue && halloweenActive) return;

        const newSettings = { ...props.launcherSettings, [key]: newValue };



        if (key === 'modernSnow' && !newValue) {
            newSettings.modernSnowdrifts = false;
            newSettings.modernSnowdriftsStatic = false;
        }

        props.onLauncherSettingsChange(newSettings);
    };

    const setDriftSpeed = (v: number) => {
        const clamped = Math.max(50, Math.min(200, Math.round(v)));
        props.onLauncherSettingsChange({ ...props.launcherSettings, modernSnowdriftSpeed: clamped });
    };

    const driftSpeed = props.launcherSettings.modernSnowdriftSpeed ?? 100;

    return (
        <div className="settings-body">
            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Grid size={16}/> Цвета групп</label>
                <input type="checkbox" checked={props.launcherSettings.modernGroupColors || false} onChange={() => toggle('modernGroupColors')} />
            </div>
            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Monitor size={16}/> Пружинные карточки (Hover)</label>
                <input type="checkbox" checked={props.launcherSettings.modernHoverSpring || false} onChange={() => toggle('modernHoverSpring')} />
            </div>
            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Sparkles size={16}/> Параллакс фона</label>
                <input type="checkbox" checked={props.launcherSettings.modernParallax || false} onChange={() => toggle('modernParallax')} />
            </div>
            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ff00cc' }}><Snowflake size={16}/> Режим Желе (Jelly)</label>
                <input type="checkbox" checked={props.launcherSettings.modernJelly || false} onChange={() => toggle('modernJelly')} />
            </div>

            <div className="setting-row" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: halloweenActive ? 0.45 : 1 }}><Snowflake size={16}/> Снегопад</label>
                <input type="checkbox" disabled={halloweenActive} checked={props.launcherSettings.modernSnow || false} onChange={() => toggle('modernSnow')} />
            </div>

            {halloweenActive && (
                <div className="gc-hint" style={{ color: '#f0abfc', marginTop: '-8px' }}>
                    🎃 Сначала выключите хэллоуинский фон, чтобы включить новогодние эффекты.
                </div>
            )}

            {props.launcherSettings.modernSnow && (
                <>
                    <div className="setting-row" style={{ marginLeft: '20px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Snowflake size={14}/> Сугробы внизу экрана</label>
                        <input type="checkbox" checked={props.launcherSettings.modernSnowdrifts || false} onChange={() => toggle('modernSnowdrifts')} />
                    </div>
                    {props.launcherSettings.modernSnowdrifts && (
                        <div className="setting-row" style={{ marginLeft: '40px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>Статические (не стряхиваются)</label>
                            <input type="checkbox" checked={props.launcherSettings.modernSnowdriftsStatic || false} onChange={() => toggle('modernSnowdriftsStatic')} />
                        </div>
                    )}
                    {props.launcherSettings.modernSnowdrifts && !props.launcherSettings.modernSnowdriftsStatic && (
                        <div className="setting-group" style={{ marginLeft: '40px' }}>
                            <label>Скорость нарастания сугробов</label>
                            <div className="slider-row">
                                <input
                                    type="range"
                                    min="50"
                                    max="200"
                                    step="1"
                                    value={driftSpeed}
                                    onChange={(e) => setDriftSpeed(Number(e.target.value))}
                                />
                                <span className="slider-val">{driftSpeed}% · {(driftSpeed / 100).toFixed(2)}x</span>
                            </div>
                        </div>
                    )}
                </>
            )}

            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: halloweenActive ? 0.45 : 1 }}><Sparkles size={16}/> Новогодний фон: ёлка и снег</label>
                <input type="checkbox" disabled={halloweenActive} checked={props.launcherSettings.modernNewYearTree || false} onChange={() => toggle('modernNewYearTree')} />
            </div>

            {props.launcherSettings.modernNewYearTree && (
                <div className="gc-hint" style={{ color: '#fde68a', marginTop: '-8px' }}>
                    🎄 Фон всегда чёрный, свои обои временно отключены.
                </div>
            )}

            <div className="setting-row" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fb923c', opacity: newYearActive ? 0.45 : 1 }}><Moon size={16}/> Хэллоуинский фон</label>
                <input type="checkbox" disabled={newYearActive} checked={props.launcherSettings.modernHalloweenBg || false} onChange={() => toggle('modernHalloweenBg')} />
            </div>

            {newYearActive && !halloweenActive && (
                <div className="gc-hint" style={{ color: '#fbbf24', marginTop: '-8px' }}>
                    🎄 Сначала выключите новогодние эффекты: снег, сугробы или ёлку.
                </div>
            )}

            {halloweenActive && (
                <div className="gc-hint" style={{ color: '#f0abfc', marginTop: '-8px' }}>
                    🎃 Хэллоуинский фон включён. Новогодние эффекты недоступны.
                </div>
            )}

            <div className="setting-row" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#facc15' }}><Zap size={16}/> Производительный режим</label>
                <input type="checkbox" checked={props.launcherSettings.modernPerformanceMode || false} onChange={() => toggle('modernPerformanceMode')} />
            </div>

            {props.launcherSettings.modernPerformanceMode && (
                <div className="gc-hint" style={{ color: '#fde68a', marginTop: '-8px' }}>
                    ⚡ Отключает снег, размытие, свечение, параллакс и тяжёлые анимации.
                </div>
            )}

            <div className="setting-row" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#60a5fa' }}><Sparkles size={16}/> Курсорная подсветка</label>
                <input type="checkbox" checked={props.launcherSettings.modernCursorGlow || false} onChange={() => toggle('modernCursorGlow')} />
            </div>
            <div className="setting-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#60a5fa' }}><Monitor size={16}/> 3D-наклон карточек</label>
                <input type="checkbox" checked={props.launcherSettings.modernTiltCards || false} onChange={() => toggle('modernTiltCards')} />
            </div>

            <div className="modal-actions" style={{ marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '15px' }}>
                <button className="save-btn" onClick={props.onSaveAndClose}>Сохранить</button>
                <button className="default-btn" onClick={() => {
                    props.onLauncherSettingsChange({
                        ...props.launcherSettings,
                        modernGroupColors: true,
                        modernHoverSpring: true,
                        modernParallax: true,
                        modernJelly: false,
                        modernSnow: true,
                        modernNewYearTree: false,
                        modernHalloweenBg: false,
                        modernCursorGlow: true,
                        modernTiltCards: true,
                        modernSnowdrifts: false,
                        modernSnowdriftsStatic: false,
                        modernSnowdriftSpeed: 100,
                        modernPerformanceMode: false,
                        uiScale: 100,
                        _savedBgBeforeTree: undefined
                    });
                }}>По умолчанию</button>
            </div>
        </div>
    );
}

function BackgroundThumb({ path }: { path: string }) {
    const { url } = useFileDataUrl(path);
    const isVideo = /\.(mp4|webm|ogg)$/i.test(path);
    const isSolid = path.startsWith("solid:");
    const solidColor = isSolid ? path.replace("solid:", "") : "";

    if (isVideo) return <Camera size={15} />;
    if (isSolid) return <span className="bg-thumb-solid" style={{ background: solidColor }} />;
    if (url) return <img className="bg-thumb-img" src={url} alt="" />;
    return <ImageIcon size={14} />;
}
