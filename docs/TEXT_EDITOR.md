# Text editor

Editors reword what members read, without a deploy. An admin gives the role in Admin › Users (custom claim `editor: true`); admins can edit too. The page is `/editor`.

**The rule:** an edit changes what is drawn, never what the app does. The original wording stays in the code, and prompts, saved values and logic keep reading it. `tests/text.test.ts` rewords everything and checks the prompts come out identical, and fails if a prompt, mode or scoring file starts reading reworded text.

| What | Where |
|---|---|
| The texts that can be edited, with their limits | `lib/text/` (`menu.ts`, `steps.ts` and `sections.ts` read their originals from `lib/nav.ts`, `lib/flow` and `lib/compass/sections.ts`) |
| Where the editor lists them: pages in the order members meet them | `lib/text/journey.ts` (editor only; the menu members see is `lib/nav.ts`) |
| Showing one | `useText(LOGIN_TEXT)("login.title")`, or `useSay()(key, original)` |
| Showing one in a component that calls the AI | `<Word k="…" />` (`components/intake/Word.tsx`, `components/pipeline/Words.tsx`): an element, so it can't end up in a prompt |
| Published and draft text | Firestore `config/siteText` |
| Emails | `config/inviteEmails` (shared with Admin › Emails), `config/resetEmail`, drafts in `config/emailDrafts` |
| History | `textHistory/{key}/versions`: what changed, when, and the account id |

Those documents are server-only; `firestore.rules` already refuses them to browsers. Published text is cached and sent with the page: publishing refreshes it at once, and members see it when they next open or reload the app. If it can't be read, the originals show.

## Adding a page

1. List its texts in `lib/text/<page>.ts` and add the list to `TEXT_PAGES` in `lib/text/registry.ts`.
2. Place them on the map in `lib/text/journey.ts`: add the start of their keys to the page that shows them. Two pages can name the same one. A test fails while a text has no page.
3. Replace the words in the component with `t("…")`. If a label also goes into a prompt or is saved, leave that use on the original constant.
4. Add its preview to `components/editor/TextPreview.tsx`. A screen made of a member's own data shows the wording by itself, with a link to the screen (`SCREENS` in `ScreenPreview.tsx`), unless it has drawn screens.

**Drawn screens** (Board, Application kit, Follow-ups): `npm run sync:previews` draws the real components with a made-up member (`scripts/previews/sample.ts`) in the states listed in `scenes.tsx`, and saves plain HTML with every text marked to `lib/text/previews/`. The app's own code isn't changed for it, and nothing in the result runs or reads data. Run it after changing one of these screens or its wording: `tests/previews.test.ts` fails until you do. To cover another page, add its scenes, a `Page`, and a line in `SnapshotPreview.tsx`.

The editor shows a page at a time, in sections (`lib/text/layout.ts`), and keeps the pieces of a sentence together. That list is read from the components: run `npm run sync:sentences` after changing how a sentence is put together. Changes are saved together or not at all: if someone else changed one of the texts, nothing is saved and the editor asks which version to keep.

The menu is renamed on a drawing of the menu itself (`components/editor/MenuEditor.tsx`, drawn from `lib/nav.ts`). A name can change its phone twin and its page's heading with it (`lib/text/menuPlaces.ts`). Names only: order, links and hiding stay in `lib/nav.ts`.

**In place** ("Edit text here" in the sidebar, or the button on the Editor page; `components/editor/InPlaceEditor.tsx`): pencils on the app itself, on every signed-in page, in its sheets and menus too. Text shows one pencil per part of the screen, and only while it can be seen: messages for rare moments, the unchosen choices of a list and the pages before sign-in are on the Editor page. While it is on, that editor's window draws those texts between invisible characters (`lib/text/marks.ts`), and the pencils find them on the screen; the components aren't changed for it. Members never get the characters or the code. Drafts and publishing are the same as on the Editor page. So a screen may not save, send, copy or compare wording it shows (a test checks), a list it keeps with `useMemo` depends on `tx`, and nothing typed resets when a label changes.

A sentence with a link or a live number inside it is several texts, listed as "part of a sentence". A piece the app adds an ending to ("role" + "s") isn't listed.

Keys are stored, so don't rename one after release: its edit would fall back to the original.

Not editable on purpose:

- the Google buttons, legal pages, links, the terms agreement and errors from the server
- how long a password must be and how long a link lasts, on the pages and in the emails, and the emails' small print
- on the home page: member stories and the lines saying whose they are, the product pictures, and every statement about Gmail or members' data. Google's reviewers read those and they must match the Privacy Policy.
- inside the app: what the extension, email and uploads do with a member's data, that nothing is sent or submitted without the member, and what a scan costs
- the CV upload's and Import's headings and field examples (they are strings in components that call the AI), text built from counts and plurals, and tool names on the application page
- on the role, evaluate, inbox, hunt and kit screens: section names, the choices that go into a message, and field examples (strings in components that call the AI)
- what a fact check found, that names are never guessed, and the lines comparing an offer to a target (they go into the negotiation prompt)
- the print view of a CV, letter or report: it is the member's document
- status names, and the notes the app saves on a role: other screens, prompts and stored records use the same words
- what the sponsor register and a posting comparison do and don't prove

Before listing a text, check it isn't inside an object passed to a save (`note:`, `notes:`, or a fallback such as a title for an untitled role), and that the component doesn't write the message `DraftSheet` or `ConversationRunner` sends. The tests check the second for every component.

A `<option>` whose text is editable must carry a `value`: without one, its text is what gets saved or sent. A test checks this.
