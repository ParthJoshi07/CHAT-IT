import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Cloudinary rejects data URLs with extra MIME params like ";codecs=opus"
// e.g. "data:audio/webm;codecs=opus;base64,..." -> "data:audio/webm;base64,..."
export const normalizeDataUrl = (dataUrl) => {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return dataUrl;
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return dataUrl;
    const header = dataUrl.slice(5, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    const mime = header.split(";")[0].trim().toLowerCase();
    const isBase64 = header.toLowerCase().includes(";base64");
    return `data:${mime}${isBase64 ? ";base64" : ""},${payload}`;
};

export const uploadMedia = async (dataUrl, { folder = "chat-it", resourceType = "auto", fileName } = {}) => {
    const cleanSource = normalizeDataUrl(dataUrl);
    const options = {
        folder,
        resource_type: resourceType,
    };
    if (fileName) {
        const safeBase = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
        options.public_id = `${Date.now()}_${safeBase}`;
    }
    return cloudinary.uploader.upload(cleanSource, options);
};

export default cloudinary;
