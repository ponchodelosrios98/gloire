import { describe, it, expect } from 'vitest';
import { matchUrl, isBlockedUrl, toHostsSection, applyHostsSection, HOSTS_BEGIN, HOSTS_END, toChromePolicy } from '../src/blocklist.js';

describe('matchUrl', () => {
  it('bloquea redes sociales y subdominios', () => {
    expect(isBlockedUrl('https://www.instagram.com/reels/')).toBe(true);
    expect(isBlockedUrl('https://m.facebook.com')).toBe(true);
    expect(isBlockedUrl('https://x.com/home')).toBe(true);
    expect(isBlockedUrl('https://old.reddit.com/r/all')).toBe(true);
    expect(isBlockedUrl('tiktok.com')).toBe(true);
    expect(isBlockedUrl('https://www.threads.net/@someone')).toBe(true);
  });
  it('permite YouTube, Spotify y resto de internet', () => {
    expect(isBlockedUrl('https://www.youtube.com/watch?v=abc')).toBe(false);
    expect(isBlockedUrl('https://open.spotify.com/track/1')).toBe(false);
    expect(isBlockedUrl('https://github.com')).toBe(false);
    expect(isBlockedUrl('https://notx.com')).toBe(false);
    expect(isBlockedUrl('https://fakex.com.evil')).toBe(false);
  });
  it('LinkedIn: bloquea solo el feed', () => {
    expect(matchUrl('https://www.linkedin.com/feed/')).toEqual({ blocked: true, reason: 'path', rule: 'linkedin.com/feed' });
    expect(isBlockedUrl('https://www.linkedin.com/feed/update/urn:li:activity:1')).toBe(true);
    expect(isBlockedUrl('https://www.linkedin.com/messaging/')).toBe(false);
    expect(isBlockedUrl('https://www.linkedin.com/in/poncho')).toBe(false);
    expect(isBlockedUrl('https://www.linkedin.com/feedback')).toBe(false);
  });
  it('tolera URLs internas y basura', () => {
    expect(isBlockedUrl('chrome://newtab')).toBe(false);
    expect(isBlockedUrl('')).toBe(false);
    expect(isBlockedUrl('not a url at all ::')).toBe(false);
  });
});

describe('hosts', () => {
  const base = '##\n# Host Database\n127.0.0.1\tlocalhost\n255.255.255.255\tbroadcasthost\n::1             localhost\n';
  it('inserta y quita la sección de forma idempotente', () => {
    const section = toHostsSection();
    const withSection = applyHostsSection(base, section);
    expect(withSection).toContain(HOSTS_BEGIN);
    expect(withSection).toContain('0.0.0.0 www.instagram.com');
    expect(withSection).toContain('127.0.0.1\tlocalhost');
    expect(applyHostsSection(withSection, section)).toBe(withSection);
    const removed = applyHostsSection(withSection, null);
    expect(removed).not.toContain(HOSTS_BEGIN);
    expect(removed).not.toContain('instagram');
    expect(removed).toContain('127.0.0.1\tlocalhost');
  });
  it('repara una sección mutilada', () => {
    const section = toHostsSection();
    const broken = base + '\n' + HOSTS_BEGIN + '\n0.0.0.0 instagram.com\n'; // sin END
    const fixed = applyHostsSection(broken, section);
    expect(fixed.split(HOSTS_BEGIN).length).toBe(2);
    expect(fixed).toContain(HOSTS_END);
  });
});

describe('chrome policy', () => {
  it('incluye dominios y path de linkedin, permite youtube/spotify', () => {
    const p = toChromePolicy();
    expect(p.URLBlocklist).toContain('instagram.com');
    expect(p.URLBlocklist).toContain('linkedin.com/feed');
    expect(p.URLAllowlist).toContain('youtube.com');
    expect(p.URLAllowlist).toContain('spotify.com');
  });
});
