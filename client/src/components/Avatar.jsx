import React from "react";
import { Users } from "lucide-react";
import { getAvatarGradient, getInitials } from "../lib/utils";

const SIZES = {
    xs: "w-7 h-7 text-[10px]",
    sm: "w-9 h-9 text-xs",
    md: "w-11 h-11 text-sm",
    lg: "w-14 h-14 text-base",
    xl: "w-20 h-20 text-xl",
    "2xl": "w-24 h-24 text-2xl",
};

const DOT_SIZES = {
    xs: "w-2 h-2 border",
    sm: "w-2.5 h-2.5 border-2",
    md: "w-3 h-3 border-2",
    lg: "w-3.5 h-3.5 border-2",
    xl: "w-4 h-4 border-2",
    "2xl": "w-5 h-5 border-2",
};

const Avatar = ({
    src,
    name = "?",
    size = "md",
    online = false,
    isGroup = false,
    className = "",
    onClick,
}) => {
    const dim = SIZES[size] || SIZES.md;
    const dotDim = DOT_SIZES[size] || DOT_SIZES.md;

    return (
        <div
            onClick={onClick}
            className={`relative shrink-0 select-none ${dim} ${onClick ? "cursor-pointer" : ""} ${className}`}
        >
            {src ? (
                <img
                    src={src}
                    alt={name}
                    loading="lazy"
                    className="w-full h-full rounded-full object-cover border surface-border"
                />
            ) : (
                <div
                    className="w-full h-full rounded-full flex items-center justify-center text-white font-semibold tracking-wide"
                    style={{ background: getAvatarGradient(name || "chat") }}
                >
                    {isGroup ? <Users className="w-[46%] h-[46%]" /> : getInitials(name)}
                </div>
            )}
            {online && !isGroup && (
                <span
                    className={`absolute bottom-0 right-0 rounded-full bg-emerald-500 online-ring ${dotDim}`}
                    style={{ borderColor: "var(--bg-sidebar)" }}
                    title="Online"
                />
            )}
        </div>
    );
};

export default Avatar;
