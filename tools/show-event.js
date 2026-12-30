// show_event: prints one event or career fair page in full.
// Usage: node tools/show-event.js --id data-careers-night
const { p, args, print, fail, readJson } = require("./lib/common");

const a = args();
if (!a.id) fail("Give the event id from read_events, for example --id data-careers-night.");
const data = readJson(p("data", "events.json"));
if (!data) fail("No events yet. Run read_events first: node tools/read-events.js");
const ev = data.events.find((e) => e.id === a.id);
if (!ev) fail(`No event with id ${a.id}. Use an id exactly as read_events printed it.`);
print({ ok: true, ...ev });
