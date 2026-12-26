import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { formatDuration } from "../lib/utils";

const AudioPlayer = ({ src, duration = 0, isMine = false }) => {
    const audioRef = useRef(null);
    const [playing, setPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [total, setTotal] = useState(duration || 0);

    useEffect(() => {
        setTotal(duration || 0);
    }, [duration]);

    const toggle = () => {
        const el = audioRef.current;
        if (!el) return;
        if (playing) {
            el.pause();
        } else {
            el.play().catch(() => {});
        }
    };

    const seek = (e) => {
        const el = audioRef.current;
        if (!el || !total) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        el.currentTime = ratio * total;
        setCurrentTime(el.currentTime);
    };

    const progress = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;

    return (
        <div className="flex items-center gap-3 min-w-[210px] max-w-[260px] py-0.5">
            <audio
                ref={audioRef}
                src={src}
                preload="metadata"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                    setPlaying(false);
                    setCurrentTime(0);
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => {
                    if (isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                        setTotal(e.currentTarget.duration);
                    }
                }}
            />
            <button
                type="button"
                onClick={toggle}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                    isMine ? "bg-white/25 hover:bg-white/35 text-white" : "bg-indigo-500 hover:bg-indigo-600 text-white"
                }`}
                aria-label={playing ? "Pause voice message" : "Play voice message"}
            >
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <div className="flex-1 flex flex-col gap-1.5">
                <div
                    onClick={seek}
                    className={`h-2 rounded-full overflow-hidden cursor-pointer relative ${
                        isMine ? "bg-white/25" : "bg-slate-500/25"
                    }`}
                >
                    <div
                        className={`h-full rounded-full transition-all duration-100 ${
                            isMine ? "bg-white" : "bg-indigo-500"
                        }`}
                        style={{ width: `${progress}%` }}
                    />
                </div>
                <div
                    className={`flex justify-between text-[10px] tabular-nums ${
                        isMine ? "text-white/80" : "text-[var(--text-muted)]"
                    }`}
                >
                    <span>{formatDuration(playing ? currentTime : 0)}</span>
                    <span>{formatDuration(total)}</span>
                </div>
            </div>
        </div>
    );
};

export default AudioPlayer;
