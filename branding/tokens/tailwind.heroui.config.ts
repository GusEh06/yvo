// tailwind.config.ts — HeroUI
import { heroui } from "@heroui/react";
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}", "./node_modules/@heroui/theme/dist/**/*.js"],
  darkMode: "class",
  plugins: [heroui({
    layout: { radius: { small: "8px", medium: "12px", large: "16px" }, fontSize: { medium: "1rem" } },
    themes: {
      light: { colors: {
        background: "#FFF4F7", foreground: "#2A1230",
        content1: "#FFFFFF", divider: "#FBD1E1",
        primary:   { DEFAULT: "#CC2C73", foreground: "#FFFFFF" },
        secondary: { DEFAULT: "#FF9A3D", foreground: "#2A1230" },
        success:   { DEFAULT: "#14B8A6", foreground: "#2A1230" },
        danger:    { DEFAULT: "#B3261E", foreground: "#FFFFFF" },
        focus: "#E8317F",
      }},
      dark: { colors: {
        background: "#0B1224", foreground: "#FFF4F7",
        content1: "#121B31", divider: "#26334F",
        primary:   { DEFAULT: "#FF5C9E", foreground: "#0B1224" },
        secondary: { DEFAULT: "#FF9A3D", foreground: "#0B1224" },
        success:   { DEFAULT: "#14B8A6", foreground: "#0B1224" },
        danger:    { DEFAULT: "#FF9B91", foreground: "#0B1224" },
        focus: "#FF5C9E",
      }},
    },
  })],
};