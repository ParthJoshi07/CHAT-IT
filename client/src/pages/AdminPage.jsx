import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Activity,
    ArrowLeft,
    Ban,
    CheckCircle2,
    Flag,
    MessageSquare,
    Search,
    Shield,
    Users,
} from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../components/Avatar";
import { AuthContext } from "../../context/AuthContext";
import { formatDuration } from "../lib/utils";

const AdminPage = () => {
    const navigate = useNavigate();
    const { axios, authUser } = useContext(AuthContext);

    const [tab, setTab] = useState("overview");
    const [stats, setStats] = useState(null);
    const [health, setHealth] = useState(null);
    const [users, setUsers] = useState([]);
    const [reports, setReports] = useState([]);
    const [userSearch, setUserSearch] = useState("");
    const [loading, setLoading] = useState(true);

    const loadAll = async () => {
        setLoading(true);
        try {
            const [sRes, hRes, uRes, rRes] = await Promise.all([
                axios.get("/api/admin/stats"),
                axios.get("/api/admin/health"),
                axios.get("/api/admin/users"),
                axios.get("/api/admin/reports"),
            ]);
            if (sRes.data.success) setStats(sRes.data.stats);
            if (hRes.data.success) setHealth(hRes.data.health);
            if (uRes.data.success) setUsers(uRes.data.users || []);
            if (rRes.data.success) setReports(rRes.data.reports || []);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Admin access denied");
            navigate("/");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (authUser?.role !== "admin") {
            navigate("/");
            return;
        }
        loadAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleSuspend = async (u) => {
        try {
            const { data } = await axios.put(`/api/admin/users/${u._id}/suspend`, {
                suspend: !u.isSuspended,
                reason: !u.isSuspended ? "Suspended by administrator" : "",
            });
            if (data.success) {
                setUsers((prev) => prev.map((x) => (x._id === u._id ? { ...x, isSuspended: data.user.isSuspended } : x)));
                toast.success(data.message);
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Action failed");
        }
    };

    const handleReportStatus = async (reportId, status) => {
        try {
            const { data } = await axios.put(`/api/admin/reports/${reportId}`, { status });
            if (data.success) {
                setReports((prev) => prev.map((r) => (r._id === reportId ? { ...r, status } : r)));
                toast.success("Report updated");
            }
        } catch {
            toast.error("Failed to update report");
        }
    };

    const filteredUsers = users.filter((u) => {
        const q = userSearch.trim().toLowerCase();
        if (!q) return true;
        return u.fullName?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
    });

    return (
        <div className="min-h-screen p-4 sm:p-8" style={{ backgroundColor: "var(--bg-app)" }}>
            <div className="max-w-6xl mx-auto">
                <div className="flex items-center justify-between mb-6">
                    <button
                        onClick={() => navigate("/")}
                        className="flex items-center gap-2 px-3.5 py-2 rounded-xl border surface-border text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ backgroundColor: "var(--bg-sidebar)" }}
                    >
                        <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <h1 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
                        <Shield className="w-5 h-5 text-amber-500" /> Admin & Moderation
                    </h1>
                    <button
                        onClick={loadAll}
                        className="px-3.5 py-2 rounded-xl border surface-border text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ backgroundColor: "var(--bg-sidebar)" }}
                    >
                        Refresh
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 mb-5">
                    {[
                        { id: "overview", label: "Overview", icon: Activity },
                        { id: "users", label: `Users (${users.length})`, icon: Users },
                        { id: "reports", label: `Reports (${stats?.pendingReports || 0} pending)`, icon: Flag },
                    ].map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTab(t.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
                                tab === t.id
                                    ? "text-white"
                                    : "border surface-border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                            }`}
                            style={{ background: tab === t.id ? "var(--accent-gradient)" : "var(--bg-sidebar)" }}
                        >
                            <t.icon className="w-3.5 h-3.5" /> {t.label}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="p-16 text-center text-sm text-[var(--text-muted)]">Loading admin console...</div>
                ) : (
                    <>
                        {tab === "overview" && (
                            <div className="flex flex-col gap-6">
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                    {[
                                        { label: "Total Users", value: stats?.totalUsers ?? 0, sub: `+${stats?.newUsers24h ?? 0} today`, icon: Users, color: "text-indigo-400" },
                                        { label: "Online Now", value: stats?.onlineNow ?? 0, sub: "Active sockets", icon: Activity, color: "text-emerald-400" },
                                        { label: "Total Messages", value: stats?.totalMessages ?? 0, sub: `${stats?.messages24h ?? 0} last 24h`, icon: MessageSquare, color: "text-violet-400" },
                                        { label: "Pending Reports", value: stats?.pendingReports ?? 0, sub: `${stats?.totalGroups ?? 0} groups`, icon: Flag, color: "text-amber-400" },
                                    ].map((card, i) => (
                                        <div key={i} className="p-5 rounded-2xl border surface-border" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                                            <div className="flex items-center justify-between mb-3">
                                                <span className="text-xs text-[var(--text-secondary)]">{card.label}</span>
                                                <card.icon className={`w-4 h-4 ${card.color}`} />
                                            </div>
                                            <p className="font-display text-2xl font-bold text-[var(--text-primary)]">{card.value}</p>
                                            <p className="text-[11px] text-[var(--text-muted)] mt-1">{card.sub}</p>
                                        </div>
                                    ))}
                                </div>

                                {health && (
                                    <div className="p-5 rounded-2xl border surface-border" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                                        <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-2">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-400" /> System Health
                                        </h3>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                                            <div><p className="text-[var(--text-muted)]">Database</p><p className="font-semibold text-emerald-400 capitalize">{health.db}</p></div>
                                            <div><p className="text-[var(--text-muted)]">Uptime</p><p className="font-semibold text-[var(--text-primary)]">{formatDuration(health.uptimeSeconds)}</p></div>
                                            <div><p className="text-[var(--text-muted)]">Memory (RSS)</p><p className="font-semibold text-[var(--text-primary)]">{health.memoryMB} MB</p></div>
                                            <div><p className="text-[var(--text-muted)]">Node</p><p className="font-semibold text-[var(--text-primary)]">{health.nodeVersion}</p></div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {tab === "users" && (
                            <div className="rounded-2xl border surface-border overflow-hidden" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                                <div className="p-4 border-b surface-border">
                                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl max-w-sm" style={{ backgroundColor: "var(--bg-input)" }}>
                                        <Search className="w-4 h-4 text-[var(--text-muted)]" />
                                        <input
                                            value={userSearch}
                                            onChange={(e) => setUserSearch(e.target.value)}
                                            placeholder="Search users..."
                                            className="bg-transparent outline-none text-xs flex-1 text-[var(--text-primary)]"
                                        />
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b surface-border text-[var(--text-muted)]">
                                            <tr>
                                                <th className="p-3.5">User</th>
                                                <th className="p-3.5">Email</th>
                                                <th className="p-3.5">Role</th>
                                                <th className="p-3.5">Status</th>
                                                <th className="p-3.5 text-right">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredUsers.map((u) => (
                                                <tr key={u._id} className="border-b surface-border last:border-0 hover:bg-[var(--bg-hover)]">
                                                    <td className="p-3.5 flex items-center gap-2.5">
                                                        <Avatar src={u.profilePic} name={u.fullName} size="xs" online={u.isOnline} />
                                                        <span className="font-medium text-[var(--text-primary)]">{u.fullName}</span>
                                                    </td>
                                                    <td className="p-3.5 text-[var(--text-secondary)]">{u.email}</td>
                                                    <td className="p-3.5 capitalize">{u.role}</td>
                                                    <td className="p-3.5">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${u.isSuspended ? "bg-rose-500/15 text-rose-400" : "bg-emerald-500/15 text-emerald-400"}`}>
                                                            {u.isSuspended ? "Suspended" : "Active"}
                                                        </span>
                                                    </td>
                                                    <td className="p-3.5 text-right">
                                                        {u._id !== authUser._id && (
                                                            <button
                                                                onClick={() => handleSuspend(u)}
                                                                className={`px-3 py-1 rounded-lg font-medium cursor-pointer inline-flex items-center gap-1 ${
                                                                    u.isSuspended
                                                                        ? "bg-emerald-500/15 text-emerald-400"
                                                                        : "bg-rose-500/15 text-rose-400"
                                                                }`}
                                                            >
                                                                <Ban className="w-3 h-3" /> {u.isSuspended ? "Reinstate" : "Suspend"}
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {tab === "reports" && (
                            <div className="flex flex-col gap-3">
                                {reports.length === 0 ? (
                                    <div className="p-12 text-center text-xs text-[var(--text-muted)] rounded-2xl border surface-border" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                                        No reports submitted.
                                    </div>
                                ) : (
                                    reports.map((r) => (
                                        <div key={r._id} className="p-4 rounded-2xl border surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={{ backgroundColor: "var(--bg-sidebar)" }}>
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-500/15 text-amber-400">
                                                        {r.reason}
                                                    </span>
                                                    <span className="text-[11px] text-[var(--text-muted)]">status: {r.status}</span>
                                                </div>
                                                <p className="text-xs text-[var(--text-primary)]">
                                                    <strong>{r.reporterId?.fullName || "User"}</strong> reported{" "}
                                                    <strong>{r.reportedUserId?.fullName || r.reportedGroupId?.name || "content"}</strong>
                                                </p>
                                                {r.details && <p className="text-xs text-[var(--text-secondary)] mt-1">{r.details}</p>}
                                            </div>
                                            <div className="flex gap-2 shrink-0">
                                                <button onClick={() => handleReportStatus(r._id, "dismissed")} className="px-3 py-1.5 rounded-lg text-xs border surface-border hover:bg-[var(--bg-hover)] cursor-pointer">
                                                    Dismiss
                                                </button>
                                                <button onClick={() => handleReportStatus(r._id, "action_taken")} className="px-3 py-1.5 rounded-lg text-xs bg-indigo-500 text-white cursor-pointer">
                                                    Mark Resolved
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default AdminPage;
