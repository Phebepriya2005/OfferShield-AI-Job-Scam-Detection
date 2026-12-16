/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f1f5fb",
          100: "#dde6f3",
          200: "#b9cae4",
          300: "#8aa6d0",
          400: "#5b7fb8",
          500: "#3d629c",
          600: "#2f4d7f",
          700: "#263f66",
          800: "#1b2d4b",
          900: "#111d35",
          950: "#0a1224",
        },
        brand: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(10, 18, 36, 0.06), 0 4px 16px rgba(10, 18, 36, 0.06)",
      },
    },
  },
  plugins: [],
};