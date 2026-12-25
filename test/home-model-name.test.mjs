// homeModelName against what Hermes' displayModelName answers for the same ids
// (apps/desktop/src/lib/model-status-label.ts, Hermes 4f19896848).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

// The module is a piece of the built plugin, not an ES module: take the function out of it.
const source = readFileSync(new URL('../src/modules/30-home.js', import.meta.url), 'utf8')
const from = source.indexOf('const HOME_MODEL_TAG')
const to = source.indexOf('\n}\n', source.indexOf('function homeModelName')) + 3
const homeModelName = new Function(`${source.slice(from, to)}; return homeModelName`)()

const NAMES = {
  'anthropic/claude-sonnet-4': 'Sonnet 4',
  'claude-3-5-haiku-latest': '3.5 Haiku Latest',
  'claude-opus-5-5[1m]': 'Opus 5.5 1M',
  'claude-sonnet-4-5-20250929': 'Sonnet 4.5',
  'deepseek/deepseek-v4.1-flash': 'DeepSeek V4.1 Flash',
  'google/gemini-2.5-pro': 'Gemini 2.5 Pro',
  'gpt-6.1-sol': 'GPT-6.1-sol',
  'kimi-k2-thinking': 'Kimi K2 Thinking',
  'minimax/minimax-m2': 'MiniMax M2',
  'openai/gpt-5': 'GPT-5',
  'qwen3-coder-235b-a22b-instruct-UD-Q4_K_XL': 'Qwen3 Coder 235B A22B Q4',
  'z-ai/glm-5:free': 'GLM 5:Free'
}

for (const [id, name] of Object.entries(NAMES)) {
  test(`${id} is ${name}`, () => assert.equal(homeModelName(id), name))
}

test('no model: an empty name', () => {
  for (const none of ['', null, undefined, '-', '/']) {
    assert.equal(homeModelName(none), '')
  }
})
