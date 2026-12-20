// Unit tests for the dropdown autocomplete (src/components/autocomplete.js).
// They run with Node's built-in test runner, no extra packages:
//   cd frontend
//   npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rank, closestMatches, highlightParts } from '../src/components/autocomplete.js'

const DIAGNOSES = [
  'Otitis media with effusion',
  'Acute otitis externa',
  'Benign paroxysmal positional vertigo',
  'Tonsillitis',
]

test('empty text shows the list as it is', () => {
  assert.deepEqual(rank(DIAGNOSES, ''), DIAGNOSES)
  assert.deepEqual(rank(DIAGNOSES, '   '), DIAGNOSES)
})

test('a value that starts with the text comes first', () => {
  const result = rank(DIAGNOSES, 'oti')
  assert.equal(result[0], 'Otitis media with effusion')
  assert.ok(result.includes('Acute otitis externa'))
})

test('search ignores upper and lower case', () => {
  assert.deepEqual(rank(DIAGNOSES, 'TONS'), rank(DIAGNOSES, 'tons'))
})

test('ENT abbreviations find the full name (OME)', () => {
  assert.equal(rank(DIAGNOSES, 'OME')[0], 'Otitis media with effusion')
})

test('one typo still finds the value', () => {
  assert.deepEqual(rank(DIAGNOSES, 'tonsilitis'), ['Tonsillitis'])
})

test('the list is never empty: closest values are offered', () => {
  const result = closestMatches(DIAGNOSES, 'vertgo')
  assert.equal(result[0], 'Benign paroxysmal positional vertigo')
  assert.equal(result.length, DIAGNOSES.length)
})

test('the matched letters are marked for highlighting', () => {
  assert.deepEqual(highlightParts('Tonsillitis', 'ton'), [
    { text: 'Ton', hit: true },
    { text: 'sillitis', hit: false },
  ])
  assert.deepEqual(highlightParts('Tonsillitis', 'xyz'), [{ text: 'Tonsillitis', hit: false }])
})