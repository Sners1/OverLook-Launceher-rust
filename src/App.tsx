import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import "./App.css";
import { playSound } from "./sound";
import { ElyByLoginModal } from "./modals/ElyByLoginModal";
import { AccountsModal } from "./modals/AccountsModal";
import { SkinModal } from "./modals/SkinModal";
import { AdminPanel } from "./modals/AdminPanel";
import { ToolsPanel } from "./modals/ToolsPanel";
import { ImportWizard } from "./modals/ImportWizard";
import { CommandPalette } from "./components/CommandPalette";
import { AchievementsPanel } from "./components/AchievementsPanel";
import { AchievementToaster, type AchievementToast } from "./components/AchievementToaster";
import { evaluateAchievements, grantAchievement, loadAchievementState, saveAchievementState } from "./achievements";
import { getSeason, getSeasonalBanner, isKonami, isNightTime } from "./easterEggs";
import { HelpModal } from "./modals/HelpModal";
import type {
  Account, AlertState, BgAsset, ConfirmState, EffectsState, Instance,
  LoaderVersion, MemoryInfo, ModpackProgress, CrashMatch, InstanceStats,
  LaunchSessionState, ProfileImportResult,
} from "./types";
import { useFileDataUrl, isAprilFoolsVersion } from "./utils";

import { Toast } from "./components/Toast";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CrashMenu } from "./components/CrashMenu";
import { CrashReportModal } from "./modals/CrashReportModal";
import { NetworkErrorModal } from "./modals/NetworkErrorModal";
import { SplashScreen } from "./components/SplashScreen";
import { CloseConfirmModal } from "./modals/CloseConfirmModal";
import { Snow } from "./components/Snow";
import { HalloweenLayer } from "./components/HalloweenLayer";
import { HalloweenBackground } from "./components/HalloweenBackground";
import { NewYearBackground } from "./components/NewYearBackground";
import { NewYearGarland } from "./components/NewYearGarland";
import { NotificationCenter, type LauncherNotification } from "./components/NotificationCenter";
import { isTestVariant } from "./test/variant";
import { MicroInteractions, confettiBurst } from "./test/MicroInteractions";
import { ThemeLayer } from "./test/ThemeLayer";
import { EyeSplash } from "./test/EyeSplash";
import sound from "./test/sound";

if (isTestVariant) {
  import("./test/test.css");
}

import { HomeScreen } from "./screens/HomeScreen";
import { LaunchScreen } from "./screens/LaunchScreen";
import { InstancesScreen } from "./screens/InstancesScreen";
import { SettingsWindow } from "./screens/SettingsWindow";
import { InstanceWindow } from "./screens/InstanceWindow";
import { ModpackProgressWindow } from "./screens/ModpackProgressWindow";
import { CursorGlow } from "./components/CursorGlow";
import { LaunchProgressModal } from "./components/LaunchProgressModal";
import { PumpkinHail } from "./components/PumpkinHail";

const defaultLauncherSettings = {
  closeOnLaunch: false, openLogs: false, progressStyle: "ascii", showSpeed: false, overlayBlur: 8, bgBlur: 0, discordRpcEnabled: true, discordAppId: "",
  bgScale: 100, bgPosX: 50, bgPosY: 50, uiMode: "classic",
  soundEnabled: true, soundVolume: 0.55, soundPreset: "cinematic",
  modernGroupColors: true, modernHoverSpring: true, modernParallax: true,
  modernJelly: false, modernSnow: true, modernNewYearTree: false, modernHalloweenBg: false,
  modernPerformanceMode: false, uiScale: 100,
  modernCursorGlow: true, modernTiltCards: true,
  modernSnowdrifts: false, modernSnowdriftsStatic: false, modernSnowdriftSpeed: 100, wireframe: false,
  viewMode: "cards", terminalMode: false, easterEggs: true, warmStart: true, autoRepairAssets: true
};

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const windowType = params.get('window');
  const instanceIdParam = params.get('id');
  const fromParam = params.get('from');

  const [isLoading, setIsLoading] = useState(() => !sessionStorage.getItem("overlook_initialized") && !windowType);

  const [view, setView] = useState<"home" | "vanilla" | "instances">(() => {
    return (localStorage.getItem("overlook_view") as any) || "home";
  });

  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [jellyTransform, setJellyTransform] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem("mc_theme") || (isTestVariant ? "overlook" : "dev"));
  const [customBg, setCustomBg] = useState(() => localStorage.getItem("mc_custom_bg") || "");

  const [overlayOpacity, setOverlayOpacity] = useState(() => {
    const saved = localStorage.getItem("mc_overlay_opacity");
    const parsed = saved !== null ? Number(saved) : 0.6;
    return isNaN(parsed) ? 0.6 : parsed;
  });

  const [savedBackgrounds, setSavedBackgrounds] = useState<BgAsset[]>(() => {
    try {
      const saved = localStorage.getItem("mc_saved_backgrounds");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });

  const [language, setLanguage] = useState(() => localStorage.getItem("mc_language") || "ru");

  const [effects, setEffects] = useState<EffectsState>(() => {
    try {
      const saved = localStorage.getItem("mc_effects");
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          particles: Array.isArray(parsed.particles) ? parsed.particles : ["home"],
          pixels: Array.isArray(parsed.pixels) ? parsed.pixels : [],
          glow: Array.isArray(parsed.glow) ? parsed.glow : ["home"]
        };
      }
    } catch {}
    return { enabled: true, particles: ["home"], pixels: [], glow: ["home"] };
  });

  const [launcherSettings, setLauncherSettings] = useState(() => {
    try {
      const saved = localStorage.getItem("mc_launcher_settings");
      if (saved) {
        const parsed = JSON.parse(saved);
        const merged = { ...defaultLauncherSettings, ...parsed };
        return {
          ...merged,
          overlayBlur: isNaN(merged.overlayBlur) ? 8 : merged.overlayBlur,
          bgBlur: isNaN(merged.bgBlur) ? 0 : merged.bgBlur,
          bgScale: isNaN(merged.bgScale) ? 100 : merged.bgScale,
          bgPosX: isNaN(merged.bgPosX) ? 50 : merged.bgPosX,
          bgPosY: isNaN(merged.bgPosY) ? 50 : merged.bgPosY,
        };
      }
    } catch {}
    if (isTestVariant) {
      return {
        ...defaultLauncherSettings,
        uiMode: "modern",
        soundEnabled: true,
        soundVolume: 0.6,
        soundPreset: "cinematic",
        testRipple: true,
        testMagnetic: true,
        testCustomCursor: true,
        testConfetti: true,
        testSounds: true,
        modernSnow: true,
        modernCursorGlow: true,
        modernTiltCards: true,
      };
    }
    return defaultLauncherSettings;
  });

  const [filters, setFilters] = useState(() => {
    try {
      const saved = localStorage.getItem("mc_filters");
      const defaults = {
        server: true, mods: true, alphas: false, experimental: false,
        installed: false, snapshots: false, betas: false, oldReleases: false, aprilFools: false
      };
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return {
        server: true, mods: true, alphas: false, experimental: false,
        installed: false, snapshots: false, betas: false, oldReleases: false, aprilFools: false
      };
    }
  });

  const [ram, setRam] = useState(() => {
    const saved = localStorage.getItem("mc_ram");
    const parsed = saved ? Number(saved) : 4096;
    return isNaN(parsed) || parsed <= 0 ? 4096 : parsed;
  });

  const [memoryInfo, setMemoryInfo] = useState<MemoryInfo | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);

  const [allVersions, setAllVersions] = useState<any[]>([]);
  const [installedVersions, setInstalledVersions] = useState<string[]>([]);
  const [displayOptions, setDisplayOptions] = useState<any[]>([]);
  const [selectedVersion, setSelectedVersion] = useState(() => localStorage.getItem("mc_selected_version") || "1.20.1");
  const [supportedVersions, setSupportedVersions] = useState<{forge: string[], fabric: string[], neoforge: string[]}>({ forge: [], fabric: [], neoforge: [] });

  const [instances, setInstances] = useState<Instance[]>([]);
  const [groupIcons, setGroupIcons] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem("mc_group_icons");
    return saved ? JSON.parse(saved) : {};
  });
  const [groupColors, setGroupColors] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem("mc_group_colors");
    return saved ? JSON.parse(saved) : {};
  });
  const [groupOrder, setGroupOrder] = useState<string[]>(() => {
    const saved = localStorage.getItem("mc_group_order");
    return saved ? JSON.parse(saved) : [];
  });
  const [customGroups, setCustomGroups] = useState<string[]>(() => {
    const saved = localStorage.getItem("mc_custom_groups");
    return saved ? JSON.parse(saved) : [];
  });
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(() => {
    const saved = localStorage.getItem("mc_collapsed_groups");
    return saved ? JSON.parse(saved) : [];
  });
  const [groupViewMode, setGroupViewMode] = useState<"list" | "grid">(() => {
    const saved = localStorage.getItem("mc_group_view_mode");
    return (saved === "grid" ? "grid" : "list");
  });

  const [launchSessions, setLaunchSessions] = useState<Record<string, LaunchSessionState>>({});
  const launchSessionsRef = useRef<Record<string, LaunchSessionState>>({});
  const finishingLaunchesRef = useRef<Set<string>>(new Set());
  const safeModeLaunchesRef = useRef<Record<string, string>>({});
  const instancesRef = useRef<Instance[]>([]);
  const launcherSettingsRef = useRef<any>(launcherSettings);
  const selectedVersionRef = useRef("");
  const launchList = Object.values(launchSessions);
  const isLaunching = launchList.length > 0;
  const activeLaunch = launchList.find(s => s.showProgress) || launchList[launchList.length - 1] || null;
  const launchingInstanceId = activeLaunch?.instanceId ?? null;
  const progress = activeLaunch?.progress ?? 0;
  const showLaunchProgress = !!activeLaunch && activeLaunch.showProgress;
  const message = activeLaunch?.message ?? "Готов к запуску";
  const backendLog = activeLaunch?.log ?? "";

  const [settingsTab, setSettingsTab] = useState<"minecraft" | "launcher" | "modern">(() => {
    return fromParam === 'instances' ? 'launcher' : 'launcher';
  });

  const [showHelp, setShowHelp] = useState(false);
  const [showCrashMenu, setShowCrashMenu] = useState(false);
  const [showCrashPopup, setShowCrashPopup] = useState(false);
  const [showNetworkError, setShowNetworkError] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [crashBundlePath, setCrashBundlePath] = useState<string | null>(null);
  const [crashMatches, setCrashMatches] = useState<CrashMatch[]>([]);
  const [crashInstanceId, setCrashInstanceId] = useState<string | null>(null);
  const [showElyByModal, setShowElyByModal] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [skinAccount, setSkinAccount] = useState<Account | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showToolsPanel, setShowToolsPanel] = useState(false);
  const [showImportWizard, setShowImportWizard] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [achievementState, setAchievementState] = useState(() => loadAchievementState());
  const [achievementToasts, setAchievementToasts] = useState<AchievementToast[]>([]);
  const isAdminBuild = ((import.meta as any).env?.VITE_OVERLOOK_VARIANT || "admin") !== "user";
  const [seasonalBanner, setSeasonalBanner] = useState<{ title: string; text: string; icon: string } | null>(null);
  const konamiRef = useRef<string[]>([]);
  const seasonalAppliedRef = useRef(false);

  const unlockSecret = (id: string, title: string, description: string, art: string) => {
    setAchievementState(prev => {
      if (prev.unlocked[id]) return prev;
      const next = grantAchievement(prev, id);
      saveAchievementState(next);
      setAchievementToasts(prevToasts => prevToasts.some(toast => toast.id === id) ? prevToasts : [...prevToasts, { id, title, description, art }]);
      return next;
    });
  };

  const [editingInstance, setEditingInstance] = useState<Instance | null>(null);
  const [instanceAbsPath, setInstanceAbsPath] = useState("");
  const [instanceLogs, setInstanceLogs] = useState("");
  const [installedFiles, setInstalledFiles] = useState<any[]>([]);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [availableLoaderVersions, setAvailableLoaderVersions] = useState<LoaderVersion[]>([]);

  const [modpackProgress, setModpackProgress] = useState<ModpackProgress | null>(null);

  const [toast, setToast] = useState<AlertState | null>(null);
  const [instanceStats, setInstanceStats] = useState<Record<string, InstanceStats>>(() => {
    try {
      const saved = localStorage.getItem("mc_instance_stats");
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch { return {}; }
  });
  const [notifications, setNotifications] = useState<LauncherNotification[]>(() => {
    try {
      const saved = localStorage.getItem("mc_notifications");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState | null>(null);
  const toastTimerRef = useRef<any>(null);
  const toastRef = useRef<AlertState | null>(null);

  const isVideo = customBg && /\.(mp4|webm|ogg)$/i.test(customBg);
  const isSolid = customBg && customBg.startsWith("solid:");
  const solidColor = isSolid ? customBg.replace("solid:", "") : "";
  const bgData = useFileDataUrl(isSolid || !customBg ? null : customBg);

  const persistNotifications = (next: LauncherNotification[]) => {
    try { localStorage.setItem("mc_notifications", JSON.stringify(next)); } catch {}
    return next;
  };

  useEffect(() => {
    persistNotifications(notifications);
  }, [notifications]);

  const pushNotification = (title: string, message: string, type: LauncherNotification["type"] = "info") => {
    const item: LauncherNotification = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      message,
      type,
      createdAt: Date.now(),
      read: false,
    };
    emit("launcher-notification", item).catch(() => {});
    setNotifications(prev => {
      if (prev.some(n => n.id === item.id || (n.title === title && n.message === message && n.type === type))) return prev;
      return [item, ...prev].slice(0, 50);
    });
  };

  const dismissToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    toastRef.current = null;
    setToast(null);
  };

  const showAlert = (msg: string, type: 'info' | 'error' | 'success' = 'info', title?: string) => {
    if (msg.includes("NETWORK_ERROR") || msg.includes("timeout") || msg.includes("dns")) {
      setShowNetworkError(true);
      return;
    }
    if (toastRef.current?.message === msg && toastRef.current?.type === type) return;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const finalTitle = title || (type === 'error' ? 'Ошибка' : type === 'success' ? 'Готово' : 'Уведомление');
    const nextToast = { title: finalTitle, message: msg, type };
    toastRef.current = nextToast;
    setToast(nextToast);
    pushNotification(finalTitle, msg, type);
    toastTimerRef.current = setTimeout(() => {
      toastRef.current = null;
      setToast(null);
    }, 5000);
  };

  const addLaunchSession = (session: LaunchSessionState) => {
    setLaunchSessions(prev => {
      const next = { ...prev, [session.key]: session };
      launchSessionsRef.current = next;
      return next;
    });
  };

  const updateLaunchSession = (key: string, patch: Partial<LaunchSessionState>) => {
    setLaunchSessions(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev, [key]: { ...prev[key], ...patch } };
      launchSessionsRef.current = next;
      return next;
    });
  };

  const removeLaunchSession = (key: string) => {
    setLaunchSessions(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      launchSessionsRef.current = next;
      return next;
    });
  };

  const logUser = (action: string) => {
    invoke("log_launcher", { message: `[USER] ${action}` }).catch(() => {});
  };

  const sortedInstances = [...instances].sort((a, b) => {
    const favA = a.favorite ? 0 : 1;
    const favB = b.favorite ? 0 : 1;
    if (favA !== favB) return favA - favB;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
  const groupedInstances = sortedInstances.reduce((acc, inst) => {
    const group = inst.group || "Без группы";
    if (!acc[group]) acc[group] = [];
    acc[group].push(inst);
    return acc;
  }, {} as Record<string, Instance[]>);

  const unorderedGroupNames = Array.from(new Set([...Object.keys(groupedInstances), ...customGroups]));
  const orderedGroupNames = [
    ...groupOrder.filter(g => unorderedGroupNames.includes(g)),
    ...unorderedGroupNames.filter(g => !groupOrder.includes(g))
  ];
  const allGroupNames = orderedGroupNames;

  const renderBackground = (): React.ReactNode => {
    const treeEnabled = launcherSettings.uiMode === 'modern' && launcherSettings.modernNewYearTree;
    const halloweenBgEnabled = launcherSettings.uiMode === 'modern' && launcherSettings.modernHalloweenBg;
    let background: React.ReactNode = null;

    if (theme === 'ny' || treeEnabled) {
      background = <NewYearBackground />;
    } else if (theme === 'halloween' || halloweenBgEnabled) {
      background = <HalloweenBackground />;
    } else if (customBg) {
      const px = launcherSettings.uiMode === 'modern' && launcherSettings.modernParallax ? mousePos.x : 0;
      const py = launcherSettings.uiMode === 'modern' && launcherSettings.modernParallax ? mousePos.y : 0;
      const transformStyle = (launcherSettings.uiMode === 'modern' && launcherSettings.modernParallax) ? `translate(${px}px, ${py}px) scale(1.05)` : 'none';

      if (isSolid) {
        background = <div key={customBg} className="global-bg" style={{ backgroundColor: solidColor, backgroundImage: 'none', transform: transformStyle }} />;
      } else if (isVideo) {
        background = (
            <div className="global-bg" key={customBg} style={{ transform: transformStyle }}>
              <video key={customBg} autoPlay loop muted playsInline className="video-bg" src={bgData.url || undefined}
                     onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= 6) e.currentTarget.currentTime = 0; }} />
            </div>
        );
      } else if (bgData.url) {
        background = (
            <div key={customBg} className="global-bg" style={{
              backgroundImage: `url(${bgData.url})`,
              filter: `blur(${launcherSettings.bgBlur || 0}px)`,
              backgroundSize: `${launcherSettings.bgScale || 100}%`,
              backgroundPosition: `${launcherSettings.bgPosX ?? 50}% ${launcherSettings.bgPosY ?? 50}%`,
              backgroundRepeat: 'no-repeat',
              transform: transformStyle
            }} />
        );
      } else {
        background = <div key={customBg} className="global-bg" style={{ backgroundColor: 'var(--bg-color)', transform: transformStyle }} />;
      }
    }

    if (theme === 'halloween') {
      return (
          <>
            {background || <div className="global-bg" style={{ backgroundColor: 'var(--bg-color)', backgroundImage: 'none', transform: 'none' }} />}
            <HalloweenLayer />
          </>
      );
    }

    return background;
  };

  useEffect(() => {
    if (!isAdminBuild) return;
    const timer = setTimeout(() => {
      const appId = (launcherSettings.discordAppId || "").trim();
      invoke("save_config", { key: "discord_app_id", value: appId }).catch(() => {});
      invoke("init_discord_rpc").catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, [launcherSettings.discordAppId, isAdminBuild]);

  useEffect(() => {
    if (windowType || launcherSettings.warmStart === false) return;
    const timer = setTimeout(() => {
      const loaderForWarm = selectedVersion.includes("-forge") ? "forge"
        : selectedVersion.includes("-neoforge") ? "neoforge"
          : selectedVersion.includes("-fabric") ? "fabric" : "vanilla";
      const mcVersion = selectedVersion.replace(/-(forge|neoforge|fabric)$/, "");
      invoke<string>("warm_start_prefetch", { version: mcVersion, loader: loaderForWarm, loaderVersion: "" })
        .then(result => invoke("log_launcher", { message: `[WARM-START] ${result}` }))
        .catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, [windowType, launcherSettings.warmStart, selectedVersion]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShowPalette(value => !value);
      }
      if (event.key === "F5" && !event.ctrlKey) {
        event.preventDefault();
        if (view === "instances" && instances.length > 0) handleLaunchInstance(instances[0]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, instances]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (launcherSettings.uiMode !== 'modern' || !launcherSettings.modernParallax || launcherSettings.modernPerformanceMode) return;
      const x = (e.clientX / window.innerWidth - 0.5) * -30;
      const y = (e.clientY / window.innerHeight - 0.5) * -30;
      setMousePos({ x, y });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [launcherSettings.uiMode, launcherSettings.modernParallax, launcherSettings.modernPerformanceMode]);

  useEffect(() => {
    if (launcherSettings.uiMode !== 'modern' || !launcherSettings.modernJelly) {
      setJellyTransform('');
      return;
    }

    let lastX = 0, lastY = 0, lastT = performance.now();
    let resetTimer: any;
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    const setup = async () => {
      const win = getCurrentWindow();
      try {
        const pos = await win.outerPosition();
        lastX = pos.x;
        lastY = pos.y;
      } catch {}
      lastT = performance.now();

      const unbind = await win.onMoved(({ payload }) => {
        if (cancelled) return;
        const now = performance.now();
        const dt = Math.max(now - lastT, 16);
        const vx = (payload.x - lastX) / dt;
        const vy = (payload.y - lastY) / dt;
        lastX = payload.x;
        lastY = payload.y;
        lastT = now;

        const maxSkew = 8;
        const k = 4;
        const skewX = Math.max(-maxSkew, Math.min(maxSkew, -vy * k));
        const skewY = Math.max(-maxSkew, Math.min(maxSkew, vx * k));

        const speed = Math.sqrt(vx * vx + vy * vy);
        const scale = 1 + Math.min(0.04, speed * 0.01);

        setJellyTransform(`skew(${skewX}deg, ${skewY}deg) scale(${scale})`);

        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => setJellyTransform(''), 60);
      });
      if (cancelled) { unbind(); return; }
      unlisten = unbind;
    };

    setup();

    return () => {
      cancelled = true;
      clearTimeout(resetTimer);
      if (unlisten) unlisten();
      setJellyTransform('');
    };
  }, [launcherSettings.uiMode, launcherSettings.modernJelly]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('button') || target.closest('.home-card') || target.closest('.instance-card') || target.closest('.account-row') || target.closest('.prism-btn')) {
        playSound('click', launcherSettings);
      }
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, [launcherSettings.soundEnabled, launcherSettings.soundVolume, launcherSettings.soundPreset]);

  useEffect(() => {
    if (windowType) return;
    const unlisten = listen("close-requested", () => {
      setShowCloseConfirm(true);
    });
    return () => { unlisten.then(f => f()); };
  }, [windowType]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const fetchSupported = async () => {
        try {
          const [forge, fabric, neoforge] = await Promise.all([
            invoke<string[]>("get_supported_mc_versions", { loader: "Forge" }),
            invoke<string[]>("get_supported_mc_versions", { loader: "Fabric" }),
            invoke<string[]>("get_supported_mc_versions", { loader: "NeoForge" })
          ]);
          setSupportedVersions({ forge, fabric, neoforge });
        } catch {}
      };
      fetchSupported();
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (windowType) return;
    let cancelled = false;
    const timer = setTimeout(() => {
    const validateBackgrounds = async () => {
      try {
        if (savedBackgrounds.length > 0) {
          const valid: BgAsset[] = [];
          for (const bg of savedBackgrounds) {
            try { if (await invoke<boolean>("file_exists", { path: bg.path })) valid.push(bg); } catch {}
          }
          if (valid.length !== savedBackgrounds.length) setSavedBackgrounds(valid);
        }
        if (customBg && !customBg.startsWith("solid:")) {
          try { if (!(await invoke<boolean>("file_exists", { path: customBg }))) setCustomBg(""); } catch {}
        }
      } catch {}
    };
    if (!cancelled) validateBackgrounds();
    }, 1800);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const updateRPC = async () => {
      if (windowType) return;
      if (!isAdminBuild) return;
      if (launcherSettings.discordRpcEnabled === false) {
        try { await invoke("set_discord_rpc_enabled", { enabled: false }); } catch {}
        return;
      }
      try { await invoke("set_discord_rpc_enabled", { enabled: true }); } catch {}
      let details = "В главном меню";
      let state = "Выбирает, что запустить";
      let img = "overlook_logo";
      let txt = "Overlook Launcher";
      let smallImage: string | null = null;
      let smallText: string | null = null;
      const runningSession = launchList.find(session => session.instanceId);
      const runningInstance = runningSession ? instances.find(item => item.id === runningSession.instanceId) : null;
      if (isLaunching) {
        const name = runningInstance?.name || activeLaunch?.name || "Minecraft";
        details = `Запускает: ${name}`;
        state = `${Math.round(progress)}% · ${message}`;
        smallImage = "overlook_loading";
        smallText = "Подготовка";
      } else if (runningInstance) {
        details = `В игре: ${runningInstance.name}`;
        state = `${runningInstance.version} · ${runningInstance.loader}`;
        smallImage = "overlook_playing";
        smallText = "В игре";
      } else if (view === "vanilla") {
        details = "Настройка ванильного запуска";
        state = `Версия: ${selectedVersion}`;
      } else if (view === "instances") {
        details = "Режим сборок";
        state = `${instances.length} сборок · ${instances.filter(item => item.favorite).length} в избранном`;
      }
      try {
        await invoke("update_discord_status", {
          details,
          stateText: state,
          largeImage: img,
          largeText: txt,
          smallImage,
          smallText,
          timestamp: runningInstance ? Math.floor(Date.now() / 1000) : null,
        });
      } catch {}
    };
    updateRPC();
  }, [view, isLaunching, progress, message, selectedVersion, instances, launchList, windowType, launcherSettings.discordRpcEnabled, isAdminBuild]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "mc_theme") setTheme(e.newValue || "dev");
      if (e.key === "mc_launcher_settings") setLauncherSettings((prev: any) => ({ ...prev, ...JSON.parse(e.newValue || "{}") }));
      if (e.key === "mc_effects") setEffects(JSON.parse(e.newValue || '{"enabled":true,"particles":[],"pixels":[],"glow":[]}'));
      if (e.key === "mc_custom_bg") setCustomBg(e.newValue || "");
      if (e.key === "mc_overlay_opacity") setOverlayOpacity(Number(e.newValue || 0.6));
      if (e.key === "mc_ram") setRam(Number(e.newValue || 4096));
      if (e.key === "mc_language") setLanguage(e.newValue || "ru");
      if (e.key === "mc_saved_backgrounds") setSavedBackgrounds(JSON.parse(e.newValue || "[]"));
      if (e.key === "mc_filters") setFilters(JSON.parse(e.newValue || "{}"));
      if (e.key === "mc_selected_version") setSelectedVersion(e.newValue || "1.20.1");
      if (e.key === "mc_collapsed_groups") setCollapsedGroups(JSON.parse(e.newValue || "[]"));
      if (e.key === "mc_custom_groups") setCustomGroups(JSON.parse(e.newValue || "[]"));
      if (e.key === "mc_group_order") setGroupOrder(JSON.parse(e.newValue || "[]"));
      if (e.key === "mc_group_icons") setGroupIcons(JSON.parse(e.newValue || "{}"));
      if (e.key === "mc_group_colors") setGroupColors(JSON.parse(e.newValue || "{}"));
      if (e.key === "mc_group_view_mode") setGroupViewMode(e.newValue === "grid" ? "grid" : "list");
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  useEffect(() => {
    const handleFocus = () => {
      invoke<Account[]>("get_accounts").then(setAccounts);
      invoke<Instance[]>("get_instances").then(setInstances);
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);


  useEffect(() => {
    const unlisten1 = listen<string>("crash-open-instance-settings", (e) => {
      const id = e.payload;
      const inst = instances.find(i => i.id === id);
      if (inst) handleOpenInstanceSettings(inst);
      setShowCrashPopup(false);
    });
    const unlisten2 = listen("crash-open-launcher-settings", () => {
      handleOpenSettingsWindow();
      setShowCrashPopup(false);
    });
    return () => { unlisten1.then(f => f()); unlisten2.then(f => f()); };
  }, [instances]);

  const fetchLogs = async (id: string) => {
    try { const logs = await invoke<string>("read_logs", { id }); setInstanceLogs(logs || ""); }
    catch { setInstanceLogs(""); }
  };

  const fetchScreenshots = async (id: string) => {
    try {
      const list = await invoke<string[]>("get_screenshots", { instanceId: id });
      setScreenshots(list || []);
    } catch (e) {
      console.error(e);
      setScreenshots([]);
    }
  };

  const loadFiles = async (id: string, folder: string) => {
    try { setInstalledFiles(await invoke<any[]>("get_folder_content", { id, folder })); }
    catch (e) { console.error(e); }
  };

  useEffect(() => {
    if (windowType === 'instance' && instanceIdParam) {
      invoke<Instance[]>('get_instances').then(list => {
        const found = list.find(i => i.id === instanceIdParam);
        if (found) {
          setEditingInstance(found);
          fetchLogs(found.id);
          fetchScreenshots(found.id);
          invoke<string>("get_instance_path", { id: found.id }).then(setInstanceAbsPath);
        }
      });
      fetch("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
          .then(r => r.json()).then(d => setAllVersions(d.versions));
    }
  }, [windowType, instanceIdParam]);

  useEffect(() => {
    let cancelled = false;
    if (editingInstance && editingInstance.loader !== 'Vanilla') {
      setAvailableLoaderVersions([]);
      const fetchVersions = async () => {
        try {
          const res = await invoke<string[]>("get_loader_versions", { loader: editingInstance.loader, mcVersion: editingInstance.version });
          if (cancelled || !Array.isArray(res)) return;
          const list = res.map(v => ({ version: v, recommended: false }));
          if (editingInstance.loader === 'Forge') {
            try {
              const promos = await fetch(`https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json`).then(r => r.json());
              const rec = promos.promos[`${editingInstance.version}-recommended`];
              if (rec) { const idx = list.findIndex(l => l.version === rec); if (idx !== -1) list[idx].recommended = true; }
            } catch {}
          }
          setAvailableLoaderVersions(list);
        } catch (e) { if (!cancelled) console.error(e); }
      };
      fetchVersions();
    } else setAvailableLoaderVersions([]);
    return () => { cancelled = true; };
  }, [editingInstance?.loader, editingInstance?.version]);

  useEffect(() => { if (!windowType) localStorage.setItem("overlook_view", view); }, [view, windowType]);

  useEffect(() => {
    invoke<Account[]>("get_accounts").then(setAccounts);
    invoke<Account | null>("get_active_account").then(acc => { if (acc) setActiveAccountId(acc.id); });
  }, []);

  useEffect(() => {
    const unlisten = listen<ModpackProgress>("modpack-progress", (e) => {
      if (windowType === 'modpack-progress') {
        setModpackProgress(e.payload);
        if (e.payload.phase === 'done') {
          setTimeout(() => {
            try {
              const win = getCurrentWindow();
              win.close().catch(() => {});
            } catch {}
          }, 1500);
        }
      }
    });
    return () => { unlisten.then(f => f()); };
  }, [windowType]);

  useEffect(() => { localStorage.setItem("mc_selected_version", selectedVersion); }, [selectedVersion]);
  useEffect(() => { localStorage.setItem("mc_filters", JSON.stringify(filters)); }, [filters]);
  useEffect(() => { localStorage.setItem("mc_ram", ram.toString()); }, [ram]);
  useEffect(() => { localStorage.setItem("mc_theme", theme); }, [theme]);

  useEffect(() => {
    if (!localStorage.getItem("mc_theme")) localStorage.setItem("mc_theme", theme);
  }, []);
  useEffect(() => { localStorage.setItem("mc_custom_bg", customBg); }, [customBg]);
  useEffect(() => { localStorage.setItem("mc_overlay_opacity", overlayOpacity.toString()); }, [overlayOpacity]);
  useEffect(() => { localStorage.setItem("mc_saved_backgrounds", JSON.stringify(savedBackgrounds)); }, [savedBackgrounds]);
  useEffect(() => { localStorage.setItem("mc_language", language); }, [language]);
  useEffect(() => { localStorage.setItem("mc_launcher_settings", JSON.stringify(launcherSettings)); }, [launcherSettings]);

  useEffect(() => {
    launcherSettingsRef.current = launcherSettings;
  }, [launcherSettings]);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      root.setAttribute("data-window-blurred", document.hasFocus() ? "false" : "true");
    };
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    const timer = window.setInterval(update, 1500);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (windowType) return;
    invoke<any>("migrate_mangled_data")
      .then((report) => {
        if (report && report.files_copied > 0) {
          pushNotification(
            "Данные восстановлены",
            `Найдено и перенесено ${report.files_copied} файлов из папок с битой кодировкой.`,
            "success"
          );
        }
      })
      .catch(() => {});
  }, [windowType]);

  useEffect(() => {
    if (localStorage.getItem("mc_sound_migrated") === "1") return;
    localStorage.setItem("mc_sound_migrated", "1");
    setLauncherSettings((prev: any) => (prev.soundEnabled ? prev : { ...prev, soundEnabled: true }));
  }, []);

  useEffect(() => {
    if (isTestVariant) return;
    let hoverTarget: Element | null = null;
    const interactive = 'button, .instance-card, .nav-item, .sidebar-item, .tab, a, .select-item, .group-card';
    const onOver = (event: MouseEvent) => {
      const el = (event.target as HTMLElement | null)?.closest(interactive) || null;
      if (el && el !== hoverTarget) {
        hoverTarget = el;
        playSound('hover', launcherSettingsRef.current);
      }
    };
    const onDown = (event: MouseEvent) => {
      const el = (event.target as HTMLElement | null)?.closest(interactive) || null;
      if (el) playSound('click', launcherSettingsRef.current);
    };
    document.addEventListener('mouseover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('pointerdown', onDown);
    };
  }, []);

  useEffect(() => {
    if (windowType !== 'settings') return;
    emit("settings-changed", { settings: launcherSettings }).catch(() => {});
  }, [launcherSettings, windowType]);

  useEffect(() => {
    const unlisten = listen<{ settings: any }>("settings-changed", (event) => {
      if (windowType === 'settings') return;
      const next = event.payload?.settings;
      if (next) setLauncherSettings((prev: any) => ({ ...prev, ...next }));
    });
    return () => { unlisten.then(fn => fn()); };
  }, [windowType]);

  useEffect(() => {
    const syncFromStorage = () => {
      if (windowType === 'settings') return;
      try {
        const raw = localStorage.getItem("mc_launcher_settings");
        if (!raw) return;
        const parsed = JSON.parse(raw);
        setLauncherSettings((prev: any) => ({ ...prev, ...parsed }));
      } catch {}
    };
    window.addEventListener('focus', syncFromStorage);
    document.addEventListener('visibilitychange', syncFromStorage);
    return () => {
      window.removeEventListener('focus', syncFromStorage);
      document.removeEventListener('visibilitychange', syncFromStorage);
    };
  }, [windowType]);
  useEffect(() => { localStorage.setItem("mc_effects", JSON.stringify(effects)); }, [effects]);
  useEffect(() => { localStorage.setItem("mc_collapsed_groups", JSON.stringify(collapsedGroups)); }, [collapsedGroups]);
  useEffect(() => { localStorage.setItem("mc_custom_groups", JSON.stringify(customGroups)); }, [customGroups]);
  useEffect(() => { localStorage.setItem("mc_group_order", JSON.stringify(groupOrder)); }, [groupOrder]);
  useEffect(() => { localStorage.setItem("mc_group_icons", JSON.stringify(groupIcons)); }, [groupIcons]);
  useEffect(() => { localStorage.setItem("mc_group_colors", JSON.stringify(groupColors)); }, [groupColors]);
  useEffect(() => { localStorage.setItem("mc_group_view_mode", groupViewMode); }, [groupViewMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-variant', isTestVariant ? 'test' : 'default');
    sound.setEnabled(launcherSettings.soundEnabled === true);
    sound.setVolume(launcherSettings.soundVolume ?? 0.55);
    sound.setPreset(launcherSettings.soundPreset || "cinematic");
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-ui-mode', launcherSettings.uiMode || 'classic');
    if (launcherSettings.modernPerformanceMode) {
      document.documentElement.setAttribute('data-performance', 'fps');
    } else {
      document.documentElement.removeAttribute('data-performance');
    }
    document.documentElement.style.setProperty('--ui-scale', String((launcherSettings.uiScale || 100) / 100));
    const customTheme = launcherSettings.customTheme;
    if (theme === 'custom' && customTheme) {
      document.documentElement.style.setProperty('--bg-color', customTheme.bg || '#101418');
      document.documentElement.style.setProperty('--text-color', customTheme.text || '#f8fafc');
      document.documentElement.style.setProperty('--text-muted', customTheme.muted || '#94a3b8');
      document.documentElement.style.setProperty('--panel-bg', customTheme.panel || '#17202a');
      document.documentElement.style.setProperty('--panel-hover', customTheme.hover || '#22303d');
      document.documentElement.style.setProperty('--border-color', customTheme.border || '#314154');
      document.documentElement.style.setProperty('--primary-color', customTheme.primary || '#38bdf8');
      document.documentElement.style.setProperty('--primary-hover', customTheme.primaryHover || customTheme.primary || '#0ea5e9');
      document.documentElement.style.setProperty('--input-bg', customTheme.panel || '#17202a');
      document.documentElement.style.setProperty('--input-text', customTheme.text || '#f8fafc');
      document.documentElement.style.setProperty('--sidebar-bg', customTheme.panel || '#17202a');
      document.documentElement.style.setProperty('--sidebar-active-bg', customTheme.primary || '#38bdf8');
      document.documentElement.style.setProperty('--glow-color', customTheme.primary || '#38bdf8');
    } else {
      ['--bg-color', '--text-color', '--text-muted', '--panel-bg', '--panel-hover', '--border-color', '--primary-color', '--primary-hover', '--input-bg', '--input-text', '--sidebar-bg', '--sidebar-active-bg', '--glow-color'].forEach(name => {
        document.documentElement.style.removeProperty(name);
      });
    }
  }, [theme, launcherSettings.uiMode, launcherSettings.modernPerformanceMode, launcherSettings.uiScale, launcherSettings.customTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-wireframe', launcherSettings.wireframe ? 'true' : 'false');
  }, [launcherSettings.wireframe]);

  useEffect(() => {
    document.documentElement.setAttribute('data-view-mode', launcherSettings.viewMode || 'cards');
    document.documentElement.setAttribute('data-terminal', launcherSettings.terminalMode ? 'true' : 'false');
  }, [launcherSettings.viewMode, launcherSettings.terminalMode]);



  useEffect(() => {
    if (!launcherSettings.wireframe) return;
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const label = target?.closest('button, .instance-card, .home-card, .modal-content, .settings-content, .select-item') as HTMLElement | null;
      const text = (label?.innerText || target?.tagName || 'unknown').replace(/\s+/g, ' ').slice(0, 90);
      invoke("log_launcher", { message: `[WIREFRAME-CLICK] ${text}` }).catch(() => {});
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [launcherSettings.wireframe]);

  useEffect(() => {
    if (windowType) return;
    const loaderForMem = selectedVersion.includes("-forge") ? "forge"
        : selectedVersion.includes("-neoforge") ? "neoforge"
            : selectedVersion.includes("-fabric") ? "fabric" : "vanilla";
    const mcVer = selectedVersion.replace(/-(forge|neoforge|fabric)$/, "");
    invoke<MemoryInfo>("get_recommended_memory", { loader: loaderForMem, mcVersion: mcVer })
        .then(setMemoryInfo).catch(console.error);
  }, [selectedVersion, windowType]);

  useEffect(() => {
    if (windowType) return;
    invoke<string[]>("get_installed_versions").then(setInstalledVersions);
    invoke<Instance[]>("get_instances").then(setInstances);
    const slimVersions = (list: any[]): any[] =>
      (Array.isArray(list) ? list : []).map(v => ({ id: v.id, type: v.type, releaseTime: v.releaseTime }));

    const cachedManifest = localStorage.getItem("mc_version_manifest");
    const cachedAt = Number(localStorage.getItem("mc_version_manifest_time") || 0);
    if (cachedManifest) {
      try { setAllVersions(slimVersions(JSON.parse(cachedManifest))); } catch {}
    }
    if (!cachedManifest || Date.now() - cachedAt > 6 * 60 * 60 * 1000) {
      setTimeout(() => fetch("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
          .then(r => r.json())
          .then((data) => {
            const slim = slimVersions(data.versions);
            setAllVersions(slim);
            localStorage.setItem("mc_version_manifest", JSON.stringify(slim));
            localStorage.setItem("mc_version_manifest_time", String(Date.now()));
          })
          .catch(() => {}), 1500);
    }

    const unlistenLog = listen<string>("backend-log", (event) => {
      try {
        const data = JSON.parse(event.payload);
        const key = data.launchId;
        if (!key) return;
        const patch: Partial<LaunchSessionState> = {};
        if (data.progress !== undefined) patch.progress = data.progress;
        if (data.pid) {
          patch.progress = 100;
          patch.message = "Игра запущена.";
          patch.showProgress = false;
        }
        if (data.message) {
          patch.message = data.message;
          const mergedLog = (launchSessionsRef.current[key]?.log || "") + data.message + "\n";
          patch.log = mergedLog.length > 6000 ? mergedLog.slice(-6000) : mergedLog;
        }
        if (data.status === "error") {
          removeLaunchSession(key);
          showAlert(data.message, 'error');
          return;
        }
        updateLaunchSession(key, patch);
      } catch {}
    });
    return () => { unlistenLog.then(f => f()); };
  }, [windowType]);

  useEffect(() => {
    const unlisten = listen<{ launchId?: string; code: number | null; message: string }>("launch-error", (event) => {
      if (event.payload.launchId) removeLaunchSession(event.payload.launchId);
      showAlert(event.payload.message, 'error');
      if (isTestVariant) {
        sound.error();
      }
    });
    return () => { unlisten.then(fn => fn()); };
  }, []);

  useEffect(() => {
    launchSessionsRef.current = launchSessions;
  }, [launchSessions]);

  useEffect(() => {
    instancesRef.current = instances;
  }, [instances]);

  useEffect(() => {
    if (windowType || launcherSettings.easterEggs === false || seasonalAppliedRef.current) return;
    seasonalAppliedRef.current = true;
    const season = getSeason();
    const banner = getSeasonalBanner(season);
    if (banner && !windowType) setSeasonalBanner(banner);
    if (isNightTime()) {
      unlockSecret("secret-night", "Полуночник", "Вы запустили лаунчер глубокой ночью.", "");
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (launcherSettings.easterEggs === false) return;
      konamiRef.current = [...konamiRef.current.slice(-15), event.key];
      if (isKonami(konamiRef.current)) {
        konamiRef.current = [];
        setLauncherSettings((prev: any) => ({ ...prev, terminalMode: !prev.terminalMode }));
        unlockSecret("secret-konami", "↑↑↓↓←→←→BA", "Вы нашли код Konami: лаунчер переключился в режим «Терминал».", "");
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [launcherSettings.easterEggs]);

  useEffect(() => {
    const launches = Object.values(instanceStats).reduce((sum, item) => sum + (item.launches || 0), 0);
    const hours = Object.values(instanceStats).reduce((sum, item) => sum + (item.playtimeSeconds || 0), 0) / 3600;
    const result = evaluateAchievements(achievementState, { launches, hours, instances: instances.length });
    if (result.unlocked.length > 0) {
      setAchievementState(result.state);
      saveAchievementState(result.state);
      result.unlocked.forEach(item => {
        pushNotification("Достижение получено", `${item.title} — ${item.description}`, "success");
        setAchievementToasts(prev => prev.some(toast => toast.id === item.id) ? prev : [...prev, { id: item.id, title: item.title, description: item.description, art: item.art }]);
        if (isTestVariant) {
          confettiBurst(window.innerWidth / 2, window.innerHeight * 0.35, 130);
          sound.unlock();
        }
      });
    }
  }, [instanceStats, instances.length, achievementState]);

  useEffect(() => {
    selectedVersionRef.current = selectedVersion;
  }, [selectedVersion]);

  useEffect(() => {
    if (windowType) return;
    let stopped = false;
    const finishLaunch = async (key: string) => {
      const session = launchSessionsRef.current[key];
      if (!session || finishingLaunchesRef.current.has(key)) return;
      finishingLaunchesRef.current.add(key);
      const runtime = Math.max(0, (Date.now() - session.startedAt) / 1000);
      if (session.instanceId) {
        setInstanceStats(prev => {
          const current = prev[session.instanceId!] || { launches: 0, playtimeSeconds: 0 };
          return {
            ...prev,
            [session.instanceId!]: {
              ...current,
              playtimeSeconds: current.playtimeSeconds + runtime,
              lastPlayed: Date.now(),
            },
          };
        });
      }
      const safeInstance = safeModeLaunchesRef.current[key];
      if (safeInstance) {
        invoke("set_instance_safe_mode", { id: safeInstance, enabled: false }).catch(() => {});
        delete safeModeLaunchesRef.current[key];
      }
      const exitCode = await invoke<number | null>("get_last_exit_code", { launchId: key }).catch(() => null);
      invoke("cleanup_launch_session", { launchId: key }).catch(() => {});
      removeLaunchSession(key);
      finishingLaunchesRef.current.delete(key);
      if (exitCode === 0 || runtime > 300) {
        pushNotification("Игра закрыта", `«${session.name}» завершена.`, "info");
        return;
      }
      if (exitCode === 3) {
        showAlert("Не удалось скачать или установить версию. Проверьте интернет и попробуйте снова.", "error");
        return;
      }
      try {
        const logs = await invoke<string>("read_logs", { id: session.instanceId || "" }).catch(() => "");
        let currentLoader = "vanilla";
        if (session.instanceId) {
          const inst = instancesRef.current.find(i => i.id === session.instanceId);
          if (inst) currentLoader = inst.loader.toLowerCase();
        } else {
          const selected = selectedVersionRef.current;
          if (selected.includes("-forge")) currentLoader = "forge";
          else if (selected.includes("-fabric")) currentLoader = "fabric";
          else if (selected.includes("-neoforge")) currentLoader = "neoforge";
        }
        const matches = await invoke<CrashMatch[]>("match_crash", {
          logs,
          exitCode,
          loader: currentLoader,
          javaVersion: null
        }).catch(() => []);
        setCrashMatches(matches);
        const bundle = await invoke<string>("save_crash_bundle", { instanceId: session.instanceId }).catch(() => null);
        if (bundle && await invoke<boolean>("file_exists", { path: bundle })) {
          setCrashBundlePath(bundle);
        }
        setCrashInstanceId(session.instanceId);
        setShowCrashPopup(true);
      } catch {
        setCrashInstanceId(session.instanceId);
        setShowCrashPopup(true);
      }
    };
    const interval = setInterval(async () => {
      if (stopped) return;
      const sessions = Object.entries(launchSessionsRef.current);
      for (const [key, session] of sessions) {
        if (Date.now() - session.startedAt < 15000) continue;
        if (finishingLaunchesRef.current.has(key)) continue;
        let running = false;
        try { running = await invoke<boolean>("is_game_running", { launchId: key }); } catch {}
        if (running) {
          if (session.missingChecks > 0) updateLaunchSession(key, { missingChecks: 0 });
          continue;
        }
        const misses = (launchSessionsRef.current[key]?.missingChecks || 0) + 1;
        if (misses < 2) {
          updateLaunchSession(key, { missingChecks: misses });
          continue;
        }
        await finishLaunch(key);
      }
    }, 3000);
    return () => { stopped = true; clearInterval(interval); };
  }, [windowType]);

  useEffect(() => {
    let filtered = allVersions;
    if (!filters.snapshots) filtered = filtered.filter(v => v.type !== "snapshot");
    if (!filters.alphas) filtered = filtered.filter(v => v.type !== "old_alpha");
    if (!filters.betas) filtered = filtered.filter(v => v.type !== "old_beta");
    filtered = filtered.filter(v => !isAprilFoolsVersion(v.id, v.releaseTime));
    if (!filters.oldReleases) {
      const cutoffDate = new Date("2014-06-26").getTime();
      filtered = filtered.filter(v => v.type !== "release" || new Date(v.releaseTime).getTime() >= cutoffDate);
    }
    const options: { value: string, label: string, installed: boolean }[] = [];
    filtered.forEach(v => {
      if (filters.server) options.push({ value: v.id, label: v.id, installed: installedVersions.includes(v.id) });
      if (filters.mods) {
        if (supportedVersions.fabric.includes(v.id)) options.push({ value: `${v.id}-fabric`, label: `${v.id} (Fabric)`, installed: installedVersions.some(iv => iv.startsWith(`${v.id}-fabric`) || iv === `${v.id}-fabric`) });
        if (supportedVersions.forge.includes(v.id)) options.push({ value: `${v.id}-forge`, label: `${v.id} (Forge)`, installed: installedVersions.some(iv => iv.startsWith(`${v.id}-forge`) && !iv.includes("neoforge")) });
        if (supportedVersions.neoforge.includes(v.id)) options.push({ value: `${v.id}-neoforge`, label: `${v.id} (NeoForge)`, installed: installedVersions.some(iv => iv.startsWith(`${v.id}-neoforge`)) });
      }
    });
    if (filters.aprilFools) {
      for (const v of allVersions) {
        if (!isAprilFoolsVersion(v.id, v.releaseTime)) continue;
        if (options.some(o => o.value === v.id)) continue;
        options.push({ value: v.id, label: `🤣 ${v.id}`, installed: installedVersions.includes(v.id) });
      }
    }
    if (filters.installed) {
      const installedOptions = options.filter(o => o.installed);
      setDisplayOptions(installedOptions);
      if (installedOptions.length > 0 && !installedOptions.find(o => o.value === selectedVersion)) setSelectedVersion(installedOptions[0].value);
    } else {
      setDisplayOptions(options);
      if (options.length > 0 && !options.find(o => o.value === selectedVersion)) setSelectedVersion(options[0].value);
    }
  }, [allVersions, installedVersions, filters, supportedVersions]);

  const handleCreateOffline = async () => {
    const name = prompt("Введите ник:");
    if (!name) return;
    try {
      await invoke("save_offline_account", { id: null, name });
      invoke<Account[]>("get_accounts").then(setAccounts);
      logUser(`create offline account: ${name}`);
    } catch (e) { showAlert(String(e), 'error'); }
  };

  const handleEditOffline = async (acc: Account) => {
    const newName = prompt("Новый ник:", acc.name);
    if (newName && newName !== acc.name) {
      await invoke("save_offline_account", { id: acc.id, name: newName });
      invoke<Account[]>("get_accounts").then(setAccounts);
    }
  };

  const handleDeleteAccount = async (acc: Account) => {
    await invoke("delete_account", { uuid: acc.id });
    invoke<Account[]>("get_accounts").then(setAccounts);
  };

  const handleSetActiveAccount = async (uuid: string) => {
    await invoke("set_active_account", { uuid });
    setActiveAccountId(uuid);
  };


  const ensureGameAssets = async (version: string, instanceId: string | null, launchKey: string) => {
    if (launcherSettingsRef.current.autoRepairAssets === false) return;
    try {
      const status = await invoke<any>("verify_minecraft_assets", { version, instanceId });
      if (status.expected > 0 && status.missing === 0) return;
      updateLaunchSession(launchKey, { message: "Проверяю звуки Minecraft..." });
      const report = await invoke<any>("repair_minecraft_assets", { version, instanceId });
      if (report.downloaded > 0) {
        pushNotification("Звуки Minecraft", `Докачано ${report.downloaded} файлов ассетов.`, "success");
      }
    } catch (e) {
      invoke("log_launcher", { message: `[ASSETS] check failed: ${e}` }).catch(() => {});
      try {
        const fallback = await invoke<any>("repair_all_asset_indexes");
        if ((fallback.downloaded || []).length > 0) {
          pushNotification("Звуки Minecraft", `Скачаны индексы ассетов: ${fallback.downloaded.join(", ")}`, "success");
        }
      } catch {}
    }
  };

  const handleLaunch = async () => {
    if (!selectedVersion) return;
    playSound('success', launcherSettings);
    if (isTestVariant) {
      sound.launch();
    }
    const launchKey = `launch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    addLaunchSession({
      key: launchKey,
      instanceId: null,
      name: selectedVersion,
      progress: 0,
      message: "Подготовка...",
      log: "",
      startedAt: Date.now(),
      showProgress: true,
      missingChecks: 0,
    });
    logUser(`launch vanilla: ${selectedVersion}`);

    let mcVersion = selectedVersion;
    let modLoader = "vanilla";
    if (selectedVersion.includes("-fabric")) { mcVersion = selectedVersion.replace("-fabric", ""); modLoader = "fabric"; }
    else if (selectedVersion.includes("-forge")) { mcVersion = selectedVersion.replace("-forge", ""); modLoader = "forge"; }
    else if (selectedVersion.includes("-neoforge")) { mcVersion = selectedVersion.replace("-neoforge", ""); modLoader = "neoforge"; }

    const activeAcc = accounts.find(a => a.id === activeAccountId);
    const finalUsername = activeAcc ? activeAcc.name : "Player";
    let finalJvmArgs = "";

    try {
      const injectorPath = await invoke<string>("ensure_authlib_injector");
      finalJvmArgs = `-javaagent:"${injectorPath}"=https://authserver.ely.by/api/authlib-injector`;
    } catch (e) {
      console.error("Failed to load authlib-injector", e);
    }

    await ensureGameAssets(mcVersion, null, launchKey);

    try {
      await invoke<string>("start_game", {
        version: mcVersion,
        loader: modLoader,
        loaderVersion: "",
        username: finalUsername,
        ram,
        instanceId: null,
        gc: "",
        jvmArgs: finalJvmArgs,
        javaPath: null,
        launchId: launchKey,
      });
      if (launcherSettings.closeOnLaunch) await getCurrentWindow().close();
    } catch (e) {
      removeLaunchSession(launchKey);
      const errMsg = String(e);
      if (errMsg.includes("GAME_ALREADY_RUNNING")) {
        pushNotification("Игра уже запущена", "Второй процесс не будет запущен. Сначала закройте текущую игру.", "info");
        showAlert("Игра уже запущена. Второй процесс не запускаю.", "info");
        return;
      }
      if (errMsg.includes("NETWORK_ERROR") || errMsg.includes("timeout") || errMsg.includes("dns")) {
        setShowNetworkError(true);
        return;
      }
      showAlert(`Не удалось запустить игру: ${e}`, 'error');
    }
  };

  const handleLaunchInstance = async (inst: Instance, safeMode = false) => {
    playSound('success', launcherSettings);
    try {
      const freshList = await invoke<Instance[]>("get_instances");
      const freshInst = freshList.find(i => i.id === inst.id);
      if (freshInst) { inst = freshInst; setInstances(freshList); }
    } catch {}

    const launchKey = `launch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (safeMode) safeModeLaunchesRef.current[launchKey] = inst.id;
    addLaunchSession({
      key: launchKey,
      instanceId: inst.id,
      name: inst.name,
      progress: 0,
      message: safeMode ? "Безопасный запуск..." : `Запуск ${inst.name}...`,
      log: "",
      startedAt: Date.now(),
      showProgress: true,
      missingChecks: 0,
    });
    logUser(`launch instance: ${inst.name}`);

    const activeAcc = accounts.find(a => a.id === activeAccountId);
    let finalUsername = "Player";
    let finalAccessToken = "";
    let finalUuid = "";
    let finalJvmArgs = "";

    if (activeAcc) {
      finalUsername = activeAcc.name;
      finalUuid = activeAcc.id;
      finalAccessToken = activeAcc.access_token || "";
    }

    try {
      const injectorPath = await invoke<string>("ensure_authlib_injector");
      finalJvmArgs = `-javaagent:"${injectorPath}"=https://authserver.ely.by/api/authlib-injector`;
    } catch (e) {
      console.error("Failed to load authlib-injector", e);
    }

    if (inst.jvm_args) {
      finalJvmArgs = finalJvmArgs ? `${finalJvmArgs} ${inst.jvm_args}` : inst.jvm_args;
    }

    await ensureGameAssets(inst.version, inst.id, launchKey);

    try {
      if (safeMode) await invoke("set_instance_safe_mode", { id: inst.id, enabled: true });
      await invoke<string>("start_game", {
        version: inst.version,
        loader: inst.loader.toLowerCase(),
        loaderVersion: inst.loader_version || "",
        username: finalUsername,
        accessToken: finalAccessToken,
        uuid: finalUuid,
        ram: inst.ram,
        instanceId: inst.id,
        gc: inst.gc || "",
        jvmArgs: finalJvmArgs,
        javaPath: inst.java_path || null,
        launchId: launchKey,
      });
      setInstanceStats(prev => {
        const current = prev[inst.id] || { launches: 0, playtimeSeconds: 0 };
        return { ...prev, [inst.id]: { ...current, launches: current.launches + 1, lastPlayed: Date.now() } };
      });
      if (safeMode) pushNotification("Безопасный запуск", `Сборка «${inst.name}» запущена без модов.`, "info");
      if (launcherSettings.closeOnLaunch && !safeMode) await getCurrentWindow().close();
    } catch (e) {
      removeLaunchSession(launchKey);
      const safeId = safeModeLaunchesRef.current[launchKey];
      if (safeId) {
        await invoke("set_instance_safe_mode", { id: safeId, enabled: false }).catch(() => {});
        delete safeModeLaunchesRef.current[launchKey];
      }
      const errMsg = String(e);
      if (errMsg.includes("GAME_ALREADY_RUNNING")) {
        pushNotification("Игра уже запущена", "Второй процесс не будет запущен. Сначала закройте текущую игру.", "info");
        showAlert("Игра уже запущена. Второй процесс не запускаю.", "info");
        return;
      }
      if (errMsg.includes("NETWORK_ERROR") || errMsg.includes("timeout") || errMsg.includes("dns")) {
        setShowNetworkError(true);
        return;
      }

      let userMsg = `Ошибка: ${e}`;
      if (errMsg.includes("Не удалось найти версию Forge")) userMsg = `Forge не выпускался для ${inst.version}. Для 1.14 используйте 1.14.4.`;
      else if (errMsg.includes("Не удалось найти версию Fabric")) userMsg = `Fabric не поддерживает Minecraft ${inst.version}.`;
      else if (errMsg.includes("Не удалось найти версию NeoForge")) userMsg = `NeoForge не поддерживает Minecraft ${inst.version}. Попробуйте 1.20.2+ или 1.21+.`;
      showAlert(userMsg, 'error');
    }
  };

  const handleCancelLaunch = async (launchId: string) => {
    try { await invoke("kill_game", { launchId }); } catch {}
    const safeId = safeModeLaunchesRef.current[launchId];
    if (safeId) {
      await invoke("set_instance_safe_mode", { id: safeId, enabled: false }).catch(() => {});
      delete safeModeLaunchesRef.current[launchId];
    }
    removeLaunchSession(launchId);
    logUser("cancel launch");
  };

  const handleCancelActiveLaunch = async () => {
    const sessions = Object.values(launchSessionsRef.current);
    const target = sessions.find(s => s.showProgress) || sessions[0];
    if (target) await handleCancelLaunch(target.key);
  };

  const handleCreateInstance = async (params: { name: string; version: string; loader: string; loaderVersion: string; group: string | null }) => {
    try {
      const newInst = await invoke<Instance>("create_instance", { name: params.name, version: params.version, loader: params.loader });
      if (params.loaderVersion || params.group) {
        await invoke("update_instance_config", {
          id: newInst.id, newName: newInst.name, ram: newInst.ram, javaPath: newInst.java_path,
          group: params.group || newInst.group, version: newInst.version, loader: newInst.loader,
          loaderVersion: params.loaderVersion, gc: newInst.gc || "", jvmArgs: newInst.jvm_args || "",
          notes: newInst.notes || ""
        });
        newInst.group = params.group || newInst.group;
        newInst.loader_version = params.loaderVersion;
      }
      setInstances(prev => [...prev, newInst]);
      logUser(`create instance: ${newInst.name}`);
    } catch (e) { showAlert(String(e), 'error'); }
  };

  const handleCopyInstance = async (id: string) => {
    try {
      const newInst = await invoke<Instance>("copy_instance", { id });
      setInstances(prev => [...prev, newInst]);
      logUser(`copy instance: ${newInst.name}`);
    } catch (e) { showAlert(String(e), 'error'); }
  };

  const handleExportInstance = async (id: string, name: string) => {
    try {
      const path = await save({ defaultPath: `${name}.zip`, filters: [{ name: 'ZIP Archive', extensions: ['zip'] }] });
      if (path) {
        await invoke("export_instance", { id, destPath: path });
        showAlert("Экспорт завершен!", 'success');
        logUser(`export instance: ${name}`);
      }
    } catch (e) { showAlert(`Ошибка экспорта: ${e}`, 'error'); }
  };

  const handleDeleteInstance = async (id: string) => {
    try { await invoke("delete_instance", { id }); setInstances(prev => prev.filter(i => i.id !== id)); }
    catch (e) { showAlert(String(e), 'error'); }
  };

  const handleCreateShortcut = async (id: string) => {
    try { await invoke("create_shortcut", { id }); showAlert("Ярлык создан на рабочем столе", 'success'); }
    catch (e) { showAlert(String(e), 'error'); }
  };

  const handleSetGroupIcon = async (groupName: string) => {
    try {
      const selected = await open({ multiple: false, filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] });
      if (!selected) return;
      const archivedPath = await invoke<string>("archive_background", { sourcePath: selected });
      if (!archivedPath) { showAlert("Не удалось сохранить иконку", 'error'); return; }
      setGroupIcons({ ...groupIcons, [groupName]: archivedPath });
    } catch (e) { showAlert(`Ошибка: ${e}`, 'error'); }
  };

  const handleSetGroupColor = (groupName: string, color: string) => {
    setGroupColors({ ...groupColors, [groupName]: color });
  };

  const handleCreateGroup = (name: string) => {
    if (!name || customGroups.includes(name)) return;
    setCustomGroups(prev => [...prev, name]);
    setGroupOrder(prev => [...prev, name]);
    logUser(`create group: ${name}`);
  };

  const handleRenameGroup = async (oldName: string, newName: string) => {
    const affected = instances.filter(i => i.group === oldName);
    for (const inst of affected) {
      try {
        await invoke("update_instance_config", {
          id: inst.id, newName: inst.name, ram: inst.ram, javaPath: inst.java_path,
          group: newName, version: inst.version, loader: inst.loader, loaderVersion: inst.loader_version || "",
          gc: inst.gc || "", jvmArgs: inst.jvm_args || "", notes: inst.notes || ""
        });
      } catch {}
    }
    setInstances(instances.map(i => i.group === oldName ? { ...i, group: newName } : i));
    if (customGroups.includes(oldName)) setCustomGroups(customGroups.map(g => g === oldName ? newName : g));
    setGroupOrder(groupOrder.map(g => g === oldName ? newName : g));
    if (groupIcons[oldName]) {
      const newIcons = { ...groupIcons };
      newIcons[newName] = newIcons[oldName];
      delete newIcons[oldName];
      setGroupIcons(newIcons);
    }
    if (groupColors[oldName]) {
      const newColors = { ...groupColors };
      newColors[newName] = newColors[oldName];
      delete newColors[oldName];
      setGroupColors(newColors);
    }
    logUser(`rename group: ${oldName} -> ${newName}`);
  };

  const handleDeleteGroup = async (groupName: string) => {
    const affected = instances.filter(i => i.group === groupName);
    for (const inst of affected) {
      try {
        await invoke("update_instance_config", {
          id: inst.id, newName: inst.name, ram: inst.ram, javaPath: inst.java_path,
          group: "Без группы", version: inst.version, loader: inst.loader, loaderVersion: inst.loader_version || "",
          gc: inst.gc || "", jvmArgs: inst.jvm_args || "", notes: inst.notes || ""
        });
      } catch {}
    }
    setInstances(instances.map(i => i.group === groupName ? { ...i, group: "Без группы" } : i));
    setCustomGroups(customGroups.filter(g => g !== groupName));
    setGroupOrder(groupOrder.filter(g => g !== groupName));
    const newIcons = { ...groupIcons };
    delete newIcons[groupName];
    setGroupIcons(newIcons);
    const newColors = { ...groupColors };
    delete newColors[groupName];
    setGroupColors(newColors);
  };

  const handleSetInstanceFavorite = async (id: string, favorite: boolean) => {
    setInstances(prev => prev.map(item => item.id === id ? { ...item, favorite } : item));
    try { await invoke("set_instance_favorite", { id, favorite }); } catch (e) { showAlert(String(e), 'error'); }
  };

  const handleSetInstanceTags = async (id: string, tags: string[]) => {
    setInstances(prev => prev.map(item => item.id === id ? { ...item, tags } : item));
    try { await invoke("set_instance_tags", { id, tags }); } catch (e) { showAlert(String(e), 'error'); }
  };

  const handleMoveGroup = (from: string, to: string) => {
    if (from === to) return;
    setGroupOrder(prev => {
      const list = prev.length ? [...prev] : [...allGroupNames];
      const fromIndex = list.indexOf(from);
      const toIndex = list.indexOf(to);
      if (fromIndex === -1 || toIndex === -1) return prev;
      list.splice(fromIndex, 1);
      list.splice(toIndex, 0, from);
      return list;
    });
    logUser(`move group: ${from} -> ${to}`);
  };

  const handleMoveInstance = async (id: string, targetId: string) => {
    if (id === targetId) return;
    const from = instances.find(item => item.id === id);
    const target = instances.find(item => item.id === targetId);
    if (!from || !target) return;
    const group = target.group;
    await handleAddToGroup(id, group);
    const ordered = instances.filter(item => item.id !== id);
    const targetIndex = ordered.findIndex(item => item.id === targetId);
    ordered.splice(Math.max(0, targetIndex), 0, { ...from, group });
    const normalized = ordered.map((item, index) => ({ ...item, sort_order: index }));
    setInstances(normalized);
    try { await invoke("set_instances_order", { ids: normalized.map(item => item.id) }); } catch {}
  };

  const handleAddToGroup = async (instanceId: string, groupName: string) => {
    const inst = instances.find(i => i.id === instanceId);
    if (!inst) return;
    try {
      await invoke("update_instance_config", {
        id: inst.id, newName: inst.name, ram: inst.ram, javaPath: inst.java_path,
        group: groupName, version: inst.version, loader: inst.loader, loaderVersion: inst.loader_version || "",
        gc: inst.gc || "", jvmArgs: inst.jvm_args || "", notes: inst.notes || ""
      });
      setInstances(instances.map(i => i.id === inst.id ? { ...i, group: groupName } : i));
    } catch (e) { showAlert(`Ошибка: ${e}`, 'error'); }
  };

  const handleBrowseBackground = async () => {
    try {
      const selected = await open({ multiple: true, filters: [{ name: 'Media', extensions: ['png', 'jpg', 'jpeg', 'gif', 'mp4', 'webm'] }] });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      const added: BgAsset[] = [];
      const seen = new Set<string>();
      let failed = 0;
      let duplicates = 0;
      for (const sourcePath of paths) {
        try {
          const archivedPath = await invoke<string>("archive_background", { sourcePath });
          if (!archivedPath) {
            failed += 1;
            continue;
          }
          if (seen.has(archivedPath) || savedBackgrounds.some(item => item.path === archivedPath)) {
            duplicates += 1;
            continue;
          }
          seen.add(archivedPath);
          const fileName = archivedPath.split(/[\\/]/).pop() || "background";
          added.push({ path: archivedPath, name: fileName });
        } catch {
          failed += 1;
        }
      }
      if (duplicates > 0) {
        showAlert(`Дубликаты фонов пропущены: ${duplicates}`, 'info');
      }
      if (added.length > 0) {
        setSavedBackgrounds(prev => {
          const existing = new Set(prev.map(item => item.path));
          return [...prev, ...added.filter(item => !existing.has(item.path))];
        });
        setCustomBg(added[added.length - 1].path);
      }
      if (failed > 0) showAlert(`Не удалось добавить файлов: ${failed}`, 'error');
    } catch (e) { showAlert(`Ошибка: ${e}`, 'error'); }
  };

  const handleInstallModpack = async (projectId: string, title: string, iconUrl: string, instanceName: string) => {
    logUser(`install modpack: ${title}`);

    const webview = new WebviewWindow('modpack-progress', {
      url: '/index.html?window=modpack-progress',
      title: 'Установка модпака',
      width: 600, height: 500, resizable: false, center: true
    });
    webview.once('tauri://error', (e) => console.error(e));

    setModpackProgress({ phase: "fetch", percent: 0, category_percent: 0, current: 0, total: 0, current_file: "", speed_bps: 0, message: "Подготовка..." });
    await new Promise(r => setTimeout(r, 500));

    try {
      const newInst = await invoke<Instance>("install_modrinth_modpack", { projectId, instanceName, iconUrl });
      setInstances(prev => [...prev, newInst]);
    } catch (e) {
      if (!String(e).includes("отменена")) {
        if (String(e).includes("NETWORK_ERROR")) setShowNetworkError(true);
        else showAlert(`Ошибка установки модпака: ${e}`, 'error');
      }
      if (webview) webview.close();
    }
  };

  const handleElyBySubmit = async (email: string, password: string) => {
    try {
      await invoke("login_elyby", { email, password });
      const list = await invoke<Account[]>("get_accounts");
      setAccounts(list);
      const active = await invoke<Account | null>("get_active_account");
      if (active) setActiveAccountId(active.id);
      setShowElyByModal(false);
      showAlert("Успешный вход в Ely.by!", "success");
    } catch (e) {
      showAlert(String(e), "error");
      throw e;
    }
  };

  const importInstanceFromPath = async (sourcePath: string) => {
    try {
      const newInst = await invoke<Instance>("import_instance_zip", { sourcePath });
      setInstances(prev => [...prev, newInst]);
      logUser(`import instance: ${newInst.name}`);
      showAlert(`Сборка "${newInst.name}" успешно импортирована!`, 'success');
      pushNotification("Импорт завершён", `Сборка «${newInst.name}» добавлена.`, "success");
    } catch (e) {
      showAlert(`Ошибка импорта: ${e}`, 'error');
    }
  };

  const handleImportProfile = async (payload: string) => {
    try {
      const result = await invoke<ProfileImportResult>("import_profile", { payload });
      const fresh = await invoke<Instance[]>("get_instances");
      setInstances(fresh);
      logUser(`import profile: ${result.instance.name}`);
      pushNotification("Профиль импортирован", `Сборка «${result.instance.name}» добавлена.`, "success");
      showAlert(result.warnings.length > 0 ? result.warnings.join("\n") : `Сборка «${result.instance.name}» импортирована.`, result.warnings.length > 0 ? 'info' : 'success');
    } catch (e) {
      showAlert(`Ошибка импорта профиля: ${e}`, 'error');
      throw e;
    }
  };

  const handleImportInstance = async () => {
    try {
      const selected = await open({ multiple: false, filters: [{ name: 'Minecraft Archive', extensions: ['zip', 'mrpack'] }] });
      if (!selected) return;
      await importInstanceFromPath(String(selected));
    } catch (e) { showAlert(`Ошибка импорта: ${e}`, 'error'); }
  };

  const handleCancelModpackInstall = async () => {
    try { await invoke("cancel_modpack_install"); } catch {}
    try { await getCurrentWindow().close(); } catch {}
  };

  const handleOpenInstanceSettings = (inst: Instance) => {
    new WebviewWindow('instance_' + inst.id, {
      url: `/index.html?window=instance&id=${inst.id}`,
      title: `Настройки: ${inst.name}`,
      width: 800, height: 600, resizable: true, center: true
    });
  };

  const handleOpenSettingsWindow = async (origin?: string) => {
    const existing = await WebviewWindow.getByLabel('settings');
    if (existing) { await existing.unminimize(); await existing.setFocus(); }
    else {
      new WebviewWindow('settings', {
        url: `/index.html?window=settings${origin ? `&from=${origin}` : ''}`,
        title: 'Настройки лаунчера',
        width: 600, height: 700, resizable: true, center: true
      });
    }
  };

  const handleInstanceUpdated = (updated: Instance) => {
    setInstances(prev => prev.map(i => i.id === updated.id ? updated : i));
  };

  const handleSaveSettings = () => {
    logUser("save launcher settings");
  };

  const openAccountsWindow = () => {
    invoke<Account[]>("get_accounts").then(setAccounts);
    setShowAccounts(true);
  };

  const sharedSettingsProps = {
    theme, onThemeChange: setTheme,
    overlayOpacity, onOverlayOpacityChange: setOverlayOpacity,
    launcherSettings, onLauncherSettingsChange: setLauncherSettings,
    effects, onEffectsChange: setEffects,
    savedBackgrounds, onSavedBackgroundsChange: setSavedBackgrounds,
    onBrowseBackground: handleBrowseBackground,
    customBg, onCustomBgChange: setCustomBg,
    language, onLanguageChange: setLanguage,
    filters, onFiltersChange: setFilters,
    ram, onRamChange: setRam,
    memoryInfo,
    mcVersion: selectedVersion,
    onSave: handleSaveSettings,
    logUser, showAlert,
    uiMode: launcherSettings.uiMode || 'classic',
    settingsTab: settingsTab,
    onTabChange: setSettingsTab,
    fromOrigin: fromParam
  };

  if (windowType === 'settings') {
    return <SettingsWindow renderBackground={renderBackground} {...sharedSettingsProps} />;
  }

  if (windowType === 'instance') {
    if (!editingInstance) return <div className="container">Загрузка...</div>;
    return (
        <InstanceWindow
            instance={editingInstance}
            instanceAbsPath={instanceAbsPath}
            instanceLogs={instanceLogs}
            installedFiles={installedFiles}
            screenshots={screenshots}
            memoryInfo={memoryInfo}
            allVersions={allVersions}
            supportedVersions={supportedVersions}
            availableLoaderVersions={availableLoaderVersions}
            renderBackground={renderBackground}
            fetchLogs={fetchLogs}
            fetchScreenshots={fetchScreenshots}
            loadFiles={loadFiles}
            showAlert={showAlert}
            logUser={logUser}
            onInstanceUpdated={handleInstanceUpdated}
            stats={instanceStats[editingInstance.id]}
            onLaunchSafe={(inst) => handleLaunchInstance(inst, true)}
            uiMode={launcherSettings.uiMode || 'classic'}
            versionFilters={{
                snapshots: !!filters.snapshots,
                betas: !!filters.betas,
                alphas: !!filters.alphas,
                oldReleases: !!filters.oldReleases,
                aprilFools: !!filters.aprilFools,
            }}
            onVersionFiltersChange={(next: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean }) => setFilters((prev: any) => ({ ...prev, ...next }))}
        />
    );
  }

  if (windowType === 'modpack-progress') {
    return (
        <ModpackProgressWindow
            progress={modpackProgress}
            progressStyle={launcherSettings.progressStyle || "ascii"}
            showSpeed={launcherSettings.showSpeed || false}
            onCancel={handleCancelModpackInstall}
            renderBackground={renderBackground}
        />
    );
  }

  if (isLoading) {
    const finishSplash = () => {
      sessionStorage.setItem("overlook_initialized", "true");
      setIsLoading(false);
      setView("home");
    };
    if (isTestVariant) return <EyeSplash onFinish={finishSplash} />;
    return <SplashScreen onFinish={finishSplash} />;
  }

  let screen: React.ReactNode;

  if (view === "home") {
    screen = (
        <HomeScreen
            effects={effects}
            onOpenVanilla={() => { setView("vanilla"); logUser("open vanilla view"); }}
            onOpenInstances={() => { setView("instances"); logUser("open instances view"); }}
            onOpenSettings={() => handleOpenSettingsWindow('home')}
            onOpenCrashMenu={() => setShowHelp(true)}
            onOpenAdmin={() => setShowAdminPanel(true)}
            onOpenTools={() => setShowToolsPanel(true)}
            onOpenAchievements={() => setShowAchievements(true)}
            renderBackground={renderBackground}
            uiMode={launcherSettings.uiMode || 'classic'}
            tiltEnabled={launcherSettings.modernTiltCards}
            springEnabled={launcherSettings.modernHoverSpring}
        />
    );
  } else if (view === "instances") {
    screen = (
        <InstancesScreen
            effects={effects}
            overlayOpacity={overlayOpacity}
            launcherSettings={launcherSettings}
            instances={instances}
            groupedInstances={groupedInstances}
            orderedGroupNames={orderedGroupNames}
            allGroupNames={allGroupNames}
            collapsedGroups={collapsedGroups}
            groupIcons={groupIcons}
            groupColors={groupColors}
            groupViewMode={groupViewMode}
            launchingInstanceId={launchingInstanceId}
            accounts={accounts}
            activeAccountId={activeAccountId}
            allVersions={allVersions}
            supportedVersions={supportedVersions}
            renderBackground={renderBackground}
            logUser={logUser}
            showAlert={showAlert}
            onOpenHome={() => setView("home")}
            onOpenHelp={() => setShowHelp(true)}
            onOpenCrashMenu={() => setShowCrashMenu(true)}
            onOpenInstanceSettings={handleOpenInstanceSettings}
            onOpenSettingsWindow={() => handleOpenSettingsWindow('instances')}
            onLaunchInstance={handleLaunchInstance}
            onCancelLaunch={handleCancelActiveLaunch}
            onCreateInstance={handleCreateInstance}
            onInstallModpack={handleInstallModpack}
            onImportInstance={handleImportInstance}
            onOpenImportWizard={() => setShowImportWizard(true)}
            onImportInstancePath={importInstanceFromPath}
            onImportProfile={handleImportProfile}
            onCopyInstance={handleCopyInstance}
            onExportInstance={handleExportInstance}
            onDeleteInstance={handleDeleteInstance}
            onCreateShortcut={handleCreateShortcut}
            onSetGroupIcon={handleSetGroupIcon}
            onSetGroupColor={handleSetGroupColor}
            onRenameGroup={handleRenameGroup}
            onDeleteGroup={handleDeleteGroup}
            onAddToGroup={handleAddToGroup}
            onSetInstanceFavorite={handleSetInstanceFavorite}
            onSetInstanceTags={handleSetInstanceTags}
            onMoveGroup={handleMoveGroup}
            onMoveInstance={handleMoveInstance}
            onCreateGroup={handleCreateGroup}
            onSetActiveAccount={handleSetActiveAccount}
            onOpenAccountsWindow={openAccountsWindow}
            onCreateOffline={handleCreateOffline}
            onCreateOverlook={async () => {}}
            onEditOffline={handleEditOffline}
            onDeleteAccount={handleDeleteAccount}
            onGroupViewModeChange={setGroupViewMode}
            onCollapsedGroupsChange={setCollapsedGroups}
            instanceStats={instanceStats}
            onLaunchInstanceSafe={(inst) => handleLaunchInstance(inst, true)}
            uiMode={launcherSettings.uiMode || 'classic'}
            versionFilters={{
                snapshots: !!filters.snapshots,
                betas: !!filters.betas,
                alphas: !!filters.alphas,
                oldReleases: !!filters.oldReleases,
                aprilFools: !!filters.aprilFools,
            }}
            onVersionFiltersChange={(next: { snapshots: boolean; betas: boolean; alphas: boolean; oldReleases: boolean; aprilFools: boolean }) => setFilters((prev: any) => ({ ...prev, ...next }))}
        />
    );
  } else {
    screen = (
        <LaunchScreen
            effects={effects}
            overlayOpacity={overlayOpacity}
            launcherSettings={launcherSettings}
            accounts={accounts}
            activeAccountId={activeAccountId}
            displayOptions={displayOptions}
            selectedVersion={selectedVersion}
            isLaunching={isLaunching}
            progress={progress}
            message={message}
            backendLog={backendLog}
            settingsTab={settingsTab}
            onSettingsTabChange={setSettingsTab}
            theme={theme}
            onThemeChange={setTheme}
            overlayOpacityValue={overlayOpacity}
            onOverlayOpacityChange={setOverlayOpacity}
            launcherSettingsValue={launcherSettings}
            onLauncherSettingsChange={setLauncherSettings}
            effectsValue={effects}
            onEffectsChange={setEffects}
            savedBackgrounds={savedBackgrounds}
            onSavedBackgroundsChange={setSavedBackgrounds}
            onBrowseBackground={handleBrowseBackground}
            customBg={customBg}
            onCustomBgChange={setCustomBg}
            language={language}
            onLanguageChange={setLanguage}
            filters={filters}
            onFiltersChange={setFilters}
            ram={ram}
            onRamChange={setRam}
            memoryInfo={memoryInfo}
            renderBackground={renderBackground}
            onOpenHome={() => setView("home")}
            onOpenAccountsWindow={openAccountsWindow}
            onOpenCrashMenu={() => setShowCrashMenu(true)}
            onSetActiveAccount={handleSetActiveAccount}
            onSelectedVersionChange={setSelectedVersion}
            onLaunch={handleLaunch}
            onCancelLaunch={handleCancelActiveLaunch}
            onCreateOffline={handleCreateOffline}
            onCreateOverlook={async () => {}}
            onEditOffline={handleEditOffline}
            onDeleteAccount={handleDeleteAccount}
            onSaveSettings={handleSaveSettings}
            logUser={logUser}
            showAlert={showAlert}
            uiMode={launcherSettings.uiMode || 'classic'}
        />
    );
  }

  return (
      <>
        {launcherSettings.uiMode === 'modern' && launcherSettings.modernSnow && !launcherSettings.modernPerformanceMode && (
            <Snow
                snowdrifts={launcherSettings.modernSnowdrifts || false}
                snowdriftsStatic={launcherSettings.modernSnowdriftsStatic || false}
                speed={launcherSettings.modernSnowdriftSpeed ?? 100}
            />
        )}
        {launcherSettings.uiMode === 'modern' && launcherSettings.modernCursorGlow && !launcherSettings.modernPerformanceMode && (
            <CursorGlow enabled={true} />
        )}
        {theme === 'ny' && <NewYearGarland />}
        {theme === 'halloween' && !launcherSettings.modernPerformanceMode && <PumpkinHail />}

        <div
            className="jelly-window"
            style={{
              width: '100vw',
              height: '100vh',
              position: 'relative',
              overflow: 'hidden',
              transform: jellyTransform || undefined,
              transition: jellyTransform ? 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' : 'none',
            }}
        >
          {screen}
        </div>

        {showLaunchProgress && (
          <LaunchProgressModal
            sessions={launchList.filter(s => s.showProgress)}
            progressStyle={launcherSettings.progressStyle || "ascii"}
            onCancel={handleCancelLaunch}
          />
        )}

        {seasonalBanner && (
            <div className="seasonal-banner">
                <span className="seasonal-banner-icon">{seasonalBanner.icon}</span>
                <div>
                    <b>{seasonalBanner.title}</b>
                    <div className="dg-hint">{seasonalBanner.text}</div>
                </div>
                <button className="seasonal-banner-close" onClick={() => setSeasonalBanner(null)}>×</button>
            </div>
        )}

        <NotificationCenter
            notifications={notifications}
            onMarkAllRead={() => setNotifications(prev => persistNotifications(prev.map(item => ({ ...item, read: true }))))}
            onClear={() => setNotifications(persistNotifications([]))}
            onRemove={(id) => setNotifications(prev => persistNotifications(prev.filter(item => item.id !== id)))}
            uiMode={launcherSettings.uiMode || 'classic'}
        />
        <Toast toast={toast} uiMode={launcherSettings.uiMode || 'classic'} onClose={dismissToast} />
        <ConfirmDialog confirmDialog={confirmDialog} onClose={() => setConfirmDialog(null)} uiMode={launcherSettings.uiMode || 'classic'} />

        <NetworkErrorModal
            open={showNetworkError}
            onClose={() => setShowNetworkError(false)}
            onOpenHelp={() => { setShowNetworkError(false); setShowHelp(true); }}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        <AccountsModal
            open={showAccounts}
            accounts={accounts}
            activeAccountId={activeAccountId}
            onSetActive={handleSetActiveAccount}
            onCreateOffline={handleCreateOffline}
            onEditOffline={handleEditOffline}
            onDelete={handleDeleteAccount}
            onOpenSkin={(acc) => setSkinAccount(acc)}
            onLoginElyBy={() => {
              setShowAccounts(false);
              setShowElyByModal(true);
            }}
            onClose={() => setShowAccounts(false)}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        <SkinModal
            open={!!skinAccount}
            account={skinAccount}
            onClose={() => setSkinAccount(null)}
            showAlert={showAlert}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        <ElyByLoginModal
            open={showElyByModal}
            onClose={() => setShowElyByModal(false)}
            onSubmit={handleElyBySubmit}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        <CrashReportModal
            open={showCrashPopup}
            bundlePath={crashBundlePath}
            matches={crashMatches}
            instanceId={crashInstanceId}
            onClose={() => { setShowCrashPopup(false); setCrashBundlePath(null); setCrashMatches([]); setCrashInstanceId(null); }}
            onActionRun={async (action) => {
              try {
                const inst = instances.find(i => i.id === crashInstanceId);
                await invoke("run_crash_action", {
                  action,
                  instanceId: crashInstanceId,
                  loader: inst ? inst.loader.toLowerCase() : null
                });
              } catch (e) {
                showAlert(String(e), 'error');
              }
            }}
            onError={(msg) => showAlert(msg, 'error')}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        <CrashMenu open={showCrashMenu} onClose={() => setShowCrashMenu(false)}
                   onBundleCreated={(p) => { setCrashBundlePath(p); showAlert(`Собрано в: ${p}`, 'success'); }}
                   onError={(msg) => showAlert(msg, 'error')} />

        <HelpModal open={showHelp} onClose={() => setShowHelp(false)} uiMode={launcherSettings.uiMode || 'classic'} />

        <ToolsPanel open={showToolsPanel} onClose={() => setShowToolsPanel(false)} showAlert={showAlert} />

        <AchievementToaster
            queue={achievementToasts}
            onDone={(id) => setAchievementToasts(prev => prev.filter(toast => toast.id !== id))}
        />

        <AchievementsPanel
            open={showAchievements}
            onClose={() => setShowAchievements(false)}
            context={{
                launches: Object.values(instanceStats).reduce((sum, item) => sum + (item.launches || 0), 0),
                hours: Object.values(instanceStats).reduce((sum, item) => sum + (item.playtimeSeconds || 0), 0) / 3600,
                instances: instances.length,
            }}
        />

        <CommandPalette
            open={showPalette}
            instances={instances}
            onClose={() => setShowPalette(false)}
            onOpenSettings={() => handleOpenSettingsWindow('launcher')}
            onOpenInstances={() => setView('instances')}
            onOpenHome={() => setView('home')}
            onOpenTools={() => setShowToolsPanel(true)}
            onOpenAchievements={() => setShowAchievements(true)}
            onLaunchInstance={(inst) => handleLaunchInstance(inst)}
            onSearchMods={(query) => {
                setView('instances');
                pushNotification('Поиск модов', query || 'популярные', 'info');
            }}
            settings={{ ...launcherSettings, theme }}
            onSettingsChange={(next) => {
                const { theme: nextTheme, ...rest } = next;
                if (nextTheme) setTheme(nextTheme);
                setLauncherSettings((prev: any) => ({ ...prev, ...rest }));
            }}
        />

        <ImportWizard
            open={showImportWizard}
            onClose={() => setShowImportWizard(false)}
            onImported={(instanceId, name) => {
                invoke<Instance[]>("get_instances").then(setInstances);
                pushNotification("Импорт завершён", `Сборка «${name}» добавлена.`, "success");
                logUser(`import wizard: ${instanceId}`);
            }}
            showAlert={showAlert}
        />

        {((import.meta as any).env?.VITE_OVERLOOK_VARIANT || "admin") !== "user" && (
            <AdminPanel open={showAdminPanel} onClose={() => setShowAdminPanel(false)} showAlert={showAlert} />
        )}

        <CloseConfirmModal
            open={showCloseConfirm}
            onClose={() => setShowCloseConfirm(false)}
            uiMode={launcherSettings.uiMode || 'classic'}
        />

        {isTestVariant && (
            <>
                <ThemeLayer />
                <MicroInteractions settings={launcherSettings} />
            </>
        )}
      </>
  );
}
