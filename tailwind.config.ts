import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#070c14",
          900: "#0b1220",
          800: "#111a2b",
          700: "#1b2740",
        },
        brand: {
          50: "#f2fbfb",
          100: "#e0f7f8",
          200: "#c1eff1",
          300: "#98e1e4",
          400: "#75d2d6",
          500: "#56c4c8",
          600: "#2e818a",
          700: "#30737e",
          800: "#2e5f69",
          900: "#2a5059",
          950: "#18353d",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -12px rgba(15, 23, 42, 0.18)",
      },
      fontFamily: {
        sans: [
          "Inter Variable",
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
