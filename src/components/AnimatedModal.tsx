import { ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
    open: boolean;
    onClose: () => void;
    uiMode: string;
    children: ReactNode;
    className?: string;
    style?: React.CSSProperties;
}

export function AnimatedModal({ open, onClose, uiMode, children, className = "", style = {} }: Props) {
    if (!open) return null;

    if (uiMode === "modern") {
        return createPortal(
            <AnimatePresence>
                {open && (
                    <motion.div
                        className="modern-modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={onClose}
                    >
                        <motion.div
                            className={`modern-modal-content glass-panel ${className}`}
                            style={style}
                            initial={{ opacity: 0, scale: 0.9, y: 30 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            transition={{ type: "spring", stiffness: 300, damping: 25 }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {children}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>,
            document.body
        );
    }

    return createPortal(
        <div className="modal-overlay" onClick={onClose}>
            <div className={`modal-content ${className}`} style={style} onClick={(e) => e.stopPropagation()}>
                {children}
            </div>
        </div>,
        document.body
    );
}