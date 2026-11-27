/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#090e1a",
        panel: "#111827",
        panelBorder: "#1f2937"
      }
    }
  },
  plugins: []
};
