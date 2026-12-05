import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        midnight: "#070B19",
        slate: {
          surface: "#10172B",
          elevated: "#16203B",
          border: "#223055",
        },
        softwhite: "#F4F7FF",
        lavender: "#C4A7FF",
        cyan: {
          electric: "#22D3EE",
          glow: "#38E8FF",
        },
        mint: "#34F5C5",
        muted: "#9FB0D0",
      },
      fontFamily: {
        display: ["Sora", "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        ui: ["Manrope", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
