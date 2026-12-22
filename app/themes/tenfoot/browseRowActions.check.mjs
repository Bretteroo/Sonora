// From the repository root: node app/themes/tenfoot/browseRowActions.check.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browseRowActions, canOpenSearchResult, isUsableSearchResult } from './browseRowActions.js'

const track = { uri: 'x-file-cifs://library/track.flac', item_type: 'track' }
const entries = (actions) => actions.map(({ id }) => id)

test('a queueable row offers actions in display order and adds Play In only when available', () => {
  const ordinary = ['now', 'next', 'add', 'replace', 'favorite', 'addToPlaylist']
  assert.deepEqual(entries(browseRowActions(track, { queueable: true })), ordinary)
  assert.deepEqual(entries(browseRowActions(track, { queueable: true, canPlayIn: () => true })),
    [...ordinary, 'playIn'])
})

test('Music Library albums have playback actions while Imported Playlists and Folders only open', () => {
  const context = { atLibrary: true, isLibraryObject: true }
  assert.deepEqual(entries(browseRowActions({ id: 'A:ALBUM', is_container: true }, context)),
    ['now', 'next', 'add', 'replace', 'favorite', 'addToPlaylist'])
  for (const id of ['A:PLAYLISTS', 'S:']) {
    assert.deepEqual(browseRowActions({ id, is_container: true }, context), [])
  }
})

test('a playable Recently Played station keeps Add to Playlist visible but disabled', () => {
  const station = { uri: 'x-sonosapi-stream:station', item_type: 'station' }
  const context = { atRecentlyPlayed: true }
  assert.deepEqual(browseRowActions(station, context), [
    { id: 'now' }, { id: 'favorite', disabled: false }, { id: 'addToPlaylist', disabled: true },
  ])
  assert.deepEqual(browseRowActions({ ...station, available: false }, context), [
    { id: 'favorite', disabled: true }, { id: 'addToPlaylist', disabled: true },
  ])
})

test('saving a favorite changes the action and favorite search results can still open', () => {
  assert.deepEqual(entries(browseRowActions(track, { isSavedFavorite: () => true })), ['now', 'unfavorite'])
  const favorite = { kind: 'favorite', browse_id: 'album', service_id: 7 }
  assert.equal(canOpenSearchResult(favorite), true)
  assert.equal(isUsableSearchResult(favorite), true)
  assert.equal(isUsableSearchResult({ ...favorite, available: false }), false)
  assert.deepEqual(entries(browseRowActions({ ...favorite, ...track }, { search: true })), ['now'])
})

test('playlist moves stay in order and respect the first and last positions', () => {
  const context = { removal: 'removeFromPlaylist', total: 3 }
  for (const [position, downDisabled, upDisabled] of [[1, false, true], [2, false, false], [3, true, false]]) {
    assert.deepEqual(browseRowActions({}, { ...context, position }), [
      { id: 'moveDown', disabled: downDisabled },
      { id: 'moveUp', disabled: upDisabled },
      { id: 'removeFromPlaylist' },
    ])
  }
})
