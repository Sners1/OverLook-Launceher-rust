import { useState } from "react";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (email: string, password: string) => Promise<void>;
    uiMode: string;
}

export function ElyByLoginModal({ open, onClose, onSubmit, uiMode }: Props) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);

    if (!open) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) return;
        setLoading(true);
        try {
            await onSubmit(email, password);
        } catch {
        } finally {
            setLoading(false);
        }
    };

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="confirm-modal" style={{ width: '400px' }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary-color)' }}>Вход в Ely.by</h3>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div className="form-group">
                    <label>Email или логин:</label>
                    <input
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="text-input"
                        autoFocus
                    />
                </div>
                <div className="form-group">
                    <label>Пароль:</label>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="text-input"
                    />
                </div>
                <div className="modal-actions" style={{ marginTop: '20px' }}>
                    <button type="submit" className="save-btn" disabled={loading || !email || !password}>
                        {loading ? 'Вход...' : 'Войти'}
                    </button>
                    <button type="button" className="default-btn" onClick={onClose}>Отмена</button>
                </div>
            </form>
        </AnimatedModal>
    );
}