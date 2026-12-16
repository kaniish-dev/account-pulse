import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#0a0a0a",
          soft: "#1a1a1a",
          muted: "#404040",
          faint: "#737373",
        },
        paper: {
          DEFAULT: "#ffffff",
          soft: "#f8f8f8",
          muted: "#f2f2f2",
          line: "#e5e5e5",
          border: "#e2e2e2",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 0 rgb(10 10 10 / 0.04)",
        "tactile-xs": "2px 2px 0px #0a0a0a",
        "tactile-sm": "3px 3px 0px #0a0a0a",
        tactile: "4px 4px 0px #0a0a0a",
        "tactile-lg": "6px 6px 0px #0a0a0a",
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        "smooth-out": "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.95) translateY(4px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "check-draw": {
          "0%": { strokeDashoffset: "24" },
          "100%": { strokeDashoffset: "0" },
        },
        "pulse-wave": {
          "0%, 100%": { transform: "scaleY(1)" },
          "50%": { transform: "scaleY(1.16)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.36s cubic-bezier(0.22, 1, 0.36, 1) both",
        "pop-in": "pop-in 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) both",
        "check-draw": "check-draw 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
        "pulse-wave": "pulse-wave 2.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
