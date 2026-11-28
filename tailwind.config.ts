import type { Config } from "tailwindcss"

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        black: {
          900: "#050505",
          850: "#0A0A0A",
          800: "#111111",
          750: "#1A1A1A",
        },
        gray: {
          450: "#A3A3A3",
        },
        white: {
          DEFAULT: "#FFFFFF",
          soft: "#F5F5F5",
        },
        magenta: {
          500: "#FF00B8",
          600: "#E100FF",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.375rem",
      },
    },
  },
  plugins: [],
}
export default config
