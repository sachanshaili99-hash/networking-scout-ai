# Networking scout tools

Each tool is a Node.js script with no dependencies (Node.js 18 or newer). Run them from the project folder. No API keys are needed, and none of the tools visits Handshake: your scout reads only the pages you save.

## read_events
**When to use:** First, and again whenever you add or remove pages in `events/`.
**Run:** `node tools/read-events.js` (add `--examples` to read the made-up pages in `examples/` even when `events/` has pages)
**Reads:** every `.md`, `.txt`, `.html` or `.htm` page in `events/`, or in `examples/` while `events/` is empty. The best format is the markdown in `events/README.md`, which your agent writes when you paste it a page and say `Save this event.` Text copied straight from a Handshake page into a `.txt` file works too.
**Returns:** for each page, its `id` (from the file name), title, organizer, date, whether it's already over, format (virtual or in-person), tags (Hiring, Networking, Career fair…), the host under "Have a question?" and, for a career fair, the employers attending with what they're hiring for. It saves everything, with each page's full text, to `data/events.json`. It also saves the generic scout's five picks (the soonest events, each with the same opener) to `app/before-data.js`.
**Pages it can't read well:** if a page has no date it can find, it says so, and the page's text is still saved for your scout to read.

## show_event
**When to use:** Before picking an event. Read the whole page, including who it's open to.
**Run:** `node tools/show-event.js --id data-careers-night`
**Returns:** the page's full text and everything read_events found in it.

## fetch_github
**When to use:** When the person gives you their GitHub username.
**Run:** `node tools/fetch-github.js --user <username>`
**Returns:** the repos it saved into `me/github/`: one file per repo with its description, languages, topics, dates and README, plus `me/github/profile.md`. It reads the 15 most recently updated repos that aren't forks, because GitHub allows about 60 requests an hour without a token.

## save_plan
**When to use:** After writing `plan.json`.
**Run:** `node tools/save-plan.js` (or `--file other.json`)
**Plan format:**
```json
{
  "owner": "First name or handle, shown on the page",
  "headline": "One line about what you're looking for",
  "goal": "What I want from these events, in one sentence",
  "sources": ["Resume", "GitHub", "Course projects"],
  "picks": [
    {
      "event": "data-careers-night",
      "name": "For a career fair, the employer to visit; otherwise leave it out",
      "who": { "name": "The person to meet, as the page names them", "title": "Their job title, as the page gives it" },
      "why": "One line on why this event is worth your time",
      "score": 80,
      "evidence": [
        { "theySaid": "Words from the event's page", "evidence": "the id of a piece in data/evidence.json", "quote": "The words from that piece" }
      ],
      "opener": "What to say or ask when you meet them"
    }
  ]
}
```
Only `picks[].event` is required. The tool fills in the title, organizer, date, format and tags from `data/events.json`, and adds the `file` of each piece of evidence it finds in `data/evidence.json`. `score` and any other fields are optional.
**Returns:** how many picks were saved, any event id that isn't a real page, and what each check in `checks/` flagged. It doesn't judge citations: that's what the checks are for. It also updates `review/review-data.js` for the review page.
**What's shared:** `app/plan-data.js`, which your page reads, keeps each person's job title but not their name. The full plan, with names, is saved in `runs/plans/`, which stays on your computer.

## stress_test
**When to use:** While writing checks, to see whether they'd catch the mistakes scouts commonly make, on your own plan.
**Run:** `node tools/stress-test.js` (add `--new` to plant a fresh set once your checks catch them all)
**What it does:** takes your last saved plan and makes a copy with five planted mistakes, built from your own evidence index, your event pages and the made-up examples. It runs your checks on the copy and writes `review/stress-data.js`. Your real plan isn't changed. The same mistakes are planted each run until you save a new plan or use `--new`.
**Returns:** how many planted mistakes your checks caught, which ones they missed (without saying why), and anything they flagged in your real plan, which is either a real problem or a false alarm.

## The evidence index
`data/evidence.json` is written by `index-me.js`, which the person designs. The tools only need this shape:
```json
{ "pieces": [ { "id": "unique id", "file": "path inside me/", "text": "the words of this piece" } ] }
```
Every other field (a date, a section, the kind of source, anything) is up to them, and their checks can use it.

## The plan page
`app/index.html` opens as a file in Chrome (`open app/index.html` on a Mac, `start app\index.html` on Windows). It reloads every two seconds. It shows a "Hello, my name is" badge with the owner from your plan, then a pass for each pick: the date and place (or booth) on the stub, the citations, and the opener in a speech bubble. Fonts load from Google Fonts, so offline it falls back to your system fonts. The Generic scout tab (or `app/index.html#generic`) always shows the five soonest events with the same opener, for comparison. Anything that passes every check that looked at it shows "Verified"; a problem shows in red.

## The review page
`review/index.html` stays on your computer. Click a citation to see the event's whole page next to the whole piece it cites, with the cited words highlighted where they're found. Its Stress test tab shows the planted mistakes and which ones your checks caught.
