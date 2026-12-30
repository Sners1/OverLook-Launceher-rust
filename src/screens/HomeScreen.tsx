import { Settings, HelpCircle, Box, FileArchive, ShieldCheck, Wrench, Trophy } from "lucide-react";
import { motion } from "framer-motion";
import { EffectLayer } from "../components/EffectLayer";
import { TiltCard } from "../components/TiltCard";
import type { EffectsState } from "../types";

interface Props {
    effects: EffectsState;
    onOpenVanilla: () => void;
    onOpenInstances: () => void;
    onOpenSettings: () => void;
    onOpenCrashMenu: () => void;
    onOpenAdmin?: () => void;
    onOpenTools?: () => void;
    onOpenAchievements?: () => void;
    renderBackground: () => React.ReactNode;
    uiMode: string;
    tiltEnabled?: boolean;
    springEnabled?: boolean;
}

export function HomeScreen({
                               effects, onOpenVanilla, onOpenInstances,
                               onOpenSettings, onOpenCrashMenu, onOpenAdmin, onOpenTools, onOpenAchievements, renderBackground,
                               uiMode, tiltEnabled = false, springEnabled = false,
                           }: Props) {
    const isModern = uiMode === 'modern';
    const floatOn = isModern && springEnabled;
    const isAdminBuild = ((import.meta as any).env?.VITE_OVERLOOK_VARIANT || "admin") !== "user";
    const uid = (() => {
        if (isAdminBuild) return 0;
        const saved = localStorage.getItem("mc_user_uid");
        if (saved) return Number(saved) || 1;
        const generated = 1000 + Math.floor(Math.random() * 9000);
        localStorage.setItem("mc_user_uid", String(generated));
        return generated;
    })();
    const statusLabel = uid === 0 ? "Online · Overlook Adm" : `Online · User ${uid}`;

    const containerVariants = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.15, delayChildren: 0.2 } }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 30, filter: "blur(10px)" },
        show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
    };

    const cardVariants = {
        hidden: { opacity: 0, scale: 0.9, y: 20 },
        show: { opacity: 1, scale: 1, y: 0, transition: { type: "spring" as const, stiffness: 200, damping: 20 } }
    };

    return (
        <div className="container" onContextMenu={(e) => e.preventDefault()}>
            {renderBackground()}
            <EffectLayer effects={effects} area="home" />

            {isModern && (
                <div className="status-pill">
                    <span className="status-dot" />
                    {statusLabel}
                </div>
            )}

            <motion.button
                className="settings-gear-btn"
                onClick={onOpenSettings}
                title="Настройки"
                initial={{ opacity: 0 }}
                animate={floatOn ? { opacity: 1, y: [0, -4, 0] } : { opacity: 1, y: 0 }}
                transition={floatOn ? { opacity: { duration: 0.4, delay: 0.2 }, y: { repeat: Infinity, duration: 3, ease: "easeInOut" } } : { duration: 0.4, delay: 0.2 }}
                whileHover={floatOn ? { rotate: 90, scale: 1.1 } : { scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                style={{ position: 'fixed', top: 24, right: 24, left: 'auto', zIndex: 101 }}
            >
                <Settings size={24} />
            </motion.button>
            <motion.button
                className="settings-gear-btn"
                onClick={onOpenCrashMenu}
                title="Логи и диагностика"
                initial={{ opacity: 0 }}
                animate={floatOn ? { opacity: 1, y: [0, -4, 0] } : { opacity: 1, y: 0 }}
                transition={floatOn ? { opacity: { duration: 0.4, delay: 0.35 }, y: { repeat: Infinity, duration: 3, ease: "easeInOut", delay: 0.5 } } : { duration: 0.4, delay: 0.35 }}
                whileHover={floatOn ? { rotate: -15, scale: 1.1 } : { scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                style={{ position: 'fixed', top: 24, right: 78, left: 'auto', zIndex: 101 }}
            >
                <HelpCircle size={24} />
            </motion.button>

            {onOpenAchievements && (
                <motion.button
                    className="settings-gear-btn achievement-gear-btn"
                    onClick={onOpenAchievements}
                    title="Достижения"
                    initial={{ opacity: 0 }}
                    animate={floatOn ? { opacity: 1, y: [0, -4, 0] } : { opacity: 1, y: 0 }}
                    transition={floatOn ? { opacity: { duration: 0.4, delay: 0.5 }, y: { repeat: Infinity, duration: 3, ease: "easeInOut", delay: 0.8 } } : { duration: 0.4, delay: 0.5 }}
                    whileHover={floatOn ? { rotate: -8, scale: 1.14 } : { scale: 1.06 }}
                    whileTap={{ scale: 0.9 }}
                    style={{ position: 'fixed', top: 24, right: 240, left: 'auto', zIndex: 101 }}
                >
                    <Trophy size={24} />
                </motion.button>
            )}

            {onOpenTools && (
                <motion.button
                    className="settings-gear-btn"
                    onClick={onOpenTools}
                    title="Инструменты и диагностика"
                    initial={{ opacity: 0 }}
                    animate={floatOn ? { opacity: 1, y: [0, -4, 0] } : { opacity: 1, y: 0 }}
                    transition={floatOn ? { opacity: { duration: 0.4, delay: 0.4 }, y: { repeat: Infinity, duration: 3, ease: "easeInOut", delay: 0.6 } } : { duration: 0.4, delay: 0.4 }}
                    whileHover={floatOn ? { rotate: -12, scale: 1.1 } : { scale: 1.05 }}
                    whileTap={{ scale: 0.9 }}
                    style={{ position: 'fixed', top: 24, right: isAdminBuild ? 132 : 132, left: 'auto', zIndex: 101 }}
                >
                    <Wrench size={24} />
                </motion.button>
            )}

            {isAdminBuild && onOpenAdmin && (
                <motion.button
                    className="settings-gear-btn"
                    onClick={onOpenAdmin}
                    title="Админ-панель"
                    initial={{ opacity: 0 }}
                    animate={floatOn ? { opacity: 1, y: [0, -4, 0] } : { opacity: 1, y: 0 }}
                    transition={floatOn ? { opacity: { duration: 0.4, delay: 0.45 }, y: { repeat: Infinity, duration: 3, ease: "easeInOut", delay: 0.7 } } : { duration: 0.4, delay: 0.45 }}
                    whileHover={floatOn ? { rotate: 12, scale: 1.1 } : { scale: 1.05 }}
                    whileTap={{ scale: 0.9 }}
                    style={{ position: 'fixed', top: 24, right: 186, left: 'auto', zIndex: 101 }}
                >
                    <ShieldCheck size={24} />
                </motion.button>
            )}

            <motion.div
                className="home-menu"
                style={{ position: 'relative', zIndex: 1 }}
                variants={containerVariants}
                initial="hidden"
                animate="show"
            >
                <motion.h1 variants={itemVariants}>Overlook Launcher</motion.h1>
                <motion.p className="slogan" variants={itemVariants}>Смотри. Не упускай.</motion.p>

                <div className="home-options">
                    <TiltCard enabled={isModern && tiltEnabled} maxTilt={5} className="home-card-wrap">
                        <motion.button
                            className={`home-card ${isModern ? 'glass-panel' : ''}`}
                            onClick={onOpenVanilla}
                            variants={cardVariants}
                            whileHover={isModern ? { scale: 1.02, boxShadow: "0 15px 35px var(--glow-color)" } : { scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                        >
                            <Box size={48} /><h2>Запуск Minecraft</h2><p>Классический запуск версий</p>
                        </motion.button>
                    </TiltCard>

                    <TiltCard enabled={isModern && tiltEnabled} maxTilt={5} className="home-card-wrap">
                        <motion.button
                            className={`home-card ${isModern ? 'glass-panel' : ''}`}
                            onClick={onOpenInstances}
                            variants={cardVariants}
                            whileHover={isModern ? { scale: 1.02, boxShadow: "0 15px 35px var(--glow-color)" } : { scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                        >
                            <FileArchive size={48} /><h2>Режим сборок</h2><p>Управление инстансами</p>
                        </motion.button>
                    </TiltCard>
                </div>
            </motion.div>
        </div>
    );
}