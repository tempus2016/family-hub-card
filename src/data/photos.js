import { sourceKind } from './ambient.js';

/**
 * Photos for the frame and the wallpaper. A media-source folder is listed
 * once (its first level of pictures); each picture's address is resolved
 * just before it is shown, because Home Assistant signs media URLs for a
 * limited time and rotates entity picture tokens.
 */

export async function listPhotos(hass, sources) {
  const out = [];
  for (const src of sources || []) {
    const kind = sourceKind(src);
    if (kind === 'entity') out.push({ entity: src });
    else if (kind === 'url') out.push({ url: src });
    else if (kind === 'media') {
      try {
        const node = await hass.callWS({ type: 'media_source/browse_media', media_content_id: src });
        if (node?.media_class === 'image' && !node.can_expand) out.push({ media: src });
        for (const c of node?.children || []) {
          if (c.media_class === 'image' || /^image\//.test(c.media_content_type || '')) out.push({ media: c.media_content_id });
        }
      } catch (err) {
        console.warn(`family-hub-card: could not list photos in ${src}`, err);
      }
    }
  }
  return out;
}

export async function photoUrl(hass, item) {
  if (!item) return null;
  if (item.url) return item.url;
  if (item.entity) return hass?.states?.[item.entity]?.attributes?.entity_picture || null;
  try {
    const res = await hass.callWS({ type: 'media_source/resolve_media', media_content_id: item.media, expires: 3600 });
    return res?.url || null;
  } catch (err) {
    console.warn(`family-hub-card: could not open ${item.media}`, err);
    return null;
  }
}
