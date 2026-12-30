import { createPortal } from "react-dom";
import type { ModAlternative } from "../types";

interface Props {
    open: boolean;
    filename: string;
    items: ModAlternative[];
    loading: boolean;
    onSearch: (query: string) => void;
    onClose: () => void;
}

export function ModAlternativesModal({ open, filename, items, loading, onSearch, onClose }: Props) {
    if (!open) return null;
    return createPortal(
        <div className="modal-overlay" style={{ zIndex: 9500 }} onMouseDown={onClose}>
            <div className="modal-content" style={{ maxWidth: 620 }} onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>Найти замену</h2>
                    <button className="close-icon" onClick={onClose}>×</button>
                </div>
                <p className="dg-hint" style={{ marginBottom: 12 }}>{filename}</p>
                {loading && <div className="dg-hint">Подбираю альтернативы...</div>}
                {!loading && items.length === 0 && <div className="dg-hint">Подходящих замен не найдено.</div>}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {items.map((item, index) => (
                        <div key={`${item.query}-${index}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, border: '1px solid var(--border-color)', borderRadius: 10, background: 'var(--bg-color)' }}>
                            <div>
                                <b style={{ color: 'var(--text-color)' }}>{item.title}</b>
                                <p className="dg-hint" style={{ margin: '4px 0 0' }}>{item.reason}</p>
                            </div>
                            <button className="configure-btn" onClick={() => onSearch(item.query)}>Искать в Modrinth</button>
                        </div>
                    ))}
                </div>
            </div>
        </div>,
        document.body
    );
}
