# Your checks

Every `.js` file in this folder runs on every pick in your plan each time it's saved. A citation or opener that passes them shows "Verified" on your page, and a problem shows in red next to what it's about. `node tools/stress-test.js` runs them on a copy of your plan with five planted mistakes, to see what they'd catch.

A check exports a function that gets one pick and returns a list of results:

```js
// checks/has-a-quote.js — an example of the format only
module.exports = function check(pick, { page, evidence }) {
  return pick.evidence.map((e, i) =>
    e.quote ? { ok: true, evidence: i, message: "has a quote" }
            : { ok: false, evidence: i, message: "This citation has no quote." });
};
```

What the function gets:
- `pick`: the pick as saved, with `event` (the event's id), `name`, `title`, `org`, `when`, `who`, `opener` and `evidence`: the list of citations, each with `theySaid` (words from the event's page), `evidence` (the id of a piece), `quote` and anything else your plan adds.
- `page`: the event's page, with its `title`, `org`, `when` (`label` and `date`), `past` (true if it's over), `format`, `tags`, `host`, `employers` (for a career fair) and `text`.
- `evidence.get(id)`: the piece in your evidence index with that id, with its `file`, `text` and any fields your index adds, or `null` if there's no such piece. `evidence.all()` gives every piece.

Each result is `{ ok, message }`. Add `evidence: 2` (the citation's position in `pick.evidence`, counting from 0) to show it next to that citation. Leave `evidence` out for a result about the whole pick or its opener. Return `ok: true` results for what passes, too: that's what shows it as Verified on your page.

What to check is up to you: start with what you look for when you check a citation by eye. A check can also know things about you that no page says, like when you graduate.
