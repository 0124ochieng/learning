# studio

My personal software-engineering studio: hands-on labs, a real terminal, a code editor, a live preview, and an AI tutor that teaches step by step and writes new labs around how I'm doing.

## Start it

Double-click `start.cmd`, or run:

```
npm start
```

Then open http://127.0.0.1:4600 (the desktop shortcut does all of this for you). The server stops by itself a few minutes after the last tab closes, so nothing keeps running in the background.

First time on a new computer: install [Node.js](https://nodejs.org) and [Git for Windows](https://git-scm.com), then `npm install`. The tutor uses the [Claude Code](https://claude.com/claude-code) command line (`claude`), signed in to my own account.

## What's inside

| Panel | What it does |
|---|---|
| **Guide** (left) | The lab, one step at a time: the idea, the task, hints, a check button, and my notes |
| **Files + editor** | Every lab has its own folder in `workspace/`; edits save as I type |
| **Preview** | Shows the lab's `index.html` live, plus the output of each check |
| **Terminal** | A real bash shell (Git Bash) opened in the lab folder |
| **Tutor** (right) | Explains, goes deeper, reviews my code, quizzes me, writes exercises; it can see my step, files and terminal |

Shortcuts: `Ctrl+K` command palette · `Ctrl+Enter` check · `Ctrl+L` ask the tutor · `Ctrl+.` show/hide tutor · `` Ctrl+` `` terminal · `Alt+←/→` steps · `Ctrl+S` save.

## How it adapts

Every check records tries, hints, time and whether I revealed the answer. That gives a level (1–10). When I finish a lab, **write my next lab** asks the tutor for the next one on the [roadmap](course/roadmap.json), pitched at that level: smaller steps where I struggled, a stretch where I flew through. **More practice** adds steps to the current lab, and the tutor can hand me single exercises in chat.

## Layout

```
course/        roadmap, the tutor's teaching rules, the lab format, and the labs (JSON)
courses/sql/   the SQL practice course (npm run sql → http://localhost:4500)
studio/        the app: server, checks, tutor bridge, and the UI
workspace/     my code, one folder per lab
notes/         my notes per lab
progress.json  my record
```

`tutor-log/` (my conversations) and terminal history stay on this computer and are never pushed.

## Saving

**save to github** in the top bar commits everything and pushes it.

Fonts: Michroma, Space Grotesk and JetBrains Mono, all under the SIL Open Font License (see `vendor/fonts/`).
