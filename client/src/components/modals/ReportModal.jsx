import React, { useContext, useState } from "react";
import { Flag, X } from "lucide-react";
import toast from "react-hot-toast";
import { AuthContext } from "../../../context/AuthContext";

const REASONS = [
    { id: "spam", label: "Spam or unwanted messages" },
    { id: "harassment", label: "Harassment or bullying" },
    { id: "inappropriate", label: "Inappropriate content" },
    { id: "impersonation", label: "Impersonation" },
    { id: "scam", label: "Scam or fraud" },
    { id: "other", label: "Other" },
];

const ReportModal = ({ target, onClose }) => {
    const { axios } = useContext(AuthContext);
    const [reason, setReason] = useState("spam");
    const [details, setDetails] = useState("");
    const [loading, setLoading] = useState(false);

    if (!target) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const { data } = await axios.post("/api/reports", {
                reportedUserId: target.userId,
                reportedMessageId: target.messageId,
                reportedGroupId: target.groupId,
                reason,
                details: details.trim(),
            });
            if (data.success) {
                toast.success(data.message || "Report submitted");
                onClose();
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to submit report");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border surface-border overflow-hidden animate-pop"
                style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b surface-border">
                    <div className="flex items-center gap-2 text-rose-500">
                        <Flag className="w-4 h-4" />
                        <h3 className="font-semibold text-[var(--text-primary)]">Report {target.label || "content"}</h3>
                    </div>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 flex flex-col gap-3">
                    <p className="text-xs text-[var(--text-secondary)]">Select a reason for reporting:</p>
                    <div className="flex flex-col gap-1.5">
                        {REASONS.map((r) => (
                            <label
                                key={r.id}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                                    reason === r.id
                                        ? "border-indigo-500 bg-indigo-500/10 text-[var(--text-primary)]"
                                        : "surface-border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="reason"
                                    checked={reason === r.id}
                                    onChange={() => setReason(r.id)}
                                    className="accent-indigo-500"
                                />
                                {r.label}
                            </label>
                        ))}
                    </div>
                    <textarea
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                        rows={3}
                        maxLength={1000}
                        placeholder="Additional details (optional)..."
                        className="w-full p-3 rounded-xl text-xs border surface-border outline-none focus:border-indigo-500 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
                        style={{ backgroundColor: "var(--bg-input)" }}
                    />
                </div>

                <div className="px-5 py-3.5 border-t surface-border flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer">
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={loading}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500 hover:bg-rose-600 text-white cursor-pointer disabled:opacity-50"
                    >
                        {loading ? "Submitting..." : "Submit Report"}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ReportModal;
