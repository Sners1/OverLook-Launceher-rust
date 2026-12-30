import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import type { AlertState } from "../types";

interface Props {
    toast: AlertState | null;
    uiMode: string;
    onClose: () => void;
}

export function Toast({ toast, uiMode, onClose }: Props) {
    const isModern = uiMode === 'modern';

    return createPortal(
        <AnimatePresence>
            {toast && (
                <motion.div
                    className={`toast-box ${toast.type} ${isModern ? 'glass-panel' : ''}`}
                    initial={isModern ? { opacity: 0, x: 50, scale: 0.9 } : { opacity: 0, y: 18, scale: 0.92 }}
                    animate={toast.type === 'error'
                        ? { opacity: 1, x: [0, -9, 9, -6, 6, 0], scale: 1 }
                        : toast.type === 'success'
                            ? { opacity: 1, y: [0, -9, 0, -4, 0], scale: 1 }
                            : { opacity: 1, x: 0, y: 0, scale: 1 }}
                    exit={isModern ? { opacity: 0, x: 50, scale: 0.9 } : { opacity: 0, y: 10, scale: 0.94 }}
                    transition={toast.type === 'error'
                        ? { duration: 0.45, ease: "easeInOut" }
                        : toast.type === 'success'
                            ? { type: "spring", stiffness: 380, damping: 14 }
                            : isModern ? { type: "spring", stiffness: 300, damping: 25 } : { duration: 0.2 }}
                    style={isModern ? { boxShadow: toast.type === 'error' ? '0 0 20px rgba(255, 51, 51, 0.4)' : '0 0 20px var(--glow-color)' } : {}}
                    onClick={onClose}
                    onContextMenu={(event) => { event.preventDefault(); onClose(); }}
                    role="button"
                    tabIndex={0}
                >
                    <div className="toast-title">{toast.title}</div>
                    <div className="toast-msg">{toast.message}</div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}