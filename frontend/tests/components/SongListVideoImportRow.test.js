// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
//
// What a library row says while a karaoke video is being imported, and after.
// The phase map is the only thing standing between the host and a raw
// server-side phase token: an unmapped phase falls through as-is, so
// `importing` read as lowercase `importing` in the row while the upload card
// above it said "Importing" for the same file.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

vi.mock('@/api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  songApi: { list: vi.fn(async () => ({ data: { songs: [] } })) },
  featuresApi: { get: vi.fn(async () => ({ data: {} })) },
}))

vi.mock('@/plugins/slots', () => ({
  getSlot: () => null,
  registerSlot: vi.fn(),
  slotHasContent: () => false,
}))

import SongList from '@/components/SongList.vue'
import { useSongsStore } from '@/stores/songs'

let wrapper = null

async function mountWith(songs) {
  const w = mount(SongList)
  const store = useSongsStore()
  store.songs = [...songs]
  store.loading = false
  await w.vm.$nextTick()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  localStorage.clear()
})

describe('a video import in progress', () => {
  it('reads "Importing", not the raw phase token', async () => {
    wrapper = await mountWith([
      { id: 1, title: 'Own Recording', artist: 'The Host', status: 'processing', phase: 'importing', has_video: true },
    ])
    expect(wrapper.find('.song-item__phase').text()).toBe('Importing')
  })

  it('says the same thing in the status badge', async () => {
    // The status column is off by default; switch it on the way a host does.
    localStorage.setItem('karaoke:libraryColumns', JSON.stringify(['title', 'artist', 'status']))
    wrapper = await mountWith([
      { id: 1, title: 'Own Recording', artist: 'The Host', status: 'processing', phase: 'importing', has_video: true },
    ])
    expect(wrapper.find('.lib-cell--status').text()).toContain('Importing')
  })
})

describe('the video mark', () => {
  it('marks a song that plays its own picture', async () => {
    wrapper = await mountWith([
      { id: 1, title: 'Own Recording', artist: 'The Host', status: 'ready', has_video: true },
    ])
    expect(wrapper.find('.song-item__video-mark').exists()).toBe(true)
  })

  it('leaves an ordinary song unmarked', async () => {
    wrapper = await mountWith([
      { id: 2, title: 'Ordinary Song', artist: 'The Host', status: 'ready' },
    ])
    expect(wrapper.find('.song-item__video-mark').exists()).toBe(false)
  })
})

describe('the title line', () => {
  const kids = (w) => [...w.find('.song-item__name').element.children]
    .map(el => el.classList[0] || el.tagName.toLowerCase())

  it('puts the now-playing marker before the title and the video mark after it', async () => {
    wrapper = await mountWith([
      { id: 1, title: 'Own Recording', artist: 'The Host', status: 'ready', has_video: true },
    ])
    useSongsStore().currentSong = { id: 1 }
    await wrapper.vm.$nextTick()
    const order = kids(wrapper)
    expect(order.indexOf('song-item__playing')).toBeLessThan(order.indexOf('song-item__title'))
    expect(order.indexOf('song-item__video-mark')).toBe(order.indexOf('song-item__title') + 1)
    // The title alone holds the song's name, so it alone truncates.
    expect(wrapper.find('.song-item__title').text()).toBe('Own Recording')
  })

  it('keeps every mark on the title\'s line, outside the truncating text', async () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const css = readFileSync(resolve(here, '../../src/components/SongList.vue'), 'utf8').split('<style')[1]
    expect(css).toMatch(/\.song-item__name\s*\{[^}]*display:\s*flex/)
    expect(css).toMatch(/\.song-item__title\s*\{[^}]*text-overflow:\s*ellipsis/)
    expect(css).toMatch(/\.song-item__video-mark\s*\{[^}]*flex:\s*none/)
    expect(css).toMatch(/\.song-item__playing\s*\{[^}]*flex:\s*none/)
  })
})

describe('a failed song', () => {
  const failed = { id: 3, title: 'Broken Sample', artist: '', status: 'failed' }

  it('says so in words beside the title when no other column does', async () => {
    wrapper = await mountWith([failed])
    const row = wrapper.find('.song-item')
    expect(row.classes()).toContain('song-item--failed')
    expect(row.find('.song-item__failed').text()).toContain('Failed')
    expect(row.find('.song-item__title').text()).toBe('Broken Sample')
  })

  it('leaves the word to the Status column when that is showing', async () => {
    localStorage.setItem('karaoke:libraryColumns', JSON.stringify(['title', 'artist', 'status']))
    wrapper = await mountWith([failed])
    expect(wrapper.find('.song-item__failed').exists()).toBe(false)
    expect(wrapper.find('.lib-cell--status').text()).toContain('failed')
  })

  it('marks nothing on a ready song', async () => {
    wrapper = await mountWith([{ id: 4, title: 'Fine Song', artist: 'A', status: 'ready' }])
    expect(wrapper.find('.song-item__failed').exists()).toBe(false)
    expect(wrapper.find('.song-item').classes()).not.toContain('song-item--failed')
  })
})
