A lab is one JSON file in course/labs/, named `NN-slug.json`. Every lab gets its own folder, workspace/lab-NN/, which is the terminal's starting folder and the root of the editor.

```json
{
  "id": "03",
  "title": "Lists of cars",
  "track": "Programming core",
  "level": 2,
  "minutes": 90,
  "summary": "One sentence: what he'll be able to do after this lab.",
  "intro": "<p>Short intro, 2–4 sentences of HTML.</p>",
  "starter": { "cars.js": "// file contents placed in the lab folder before he starts\n" },
  "steps": [
    {
      "id": "03-1",
      "title": "Short step title",
      "guide": "<p>The idea, taught in small HTML: p, b, code, pre, ul/li, table.mini. 60–180 words.</p>",
      "task": "<p>Exactly what to do, ending with how he knows it worked.</p>",
      "hints": ["first, a gentle nudge", "then a more direct one", "last, nearly the answer"],
      "solution": "optional: the answer, shown only if he chooses to reveal it",
      "checks": [ { "type": "run", "cmd": "node cars.js", "match": "^Toyota", "msg": "Run it: the first line should start with Toyota." } ]
    }
  ]
}
```

Check types (paths are relative to the lab folder; `match` is a JavaScript regex string, flags default to "m"):
- `{"type":"exists","path":"bolts","dir":true}`: a file or folder exists (`dir`: true = must be a folder, false = must be a file)
- `{"type":"missing","path":"junk"}`: it does NOT exist
- `{"type":"file","path":"cars.txt","match":"Nissan"}`: file content matches
- `{"type":"fileNot","path":"app.js","match":"var "}`: file content does NOT match
- `{"type":"run","cmd":"node test.js discount","match":"discount: PASS","exit":0}`: runs a bash command in the lab folder (15 s limit)
- `{"type":"history","match":"^\\s*cd\\b"}`: he typed a matching command in the studio terminal
- `{"type":"terminal","match":"Karibu"}`: recent terminal output contains it
- `{"type":"git","minCommits":2,"clean":true,"branch":"feature"}`: git state of the lab folder
- `{"type":"http","url":"http://localhost:3000/cars","status":200,"match":"KDA"}`: a server he wrote is answering (he must start it himself in the terminal)

Every check should carry a helpful `msg`. Prefer behaviour checks (run, http) over text matching, so any correct solution passes. Never require internet access. Keep each step 5–25 minutes.
