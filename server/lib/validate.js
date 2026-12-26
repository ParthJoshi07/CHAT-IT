import mongoose from "mongoose";

export const isValidObjectId = (id) =>
    typeof id === "string" && mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;

export const escapeRegex = (str = "") =>
    String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const cleanString = (val, maxLen = 1000) => {
    if (typeof val !== "string") return "";
    return val.trim().slice(0, maxLen);
};

export const isValidEmail = (email) =>
    typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

export const isValidUsername = (username) =>
    typeof username === "string" && /^[a-z0-9_.-]{3,30}$/i.test(username.trim());

// Strict allowlist for uploaded files (blocks executable, HTML, SVG, scripts)
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
const ALLOWED_AUDIO_MIMES = new Set([
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
    "audio/aac",
]);
const ALLOWED_DOC_MIMES = new Set([
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-zip-compressed",
    "application/json",
]);

const SAFE_DOC_EXTENSIONS = /\.(pdf|txt|csv|doc|docx|xls|xlsx|ppt|pptx|zip|json|rtf|odt|ods|odp)$/i;
const DANGEROUS_EXTENSIONS = /\.(exe|msi|bat|cmd|sh|ps1|vbs|js|mjs|cjs|html|htm|svg|php|py|rb|pl|jar|apk|dmg|scr|dll|com)$/i;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_AUDIO_BYTES = 6 * 1024 * 1024; // 6 MB

export const validateDataUrl = (dataUrl, kind = "image", fileName = "") => {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
        return { valid: false, error: "Invalid file payload" };
    }
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) {
        return { valid: false, error: "Malformed data URL" };
    }
    const header = dataUrl.slice(5, commaIdx);
    const mime = header.split(";")[0].toLowerCase().trim();
    const base64Part = dataUrl.slice(commaIdx + 1);
    if (!header.toLowerCase().includes(";base64")) {
        return { valid: false, error: "Only base64 uploads are supported" };
    }
    if (fileName && DANGEROUS_EXTENSIONS.test(fileName)) {
        return { valid: false, error: "This file type is blocked for security reasons" };
    }
    const estimatedBytes = Math.ceil((base64Part.length * 3) / 4);

    if (kind === "image") {
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
            return { valid: false, error: "Only PNG, JPG, GIF, and WEBP images are allowed" };
        }
        if (estimatedBytes > MAX_IMAGE_BYTES) {
            return { valid: false, error: "Image must be smaller than 5 MB" };
        }
    } else if (kind === "audio") {
        if (!ALLOWED_AUDIO_MIMES.has(mime) && !mime.startsWith("audio/")) {
            return { valid: false, error: "Unsupported audio format" };
        }
        if (mime === "audio/x-executable") {
            return { valid: false, error: "Blocked audio format" };
        }
        if (estimatedBytes > MAX_AUDIO_BYTES) {
            return { valid: false, error: "Voice message must be smaller than 6 MB" };
        }
    } else if (kind === "file") {
        const isGenericStream = mime === "" || mime === "application/octet-stream";
        const allowedByExt = isGenericStream && fileName && SAFE_DOC_EXTENSIONS.test(fileName);
        if (!ALLOWED_DOC_MIMES.has(mime) && !ALLOWED_IMAGE_MIMES.has(mime) && !allowedByExt) {
            return { valid: false, error: "Unsupported or unsafe file type" };
        }
        if (estimatedBytes > MAX_FILE_BYTES) {
            return { valid: false, error: "File must be smaller than 8 MB" };
        }
    }

    return { valid: true, mime, estimatedBytes };
};

export const parseDeviceName = (userAgent = "") => {
    const ua = String(userAgent);
    let os = "Unknown OS";
    if (/windows/i.test(ua)) os = "Windows";
    else if (/macintosh|mac os/i.test(ua)) os = "macOS";
    else if (/android/i.test(ua)) os = "Android";
    else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
    else if (/linux/i.test(ua)) os = "Linux";

    let browser = "Browser";
    if (/edg\//i.test(ua)) browser = "Edge";
    else if (/opr\//i.test(ua)) browser = "Opera";
    else if (/chrome\//i.test(ua)) browser = "Chrome";
    else if (/firefox\//i.test(ua)) browser = "Firefox";
    else if (/safari\//i.test(ua)) browser = "Safari";

    return `${browser} on ${os}`;
};
