export function formatMessageTime(date) {
    if (!date) return "";
    return new Date(date).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
}

export function formatConversationTime(date) {
    if (!date) return "";
    const d = new Date(date);
    const now = new Date();
    const diffMs = now - d;
    const oneDay = 86400000;
    const isSameDay = d.toDateString() === now.toDateString();
    if (isSameDay) {
        return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
    }
    const yesterday = new Date(now - oneDay);
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    if (diffMs < 7 * oneDay) {
        return d.toLocaleDateString("en-US", { weekday: "short" });
    }
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatDateDivider(date) {
    if (!date) return "";
    const d = new Date(date);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    const yesterday = new Date(now - 86400000);
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
}

export function formatLastSeen(date) {
    if (!date) return "Offline";
    const d = new Date(date);
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 60) return "Last seen just now";
    if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
    if (d.toDateString() === now.toDateString()) {
        return `Last seen today at ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    }
    const yesterday = new Date(now - 86400000);
    if (d.toDateString() === yesterday.toDateString()) {
        return `Last seen yesterday at ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    }
    return `Last seen ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

export function formatFileSize(bytes = 0) {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds = 0) {
    const s = Math.max(0, Math.round(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
}

export function getInitials(name = "?") {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_GRADIENTS = [
    "linear-gradient(135deg, #6366f1, #8b5cf6)",
    "linear-gradient(135deg, #ec4899, #f43f5e)",
    "linear-gradient(135deg, #0ea5e9, #6366f1)",
    "linear-gradient(135deg, #10b981, #0d9488)",
    "linear-gradient(135deg, #f59e0b, #ea580c)",
    "linear-gradient(135deg, #8b5cf6, #d946ef)",
];

export function getAvatarGradient(seed = "") {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export function extractUrls(text = "") {
    const matches = String(text).match(/https?:\/\/[^\s<>"]+/gi);
    return matches ? [...new Set(matches)] : [];
}

// Client-side image compression before uploading as data URL
export async function compressImageToDataUrl(file, maxDim = 1400, quality = 0.82) {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith("image/") || file.type === "image/gif") {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
            return;
        }
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
                if (width > height) {
                    height = Math.round((height * maxDim) / width);
                    width = maxDim;
                } else {
                    width = Math.round((width * maxDim) / height);
                    height = maxDim;
                }
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);
            const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
            resolve(canvas.toDataURL(mime, quality));
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        };
        img.src = url;
    });
}

// Crisp subtle notification chime via Web Audio API (no external audio asset needed)
export function playNotificationSound() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08); // A5
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
        osc.onended = () => ctx.close();
    } catch {
        // autoplay policy may block before user interaction
    }
}

export function showBrowserNotification(title, body, icon) {
    try {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const n = new Notification(title, {
            body,
            icon: icon || "/logo.png",
            badge: "/logo.png",
            tag: "chat-it-msg",
        });
        n.onclick = () => {
            window.focus();
            n.close();
        };
    } catch {
        // ignore unsupported browsers
    }
}

export function isSameDay(a, b) {
    if (!a || !b) return false;
    return new Date(a).toDateString() === new Date(b).toDateString();
}

export const WALLPAPER_OPTIONS = [
    { id: "default", label: "Subtle Dots", className: "wallpaper-default" },
    { id: "minimal", label: "Minimal Solid", className: "wallpaper-minimal" },
    { id: "aurora", label: "Aurora Glow", className: "wallpaper-aurora" },
    { id: "ocean", label: "Deep Ocean", className: "wallpaper-ocean" },
    { id: "sunset", label: "Warm Sunset", className: "wallpaper-sunset" },
    { id: "grid", label: "Blueprint Grid", className: "wallpaper-grid" },
];
