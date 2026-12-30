import { useState, useEffect } from "react";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    onConfirm: (name: string) => void;
    onClose: () => void;
    uiMode: string;
}

export function CreateGroupModal({ open, onConfirm, onClose, uiMode }: Props) {
    const [name, setName] = useState("");

    useEffect(() => {
        if (open) setName("");
    }, [open]);

    if (!open) return null;

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '400px' }}>
            <h3>Создать группу</h3>
            <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="text-input"
                placeholder="Название группы"
                autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(name.trim()); }}
            />
            <div className="modal-actions">
                <button className="save-btn" onClick={() => onConfirm(name.trim())}>Готово</button>
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}