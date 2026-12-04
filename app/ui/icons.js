// Bộ icon SVG nội tuyến, không cần mạng.
(() => {
  const stroke = {
    bolt: '<path d="M13 2 4 14h7l-1 8 10-13h-7z"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    layers: '<path d="m12 3 10 5-10 5L2 8z"/><path d="m2 12.5 10 5 10-5M2 17l10 5 10-5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M10.3 2h3.4l.5 2.8 1.7.7 2.3-1.6 2.4 2.4-1.6 2.3.7 1.7 2.3.5v3.4l-2.8.5-.7 1.7 1.6 2.3-2.4 2.4-2.3-1.6-1.7.7-.5 2.3h-3.4l-.5-2.8-1.7-.7-2.3 1.6-2.4-2.4 1.6-2.3-.7-1.7L2 13.7v-3.4l2.8-.5.7-1.7-1.6-2.3 2.4-2.4 2.3 1.6 1.7-.7z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    tools: '<path d="M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3zM4 4l6 6M3 6l3-3"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    memory: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10v4M10 10v4M14 10v4M18 10v4"/>',
    usb: '<path d="M12 2v17M12 2 9.5 6h5zM6 9v3c0 2 6 3 6 5M18 8v4c0 2-6 2-6 4"/><circle cx="12" cy="20.5" r="1.8"/><circle cx="6" cy="8" r="1.4"/><path d="M16.7 6h2.6v2.6h-2.6z"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    folder: '<path d="M3 19V5a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v2M3 19l3-9h16l-3 9z"/>',
    gauge: '<path d="M3 18a10 10 0 1 1 18 0M12 15l4-5"/><circle cx="12" cy="15" r="1"/>',
    eraser: '<path d="m7 21-4-4a2 2 0 0 1 0-2.8L13.2 4a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L12 21zM22 21H7M8 9l7 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    terminal: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 3 3-3 3M12 15h5"/>',
    trash: '<path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 11v6M14 11v6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>',
    board: '<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
    plug: '<rect x="3" y="8" width="18" height="9" rx="3"/><path d="M7 8V5h10v3M8 12.5h8"/>',
    rocket: '<path d="M5 15c-2 1-2 6-2 6s5 0 6-2M9 15l-3-3c2-6 7-10 15-10 0 8-4 13-10 15zM6 12H2l4-4h4M12 18v4l4-4v-4"/><circle cx="15" cy="9" r="2"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    cloud: '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5M12 10v10M8.5 16.5 12 20l3.5-3.5"/>',
    arrow: '<path d="M4 12h16M13 5l7 7-7 7"/>',
    minus: '<path d="M5 12h14"/>',
    home: '<path d="M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.4-2.8 4.300M12 17.800h.01"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7.500 2.500 7.500h-17S6 15 6 9M10 20a2.200 2.200 0 0 0 4 0"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M4 14v7h16v-7"/>',
    chevron: '<path d="m5 15 7-7 7 7"/>',
    expand: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>',
    "ring-check": '<circle cx="12" cy="12" r="10"/><path d="m7.500 12.500 3 3 6-6.500"/>',
    square: '<rect x="5" y="5" width="14" height="14" rx="1"/>',
    x: '<path d="M5 5l14 14M19 5 5 19"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    key: '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 9-9M16 7l3 3M18 5l3 3"/>',
  };
  const solid = {
    user: '<circle cx="12" cy="9" r="4.500"/><path d="M3.500 22c0-4.700 4-7.200 8.500-7.200s8.500 2.500 8.500 7.200z"/>',
    "bolt-fill": '<path d="M13.5 1 3.5 14H11l-1 9 10.5-13.5H13z"/>',
    check: '<circle cx="12" cy="12" r="11"/><path d="m6.5 12.5 3.7 3.7 7.3-8" fill="none" stroke="var(--tick,#12351c)" stroke-width="2.8"/>',
    stop: '<path fill-rule="evenodd" d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM8 8h8v8H8z"/>',
    windows: '<path d="M3 5.5 10.5 4.4v7.1H3zM11.5 4.2 21 3v8.500h-9.5zM3 12.5h7.500v7.100L3 18.500zM11.500 12.500H21V21l-9.500-1.300z"/>',
    apple: '<path d="M16.4 12.7c0-2.5 2-3.700 2.100-3.800-1.200-1.700-3-1.900-3.600-2-1.500-.2-3 .9-3.800.9s-2-.9-3.300-.9c-1.7 0-3.200 1-4.100 2.500-1.700 3-.4 7.5 1.2 9.9.8 1.2 1.800 2.5 3.1 2.5 1.3-.1 1.700-.8 3.300-.8s1.900.8 3.300.8 2.200-1.2 3-2.4c1-1.4 1.400-2.7 1.400-2.8-.1 0-2.6-1-2.6-3.9zM14 5.3c.7-.8 1.100-2 1-3.200-1 0-2.200.7-2.9 1.500-.6.7-1.200 1.9-1 3.100 1.100.1 2.2-.6 2.9-1.4z"/>',
    android: '<path d="M6 9h12v9a1 1 0 0 1-1 1h-1.500v3a1.200 1.200 0 0 1-2.400 0v-3h-2.200v3a1.200 1.200 0 0 1-2.400 0v-3H7a1 1 0 0 1-1-1zM2.600 10a1.200 1.200 0 0 1 2.400 0v6a1.200 1.200 0 0 1-2.400 0zM19 10a1.200 1.200 0 0 1 2.400 0v6a1.200 1.200 0 0 1-2.400 0zM6 8a6 6 0 0 1 2.700-4.600L7.600 1.500l.5-.3 1.200 2a6.300 6.300 0 0 1 5.400 0l1.200-2 .5.3-1.100 1.900A6 6 0 0 1 18 8z"/>',
  };

  window.icon = (name) => {
    const filled = name in solid;
    const body = filled ? solid[name] : stroke[name] || "";
    const paint = filled ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
    return `<svg viewBox="0 0 24 24" ${paint} aria-hidden="true">${body}</svg>`;
  };
  document.querySelectorAll("i[data-icon]").forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
})();
