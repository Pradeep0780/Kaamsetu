/* KAAMSETU Custom Website & Poster Request Helper
   Builds a clean, structured WhatsApp message from the shopkeeper's details
   so the owner receives the order on WhatsApp and builds the website/poster. */
(function (root) {
  'use strict';

  const THEMES = [
    { key: 'emerald', name: 'Emerald',    primary: '#059669' },
    { key: 'blue',    name: 'Royal Blue', primary: '#2563eb' },
    { key: 'saffron', name: 'Saffron',    primary: '#ea580c' },
    { key: 'rose',    name: 'Rose',       primary: '#e11d48' },
    { key: 'violet',  name: 'Violet',     primary: '#7c3aed' },
    { key: 'slate',   name: 'Slate Dark', primary: '#0f172a' }
  ];

  const UI_STYLES = [
    { key: 'modern',  name: 'Modern Clean',    desc: 'Soft cards & rounded buttons' },
    { key: 'bold',    name: 'Bold Vibrant',    desc: 'Bright hero & strong highlights' },
    { key: 'classic', name: 'Classic Minimal', desc: 'Simple, clean & elegant look' }
  ];

  const POSTER_FORMATS = [
    { key: 'square',    name: 'Instagram Post',    dim: '1080×1080', icon: '📸' },
    { key: 'reel',      name: 'Instagram Reel',    dim: '1080×1920', icon: '🎬' },
    { key: 'story',     name: 'WhatsApp Status',   dim: '1080×1920', icon: '💬' },
    { key: 'yt_thumb',  name: 'YouTube Thumbnail', dim: '1280×720',  icon: '▶️' },
    { key: 'yt_banner', name: 'YouTube Banner',    dim: '2560×1440', icon: '📺' },
    { key: 'fb_post',   name: 'Facebook Post',     dim: '1200×630',  icon: '📘' },
    { key: 'banner',    name: 'Web Banner',        dim: '1200×675',  icon: '🌐' },
    { key: 'a4_flyer',  name: 'A4 Flyer (Print)',  dim: '1240×1754', icon: '🖨️' }
  ];

  function defaultRequest(user) {
    const u = user || {};
    return {
      need: 'both',         // 'both' | 'website' | 'poster'
      shopName: u.shop || '',
      ownerName: u.name || '',
      phone: '',
      mode: 'sell',         // 'sell' | 'service'
      theme: 'emerald',
      uiStyle: 'modern',
      posterFormat: 'square',
      tagline: '',
      offer: '',
      address: '',
      hours: '',
      upiId: '',
      itemsText: '',
      notes: ''
    };
  }

  function buildRequestMessage(req) {
    const r = Object.assign(defaultRequest(), req || {});
    const theme = THEMES.find(t => t.key === r.theme) || THEMES[0];
    const style = UI_STYLES.find(s => s.key === r.uiStyle) || UI_STYLES[0];
    const pFmt = POSTER_FORMATS.find(f => f.key === r.posterFormat) || POSTER_FORMATS[0];
    const needLabel = r.need === 'website'
      ? 'Website Only'
      : r.need === 'poster'
        ? 'Poster Only'
        : 'Both (Website + Poster)';

    const lines = [
      '🆕 *New Custom Order — KAAMSETU*',
      '',
      `*Order Type:* ${needLabel}`,
      `*Shop Name:* ${String(r.shopName || '—').trim()}`,
      `*Owner Name:* ${String(r.ownerName || '—').trim()}`,
      `*Shopkeeper Phone:* ${String(r.phone || '—').trim()}`,
      `*Business Type:* ${r.mode === 'service' ? 'Service Shop (Salon / Parlour / Repair / Booking)' : 'Selling Store (Products / Online Shop)'}`,
      `*Preferred Color:* ${theme.name} (${theme.primary})`,
      `*UI Style:* ${style.name}`
    ];

    if (r.need !== 'website') {
      lines.push(`*Poster Site / Size:* ${pFmt.name} (${pFmt.dim})`);
    }
    if (String(r.tagline || '').trim()) lines.push(`*Tagline:* ${r.tagline.trim()}`);
    if (String(r.offer || '').trim()) lines.push(`*Offer / Headline:* ${r.offer.trim()}`);
    if (String(r.address || '').trim()) lines.push(`*Address:* ${r.address.trim()}`);
    if (String(r.hours || '').trim()) lines.push(`*Opening Hours:* ${r.hours.trim()}`);
    if (String(r.upiId || '').trim()) lines.push(`*UPI ID:* ${r.upiId.trim()}`);
    if (String(r.itemsText || '').trim()) {
      lines.push('', `*${r.mode === 'service' ? 'Services / Features' : 'Products / Items'}:*`, r.itemsText.trim());
    }
    if (String(r.notes || '').trim()) {
      lines.push('', '*How I want it (Details):*', r.notes.trim());
    }
    lines.push('', '📷 I will attach my shop photos below in this chat.', 'Please build this and send it back. Thank you! 🙏');
    return lines.join('\n');
  }

  function requestWhatsAppUrl(adminPhone, req) {
    const digits = String(adminPhone || '').replace(/\D+/g, '');
    const waNum = digits ? (digits.length === 10 ? '91' + digits : digits) : '';
    const msg = buildRequestMessage(req);
    return `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
  }

  const api = { THEMES, UI_STYLES, POSTER_FORMATS, defaultRequest, buildRequestMessage, requestWhatsAppUrl };
  root.KS_BUILDER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
