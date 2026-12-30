import type { ConfirmState } from "../types";
import { AnimatedModal } from "./AnimatedModal";

interface Props {
    confirmDialog: ConfirmState | null;
    onClose: () => void;
    uiMode: string;
}

export function ConfirmDialog({ confirmDialog, onClose, uiMode }: Props) {
    if (!confirmDialog) return null;

    return (
        <AnimatedModal open={!!confirmDialog} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '350px', zIndex: 10000 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary-color)' }}>{confirmDialog.title}</h3>
            <p style={{ whiteSpace: 'pre-wrap' }}>{confirmDialog.message}</p>
            <div className="modal-actions">
                <button
                    className="save-btn"
                    style={confirmDialog.danger ? { background: '#d32f2f', boxShadow: '0 0 15px rgba(211, 47, 47, 0.4)' } : {}}
                    onClick={() => {
                        const cb = confirmDialog.onConfirm;
                        onClose();
                        cb();
                    }}
                >{confirmDialog.danger ? 'Удалить' : 'Подтвердить'}</button>
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}