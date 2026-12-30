import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X, ExternalLink, HelpCircle } from "lucide-react";
import zapretIcon from "../../assets/branding/zapret.png";
import modrinthIcon from "../../assets/branding/modrinth.png";
import logsIcon from "../../assets/branding/logs.png";
import githubIcon from "../../assets/branding/github.png";
import crashIcon from "../../assets/branding/crash.png";

interface Props {
    open: boolean;
    onClose: () => void;
    uiMode: string;
}

type Section = "modrinth" | "zapret" | "minecraft" | "logs";

export function HelpModal({ open, onClose }: Props) {
    const [section, setSection] = useState<Section>("modrinth");

    if (!open) return null;

    const openLink = (url: string) => {
        invoke("open_url", { url: url }).catch((e) => console.error("Failed to open link:", e));
    };

    const openErrorSite = () => {
        invoke("open_error_site").catch((e) => console.error("Failed to open error site:", e));
    };

    return (
        <div className="modal-overlay bestiary-overlay" style={{ zIndex: 10000 }} onClick={onClose}>
            <div className="modal-content bestiary-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <HelpCircle size={24} /> Бестиарий ошибок и решений
                    </h2>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button className="configure-btn" onClick={() => invoke("open_help_site").catch(() => {})}><ExternalLink size={16} /> Полная страница</button>
                        <button className="close-icon" onClick={onClose}><X size={24} /></button>
                    </div>
                </div>

                <div className="bestiary-layout">
                    <div className="bestiary-sidebar">
                        <button className={`bestiary-tab ${section === "modrinth" ? "active" : ""}`} onClick={() => setSection("modrinth")}><img src={modrinthIcon} alt="" /> Modrinth / Сеть</button>
                        <button className={`bestiary-tab ${section === "zapret" ? "active" : ""}`} onClick={() => setSection("zapret")}><img src={zapretIcon} alt="" /> Zapret / Обход</button>
                        <button className={`bestiary-tab ${section === "minecraft" ? "active" : ""}`} onClick={() => setSection("minecraft")}><img src={crashIcon} alt="" /> Ошибки Minecraft</button>
                        <button className={`bestiary-tab ${section === "logs" ? "active" : ""}`} onClick={() => setSection("logs")}><img src={logsIcon} alt="" /> Логи и Краши</button>
                    </div>

                    <div className="settings-content bestiary-content">
                        {section === "modrinth" && (
                            <div className="settings-body">
                                <h3 className="bestiary-heading"><img src={modrinthIcon} alt="" /> Ошибки подключения к Modrinth</h3>
                                <p>Если вы видите ошибку скачивания модов или модпаков (например, <code>Connection reset</code> или <code>Failed to fetch</code>), скорее всего, ваш провайдер блокирует доступ к API Modrinth.</p>
                                <div className="bestiary-card bestiary-card-warning">
                                    <h4 style={{ margin: '0 0 10px 0', color: '#ff9800' }}>⚠️ Возможное решение проблемы:</h4>
                                    <ul style={{ margin: 0, paddingLeft: '20px', lineHeight: '1.6' }}>
                                        <li>Включите VPN или попробуйте отключить его, если он уже включен.</li>
                                        <li>Настройте программу <b>Zapret</b> для обхода блокировки (см. вкладку «Zapret / Обход»).</li>
                                    </ul>
                                </div>
                                <button
                                    onClick={() => openLink("https://github.com/flowseal/zapret-discord-youtube")}
                                    className="bestiary-link-btn bestiary-link-github"
                                >
                                    <img className="bestiary-btn-icon" src={githubIcon} alt="" /> Скачать Zapret с GitHub
                                </button>
                            </div>
                        )}

                        {section === "zapret" && (
                            <div className="settings-body">
                                <h3 className="bestiary-heading"><img src={zapretIcon} alt="" /> Настройка Zapret</h3>
                                <p>Zapret — это инструмент для обхода DPI-блокировок. Скачайте его по ссылке выше и распакуйте в любую папку.</p>
                                <p>Для расширения списка обходимых адресов (включая Modrinth) отредактируйте следующие файлы в папке с Zapret:</p>
                                <ul style={{ lineHeight: '1.8' }}>
                                    <li><code>list-general-user.txt</code> — для доменов (поддомены учитываются автоматически). Добавьте туда: <code>modrinth.com</code>, <code>api.modrinth.com</code>.</li>
                                    <li><code>list-exclude-user.txt</code> — для исключения доменов.</li>
                                    <li><code>ipset-all.txt</code> — для IP и подсетей.</li>
                                    <li><code>ipset-exclude-user.txt</code> — для исключения IP.</li>
                                </ul>
                                <p style={{ opacity: 0.7, fontSize: '0.9rem' }}>* Файлы <code>*-user.txt</code> автоматически создадутся при первом запуске zapret или service.bat.</p>
                            </div>
                        )}

                        {section === "minecraft" && (
                            <div className="settings-body">
                                <h3 className="bestiary-heading"><img src={crashIcon} alt="" /> Базовые ошибки Minecraft</h3>
                                <div style={{ marginTop: '15px' }}>
                                    <h4>ClassNotFoundException</h4>
                                    <p>Означает, что игре не хватает какого-то класса (мода или библиотеки). Проверьте, все ли зависимости мода установлены. Попробуйте переустановить мод.</p>
                                </div>
                                <div style={{ marginTop: '15px' }}>
                                    <h4>NoClassDefFoundError</h4>
                                    <p>Похожая ошибка. Мод пытается загрузить класс, которого нет. Часто возникает при несовпадении версий Forge/Fabric и самого мода.</p>
                                </div>
                                <div style={{ marginTop: '15px' }}>
                                    <h4>Mixin apply failed</h4>
                                    <p>Конфликт модов. Один мод пытается изменить тот же код, что и другой. Ищите в логах название мода и удаляйте конфликтующий.</p>
                                </div>
                                <button
                                    onClick={openErrorSite}
                                    className="bestiary-link-btn"
                                >
                                    <ExternalLink size={18} /> Открыть полный сайт с ошибками
                                </button>
                            </div>
                        )}

                        {section === "logs" && (
                            <div className="settings-body">
                                <h3 className="bestiary-heading"><img src={logsIcon} alt="" /> Где взять логи и что с ними делать</h3>
                                <p>Логи Minecraft хранятся в папке <code>logs/latest.log</code> внутри вашей сборки. Если игра вылетела, вы можете открыть этот файл через вкладку «Журнал» в настройках сборки.</p>
                                <p>Нажмите кнопку <b>«Скопировать всё»</b> и отправьте лог в чат поддержки или на форум для анализа.</p>
                                <p>Также лаунчер автоматически собирает краш-логи в специальный архив при вылете игры. Вы можете найти его в папке с логами лаунчера.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}