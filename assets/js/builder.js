/* KAAMSETU Custom Website & Poster Request Config
   Shared constants for the shopkeeper request form and the owner Admin Panel. */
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

  const STATUS_LIST = [
    { key: 'pending',     label: 'Pending',     cls: 'b-warn' },
    { key: 'in_progress', label: 'In Progress', cls: 'b-info' },
    { key: 'completed',   label: 'Completed',   cls: 'b-good' },
    { key: 'delivered',   label: 'Delivered',   cls: 'b-good' }
  ];

  function defaultRequest(user) {
    const u = user || {};
    return {
      need: 'both',
      shopName: u.shop || '',
      ownerName: u.name || '',
      phone: '',
      mode: 'sell',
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

  function statusMeta(key) {
    return STATUS_LIST.find(s => s.key === key) || STATUS_LIST[0];
  }

  function needLabel(key) {
    return key === 'website' ? 'Website Only' : key === 'poster' ? 'Poster Only' : 'Website + Poster';
  }

  const api = { THEMES, UI_STYLES, POSTER_FORMATS, STATUS_LIST, defaultRequest, statusMeta, needLabel };
  root.KS_BUILDER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
