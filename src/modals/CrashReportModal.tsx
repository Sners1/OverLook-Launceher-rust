import { invoke } from "@tauri-apps/api/core";
import { Bug, AlertTriangle, ArrowRight } from "lucide-react";
import type { CrashMatch } from "../types";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    bundlePath: string | null;
    matches: CrashMatch[];
    instanceId: string | null;
    onClose: () => void;
    onActionRun: (action: string) => Promise<void>;
    onError: (msg: string) => void;
    uiMode: string;
}

export function CrashReportModal({ open, bundlePath, matches, instanceId, onClose, onActionRun, onError, uiMode }: Props) {
    if (!open) return null;

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '600px', maxWidth: '95vw', zIndex: 9500 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ff5252', marginTop: 0 }}>
                <Bug size={24}/> Игра вылетела
            </h3>

            {matches.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '20px', maxHeight: '50vh', overflowY: 'auto', paddingRight: '5px' }}>
                    {matches.map((match) => (
                        <div key={match.id} style={{ background: 'var(--bg-color)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-color)', textAlign: 'left' }}>
                            <div style={{ fontWeight: 'bold', color: '#ff9800', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                                <AlertTriangle size={16}/> {match.title}
                            </div>
                            <p style={{ margin: '0 0 12px 0', fontSize: '0.9rem', opacity: 0.9, lineHeight: 1.4 }}>{match.description}</p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {match.actions.map(act => (
                                    <button
                                        key={act.label}
                                        className="save-btn"
                                        style={{ background: 'var(--primary-color)', padding: '8px 12px', fontSize: '0.9rem' }}
                                        onClick={async () => {
                                            try { await onActionRun(act.run); }
                                            catch (e) { onError(`Ошибка выполнения: ${e}`); }
                                        }}
                                    >
                                        {act.label} <ArrowRight size={14}/>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <p style={{ textAlign: 'left', marginBottom: '20px' }}>
                    Лаунчер не смог определить точную причину вылета. Попробуйте открыть логи или собрать пакет диагностики.
                </p>
            )}

            {bundlePath && (
                <p style={{ fontSize: '0.85rem', opacity: 0.7, wordBreak: 'break-all', textAlign: 'left', marginBottom: '15px' }}>
                    Пакет диагностики сохранён: <code>{bundlePath}</code>
                </p>
            )}

            <div className="modal-actions" style={{ flexDirection: 'column' }}>
                <button className="save-btn" onClick={() => invoke("open_instance_logs", { instanceId })}>
                    Открыть логи игры (latest.log)
                </button>
                <button className="save-btn" onClick={() => invoke("open_launcher_log")}>
                    Открыть launcher.log
                </button>
                {instanceId && (
                    <button className="save-btn" style={{ background: '#ff9800', color: '#000' }} onClick={() => invoke("save_crash_bundle", { instanceId })}>
                        Собрать полный пакет диагностики
                    </button>
                )}
                <button className="default-btn" onClick={onClose}>Закрыть</button>
            </div>
        </AnimatedModal>
    );
}