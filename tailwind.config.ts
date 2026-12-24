import type { Config } from "tailwindcss";

// Brand tokens mirror /design-system/colors_and_type.css (JobHackers.Global)
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        jh: {
          red: "#e12120",
          "red-hover": "#8a0016",
          ink: "#191c27",
          body: "#3a3f4d", // default body text; the only grey that passes 4.5:1 on the blue-grey tint
          "red-soft": "#f6e0e3",
          // The applicant-flow mockup's two extra reds (ux-mockup/flow.html): the tint under a current row or step, and
          // the deeper red its text and the primary button's hover use.
          "red-tint": "#fdf1f2",
          "red-deep": "#c41b1a",
          paper: "#fafafa",
          mist: "#f3f5fa",
          line: "#e6e8ef",
          "line-2": "#d4d8e2",
          mute: "#6b7280",
          "mute-2": "#9aa0ad", // decoration only (chevrons, separators): 2.6:1 on white — never text
          // Caution: the "close, not yet" state. Text passes 7:1 on white; the dot is a marker, never text.
          warn: "#92400e",
          "warn-dot": "#d97706",
        },
        // The one brand signpost colour the portal uses for UI state: done · saved · met.
        rb: { "green-dark": "#2f7a3a", "green-soft": "#e6f2e8" },
        // Pipeline market: visible (advertised: boards, portals, scans) vs hidden (referrals, intros, contacts, pitches).
        // Blue reads dark and amber light, so they differ in grayscale too; tag text passes 4.5:1 on its tint.
        mkt: { vis: "#2f5fd0", "vis-soft": "#e8eefc", hid: "#d97706", "hid-soft": "#fdf0dc", "hid-ink": "#92400e" },
      },
      fontFamily: {
        display: ["Poppins", "Helvetica Neue", "Arial", "sans-serif"],
        body: ["Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      // Two named steps the brand uses between Tailwind's 12/14/16: labels (13px) and buttons/fields (15px).
      fontSize: { label: "13px", ui: "15px" },
      borderRadius: {
        xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px", pill: "999px",
      },
      keyframes: {
        "sheet-in": { from: { opacity: "0", transform: "translateY(16px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: { "sheet-in": "sheet-in 180ms ease-out" },
      boxShadow: {
        "jh-1": "0 1px 2px rgba(25,28,39,.06)",
        "jh-2": "0 4px 12px rgba(25,28,39,.08)",
        "jh-3": "0 10px 24px rgba(25,28,39,.10)",
        // Public home page only: the floating product cards and the red call to action.
        lp: "0 24px 48px -12px rgba(25,28,39,.18), 0 2px 6px rgba(25,28,39,.05)",
        "lp-cta": "0 8px 20px -6px rgba(225,33,32,.45)",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
export default config;
