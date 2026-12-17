// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { normaliseAmbient, normaliseWallpaper, sourceKind, isDimmed, ambientDigest, shuffled } from '../src/data/ambient.js';
import { listPhotos, photoUrl } from '../src/data/photos.js';
import '../src/family-hub-card.js';

const TZ = 'Europe/London';

describe('ambient config', () => {
  it('has sensible defaults and names bad keys', () => {
    expect(normaliseAmbient(true)).toEqual({ after: 300, interval: 30, photos: [], dimStart: null, dimEnd: null, dim: 0.25, shuffle: false, fit: 'cover' });
    expect(normaliseAmbient(undefined)).toBeNull();
    expect(normaliseAmbient({ photos: '/local/a.jpg', after: 60 }).photos).toEqual(['/local/a.jpg']);
    expect(() => normaliseAmbient('yes')).toThrow(/`ambient`/);
    expect(() => normaliseAmbient({ after: 5 })).toThrow(/ambient.after/);
    expect(() => normaliseAmbient({ interval: 1 })).toThrow(/ambient.interval/);
    expect(() => normaliseAmbient({ dim_start: '10pm', dim_end: '06:00' })).toThrow(/ambient.dim_start/);
    expect(() => normaliseAmbient({ dim_start: '22:00' })).toThrow(/both/);
    expect(() => normaliseAmbient({ dim: 2 })).toThrow(/ambient.dim/);
    expect(() => normaliseWallpaper(5)).toThrow(/wallpaper/);
    expect(normaliseWallpaper(' /local/w.jpg ')).toBe('/local/w.jpg');
  });

  it('takes shuffle and fit, and names bad values', () => {
    expect(normaliseAmbient({ shuffle: true, fit: 'filled' })).toMatchObject({ shuffle: true, fit: 'filled' });
    expect(normaliseAmbient({ shuffle: false, fit: 'contain' })).toMatchObject({ shuffle: false, fit: 'contain' });
    expect(normaliseAmbient({ fit: 'cover' }).fit).toBe('cover');
    expect(() => normaliseAmbient({ shuffle: 'yes' })).toThrow(/ambient\.shuffle/);
    expect(() => normaliseAmbient({ shuffle: 1 })).toThrow(/ambient\.shuffle/);
    expect(() => normaliseAmbient({ fit: 'stretch' })).toThrow(/ambient\.fit.*cover, contain, filled/);
    expect(() => normaliseAmbient('yes')).toThrow(/shuffle, fit/);
  });
});

describe('shuffled', () => {
  const list = ['a', 'b', 'c', 'd', 'e'];

  it('returns a permutation and leaves its input alone', () => {
    const copy = [...list];
    const out = shuffled(list);
    expect(out).not.toBe(list);
    expect(list).toEqual(copy);
    expect(out).toHaveLength(list.length);
    expect([...out].sort()).toEqual(copy);
  });

  it('is deterministic with a fixed random', () => {
    const seeded = () => { let x = 7; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; };
    const a = shuffled(list, seeded());
    expect(shuffled(list, seeded())).toEqual(a);
    expect(a).not.toEqual(list);
    expect(shuffled([], seeded())).toEqual([]);
  });
});

describe('photo frame', () => {
  const items = ['/local/p1.jpg', '/local/p2.jpg', '/local/p3.jpg', '/local/p4.jpg', '/local/p5.jpg', '/local/p6.jpg'].map((url) => ({ url }));
  class FakeImage { set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); } get src() { return this._src; } }

  const run = async (props, shows) => {
    vi.useFakeTimers();
    vi.stubGlobal('Image', FakeImage);
    const el = document.createElement('family-hub-ambient');
    Object.assign(el, { interval: 5, ...props });
    const seen = [];
    const front = () => el._layers[el._front];
    try {
      document.body.appendChild(el);
      await vi.advanceTimersByTimeAsync(50);
      seen.push(front());
      for (let n = 1; n < shows; n++) {
        await vi.advanceTimersByTimeAsync(5000);
        seen.push(front());
      }
      return { el, seen };
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  };

  it('keeps folder order without shuffle', async () => {
    const { el, seen } = await run({ items }, 8);
    expect(seen).toEqual([...items, ...items].slice(0, 8).map((i) => i.url));
    el.remove();
  });

  it('shows every photo once before any repeats when shuffled', async () => {
    const { el, seen } = await run({ items, shuffle: true }, items.length * 3);
    const urls = items.map((i) => i.url).sort();
    for (let r = 0; r < 3; r++) expect(seen.slice(r * 6, r * 6 + 6).sort()).toEqual(urls);
    for (let n = 1; n < seen.length; n++) expect(seen[n]).not.toBe(seen[n - 1]);
    el.remove();
  });

  it('starts at a different place each time it opens', async () => {
    const starts = new Set();
    for (let n = 0; n < 12; n++) {
      const { el, seen } = await run({ items, shuffle: true }, 1);
      starts.add(seen[0]);
      el.remove();
    }
    expect(starts.size).toBeGreaterThan(1);
  });

  it('picks up a list that arrives after it opens', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('Image', FakeImage);
    try {
      const el = document.createElement('family-hub-ambient');
      Object.assign(el, { interval: 5, items: [], shuffle: true });
      document.body.appendChild(el);
      await vi.advanceTimersByTimeAsync(50);
      el.items = items;
      await vi.advanceTimersByTimeAsync(50);
      expect(items.map((i) => i.url)).toContain(el._layers[el._front]);
      el.remove();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('renders the blurred fill and the whole photo for fit: filled', async () => {
    const { el } = await run({ items: [{ url: "/local/o'k.jpg" }], fit: 'filled' }, 1);
    await el.updateComplete;
    const ph = el.shadowRoot.querySelector('.ph.on');
    expect(ph.classList.contains('fit-filled')).toBe(true);
    const back = ph.querySelector('.fill');
    const fore = ph.querySelector('.whole');
    expect(back.getAttribute('style')).toContain("url('/local/o%27k.jpg')");
    expect(fore.getAttribute('style')).toContain("url('/local/o%27k.jpg')");
    el.remove();
  });

  it('uses contain for fit: contain and keeps the single layer for cover', async () => {
    let { el } = await run({ items: [{ url: '/local/a.jpg' }], fit: 'contain' }, 1);
    await el.updateComplete;
    let ph = el.shadowRoot.querySelector('.ph.on');
    expect(ph.classList.contains('fit-contain')).toBe(true);
    expect(ph.children).toHaveLength(0);
    el.remove();
    ({ el } = await run({ items: [{ url: '/local/a.jpg' }] }, 1));
    await el.updateComplete;
    ph = el.shadowRoot.querySelector('.ph.on');
    expect(ph.className.trim().split(/\s+/)).toEqual(['ph', 'on']);
    expect(ph.children).toHaveLength(0);
    expect(ph.getAttribute('style')).toBe("background-image:url('/local/a.jpg')");
    el.remove();
  });

  it('tells sources apart', () => {
    expect(['linear-gradient(#000, #fff)', 'image.garden', 'camera.porch', 'media-source://media_source/local/photos', '/local/a.jpg', 'https://x.test/a.jpg'].map(sourceKind))
      .toEqual(['gradient', 'entity', 'entity', 'media', 'url', 'url']);
  });

  it('dims across midnight in local time', () => {
    const a = normaliseAmbient({ dim_start: '22:00', dim_end: '06:30' });
    expect(isDimmed(a, new Date('2026-12-10T21:59:00Z'), TZ)).toBe(false);
    expect(isDimmed(a, new Date('2026-12-10T22:00:00Z'), TZ)).toBe(true);
    expect(isDimmed(a, new Date('2026-12-11T06:29:00Z'), TZ)).toBe(true);
    expect(isDimmed(a, new Date('2026-12-11T06:30:00Z'), TZ)).toBe(false);
    // British Summer Time: 22:00 local is 21:00 UTC.
    expect(isDimmed(a, new Date('2026-07-10T21:00:00Z'), TZ)).toBe(true);
    expect(isDimmed(normaliseAmbient(true), new Date(), TZ)).toBe(false);
  });
});

describe('ambient digest', () => {
  const at = (h, m = 0) => new Date(Date.UTC(2026, 11, 10, h, m));
  const ev = (summary, start, end, extra = {}) => ({ summary, start, end, allDay: false, ...extra });
  const model = {
    people: [
      { id: 'a', name: 'Ana', color: '#b36ad6', initials: 'A', events: [ev('Swim', at(16), at(17)), ev('Piano', at(8), at(9))], tasks: [{ done: false }, { done: true }] },
      { id: 'b', name: 'Ben', color: '#4a9eff', initials: 'B', events: [ev('Football', at(15), at(16))], tasks: [{ done: true }] },
      { id: 'c', name: 'Cal', color: '#f28a35', initials: 'C', events: [], tasks: [] },
    ],
    meals: [ev('Fajitas', at(18), at(19))],
  };

  it('picks what is on now, the next thing, dinner and what is left', () => {
    const d = ambientDigest(model, at(8, 30), TZ);
    expect(d.current.summary).toBe('Piano');
    expect(d.next.summary).toBe('Football');
    expect(d.next.person.name).toBe('Ben');
    expect(d.meals.map((m) => m.summary)).toEqual(['Fajitas']);
    expect(d.left.map((r) => [r.person.name, r.left])).toEqual([['Ana', 1], ['Ben', 0]]);
  });

  it('looks to tomorrow once today is over', () => {
    const late = { ...model, people: [{ ...model.people[0], events: [ev('School', new Date(Date.UTC(2026, 11, 11, 8, 30)), new Date(Date.UTC(2026, 11, 11, 15)))] }] };
    expect(ambientDigest(late, at(21), TZ).next.summary).toBe('School');
  });
});

describe('photos', () => {
  it('lists a media folder and resolves each picture when shown', async () => {
    const callWS = vi.fn(async (msg) => {
      if (msg.type === 'media_source/browse_media') {
        return { media_class: 'directory', can_expand: true, children: [
          { media_content_id: 'media-source://media_source/local/p/a.jpg', media_class: 'image' },
          { media_content_id: 'media-source://media_source/local/p/sub', media_class: 'directory', can_expand: true },
          { media_content_id: 'media-source://media_source/local/p/b.png', media_class: 'app', media_content_type: 'image/png' },
          { media_content_id: 'media-source://media_source/local/p/c.mp4', media_class: 'video' },
        ] };
      }
      return { url: `/media/local/p/${msg.media_content_id.split('/').pop()}?authSig=x` };
    });
    const hass = { callWS, states: { 'image.garden': { attributes: { entity_picture: '/api/image_proxy/image.garden?token=t' } } } };
    const items = await listPhotos(hass, ['media-source://media_source/local/p', '/local/x.jpg', 'image.garden']);
    expect(items).toEqual([
      { media: 'media-source://media_source/local/p/a.jpg' },
      { media: 'media-source://media_source/local/p/b.png' },
      { url: '/local/x.jpg' },
      { entity: 'image.garden' },
    ]);
    expect(await photoUrl(hass, items[0])).toBe('/media/local/p/a.jpg?authSig=x');
    expect(callWS).toHaveBeenLastCalledWith({ type: 'media_source/resolve_media', media_content_id: 'media-source://media_source/local/p/a.jpg', expires: 3600 });
    expect(await photoUrl(hass, items[2])).toBe('/local/x.jpg');
    expect(await photoUrl(hass, items[3])).toBe('/api/image_proxy/image.garden?token=t');
  });

  it('carries on when a folder or picture cannot be read', async () => {
    const hass = { callWS: vi.fn().mockRejectedValue(new Error('Unknown source')) };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await listPhotos(hass, ['media-source://nope', '/local/ok.jpg'])).toEqual([{ url: '/local/ok.jpg' }]);
    expect(await photoUrl(hass, { media: 'media-source://nope/a.jpg' })).toBeNull();
    warn.mockRestore();
  });
});

describe('card: wallpaper and ambient', () => {
  const hass = {
    config: { time_zone: TZ }, themes: { darkMode: false }, locale: { language: 'en', time_format: '24' }, language: 'en',
    states: { 'image.garden': { state: 'x', attributes: { entity_picture: '/api/image_proxy/image.garden?token=t' } } },
    callApi: async () => [], callWS: async () => ({ items: [] }), callService: async () => {},
  };
  const mount = async (extra) => {
    const el = document.createElement('family-hub-card');
    el.setConfig({ people: [{ name: 'Ana', todo: 'todo.ana' }], ...extra });
    document.body.appendChild(el);
    el.hass = hass;
    await el.updateComplete;
    return el;
  };

  it('paints a wallpaper from a gradient or an image entity', async () => {
    let el = await mount({ wallpaper: 'linear-gradient(160deg, #345, #123)' });
    let card = el.shadowRoot.querySelector('ha-card');
    expect(card.classList.contains('wall')).toBe(true);
    expect(card.getAttribute('style')).toContain('linear-gradient(160deg, #345, #123)');
    el.remove();
    el = await mount({ wallpaper: 'image.garden' });
    card = el.shadowRoot.querySelector('ha-card');
    expect(card.getAttribute('style')).toContain('/api/image_proxy/image.garden?token=t');
    el.remove();
  });

  it('opens the frame after a quiet spell, and a touch restarts the wait', async () => {
    vi.useFakeTimers();
    try {
      const el = await mount({ ambient: { after: 60, photos: ['/local/a.jpg'] } });
      await vi.advanceTimersByTimeAsync(50_000);
      el.dispatchEvent(new Event('pointerdown'));
      await vi.advanceTimersByTimeAsync(50_000);
      expect(el.shadowRoot.querySelector('family-hub-ambient')).toBeNull();
      await vi.advanceTimersByTimeAsync(11_000);
      await el.updateComplete;
      const frame = el.shadowRoot.querySelector('family-hub-ambient');
      expect(frame).not.toBeNull();
      frame.click();
      await el.updateComplete;
      expect(el.shadowRoot.querySelector('family-hub-ambient')).toBeNull();
      el.remove();
    } finally {
      vi.useRealTimers();
    }
  });
});
