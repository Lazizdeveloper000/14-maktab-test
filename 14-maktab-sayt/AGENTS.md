<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Exam rules (open window, code check, scoring, pasted-question parsing, Tashkent time) live as pure functions in `src/lib/exam-logic.ts` with tests in `src/test/exam-logic.test.ts`. Why: shared by server and browser, and testable without a database.
- All tables are locked (RLS on, no policies); every read and write goes through server functions using the admin client in `src/lib/*.server.ts`. Why: there are no user accounts, and answer keys, access codes and Telegram IDs must never reach the browser.
- Panel server functions (`src/lib/teacher.functions.ts`) take the shared password in every call and check it with `assertTeacher` (secret `TEACHER_PASSWORD`). Why: the panel has no accounts or session.
- Expected failures in server functions are returned as `{ data, error }`, not thrown. Why: thrown messages are hidden from the browser in production.
- Never send correct answers to the student pages; grading happens on the server in `exam.server.ts`.
- Panel-uploaded question pictures go to the private `question-images` bucket and are served by `/api/qimg/$name`. Why: public buckets are blocked.
- Telegram is called directly with the `TELEGRAM_BOT_TOKEN` secret; failures are logged and never block saving a result.
