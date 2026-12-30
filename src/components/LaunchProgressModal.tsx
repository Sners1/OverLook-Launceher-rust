import { createPortal } from "react-dom";
import { renderProgressBar } from "../screens/ModpackProgressWindow";
import type { LaunchSessionState } from "../types";

interface Props {
    sessions: LaunchSessionState[];
    progressStyle: string;
    onCancel: (launchId: string) => void;
}

function formatEta(session: { progress: number; startedAt: number }): string {
    if (session.progress <= 1 || session.progress >= 99.5) return "";
    const elapsed = (Date.now() - session.startedAt) / 1000;
    if (elapsed < 2) return "";
    const total = elapsed / (session.progress / 100);
    const left = Math.max(0, Math.round(total - elapsed));
    if (!Number.isFinite(left)) return "";
    if (left < 60) return `~${left} сек`;
    const minutes = Math.floor(left / 60);
    const seconds = left % 60;
    return `~${minutes} мин ${seconds} сек`;
}

export function LaunchProgressModal({ sessions, progressStyle, onCancel }: Props) {
    return createPortal(
        <div className="launch-progress-overlay">
            <div className="launch-progress-card">
                <div className="launch-progress-title">Подготовка Minecraft</div>
                {sessions.map((session) => (
                    <div key={session.key} className="launch-progress-session">
                        <div className="launch-progress-message">
                            <b>{session.name}</b>
                            <span>{session.message || "Проверка файлов..."}</span>
                        </div>
                        <div className="progress-bar-container">{renderProgressBar(session.progress, progressStyle)}</div>
                        <div className="launch-progress-percent">{Math.round(session.progress)}% <span style={{ opacity: 0.65, fontSize: '0.8em' }}>{formatEta(session)}</span></div>
                        <button className="launch-progress-cancel" onClick={() => onCancel(session.key)}>Отмена</button>
                    </div>
                ))}
            </div>
        </div>,
        document.body
    );
}
