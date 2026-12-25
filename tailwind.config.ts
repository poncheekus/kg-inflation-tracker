import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-source-serif)", "Source Serif 4", "Georgia", "serif"],
      },
      colors: {
        paper: "#FAF9F7",
        ink: "#111827",
        "ink-muted": "#57534E",
        rule: "#E5E2DC",
        economist: "#C41E22",
        "economist-dark": "#E04347",
        navy: "#1E3A5F",
        calm: "#0F766E",
        obsidian: "#0E1116",
        "obsidian-card": "#151A22",
        "obsidian-rule": "#262C36",
      },
    },
  },
  plugins: [],
};

export default config;
