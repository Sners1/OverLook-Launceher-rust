import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    warning: { filename: string; action: 'disable' | 'delete' } | null;
    onConfirm: () => void;
    onClose: () => void;
    uiMode: string;
}

export function DependencyWarningModal({ warning, onConfirm, onClose, uiMode }: Props) {
    if (!warning) return null;

    return (
        <AnimatedModal open={!!warning} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ zIndex: 5000 }}>
            <h3 style={{ color: '#ff5555' }}>Внимание!</h3>
            <p>Мод <b>{warning.filename.replace('.disabled', '')}</b> может выступать зависимостью для других модов.</p>
            <p>Его отключение или удаление может привести к крашам.</p>
            <div className="modal-actions" style={{ flexDirection: 'column' }}>
                <button className="save-btn" style={{ background: '#d32f2f', boxShadow: uiMode === 'modern' ? '0 0 15px rgba(211, 47, 47, 0.4)' : 'none' }} onClick={onConfirm}>Да, я уверен</button>
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}