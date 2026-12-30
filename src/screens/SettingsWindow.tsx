import { getCurrentWindow } from "@tauri-apps/api/window";
import { SettingsModal } from "../modals/SettingsModal";
import type { BgAsset, EffectsState, MemoryInfo } from "../types";

interface Props {
    renderBackground: () => React.ReactNode;
    uiMode: string;
    settingsTab: "minecraft" | "launcher" | "modern";
    onTabChange: (tab: "minecraft" | "launcher" | "modern") => void;
    fromOrigin?: string | null;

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

    onSave: () => void;
    logUser: (action: string) => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

export function SettingsWindow(props: Props) {
    const handleClose = () => {
        props.onSave();
        getCurrentWindow().close().catch(() => {});
    };

    return (
        <div className="container" style={{ padding: 20, height: '100vh', width: '100vw', overflowY: 'auto', display: 'block' }}>
            {props.renderBackground()}
            <div style={{ position: 'relative', zIndex: 1 }}>
                <SettingsModal
                    open={true}
                    hideTabs={false}
                    hideMinecraftTab={props.fromOrigin === 'instances'}
                    onClose={handleClose}
                    settingsTab={props.settingsTab}
                    onTabChange={props.onTabChange}
                    theme={props.theme}
                    onThemeChange={props.onThemeChange}
                    overlayOpacity={props.overlayOpacity}
                    onOverlayOpacityChange={props.onOverlayOpacityChange}
                    launcherSettings={props.launcherSettings}
                    onLauncherSettingsChange={props.onLauncherSettingsChange}
                    effects={props.effects}
                    onEffectsChange={props.onEffectsChange}
                    savedBackgrounds={props.savedBackgrounds}
                    onSavedBackgroundsChange={props.onSavedBackgroundsChange}
                    onBrowseBackground={props.onBrowseBackground}
                    customBg={props.customBg}
                    onCustomBgChange={props.onCustomBgChange}
                    language={props.language}
                    onLanguageChange={props.onLanguageChange}
                    filters={props.filters}
                    onFiltersChange={props.onFiltersChange}
                    ram={props.ram}
                    onRamChange={props.onRamChange}
                    memoryInfo={props.memoryInfo}
                    onSave={handleClose}
                    logUser={props.logUser}
                    showAlert={props.showAlert}
                    uiMode={props.uiMode}
                />
            </div>
        </div>
    );
}