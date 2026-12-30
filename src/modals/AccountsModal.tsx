import { X, Trash2, Pencil, User, ShieldCheck, Shirt } from "lucide-react";
import type { Account } from "../types";
import { AnimatedModal } from "../components/AnimatedModal";

interface Props {
    open: boolean;
    accounts: Account[];
    activeAccountId: string | null;
    onSetActive: (uuid: string) => void;
    onCreateOffline: () => void;
    onEditOffline: (acc: Account) => void;
    onDelete: (acc: Account) => void;
    onLoginElyBy: () => void;
    onOpenSkin: (acc: Account) => void;
    onClose: () => void;
    uiMode: string;
}

export function AccountsModal({
                                  open, accounts, activeAccountId,
                                  onSetActive, onCreateOffline, onEditOffline, onDelete, onLoginElyBy, onOpenSkin, onClose, uiMode
                              }: Props) {
    if (!open) return null;

    const getSkinUrl = (acc: Account) => {
        if (acc.type === 'elyby') {
            return `https://skinsystem.ely.by/renders/head/${acc.id}`;
        }
        return `https://mc-heads.net/avatar/${acc.name}/40`;
    };

    return (
        <AnimatedModal open={open} onClose={onClose} uiMode={uiMode} className="accounts-modal-wrapper" style={{ width: '650px', padding: '24px' }}>
            <div className="modal-header" style={{ marginBottom: '20px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)' }}>
                <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <User size={24} /> Менеджер аккаунтов
                </h2>
                <button className="close-icon" onClick={onClose}><X size={24}/></button>
            </div>

            <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                <button className="save-btn" style={{ flex: 1, padding: '12px', display: 'flex', justifyContent: 'center', gap: '8px', background: 'var(--panel-hover)', color: 'var(--text-color)', border: '1px solid var(--border-color)' }} onClick={onCreateOffline}>
                    <User size={18} /> Создать офлайн
                </button>
                <button className="save-btn" style={{ flex: 1, padding: '12px', display: 'flex', justifyContent: 'center', gap: '8px', background: '#4CAF50', color: '#fff' }} onClick={onLoginElyBy}>
                    <ShieldCheck size={18} /> Войти через Ely.by
                </button>
            </div>

            <div className="account-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', paddingRight: '5px' }}>
                {accounts.length === 0 && (
                    <p style={{ textAlign: 'center', opacity: 0.5, padding: '20px' }}>Нет добавленных аккаунтов</p>
                )}
                {accounts.map(acc => (
                    <div
                        key={acc.id}
                        className={`account-row ${activeAccountId === acc.id ? 'active' : ''}`}
                        onClick={() => onSetActive(acc.id)}
                        style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: '10px' }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                            <img
                                src={getSkinUrl(acc)}
                                alt="skin"
                                style={{ width: '40px', height: '40px', borderRadius: '8px', background: 'rgba(0,0,0,0.2)' }}
                                onError={(e) => { e.currentTarget.src = "https://mc-heads.net/avatar/MHF_Steve/40"; }}
                            />
                            <div>
                                <div style={{ fontWeight: 'bold', fontSize: '1.05rem', color: activeAccountId === acc.id ? 'var(--primary-color)' : 'var(--text-color)' }}>
                                    {acc.name}
                                </div>
                                <div style={{ fontSize: '0.85rem', opacity: 0.6, display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    {acc.type === 'elyby' ? <><ShieldCheck size={14}/> Ely.by</> : <><User size={14}/> Офлайн</>}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button className="configure-btn" style={{ padding: '8px' }} onClick={(e) => { e.stopPropagation(); onOpenSkin(acc); }} title="Скин и плащ">
                                <Shirt size={16}/>
                            </button>
                            {acc.type === 'offline' && (
                                <button className="configure-btn" style={{ padding: '8px' }} onClick={(e) => { e.stopPropagation(); onEditOffline(acc); }}>
                                    <Pencil size={16}/>
                                </button>
                            )}
                            <button className="delete-btn" style={{ padding: '8px', borderRadius: '6px' }} onClick={(e) => { e.stopPropagation(); onDelete(acc); }}>
                                <Trash2 size={16}/>
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </AnimatedModal>
    );
}