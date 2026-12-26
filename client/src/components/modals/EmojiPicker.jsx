import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";

const CATEGORIES = {
    Smileys: [
        "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "😉",
        "😌", "😍", "🥰", "😘", "😋", "😛", "🤪", "🤨", "🧐", "🤓", "😎", "🥳",
        "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "😣", "😖", "😫", "😩", "🥺",
        "😢", "😭", "😤", "😠", "😡", "🤯", "😳", "🥵", "🥶", "😱", "😨", "🤔",
        "🤭", "🤫", "🤥", "😶", "😐", "😑", "🙄", "😬", "😴", "🤤", "🤢", "🤧",
    ],
    Gestures: [
        "👍", "👎", "👌", "🤌", "🤏", "✌️", "🤞", "🤟", "🤘", "🤙", "👈", "👉",
        "👆", "👇", "☝️", "✋", "🤚", "🖐️", "🖖", "👋", "👏", "🙌", "👐", "🤲",
        "🙏", "🤝", "💪", "🦾", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍",
        "💔", "❣️", "💕", "💖", "💗", "💯", "🔥", "✨", "🎉", "🎊", "🚀", "⭐",
    ],
    Objects: [
        "💬", "💡", "📌", "📎", "📁", "📄", "📷", "🎥", "🎤", "🎧", "🎵", "🎶",
        "💻", "📱", "⌨️", "🖥️", "⏰", "📅", "🔒", "🔑", "🛡️", "⚙️", "☕", "🍕",
        "🍔", "🍟", "🍦", "🎂", "🍺", "🥂", "⚽", "🏀", "🎮", "🎯", "🏆", "💎",
    ],
};

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

const EmojiPicker = ({ onSelect, onClose, compact = false }) => {
    const [tab, setTab] = useState("Smileys");
    const [query, setQuery] = useState("");

    const emojis = useMemo(() => {
        if (query.trim()) {
            return Object.values(CATEGORIES).flat();
        }
        return CATEGORIES[tab] || [];
    }, [tab, query]);

    return (
        <div
            className="rounded-2xl border surface-border shadow-2xl animate-pop overflow-hidden flex flex-col"
            style={{
                backgroundColor: "var(--bg-elevated)",
                width: compact ? "260px" : "300px",
                boxShadow: "var(--shadow-lg)",
            }}
            onClick={(e) => e.stopPropagation()}
        >
            <div className="p-2 border-b surface-border flex items-center gap-2">
                <div
                    className="flex items-center gap-1.5 flex-1 px-2.5 py-1.5 rounded-lg"
                    style={{ backgroundColor: "var(--bg-input)" }}
                >
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Browse emojis..."
                        className="bg-transparent text-xs outline-none flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                </div>
            </div>

            {!query && (
                <div className="flex border-b surface-border px-2 pt-1.5 gap-1">
                    {Object.keys(CATEGORIES).map((name) => (
                        <button
                            key={name}
                            type="button"
                            onClick={() => setTab(name)}
                            className={`flex-1 text-[11px] font-medium py-1.5 rounded-t-lg transition cursor-pointer ${
                                tab === name
                                    ? "text-indigo-500 border-b-2 border-indigo-500"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                        >
                            {name}
                        </button>
                    ))}
                </div>
            )}

            <div className="grid grid-cols-7 gap-1 p-2.5 max-h-[210px] overflow-y-auto custom-scroll">
                {emojis.map((emoji, idx) => (
                    <button
                        key={`${emoji}-${idx}`}
                        type="button"
                        onClick={() => {
                            onSelect(emoji);
                            if (compact && onClose) onClose();
                        }}
                        className="text-xl h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] transition cursor-pointer"
                    >
                        {emoji}
                    </button>
                ))}
            </div>
        </div>
    );
};

export default EmojiPicker;
