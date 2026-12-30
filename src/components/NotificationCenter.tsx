import { useState } from "react";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";

export type LauncherNotification = {
    id: string;
    title: string;
    message: string;
    type: "info" | "error" | "success" | "update";
    createdAt: number;
    read: boolean;
};

interface Props {
    notifications: LauncherNotification[];
    onMarkAllRead: () => void;
    onClear: () => void;
    onRemove: (id: string) => void;
    uiMode: string;
}

export function NotificationCenter({ notifications, onMarkAllRead, onClear, onRemove, uiMode }: Props) {
    const [open, setOpen] = useState(false);
    const unread = notifications.filter(item => !item.read).length;

    return (
        <div className={`notification-center ${uiMode === "modern" ? "is-modern" : ""}`}>
            <button
                className="notification-bell"
                onClick={() => setOpen(value => !value)}
                title="Центр уведомлений"
            >
                <Bell size={20} />
                {unread > 0 && <span className="notification-badge">{unread > 9 ? "9+" : unread}</span>}
            </button>

            {open && (
                <div className="notification-panel">
                    <div className="notification-head">
                        <div>
                            <div className="notification-title">Уведомления</div>
                            <div className="notification-subtitle">{notifications.length === 0 ? "Пока пусто" : `${unread} непрочитанных`}</div>
                        </div>
                        <button className="notification-close" onClick={() => setOpen(false)} title="Закрыть"><X size={18} /></button>
                    </div>

                    <div className="notification-actions">
                        <button onClick={onMarkAllRead} disabled={unread === 0}><CheckCheck size={15} /> Прочитать все</button>
                        <button onClick={onClear} disabled={notifications.length === 0}><Trash2 size={15} /> Очистить</button>
                    </div>

                    <div className="notification-list">
                        {notifications.length === 0 && (
                            <div className="notification-empty">
                                Здесь появятся сообщения о загрузках, обновлениях и ошибках.
                            </div>
                        )}
                        {notifications.map(item => (
                            <div key={item.id} className={`notification-item type-${item.type} ${item.read ? "" : "unread"}`}>
                                <div className="notification-item-main">
                                    <div className="notification-item-title">{item.title}</div>
                                    <div className="notification-item-text">{item.message}</div>
                                    <div className="notification-item-time">
                                        {new Date(item.createdAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                                    </div>
                                </div>
                                <button className="notification-remove" onClick={() => onRemove(item.id)} title="Удалить"><X size={14} /></button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
