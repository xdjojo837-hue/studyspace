import test from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateEntry, parseYouTubeUrl } from './youtubeUrl';
import { calculateElapsedMinutes, calculateRemainingSeconds, formatClock } from './timer';
import { formatBytes, hasValidMp3HeaderBytes, validateMp3FileMetadata } from './mp3Validation';
import { parseImportedMetadataJson } from './storage';
import type { YouTubeEntry } from '../types';

test('parseYouTubeUrl parses all supported video formats', () => {
  const id = 'dQw4w9WgXcQ';
  const watch = parseYouTubeUrl(`https://www.youtube.com/watch?v=${id}`);
  assert.equal(watch.valid, true);
  assert.equal(watch.contentType, 'video');
  assert.equal(watch.videoId, id);
  assert.equal(watch.normalizedUrl, `https://www.youtube.com/watch?v=${id}`);

  const shortUrl = parseYouTubeUrl(`https://youtu.be/${id}?si=abcdef`);
  assert.equal(shortUrl.valid, true);
  assert.equal(shortUrl.contentType, 'video');
  assert.equal(shortUrl.videoId, id);

  const shorts = parseYouTubeUrl(`https://www.youtube.com/shorts/${id}`);
  assert.equal(shorts.valid, true);
  assert.equal(shorts.contentType, 'video');
  assert.equal(shorts.videoId, id);

  const embed = parseYouTubeUrl(`https://www.youtube.com/embed/${id}`);
  assert.equal(embed.valid, true);
  assert.equal(embed.contentType, 'video');
  assert.equal(embed.videoId, id);
});

test('parseYouTubeUrl parses playlist and watch+list URLs', () => {
  const plId = 'PLrEnWoR732-BHrPp_Pm8_VleD68f9s14-';
  const pl = parseYouTubeUrl(`https://www.youtube.com/playlist?list=${plId}`);
  assert.equal(pl.valid, true);
  assert.equal(pl.contentType, 'playlist');
  assert.equal(pl.playlistId, plId);
  assert.equal(pl.videoId, undefined);

  const both = parseYouTubeUrl(`https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${plId}`);
  assert.equal(both.valid, true);
  assert.equal(both.contentType, 'playlist');
  assert.equal(both.videoId, 'dQw4w9WgXcQ');
  assert.equal(both.playlistId, plId);
  assert.ok(both.warning);
});

test('parseYouTubeUrl rejects unrelated domains, javascript schemes, and malformed IDs', () => {
  assert.equal(parseYouTubeUrl('https://example.com/watch?v=dQw4w9WgXcQ').valid, false);
  assert.equal(parseYouTubeUrl('javascript:alert(1)').valid, false);
  assert.equal(parseYouTubeUrl('<iframe src="https://evil.com"></iframe>').valid, false);
  assert.equal(parseYouTubeUrl('https://www.youtube.com/watch?v=short').valid, false);
  assert.equal(parseYouTubeUrl('').valid, false);
});

test('findDuplicateEntry detects duplicate video and playlist entries', () => {
  const entries: YouTubeEntry[] = [
    {
      id: 'yt_1',
      contentType: 'video',
      videoId: 'dQw4w9WgXcQ',
      originalUrl: 'https://youtu.be/dQw4w9WgXcQ',
      normalizedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Test',
      category: 'study',
      collection: 'ทั่วไป',
      tags: [],
      notes: '',
      watched: false,
      dateAdded: '2026-12-19T00:00:00.000Z',
      lastStatus: 'url_valid',
    },
  ];
  const dup = findDuplicateEntry(entries, parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'));
  assert.equal(dup?.id, 'yt_1');
  const fresh = findDuplicateEntry(entries, parseYouTubeUrl('https://www.youtube.com/watch?v=M7lc1UVf-VE'));
  assert.equal(fresh, undefined);
});

test('timer math stays accurate from timestamps', () => {
  const now = 100000;
  assert.equal(calculateRemainingSeconds(now + 90500, 100, now), 91);
  assert.equal(calculateRemainingSeconds(now - 5000, 100, now), 0);
  assert.equal(calculateRemainingSeconds(null, 42.8, now), 42);
  assert.equal(calculateElapsedMinutes(1500, 900), 10);
  assert.equal(formatClock(1500), '25:00');
  assert.equal(formatClock(3661), '01:01:01');
});

test('mp3 validation rejects empty, oversized, and non-MP3 files and checks headers', () => {
  assert.equal(validateMp3FileMetadata({ name: 'a.mp3', size: 1024, type: 'audio/mpeg' }).valid, true);
  assert.equal(validateMp3FileMetadata({ name: 'a.mp3', size: 0, type: 'audio/mpeg' }).valid, false);
  assert.equal(
    validateMp3FileMetadata({ name: 'huge.mp3', size: 26 * 1024 * 1024, type: 'audio/mpeg' }).valid,
    false
  );
  assert.equal(validateMp3FileMetadata({ name: 'doc.pdf', size: 1024, type: 'application/pdf' }).valid, false);
  assert.equal(hasValidMp3HeaderBytes(new Uint8Array([0x49, 0x44, 0x33, 0x03])), true);
  assert.equal(hasValidMp3HeaderBytes(new Uint8Array([0xff, 0xfb, 0x90, 0x00])), true);
  assert.equal(hasValidMp3HeaderBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46])), false); // PDF magic
  assert.equal(formatBytes(1536), '1.5 KB');
});

test('parseImportedMetadataJson accepts valid YouTube entries and drops invalid URLs', () => {
  const payload = JSON.stringify({
    youtubeEntries: [
      {
        title: 'Valid Clip',
        originalUrl: 'https://youtu.be/M7lc1UVf-VE',
        category: 'study',
        collection: 'เคมี',
      },
      {
        title: 'Bad Clip',
        originalUrl: 'https://evil.example/video',
        category: 'study',
        collection: 'เคมี',
      },
    ],
  });
  const res = parseImportedMetadataJson(payload);
  assert.equal(res.ok, true);
  assert.equal(res.entries?.length, 1);
  assert.equal(res.rejectedCount, 1);
  assert.equal(res.entries?.[0].normalizedUrl, 'https://www.youtube.com/watch?v=M7lc1UVf-VE');
});
