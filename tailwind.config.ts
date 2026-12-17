import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F8FA",
        ink: "#172334",
        muted: "#667085",
        line: "#E4E7EC",
        accent: { DEFAULT: "#1E3A8A", soft: "#EEF2FB", hover: "#172F6E" },
        pos: { DEFAULT: "#16805C", soft: "#E8F5EF" },
        neg: { DEFAULT: "#B42318", soft: "#FDECEA" },
        ozon: "#005BFF",
        wb: "#8F2FC4",
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(16,24,40,0.04)", pop: "0 12px 32px rgba(16,24,40,0.16)" },
    },
  },
  plugins: [],
};
export default config;
