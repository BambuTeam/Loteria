import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: [
          "var(--font-display)",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "sans-serif",
        ],
        sans: [
          "var(--font-sans)",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        tritech: {
          navy: "#022C70",
          royal: "#1D4ED8",
          bright: "#3866F2",
          emerald: "#15AE83",
        },
        fuchs: {
          red: "#D9232E",
          dark: "#B91C1C",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F8FAFC",
          muted: "#F1F5F9",
        },
        ink: {
          DEFAULT: "#0F172A",
          secondary: "#475569",
          muted: "#94A3B8",
        },
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 4px 16px -4px rgb(15 23 42 / 0.06)",
        card: "0 14px 36px -14px rgb(2 44 112 / 0.16), 0 2px 8px -2px rgb(15 23 42 / 0.06)",
      },
      keyframes: {
        "pulse-danger": {
          "0%, 100%": {
            backgroundColor: "rgb(254 226 226)",
            borderColor: "rgb(217 35 46)",
            boxShadow: "0 0 0 0 rgba(217, 35, 46, 0.45)",
          },
          "50%": {
            backgroundColor: "rgb(254 202 202)",
            borderColor: "rgb(185 28 28)",
            boxShadow: "0 0 0 6px rgba(217, 35, 46, 0)",
          },
        },
      },
      animation: {
        "pulse-danger": "pulse-danger 1.1s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};

export default config;
