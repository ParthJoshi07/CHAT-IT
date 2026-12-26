import React, { useContext, useMemo, useState } from "react";
import {
    CheckCircle2,
    Eye,
    EyeOff,
    Lock,
    Mail,
    MessageCircle,
    Moon,
    ShieldCheck,
    Sparkles,
    Sun,
    User,
    Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

const LoginPage = () => {
    const { login } = useContext(AuthContext);
    const { resolvedTheme, toggleTheme } = useTheme();

    const [mode, setMode] = useState("login"); // login | signup
    const [fullName, setFullName] = useState("");
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [bio, setBio] = useState("");
    const [showPass, setShowPass] = useState(false);
    const [agreeTerms, setAgreeTerms] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const passwordStrength = useMemo(() => {
        let score = 0;
        if (password.length >= 6) score++;
        if (password.length >= 10) score++;
        if (/[A-Z]/.test(password) && /[0-9]/.test(password)) score++;
        if (/[^A-Za-z0-9]/.test(password)) score++;
        return score;
    }, [password]);

    const strengthLabel = ["", "Weak", "Fair", "Strong", "Very strong"][passwordStrength];
    const strengthColor = ["", "bg-rose-500", "bg-amber-500", "bg-emerald-400", "bg-emerald-500"][passwordStrength];

    const onSubmit = async (e) => {
        e.preventDefault();
        if (mode === "signup" && !agreeTerms) {
            toast.error("Please accept the terms & privacy policy");
            return;
        }
        setSubmitting(true);
        await login(mode, {
            fullName: fullName.trim(),
            username: username.trim() || undefined,
            email: email.trim(),
            password,
            bio: bio.trim() || undefined,
        });
        setSubmitting(false);
    };

    return (
        <div
            className="min-h-screen flex items-center justify-center p-4 sm:p-8 relative overflow-hidden"
            style={{ backgroundColor: "var(--bg-app)" }}
        >
            {/* Pure neutral dark background — no purple wash */}
            {resolvedTheme === "light" && (
                <>
                    <div
                        className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full blur-3xl opacity-20"
                        style={{ background: "radial-gradient(circle, #7c3aed, transparent 70%)" }}
                    />
                    <div
                        className="pointer-events-none absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full blur-3xl opacity-20"
                        style={{ background: "radial-gradient(circle, #2563eb, transparent 70%)" }}
                    />
                </>
            )}

            <button
                onClick={toggleTheme}
                className="absolute top-5 right-5 p-2.5 rounded-xl border surface-border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition cursor-pointer z-20"
                style={{ backgroundColor: "var(--bg-elevated)" }}
                title="Toggle theme"
            >
                {resolvedTheme === "dark" ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
            </button>

            <div
                className="w-full max-w-5xl rounded-3xl border surface-border overflow-hidden grid grid-cols-1 lg:grid-cols-2 relative z-10 animate-pop"
                style={{ backgroundColor: "var(--bg-sidebar)", boxShadow: "var(--shadow-lg)" }}
            >
                {/* Left Brand Showcase */}
                <div
                    className="hidden lg:flex flex-col justify-between p-10 text-white relative overflow-hidden"
                    style={{ background: "linear-gradient(145deg, #6d28d9 0%, #4338ca 48%, #1d4ed8 100%)" }}
                >
                    <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-2xl bg-white shadow-lg flex items-center justify-center p-2 shrink-0">
                            <img src="/logo.png" alt="Chat It" className="w-full h-full object-contain" />
                        </div>
                        <div>
                            <span className="font-display text-2xl font-bold tracking-tight block leading-none">Chat It</span>
                            <span className="text-[11px] text-blue-100/80 font-medium">Modern Messaging</span>
                        </div>
                    </div>

                    <div className="my-12">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-medium mb-5">
                            <Sparkles className="w-3.5 h-3.5" /> Next-gen messaging platform
                        </div>
                        <h1 className="font-display text-4xl font-bold leading-tight mb-4">
                            Conversations built for clarity, speed, and privacy.
                        </h1>
                        <p className="text-sm text-indigo-100/85 leading-relaxed max-w-md">
                            Real-time 1-to-1 and group chats, voice notes, rich media sharing, read receipts, and granular privacy controls — all in one refined workspace.
                        </p>

                        <div className="grid grid-cols-1 gap-3 mt-8">
                            {[
                                { icon: MessageCircle, text: "Instant delivery with typing & read indicators" },
                                { icon: Users, text: "Groups with admin permissions & shared media" },
                                { icon: ShieldCheck, text: "JWT-authenticated sockets, rate limiting & session control" },
                            ].map((item, i) => (
                                <div key={i} className="flex items-center gap-3 text-sm text-white/90">
                                    <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                                        <item.icon className="w-4 h-4" />
                                    </div>
                                    <span>{item.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <p className="text-xs text-indigo-200/75">
                        © {new Date().getFullYear()} Chat It. Secure messaging across web & mobile.
                    </p>
                </div>

                {/* Right Form */}
                <div className="p-7 sm:p-11 flex flex-col justify-center">
                    <div className="lg:hidden flex items-center gap-3 mb-6">
                        <div className="w-12 h-12 rounded-2xl bg-white shadow-md flex items-center justify-center p-1.5 shrink-0">
                            <img src="/logo.png" alt="Chat It" className="w-full h-full object-contain" />
                        </div>
                        <div>
                            <span className="font-display text-xl font-bold text-[var(--text-primary)] block leading-tight">Chat It</span>
                            <span className="text-[11px] text-[var(--text-muted)]">Modern Messaging</span>
                        </div>
                    </div>

                    <div className="mb-6">
                        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
                            {mode === "login" ? "Welcome back" : "Create your account"}
                        </h2>
                        <p className="text-sm text-[var(--text-secondary)] mt-1">
                            {mode === "login"
                                ? "Sign in to continue your conversations."
                                : "Join Chat It in seconds and start messaging."}
                        </p>
                    </div>

                    {/* Segmented toggle */}
                    <div className="grid grid-cols-2 p-1 rounded-xl border surface-border mb-6" style={{ backgroundColor: "var(--bg-input)" }}>
                        {[
                            { id: "login", label: "Sign In" },
                            { id: "signup", label: "Sign Up" },
                        ].map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setMode(t.id)}
                                className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                    mode === t.id
                                        ? "text-white shadow-sm"
                                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                }`}
                                style={mode === t.id ? { background: "var(--accent-gradient)" } : undefined}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
                        {mode === "signup" && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border surface-border focus-within:border-indigo-500 transition" style={{ backgroundColor: "var(--bg-input)" }}>
                                    <User className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                                    <input
                                        type="text"
                                        required
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        placeholder="Full name"
                                        className="bg-transparent outline-none text-sm flex-1 min-w-0 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                                    />
                                </div>
                                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border surface-border focus-within:border-indigo-500 transition" style={{ backgroundColor: "var(--bg-input)" }}>
                                    <span className="text-xs text-[var(--text-muted)] font-semibold">@</span>
                                    <input
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        placeholder="username (optional)"
                                        className="bg-transparent outline-none text-sm flex-1 min-w-0 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                                    />
                                </div>
                            </div>
                        )}

                        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border surface-border focus-within:border-indigo-500 transition" style={{ backgroundColor: "var(--bg-input)" }}>
                            <Mail className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                            <input
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Email address"
                                className="bg-transparent outline-none text-sm flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                        </div>

                        <div>
                            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border surface-border focus-within:border-indigo-500 transition" style={{ backgroundColor: "var(--bg-input)" }}>
                                <Lock className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                                <input
                                    type={showPass ? "text" : "password"}
                                    required
                                    minLength={6}
                                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Password"
                                    className="bg-transparent outline-none text-sm flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPass((v) => !v)}
                                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                                    aria-label="Toggle password visibility"
                                >
                                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>

                            {mode === "signup" && password.length > 0 && (
                                <div className="mt-2 flex items-center gap-2">
                                    <div className="flex-1 flex gap-1">
                                        {[1, 2, 3, 4].map((lvl) => (
                                            <div
                                                key={lvl}
                                                className={`h-1 flex-1 rounded-full transition ${
                                                    passwordStrength >= lvl ? strengthColor : "bg-[var(--border-strong)]"
                                                }`}
                                            />
                                        ))}
                                    </div>
                                    <span className="text-[11px] text-[var(--text-muted)]">{strengthLabel}</span>
                                </div>
                            )}
                        </div>

                        {mode === "signup" && (
                            <>
                                <textarea
                                    rows={2}
                                    value={bio}
                                    onChange={(e) => setBio(e.target.value)}
                                    maxLength={280}
                                    placeholder="Short bio (optional)..."
                                    className="w-full px-3.5 py-2.5 rounded-xl border surface-border outline-none focus:border-indigo-500 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
                                    style={{ backgroundColor: "var(--bg-input)" }}
                                />
                                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={agreeTerms}
                                        onChange={(e) => setAgreeTerms(e.target.checked)}
                                        className="accent-indigo-500 w-4 h-4 rounded"
                                    />
                                    <span>I agree to the Terms of Use & Privacy Policy.</span>
                                </label>
                            </>
                        )}

                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-2 py-3 rounded-xl text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.99] cursor-pointer shadow-lg disabled:opacity-60 flex items-center justify-center gap-2"
                            style={{ background: "var(--accent-gradient)" }}
                        >
                            <CheckCircle2 className="w-4 h-4" />
                            {submitting
                                ? mode === "login"
                                    ? "Signing in..."
                                    : "Creating account..."
                                : mode === "login"
                                ? "Sign In"
                                : "Create Account"}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
