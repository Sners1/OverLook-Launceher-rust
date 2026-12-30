import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    groups: string[];
    onSelect: (groupName: string) => void;
    onClose: () => void;
    uiMode: string;
}

export function AddToGroupModal({ open, groups, onSelect, onClose, uiMode }: Props) {
    if (!open) return null;

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '400px' }}>
            <h3>Добавить в группу</h3>
            <div className="group-list">
                {groups.length === 0 ? (
                    <p style={{ opacity: 0.6, textAlign: 'center' }}>Нет групп. Создайте группу через ПКМ на пустом месте.</p>
                ) : (
                    groups.map(g => (
                        <button key={g} className="group-option-btn" onClick={() => onSelect(g)}>{g}</button>
                    ))
                )}
            </div>
            <div className="modal-actions">
                <button className="default-btn" onClick={onClose}>Отмена</button>
            </div>
        </AnimatedModal>
    );
}