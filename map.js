(function(){
  'use strict';
  const sb = window.$sb;
  if (!sb) return;

  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  // EPSG:28191 to WGS84
  proj4.defs('EPSG:28191', '+proj=cass +lat_0=31.73439361111111 +lon_0=35.21208055555556 +x_0=170251.555 +y_0=126867.909 +a=6378300.789 +b=6356566.435 +towgs84=-235,-85,264,0,0,0,0 +units=m +no_defs +type=crs');
  const toWGS84 = (x, y) => {
    try {
      const [lon, lat] = proj4('EPSG:28191', 'WGS84', [Number(x), Number(y)]);
      return { lat, lon };
    } catch { return null; }
  };

  const map = L.map('map').setView([31.95, 35.23], 9);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap'
  }).addTo(map);

  async function loadWellsToMap(){
    const { data, error } = await sb.from('wells')
      .select('well_id,well_code,well_name,x,y,governorate,district')
      .limit(5000);
    if (error) { console.warn('map wells', error.message); return; }
    (data||[]).forEach(w => {
      if (w.x==null || w.y==null) return;
      const p = toWGS84(w.x, w.y);
      if (!p) return;
      L.marker([p.lat, p.lon]).addTo(map)
        .bindPopup(`<strong>${escapeHtml(w.well_code)}</strong><br>${escapeHtml(w.well_name||'')}<br>${escapeHtml(w.governorate||'')} - ${escapeHtml(w.district||'')}`);
    });
  }

  function escapeHtml(s){ return (s??'').toString().replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  loadWellsToMap();

  document.addEventListener('wells:changed', loadWellsToMap);
})();