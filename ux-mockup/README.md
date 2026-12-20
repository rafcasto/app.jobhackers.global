# JobHackers: leaner UX mockup

A standalone, clickable mockup. It is **not** connected to the app and changes no app code. All the data in it is made up.

## Open it
Double-click `index.html`, or run:

```bash
open ux-mockup/index.html
```

To share it: send the single file, or drag the `ux-mockup` folder onto Netlify Drop or a Vercel static deploy. It's one HTML file and needs no build. It loads only Google Fonts.

## What's in it
- **Top bar switches:** Nav (Proposed / Current) · Device (Desktop / Phone) · Email (Off / On / Expired) · Notes (On / Off).
- **Email flow:** Connect (from Settings, Follow-ups, the draft sheet or the Today checklist) → our explainer → a placeholder for the provider's own sign-in → connected. Drafts then show "Send from my email". Follow-ups shows "New people writing to you" and replies found in your email. Expired shows the reconnect state.
- **One provider, for now:** Settings shows a single email provider. The app's other options stay in the code, hidden behind a flag, not deleted.
- **No third-party branding:** no provider names, logos or look-alike sign-in screens. All names and addresses are made up (`.example` domains).
- **Purple pins** mark each change. The right panel says what it was, what it is now, and why.
- **Recommendations:** scores, the top 11 changes, a map showing where every current page moved, hypotheses, and a one-week test plan.

## Constraints kept
- No feature added and no feature removed. Every current page, and every feature on it, is mapped to its new home in the "Every feature has a home" table on the Recommendations page.
- It uses the existing design tokens (DESIGN_SYSTEM_JOBHACKING.md) and adds no new UI patterns.

## Test script (5 members, about 20 minutes each)
1. "You found a job on LinkedIn. Start your application."
2. "Who do you need to chase today?"
3. "Change your target salary."
4. "Find the cover letter you made last week."
5. "Make the app scan every day."
6. "Send your Harbour Bank follow-up from your own email."
7. "Switch the Pipeline to a board. Which of your active roles came through people, not job ads?"

Record first-click success and time taken. Run the same tasks with Nav set to Current, then compare.

## Board view (opt-in)

Pipeline › "Try the board view" or Settings › Display turns it on. It has 7 columns, one per career-ops stage in its order (Evaluated · Applied · Responded · Assessment · Interview · Offer · Hired). Speculative pitches sit under Evaluated, as the app groups them. A last, quieter **Closed** column holds the exits (Rejected, Discarded, SKIP). Every column can be collapsed to a thin strip (Hide, or Collapse empty / Collapse all above the board), and dropping a card there asks which exit it is. Inbox stays off the board, and you drag a card to change its status. Blue means the **visible market** (job boards, company portals, scans). Amber means the **hidden market** (referrals, intros, contacts, your own pitches). The colour comes from the source the app already saves on each row, and every tag also has words and an icon.
