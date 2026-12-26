import { createContext, useContext, useEffect, useState } from "react";

export const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
    const [theme, setThemeState] = useState(() => localStorage.getItem("chatit_theme") || "dark");
    const [wallpaper, setWallpaperState] = useState(() => localStorage.getItem("chatit_wallpaper") || "default");

    const resolvedTheme =
        theme === "system"
            ? window.matchMedia?.("(prefers-color-scheme: light)").matches
                ? "light"
                : "dark"
            : theme;

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", resolvedTheme);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            meta.setAttribute("content", resolvedTheme === "dark" ? "#0d0d0d" : "#eef2f7");
        }
    }, [resolvedTheme]);

    const setTheme = (next) => {
        setThemeState(next);
        localStorage.setItem("chatit_theme", next);
    };

    const toggleTheme = () => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
    };

    const setWallpaper = (next) => {
        setWallpaperState(next);
        localStorage.setItem("chatit_wallpaper", next);
    };

    return (
        <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme, wallpaper, setWallpaper }}>
            {children}
        </ThemeContext.Provider>
    );
};
