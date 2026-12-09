import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validCode } from './Scanner.tsx'

test('check digits', () => {
  assert.ok(validCode('011110503688'))
  assert.ok(validCode('0011110503688'))
  assert.ok(validCode('3017624010701'))
  assert.ok(!validCode('011110503689'))
  assert.ok(!validCode('12345'))
})
