import { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";
import {
  applyThemeConfigToDocument,
  DEFAULT_THEME_CONFIG,
  fetchThemeConfig,
  readCachedThemeConfig,
  type ThemeConfig,
} from "@/lib/themeConfig";

type Theme = "dark" | "light";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  themeConfig: ThemeConfig;
  setThemeConfig: (config: ThemeConfig) => void;
  isThemeLoaded: boolean;
};

const initialState: ThemeProviderState = {
  theme: "light",
  setTheme: () => null,
  toggleTheme: () => null,
  themeConfig: DEFAULT_THEME_CONFIG,
  setThemeConfig: () => null,
  isThemeLoaded: false,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = "light",
  storageKey = "xplowing-theme",
  ...props
}: ThemeProviderProps) {
  const [themeConfig, setThemeConfigState] = useState<ThemeConfig>(() => readCachedThemeConfig());
  const [isThemeLoaded, setIsThemeLoaded] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem("wings_theme_config_v1"));
    } catch {
      return false;
    }
  });

  const [theme, setThemeState] = useState<Theme>(() => {
    const cached = readCachedThemeConfig();
    if (!cached.allowUserToggle) {
      localStorage.removeItem(storageKey);
      return cached.defaultMode || defaultTheme;
    }
    const stored = localStorage.getItem(storageKey);
    if (stored === "dark" || stored === "light") return stored;
    return cached.defaultMode || defaultTheme;
  });

  useEffect(() => {
    let active = true;
    fetchThemeConfig().then(({ config }) => {
      if (!active) return;
      setThemeConfigState(config);
      setIsThemeLoaded(true);
      if (!config.allowUserToggle) {
        localStorage.removeItem(storageKey);
        setThemeState(config.defaultMode);
        return;
      }
      const stored = localStorage.getItem(storageKey);
      if (!stored) {
        setThemeState(config.defaultMode);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useLayoutEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark", "dark-green");
    root.classList.add(theme);
    applyThemeConfigToDocument(themeConfig, theme);
  }, [theme, themeConfig]);

  const setThemeConfig = (nextConfig: ThemeConfig) => {
    setThemeConfigState(nextConfig);
    if (!nextConfig.allowUserToggle) {
      localStorage.removeItem(storageKey);
      setThemeState(nextConfig.defaultMode);
    }
  };

  const setTheme = (nextTheme: Theme) => {
    localStorage.setItem(storageKey, nextTheme);
    setThemeState(nextTheme);
  };

  const toggleTheme = () => {
    if (!themeConfig.allowUserToggle) return;
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const value: ThemeProviderState = {
    theme,
    setTheme,
    toggleTheme,
    themeConfig,
    setThemeConfig,
    isThemeLoaded,
  };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
