import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F8FA",
        surface: "#FFFFFF",
        border: "#E7E9EC",
        ink: {
          900: "#12141A",
          700: "#3C4049",
          500: "#6B7078",
          300: "#A2A7B0",
        },
        brand: {
          50: "#EEF4FF",
          100: "#DCE8FF",
          400: "#3B6FE0",
          500: "#2A56C6",
          600: "#20449E",
        },
        accent: {
          mint: "#0E9F6E",
          amber: "#D97706",
          rose: "#E11D48",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)",
        cardHover: "0 4px 12px rgba(16,24,40,0.08)",
        panel: "0 1px 2px rgba(16,24,40,0.04)",
      },
      borderRadius: {
        xl2: "14px",
      },
    },
  },
  plugins: [],
};
export default config;
