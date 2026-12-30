import { invoke } from "@tauri-apps/api/core";
import { WifiOff, Send } from "lucide-react";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    onClose: () => void;
    onOpenHelp: () => void;
    uiMode: string;
}

export function NetworkErrorModal({ open, onClose, onOpenHelp, uiMode }: Props) {
    if (!open) return null;

    const handleTelegram = () => {
        invoke("open_url", { url: "https://t.me/Snerzikxxx" }).catch(console.error);
    };

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal crash-modal-danger" style={{ width: '500px', zIndex: 9500 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ff5252', marginTop: 0 }}>
                <WifiOff size={24}/> Ошибка подключения
            </h3>
            <p style={{ textAlign: 'left', marginBottom: '15px' }}>
                Не удалось скачать файлы игры или загрузчика. Скорее всего, ваш провайдер блокирует соединение (Mojang/Maven).
            </p>
            <ul style={{ textAlign: 'left', paddingLeft: '20px', marginBottom: '20px', opacity: 0.9, fontSize: '0.95rem' }}>
                <li>Попробуйте включить <b>VPN</b>.</li>
                <li>Смените <b>DNS</b> в настройках Windows на <code>1.1.1.1</code> или <code>8.8.8.8</code>.</li>
                <li>Проверьте антивирус (может блокировать Java).</li>
                <li>Настройте <b>Zapret</b> (инструкция в разделе «Справка»).</li>
            </ul>
            <div className="modal-actions" style={{ flexDirection: 'column' }}>
                <button className="save-btn" onClick={onOpenHelp} style={{ background: 'var(--primary-color)' }}>
                    🛡️ Открыть справку по Zapret
                </button>
                <button className="save-btn" onClick={handleTelegram}>
                    <Send size={16}/> Написать в Telegram
                </button>
                <button className="default-btn" onClick={onClose}>Закрыть</button>
            </div>
        </AnimatedModal>
    );
}