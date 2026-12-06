import { test } from "node:test";
import assert from "node:assert/strict";
import { effortFor, webSearchToolType } from "../lib/anthropic/models";

test("the economy model runs a high-effort mode at medium — its thinking otherwise eats the output cap", () => {
  assert.equal(effortFor("claude-haiku-5-5", "high"), "medium");
  assert.equal(effortFor("claude-haiku-5-5", "medium"), "medium");
  assert.equal(effortFor("claude-haiku-5-5", "low"), "low");
  assert.equal(effortFor("claude-sonnet-5-5", "high"), "high");
  assert.equal(effortFor("claude-opus-5-5", "high"), "high");
  assert.equal(webSearchToolType("claude-haiku-5-5"), "web_search_20250305");
  assert.equal(webSearchToolType("claude-sonnet-5-5"), "web_search_20260209");
});
