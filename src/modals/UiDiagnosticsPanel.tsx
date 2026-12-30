import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { Camera, Download, X, ListTree, Code2, RefreshCw } from "lucide-react";

interface Props {
    open: boolean;
    onClose: () => void;
    showAlert: (msg: string, type?: 'info' | 'error' | 'success', title?: string) => void;
}

interface UiNode {
    tag: string;
    id: string;
    className: string;
    text: string;
    children: UiNode[];
}

function buildTree(element: Element, depth = 0): UiNode {
    const children: UiNode[] = [];
    if (depth < 6) {
        Array.from(element.children).slice(0, 40).forEach((child) => {
            children.push(buildTree(child, depth + 1));
        });
    }
    const ownText = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent || "")
        .join(" ")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 80);
    return {
        tag: element.tagName.toLowerCase(),
        id: element.id,
        className: typeof element.className === "string" ? element.className.slice(0, 120) : "",
        text: ownText,
        children,
    };
}

function UiTreeView({ node, depth = 0 }: { node: UiNode; depth?: number }) {
    const [expanded, setExpanded] = useState(depth < 2);
    return (
        <div style={{ marginLeft: depth * 12 }}>
            <button onClick={() => setExpanded(value => !value)} style={{ background: "none", border: "none", color: "var(--text-color)", cursor: "pointer", textAlign: "left", padding: "2px 0", fontSize: "0.76rem", fontFamily: "Consolas, monospace" }}>
                {node.children.length > 0 ? (expanded ? "▾" : "▸") : "·"} &lt;{node.tag}{node.id ? `#${node.id}` : ""}{node.className ? `.${node.className.split(" ").filter(Boolean).slice(0, 2).join(".")}` : ""}&gt;
                {node.text && <span style={{ opacity: 0.55 }}> {node.text}</span>}
            </button>
            {expanded && node.children.map((child, index) => <UiTreeView key={index} node={child} depth={depth + 1} />)}
        </div>
    );
}

export function UiDiagnosticsPanel({ open, onClose, showAlert }: Props) {
    const [mode, setMode] = useState<"tree" | "raw">("tree");
    const [snapshotKey, setSnapshotKey] = useState(0);
    const [busy, setBusy] = useState("");

    const tree = useMemo(() => {
        if (!open) return null;
        const root = document.querySelector(".container") || document.body;
        return buildTree(root);
    }, [open, snapshotKey]);

    if (!open) return null;

    const rawHtml = (document.querySelector(".container") || document.body).outerHTML.slice(0, 20000);

    const refresh = () => setSnapshotKey(value => value + 1);

    const exportDiagnostics = async () => {
        setBusy("export");
        try {
            const payload = JSON.stringify({
                createdAt: new Date().toISOString(),
                url: window.location.href,
                viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
                userAgent: navigator.userAgent,
                styles: {
                    theme: document.documentElement.getAttribute("data-theme"),
                    uiMode: document.documentElement.getAttribute("data-ui-mode"),
                    viewMode: document.documentElement.getAttribute("data-view-mode"),
                    terminal: document.documentElement.getAttribute("data-terminal"),
                    wireframe: document.documentElement.getAttribute("data-wireframe"),
                },
                tree,
                html: rawHtml,
            }, null, 2);
            const path = await invoke<string>("export_ui_diagnostics", { content: payload });
            showAlert(`Диагностика UI сохранена: ${path}`, 'success');
        } catch (e) {
            showAlert(`Ошибка экспорта: ${e}`, 'error');
        } finally {
            setBusy("");
        }
    };

    const screenshot = async () => {
        setBusy("screenshot");
        try {
            const path = await invoke<string>("capture_window_screenshot");
            showAlert(`Снимок экрана сохранён: ${path}`, 'success');
            await invoke("log_admin_action", { action: `ui screenshot: ${path}` }).catch(() => {});
        } catch (e) {
            showAlert(`Ошибка снимка: ${e}`, 'error');
        } finally {
            setBusy("");
        }
    };

    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9850 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ width: "min(1040px, 96vw)", height: "min(760px, 92vh)", display: "flex", flexDirection: "column" }} onMouseDown={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: "flex", alignItems: "center", gap: 10, margin: 0 }}><ListTree size={22}/> Диагностика UI</h2>
                    <button className="close-icon" onClick={onClose}><X size={22}/></button>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                    <button className={`configure-btn ${mode === "tree" ? "active" : ""}`} onClick={() => setMode("tree")}><ListTree size={15}/> Дерево</button>
                    <button className={`configure-btn ${mode === "raw" ? "active" : ""}`} onClick={() => setMode("raw")}><Code2 size={15}/> Сырой HTML</button>
                    <button className="configure-btn" onClick={refresh}><RefreshCw size={15}/> Обновить</button>
                    <button className="configure-btn" onClick={exportDiagnostics} disabled={busy === "export"}><Download size={15}/> {busy === "export" ? "Сохраняю..." : "Экспорт диагностики"}</button>
                    <button className="configure-btn" onClick={screenshot} disabled={busy === "screenshot"}><Camera size={15}/> {busy === "screenshot" ? "Снимаю..." : "Снимок экрана"}</button>
                </div>
                <div style={{ flex: 1, minHeight: 0, overflow: "auto", marginTop: 12, padding: 12, borderRadius: 10, border: "1px solid var(--border-color)", background: "var(--bg-color)" }}>
                    {mode === "tree" && tree && <UiTreeView node={tree} />}
                    {mode === "raw" && <pre style={{ margin: 0, fontSize: "0.72rem", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{rawHtml}</pre>}
                </div>
                <div className="dg-hint" style={{ marginTop: 8 }}>Дерево показывает структуру и классы текущего экрана. Экспорт сохраняет JSON с деревом, стилями и HTML в папку reports.</div>
            </div>
        </div>,
        document.body
    );
}
