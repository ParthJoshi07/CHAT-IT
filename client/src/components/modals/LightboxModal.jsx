import React, { useEffect } from "react";
import { Download, X } from "lucide-react";

const LightboxModal = ({ src, alt = "Image preview", onClose }) => {
    useEffect(() => {
        if (!src) return;
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [src, onClose]);

    if (!src) return null;

    return (
        <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-pop"
            onClick={onClose}
        >
            <div className="absolute top-4 right-4 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <a
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
                    title="Open / Download"
                >
                    <Download className="w-5 h-5" />
                </a>
                <button
                    type="button"
                    onClick={onClose}
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
                    title="Close (Esc)"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>
            <img
                src={src}
                alt={alt}
                onClick={(e) => e.stopPropagation()}
                className="max-w-[92vw] max-h-[88vh] rounded-xl object-contain shadow-2xl"
            />
        </div>
    );
};

export default LightboxModal;
