'use strict'

const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const scriptsDir = path.join(__dirname, '..', 'sources', 'scripts')
const keys = '0123456789abcdefghijklmnopqrstuvwxyz'

function activeCount (midi) {
  return midi.stack.filter((item) => item).length
}

function loadMidi (midiPath = path.join(scriptsDir, 'core', 'io', 'midi.js')) {
  const client = {
    orca: {
      valueOf: (glyph) => glyph === '.' ? 0 : keys.indexOf(`${glyph}`.toLowerCase())
    }
  }
  const context = {
    client,
    console: { log () {}, info () {}, warn () {} }
  }
  vm.createContext(context)
  vm.runInContext(fs.readFileSync(path.join(scriptsDir, 'core', 'transpose.js'), 'utf8'), context)
  vm.runInContext(fs.readFileSync(midiPath, 'utf8'), context)

  const midi = new context.Midi(client)
  const sent = []
  midi.outputs = [{ name: 'test', send: (msg) => { sent.push(Array.from(msg)) } }]
  midi.outputIndex = 0
  return { midi, sent }
}

test('enharmonic notes retrigger the same MIDI pitch', () => {
  const { midi, sent } = loadMidi()
  midi.push(0, 3, 'F', 16, 4)
  midi.run()
  assert.deepStrictEqual(sent, [[0x90, 65, 127]])

  midi.push(0, 3, 'e', 16, 4)
  assert.strictEqual(activeCount(midi), 1)
  assert.deepStrictEqual(sent[sent.length - 1], [0x80, 65, 127])

  midi.run()
  assert.deepStrictEqual(sent[sent.length - 1], [0x90, 65, 127])
})

test('different pitches on the same channel stay active together', () => {
  const { midi, sent } = loadMidi()
  midi.push(0, 3, 'C', 16, 4)
  midi.push(0, 3, 'D', 16, 4)
  assert.strictEqual(activeCount(midi), 2)
  assert.strictEqual(sent.length, 0)
})

test('repeated identical notes still retrigger', () => {
  const { midi, sent } = loadMidi()
  midi.push(0, 3, 'A', 16, 4)
  midi.run()
  midi.push(0, 3, 'A', 16, 4)
  assert.strictEqual(activeCount(midi), 1)
  assert.deepStrictEqual(sent[sent.length - 1], [0x80, 69, 127])
})

test('enharmonic notes in different octaves do not collide', () => {
  const { midi } = loadMidi()
  midi.push(0, 3, 'F', 16, 4)
  midi.push(0, 4, 'e', 16, 4)
  assert.strictEqual(activeCount(midi), 2)
})

test('enharmonic notes on different channels do not collide', () => {
  const { midi } = loadMidi()
  midi.push(0, 3, 'F', 16, 4)
  midi.push(1, 3, 'e', 16, 4)
  assert.strictEqual(activeCount(midi), 2)
})
