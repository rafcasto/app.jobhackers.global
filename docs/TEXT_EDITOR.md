# Text editor

Editors reword what members read, without a deploy. An admin gives the role in Admin › Users (custom claim `editor: true`); admins can edit too. The page is `/editor`.

**The rule:** an edit changes what is drawn, never what the app does. The original wording stays in the code, and prompts, saved values and logic keep reading it. `tests/text.test.ts` rewords everything and checks the prompts come out identical, and fails if a prompt, mode or scoring file starts reading reworded text.

| What | Where |
|---|---|
| The texts that can be edited, with their limits | `lib/text/` (`menu.ts` reads its originals from `lib/nav.ts`) |
| Showing one | `useText(LOGIN_TEXT)("login.title")`, or `useSay()(key, original)` |
| Published and draft text | Firestore `config/siteText` |
| Emails | `config/inviteEmails` (shared with Admin › Emails), `config/resetEmail`, drafts in `config/emailDrafts` |
| History | `textHistory/{key}/versions`: what changed, when, and the account id |

Those documents are server-only; `firestore.rules` already refuses them to browsers. Published text is cached and sent with the page: publishing refreshes it at once, and members see it when they next open or reload the app. If it can't be read, the originals show.

## Adding a page

1. List its texts in `lib/text/<page>.ts` and add the list to `TEXT_PAGES` in `lib/text/registry.ts`.
2. Replace the words in the component with `t("…")`. If a label also goes into a prompt or is saved, leave that use on the original constant.
3. Add its preview to `components/editor/TextPreview.tsx`.

Keys are stored, so don't rename one after release: its edit would fall back to the original.

Not editable on purpose:

- the Google buttons, legal pages, links, the terms agreement and errors from the server
- how long a password must be and how long a link lasts, on the pages and in the emails, and the emails' small print
- on the home page: member stories and the lines saying whose they are, the product pictures, and every statement about Gmail or members' data. Google's reviewers read those and they must match the Privacy Policy.
