module.exports = {
  darkMode: "class",
  content: ["./index.html", "./build.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
        hand: ['"Caveat"', "cursive"],
      },
      colors: {
        planner: {
          paper: "#F7F3FC",
          lavender: "#EDE4F8",
          pastel: "#D8C4EF",
          lilac: "#B99AD9",
          dusty: "#C9B8D9",
          muted: "var(--planner-muted)",
          deep: "#704C96",
          ink: "#49345F",
          plum: "#30263D",
          "plum-deep": "#231B2E",
          "plum-surface": "#3A2E4B",
          "plum-elevated": "#453759",
        },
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
