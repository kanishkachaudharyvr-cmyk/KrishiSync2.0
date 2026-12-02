/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#10B981",
          foreground: "#0B2419",
        },
        "on-primary": "#0B2419",
        "primary-container": "#BEFFDB",
        "on-primary-container": "#002113",
        "emerald-deep": "#006C49",
        "on-emerald-deep": "#FFFFFF",
        secondary: {
          DEFAULT: "#F59E0B",
          foreground: "#2A1700",
        },
        "on-secondary": "#2A1700",
        "secondary-container": "#FFEEDE",
        "on-secondary-container": "#472A00",
        "command-panel": "#0B2419",
        "on-command-panel": "#FFFFFF",
        "command-surface": "#1D3529",
        "on-command-surface": "#F4FFF6",
        surface: "#FAF9F6",
        "on-surface": "#0B2419",
        "surface-container": "#FFFFFF",
        "on-surface-container": "#0B2419",
        "surface-container-low": "#F3F4F1",
        "on-surface-variant": "#4A6456",
        outline: "#9CA3AF",
        "outline-variant": "#E5E7EB",
        background: "#FAF9F6",
        foreground: "#0B2419",
        border: "#E5E7EB",
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#0B2419",
        },
        muted: {
          DEFAULT: "#F3F4F1",
          foreground: "#4A6456",
        },
        accent: {
          DEFAULT: "#BEFFDB",
          foreground: "#002113",
        },
        harvest: {
          DEFAULT: "#F59E0B",
          foreground: "#2A1700",
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', "sans-serif"],
        headline: ['"Plus Jakarta Sans"', "sans-serif"],
        title: ['"Plus Jakarta Sans"', "sans-serif"],
        body: ['"Plus Jakarta Sans"', "sans-serif"],
        sans: ['"Plus Jakarta Sans"', "sans-serif"],
        label: ['"Plus Jakarta Sans"', "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      borderRadius: {
        sm: "8px",
        DEFAULT: "12px",
        md: "16px",
        lg: "20px",
        xl: "24px",
        full: "9999px",
      },
    },
  },
  plugins: [],
};
