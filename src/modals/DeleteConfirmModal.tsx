import { AnimatedModal } from "../components/AnimatedModal";

type DeleteType = 'mods' | 'screenshot' | 'account' | 'instance' | 'group';

interface Props {
    open: boolean;
    type: DeleteType | null;
    count: number;
    name: string;
    onConfirm: () => void;
    onClose: () => void;
    uiMode: string;
}

export function DeleteConfirmModal({ open, type, count, name, onConfirm, onClose, uiMode }: Props) {
    if (!open || !type) return null;

    let title = "Удалить?";
    let message = "";

    switch (type) {
        case 'mods':
            message = `Вы уверены, что хотите удалить ${count} файлов?`;
            break;
        case 'screenshot':
            message = `Вы уверены, что хотите удалить ${name}?`;
            break;
        case 'account':
            title = "Удалить аккаунт?";
            message = "Вы уверены, что хотите удалить этот аккаунт?";
            break;
        case 'instance':
            title = "Удалить экземпляр?";
            message = `Вы уверены, что хотите удалить сборку «${name}»? Это действие нельзя отменить.`;
            break;
        case 'group':
            title = "Расформировать группу?";
            message = `Все сборки из «${name}» перейдут в «Без группы».`;
            break;
    }

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ zIndex: 5000 }}>
            <h3>{title}</h3>
            <p style={{ whiteSpace: 'pre-wrap' }}>{message}</p>
            <div className="modal-actions">
                <button className="save-btn" style={{ background: '#d32f2f', boxShadow: uiMode === 'modern' ? '0 0 15px rgba(211, 47, 47, 0.4)' : 'none' }} onClick={onConfirm}>Удалить</button>
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}