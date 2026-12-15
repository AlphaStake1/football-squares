import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../.github/workflows/game.yml', import.meta.url), 'utf8').replaceAll('\r','')

test('all pull request bases run tests, including the restoration and subsequent reviews', () => {
  const events = source.split('permissions:')[0]
  assert.match(events, /^  pull_request:\n  push:\n    branches: \[main\]$/m)
  assert.doesNotMatch(source, /pull_request_target/)
  assert.match(source, /jobs:\n  test:\n    runs-on:/)
  assert.match(source, /node --test tests\/\*\.test\.mjs/)
})

test('both packaging and deployment require an explicit manual publish on main', () => {
  const condition = "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.publish_pages == true"
  assert.match(source, /workflow_dispatch:\n    inputs:\n      publish_pages:[^]*?type: boolean\n        required: false\n        default: false/)
  const [, pack, deploy] = source.split(/- name: Package the game only\n|\n  deploy:\n/)
  assert.equal(pack.trimStart().split('\n')[0], 'if: '+condition)
  assert.equal(deploy.split('\n')[0].trim(), 'needs: test')
  assert.equal(deploy.split('\n')[1].trim(), 'if: '+condition)
  assert.match(pack, /path: public\/play\s*$/)
  assert.equal(source.match(/uses: actions\/deploy-pages@/g)?.length, 1)
  assert.doesNotMatch(source.split('\n  deploy:\n')[0], /pages: write|id-token: write/)
})
