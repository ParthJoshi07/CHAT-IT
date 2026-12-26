import React from "react";

const ConfirmModal = ({
    open,
    title,
    description,
    confirmLabel = "Confirm",
    danger = false,
    onConfirm,
    onCancel,
}) => {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border surface-border p-5 animate-pop"
                style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
            >
                <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
                {description && <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">{description}</p>}
                <div className="flex justify-end gap-2 mt-5">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                            danger ? "bg-rose-500 hover:bg-rose-600" : "bg-indigo-500 hover:bg-indigo-600"
                        }`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmModal;
