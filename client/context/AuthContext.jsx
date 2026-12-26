import { createContext, useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { io } from "socket.io-client";

const backendUrl = import.meta.env.VITE_BACKEND_URL || "";
axios.defaults.baseURL = backendUrl;

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [token, setToken] = useState(() => localStorage.getItem("token"));
    const [authUser, setAuthUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [sessionId, setSessionId] = useState(null);
    const [onlineUsers, setOnlineUsers] = useState([]);
    const [socket, setSocket] = useState(null);
    const [socketStatus, setSocketStatus] = useState("disconnected"); // connected | connecting | disconnected
    const socketRef = useRef(null);

    const disconnectSocket = useCallback(() => {
        if (socketRef.current) {
            socketRef.current.removeAllListeners();
            socketRef.current.disconnect();
            socketRef.current = null;
            setSocket(null);
            setSocketStatus("disconnected");
        }
    }, []);

    const connectSocket = useCallback(
        (userData, authToken) => {
            if (!userData || !authToken) return;
            if (socketRef.current) {
                socketRef.current.removeAllListeners();
                socketRef.current.disconnect();
            }

            setSocketStatus("connecting");
            const newSocket = io(backendUrl || window.location.origin, {
                auth: { token: authToken },
                transports: ["websocket", "polling"],
                reconnection: true,
                reconnectionAttempts: 15,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 8000,
            });

            newSocket.on("connect", () => setSocketStatus("connected"));
            newSocket.on("disconnect", () => setSocketStatus("disconnected"));
            newSocket.on("connect_error", () => setSocketStatus("disconnected"));
            newSocket.io.on("reconnect_attempt", () => setSocketStatus("connecting"));

            newSocket.on("getOnlineUsers", (userIds) => {
                setOnlineUsers(Array.isArray(userIds) ? userIds : []);
            });

            socketRef.current = newSocket;
            setSocket(newSocket);
        },
        []
    );

    const applyToken = (newToken) => {
        if (newToken) {
            axios.defaults.headers.common["token"] = newToken;
            axios.defaults.headers.common["Authorization"] = `Bearer ${newToken}`;
            localStorage.setItem("token", newToken);
            setToken(newToken);
        } else {
            delete axios.defaults.headers.common["token"];
            delete axios.defaults.headers.common["Authorization"];
            localStorage.removeItem("token");
            setToken(null);
        }
    };

    const checkAuth = useCallback(async () => {
        const stored = localStorage.getItem("token");
        if (!stored) {
            setAuthLoading(false);
            return;
        }
        axios.defaults.headers.common["token"] = stored;
        axios.defaults.headers.common["Authorization"] = `Bearer ${stored}`;
        try {
            const { data } = await axios.get("/api/auth/check");
            if (data.success && data.user) {
                setAuthUser(data.user);
                setSessionId(data.sessionId || null);
                connectSocket(data.user, stored);
            } else {
                applyToken(null);
                setAuthUser(null);
            }
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                applyToken(null);
                setAuthUser(null);
            }
        } finally {
            setAuthLoading(false);
        }
    }, [connectSocket]);

    const login = async (state, credentials) => {
        try {
            const { data } = await axios.post(`/api/auth/${state}`, credentials);
            if (data.success) {
                applyToken(data.token);
                setAuthUser(data.userData);
                setSessionId(data.sessionId || null);
                connectSocket(data.userData, data.token);
                toast.success(data.message || "Welcome!");
                return { success: true };
            }
            toast.error(data.message || "Authentication failed");
            return { success: false, message: data.message };
        } catch (error) {
            const msg = error?.response?.data?.message || error.message || "Authentication failed";
            toast.error(msg);
            return { success: false, message: msg };
        }
    };

    const logout = async () => {
        try {
            await axios.post("/api/auth/logout");
        } catch {
            // proceed with local logout even if network failed
        }
        disconnectSocket();
        applyToken(null);
        setAuthUser(null);
        setSessionId(null);
        setOnlineUsers([]);
        toast.success("Logged out successfully");
    };

    const updateProfile = async (body) => {
        try {
            const { data } = await axios.put("/api/auth/update-profile", body);
            if (data.success) {
                setAuthUser(data.user);
                toast.success("Profile updated");
                return { success: true, user: data.user };
            }
            toast.error(data.message || "Update failed");
            return { success: false };
        } catch (error) {
            toast.error(error?.response?.data?.message || error.message);
            return { success: false };
        }
    };

    const updatePreferences = async (body, { silent = false } = {}) => {
        try {
            const { data } = await axios.put("/api/auth/preferences", body);
            if (data.success) {
                setAuthUser(data.user);
                if (!silent) toast.success("Preferences saved");
                return { success: true };
            }
        } catch (error) {
            if (!silent) toast.error(error?.response?.data?.message || error.message);
        }
        return { success: false };
    };

    const toggleChatFlag = async (action, chatKey) => {
        try {
            const { data } = await axios.post(`/api/auth/${action}`, { chatKey });
            if (data.success) {
                const fieldMap = { pin: "pinnedChats", archive: "archivedChats", mute: "mutedChats" };
                const field = fieldMap[action];
                setAuthUser((prev) => (prev ? { ...prev, [field]: data[field] } : prev));
                toast.success(data.message);
                return data.active;
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Action failed");
        }
        return null;
    };

    const setDisappearing = async (chatKey, seconds) => {
        try {
            const { data } = await axios.put("/api/auth/disappearing", { chatKey, seconds });
            if (data.success) {
                setAuthUser(data.user);
                toast.success(seconds === 0 ? "Disappearing messages off" : "Timer updated");
                return true;
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to update timer");
        }
        return false;
    };

    const blockUser = async (userId) => {
        try {
            const { data } = await axios.post(`/api/auth/block/${userId}`);
            if (data.success) {
                setAuthUser(data.user);
                toast.success("User blocked");
                return true;
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to block user");
        }
        return false;
    };

    const unblockUser = async (userId) => {
        try {
            const { data } = await axios.delete(`/api/auth/block/${userId}`);
            if (data.success) {
                setAuthUser(data.user);
                toast.success("User unblocked");
                return true;
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to unblock user");
        }
        return false;
    };

    useEffect(() => {
        checkAuth();
        return () => disconnectSocket();
    }, [checkAuth, disconnectSocket]);

    return (
        <AuthContext.Provider
            value={{
                axios,
                token,
                authUser,
                setAuthUser,
                authLoading,
                sessionId,
                setSessionId,
                onlineUsers,
                socket,
                socketStatus,
                login,
                logout,
                updateProfile,
                updatePreferences,
                toggleChatFlag,
                setDisappearing,
                blockUser,
                unblockUser,
                applyToken,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};
