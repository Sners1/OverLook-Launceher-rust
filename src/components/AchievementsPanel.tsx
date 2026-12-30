import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, Trophy } from "lucide-react";
import { achievementArt, getAllAchievements, loadAchievementState, type Achievement } from "../achievements";
import { isTestVariant } from "../test/variant";
import { AchievementShelf } from "../test/AchievementShelf";

interface Props {
    open: boolean;
    onClose: () => void;
    context: { launches: number; hours: number; instances: number };
}

export function AchievementsPanel({ open, onClose, context }: Props) {
    const [state, setState] = useState(loadAchievementState());

    useEffect(() => {
        if (!open) return;
        setState(loadAchievementState());
    }, [open]);

    const achievements = useMemo(() => getAllAchievements(state), [state]);
    const unlockedCount = achievements.filter(item => state.unlocked[item.id]).length;
    if (!open) return null;

    const progressOf = (achievement: Achievement) => {
        if (achievement.metric === "launches") return Math.min(100, (context.launches / achievement.target) * 100);
        if (achievement.metric === "hours") return Math.min(100, (context.hours / achievement.target) * 100);
        if (achievement.metric === "instances") return Math.min(100, (context.instances / achievement.target) * 100);
        return state.unlocked[achievement.id] ? 100 : 0;
    };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9600 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: 'min(760px, 94vw)', maxHeight: '88vh', overflowY: 'auto' }} onMouseDown={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}><Trophy size={22}/> Достижения</h2>
                    <button className="close-icon" onClick={onClose}><X size={22}/></button>
                </div>
                <div className="dg-hint" style={{ marginTop: 6 }}>Открыто {unlockedCount} из {achievements.length}</div>
                {isTestVariant && (
                    <AchievementShelf
                        achievements={achievements.map(item => ({ id: item.id, title: item.title, description: item.description, art: item.art, icon: item.icon, custom: item.custom }))}
                        unlocked={state.unlocked}
                    />
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                    {achievements.map((achievement) => {
                        const unlocked = !!state.unlocked[achievement.id];
                        const progress = progressOf(achievement);
                        return (
                            <div key={achievement.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, border: `1px solid ${unlocked ? 'var(--primary-color)' : 'var(--border-color)'}`, background: unlocked ? 'rgba(103,215,255,0.07)' : 'var(--bg-color)', opacity: unlocked ? 1 : 0.85 }}>
                                <img src={achievement.art || achievementArt.custom} alt="" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-color)' }} />
                                <div style={{ flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <b style={{ fontSize: '0.92rem' }}>{!unlocked && achievement.hidden ? 'Секретное достижение' : achievement.title}</b>
                                        {achievement.custom && <span className="instance-tag">своё</span>}
                                        {unlocked && <span style={{ fontSize: '0.7rem', color: 'var(--primary-color)' }}>получено</span>}
                                    </div>
                                    <div className="dg-hint">{!unlocked && achievement.hidden ? 'Условие скрыто. Попробуйте найти его сами.' : achievement.description}</div>
                                    {achievement.metric !== "manual" && (
                                        <div style={{ marginTop: 6, height: 5, borderRadius: 3, background: 'var(--panel-bg)', overflow: 'hidden' }}>
                                            <div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary-color)' }} />
                                        </div>
                                    )}
                                </div>
                                <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                                    {achievement.metric === "launches" && `${context.launches}/${achievement.target}`}
                                    {achievement.metric === "hours" && `${context.hours.toFixed(1)}/${achievement.target} ч`}
                                    {achievement.metric === "instances" && `${context.instances}/${achievement.target}`}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>,
        document.body
    );
}
