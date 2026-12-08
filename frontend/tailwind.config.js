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
      },
    },
  },
  plugins: [],
}

