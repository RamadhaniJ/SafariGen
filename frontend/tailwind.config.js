/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  safelist: [
    { pattern: /^print:/ }, // keep ALL print: variants
  ],
  theme: {
    extend: {
      // Company brand colours on the guest page and PDF (see src/SafariPreview/brand.js).
      // The page sets the variables; the defaults here are the web page's green.
      colors: {
        brand: "rgb(var(--brand-rgb, 31 107 67) / <alpha-value>)",
        "brand-dark": "rgb(var(--brand-dark-rgb, 24 84 54) / <alpha-value>)",
        brand2: "rgb(var(--brand2-rgb, 93 187 130) / <alpha-value>)",
        "brand2-light": "rgb(var(--brand2-light-rgb, 159 216 181) / <alpha-value>)",
        // Guest page style (src/SafariPreview/looks.js); defaults = the dark "Dusk" look
        page: "rgb(var(--page-rgb, 38 40 39) / <alpha-value>)",
        panel: "rgb(var(--panel-rgb, 46 49 48) / <alpha-value>)",
        band: "rgb(var(--band-rgb, 32 34 33) / <alpha-value>)",
        fg: "rgb(var(--fg-rgb, 245 245 242) / <alpha-value>)",
        "fg-strong": "rgb(var(--fg-strong-rgb, 255 255 255) / <alpha-value>)",
        "fg-muted": "rgb(var(--fg-muted-rgb, 174 178 175) / <alpha-value>)",
      },
    },
  },
  plugins: [],
}

