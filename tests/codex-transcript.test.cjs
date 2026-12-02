const assert = require("node:assert/strict");
const test = require("node:test");
const { extract } = require("../docs/javascripts/codex-transcript.js");

test("extracts multiple desktop export turns while preserving original Markdown", () => {
  const user = "> Compare **the two files**.\n>\n> - Keep [the link](./a.md).";
  const activity = [
    "<details><summary>2 previous messages</summary>", "",
    "> I’ll inspect them.", ">", "> <details><summary>Ran a command</summary>",
    "> output", "> </details>", "</details>",
  ].join("\n");
  const reply = "## Results\n\nFirst line.  \nSecond line.\n\n$$\nx = 2\n$$";
  const log = [
    "# Compare files", user + "\n>\n> User context\n>\n> Attachments:\n> - File: `./a.md`",
    activity, reply, "Model changed\n\nalpha -> beta", "> Thanks!\n",
  ].join("\n\n");
  const result = extract(log);
  assert.equal(result.content, ["# Compare files", user, reply, "> Thanks!\n"].join("\n\n"));
  assert.equal(result.metadataCount, 3);
  assert.equal(result.ranges[0].excluded, false);
  assert.equal(result.ranges.map(range => log.slice(range.start, range.end)).join(""), log);
});

test("keeps activity-like text inside fenced examples and ordinary details blocks", () => {
  const user = "> ```md\n> User context\n>\n> Attachments:\n> ```";
  const reply = [
    "````md", "```", "<details><summary>1 previous message</summary>", "</details>", "````", "",
    "<details><summary>Planet data</summary>", "", "Example", "", "</details>\n",
  ].join("\n");
  const log = ["# Examples", user, reply].join("\n\n");
  assert.equal(extract(log).content, log);
});

test("excludes a truncated activity block and recognizes title removal during editing", () => {
  const log = "# Compare files\n\n> Prompt\n\n<details><summary>1 previous message</summary>\n\n> Partial output";
  assert.equal(extract(log).content, "# Compare files\n\n> Prompt\n");
  const edited = "## Result\n\nEdited Markdown.\n";
  assert.equal(extract(edited, extract(log).title).content, edited);
  assert.equal(extract("Unstructured text").recognized, false);
});
