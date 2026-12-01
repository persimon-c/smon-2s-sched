module.exports = {
  darkMode: "class",
  content: ["./index.html", "./build.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      colors: {
        upmaroon: {
          50: "#fdf2f4",
          100: "#fce7eb",
          600: "#8b1e3f",
          700: "#7b1113",
          800: "#5e0d0f",
          900: "#42080a",
        },
        upforest: {
          600: "#1b5e20",
          700: "#144718",
        },
      },
    },
  },
  plugins: [],
};
