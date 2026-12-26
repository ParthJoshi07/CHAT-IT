import React, { useContext } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import SettingsPage from "./pages/SettingsPage";
import AdminPage from "./pages/AdminPage";
import { AuthContext } from "../context/AuthContext";

const App = () => {
    const { authUser, authLoading } = useContext(AuthContext);

    if (authLoading) {
        return (
            <div
                className="min-h-screen flex flex-col items-center justify-center gap-4"
                style={{ backgroundColor: "var(--bg-app)" }}
            >
                <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center shadow-lg animate-pulse p-2.5">
                    <img src="/logo.png" alt="Chat It" className="w-full h-full object-contain" />
                </div>
                <p className="text-xs font-medium text-[var(--text-muted)] tracking-wide">
                    Loading Chat It...
                </p>
            </div>
        );
    }

    return (
        <>
            <Toaster
                position="top-center"
                toastOptions={{
                    style: {
                        background: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "12px",
                        fontSize: "13px",
                    },
                }}
            />
            <Routes>
                <Route path="/" element={authUser ? <HomePage /> : <Navigate to="/login" />} />
                <Route path="/login" element={!authUser ? <LoginPage /> : <Navigate to="/" />} />
                <Route path="/profile" element={authUser ? <SettingsPage /> : <Navigate to="/login" />} />
                <Route path="/settings" element={authUser ? <SettingsPage /> : <Navigate to="/login" />} />
                <Route
                    path="/admin"
                    element={
                        authUser && authUser.role === "admin" ? <AdminPage /> : <Navigate to="/" />
                    }
                />
                <Route path="*" element={<Navigate to={authUser ? "/" : "/login"} />} />
            </Routes>
        </>
    );
};

export default App;
