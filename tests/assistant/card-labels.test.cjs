/* eslint-disable @typescript-eslint/no-require-imports -- Existing Node/TypeScript test-loader convention. */
'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createLoader } = require('../helpers/assistant-loader.cjs')

const root = path.resolve(__dirname, '../..')
const C = createLoader()(path.join(root, 'components/studio/assistant/card-labels.ts'))

const PORTFOLIO = 'An inspectable portfolio assistant'

test('cards: repeated titles lead with their section; the lead lines are distinct', () => {
  // The Ask capture: three of four cards came from one project.
  const hits = [
    { title: 'Application Copilot', heading: 'The engineering work' },
    { title: PORTFOLIO, heading: 'Current behaviour' },
    { title: PORTFOLIO, heading: 'Evaluation and limits' },
    { title: PORTFOLIO, heading: 'The question' },
  ]
  assert.deepEqual(C.cardLabels(hits), [
    { lead: 'Application Copilot', sub: 'The engineering work' },
    { lead: 'Current behaviour', sub: PORTFOLIO },
    { lead: 'Evaluation and limits', sub: PORTFOLIO },
    { lead: 'The question', sub: PORTFOLIO },
  ])
  // The accessible name stays complete: the title plus the section.
  assert.deepEqual(hits.map(C.cardName), [
    'Application Copilot, The engineering work',
    `${PORTFOLIO}, Current behaviour`,
    `${PORTFOLIO}, Evaluation and limits`,
    `${PORTFOLIO}, The question`,
  ])
})

test('cards: leads stay distinct when sections repeat too, or are missing', () => {
  const cases = [
    [
      { title: 'A', heading: 'Scope' },
      { title: 'A', heading: 'Scope' },
      { title: 'B', heading: 'Scope' },
    ],
    [{ title: 'A' }, { title: 'A', heading: '' }, { title: 'A', heading: 'A' }],
    [{ title: 'A', heading: ' Scope ' }, { title: 'B', heading: null }],
    [],
  ]
  for (const hits of cases) {
    const leads = C.cardLabels(hits).map((label) => label.lead)
    assert.equal(new Set(leads).size, leads.length, JSON.stringify(leads))
  }
  assert.deepEqual(C.cardLabels(cases[0]), [
    { lead: 'Scope (1)', sub: 'A' },
    { lead: 'Scope (2)', sub: 'A' },
    { lead: 'B', sub: 'Scope' },
  ])
  assert.deepEqual(
    C.cardLabels(cases[1]).map((label) => label.lead),
    ['A (1)', 'A (2)', 'A (3)']
  )
  assert.deepEqual(C.cardLabels(cases[2]), [
    { lead: 'A', sub: 'Scope' },
    { lead: 'B', sub: '' },
  ])
  assert.equal(C.cardName({ title: 'A', heading: 'A' }), 'A')
})
