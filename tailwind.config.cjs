module.exports = {
  darkMode: "class",
  content: ["./index.html", "./build.html", "./changelog.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
        hand: ['"Caveat"', "cursive"],
      },
      fontSize: {
        // Type-scale floor. Body text is never smaller than 13px; 11px is
        // reserved for uppercase labels, badges and mono timestamps only.
        // (Tailwind defaults: xs=12px, sm=14px — xs is bumped, sm is unchanged.)
        "2xs": ["11px", { lineHeight: "1.35" }],
        xs: ["13px", { lineHeight: "1.45" }],
        sm: ["14px", { lineHeight: "1.45" }],
      },
      colors: {
        planner: {
          paper: "#F7F3FC",
          lavender: "#EDE4F8",
          pastel: "#D8C4EF",
          lilac: "#B99AD9",
          // --planner-dusty / --planner-ink-soft are WCAG-AA text tokens.
          // --planner-dusty-deco is the old light pastel, decoration only.
          // See the contrast table in styles/tailwind.css before changing.
          dusty: "var(--planner-dusty)",
          "dusty-deco": "var(--planner-dusty-deco)",
          "ink-soft": "var(--planner-ink-soft)",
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
