import { useState, useEffect } from "react";
import { createPortal } from "react-dom";

interface Props {
    open: boolean;
    defaultName: string;
    onConfirm: (newName: string) => void;
    onClose: () => void;
}

export function RenameGroupModal({ open, defaultName, onConfirm, onClose }: Props) {
    const [name, setName] = useState(defaultName);

    useEffect(() => {
        if (open) setName(defaultName);
    }, [open, defaultName]);

    if (!open) return null;

    return createPortal(
        <div className="modal-overlay">
            <div className="modal-content confirm-modal" style={{ width: '400px' }}>
                <h3>Переименовать группу</h3>
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="text-input"
                    placeholder="Новое название"
                    autoFocus
                    onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(name.trim()); }}
                />
                <div className="modal-actions">
                    <button className="save-btn" onClick={() => onConfirm(name.trim())}>Готово</button>
                    <button className="default-btn" onClick={onClose}>Отмена</button>
                </div>
            </div>
        </div>,
        document.body
    );
}