import React from "react";

export const ConversationSkeleton = ({ count = 7 }) => (
    <div className="flex flex-col gap-1 px-2 py-2">
        {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl">
                <div className="w-11 h-11 rounded-full skeleton shrink-0" />
                <div className="flex-1 flex flex-col gap-2">
                    <div className="flex justify-between items-center">
                        <div className="h-3.5 w-28 rounded skeleton" />
                        <div className="h-2.5 w-10 rounded skeleton" />
                    </div>
                    <div className="h-3 w-44 rounded skeleton" />
                </div>
            </div>
        ))}
    </div>
);

export const MessageSkeleton = () => (
    <div className="flex flex-col gap-4 p-5">
        {[false, true, false, false, true, false].map((mine, i) => (
            <div key={i} className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                {!mine && <div className="w-7 h-7 rounded-full skeleton shrink-0" />}
                <div
                    className={`rounded-2xl skeleton ${
                        i % 2 === 0 ? "h-12 w-56" : "h-16 w-40"
                    }`}
                />
            </div>
        ))}
    </div>
);
