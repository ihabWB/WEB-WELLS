// Readings List (search + refresh), newest first, labels via wells map
(function(){
  'use strict';

  const sb = window.$sb;
  if (!sb) return;
  const $ = (id) => document.getElementById(id);

  const rlFilterText = $('rlFilterText');
  const btnRLRefresh = $('btnRLRefresh');
  const tblReadings = $('tblReadings');
  const rlStatus = $('rlStatus');

  let readingsCache = [];
  const wellsMap = new Map(); // well_id -> {well_code, governorate, district}

  init();

  async function init(){
    await preloadWells();
    btnRLRefresh?.addEventListener('click', loadAndRender);
    rlFilterText?.addEventListener('input', ()=> render(readingsCache, rlFilterText.value));
    await loadAndRender();

    document.addEventListener('wells:changed', async ()=>{
      await preloadWells();
      render(readingsCache, rlFilterText.value || '');
    });
  }

  async function preloadWells(){
    try{
      const { data, error } = await sb.from('wells')
        .select('well_id, well_code, governorate, district')
        .order('well_code', { ascending:true })
        .limit(5000);
      if (error) throw error;
      wellsMap.clear();
      (data||[]).forEach(w => wellsMap.set(String(w.well_id), {
        code: w.well_code || '',
        gov: w.governorate || '',
        dist: w.district || ''
      }));
    }catch(e){
      console.warn('wells map error:', e.message);
    }
  }

  async function loadAndRender(){
    setStatus('Loading…');
    try{
      const { data, error } = await sb.from('monthly_readings')
        .select('*')
        .order('reading_date', { ascending:false })
        .order('well_id', { ascending:true })
        .limit(20000);
      if (error) throw error;
      readingsCache = data || [];
      render(readingsCache, rlFilterText?.value || '');
      setStatus(`Loaded ${readingsCache.length} readings`);
    }catch(e){
      console.error('Readings load error:', e);
      readingsCache = [];
      render([], '');
      setStatus(`Error: ${e.message}`, true);
    }
  }

  function render(rows, filterText){
    const q = (filterText || '').toLowerCase().trim();
    const out = [];
    let shown = 0;

    for (const r of rows){
      const meta = wellsMap.get(String(r.well_id)) || {};
      const code = meta.code || '';
      const gov = meta.gov || '';
      const dist = meta.dist || '';
      const date = (r.reading_date ? String(r.reading_date).slice(0,10) : '');
      const last = +r.meter_last_m3 || 0;
      const curr = +r.meter_current_m3 || 0;
      const diff = (r.monthly_abstraction_m3 != null) ? Number(r.monthly_abstraction_m3) : (curr - last);
      const notes = r.notes || '';

      const hay = `${code} ${gov} ${dist} ${date} ${notes} ${last} ${curr} ${diff}`.toLowerCase();
      if (q && !hay.includes(q)) continue;

      out.push(`<tr>
        <td>${esc(code)}</td>
        <td>${esc(gov)}</td>
        <td>${esc(dist)}</td>
        <td>${esc(date)}</td>
        <td>${fmt(last)}</td>
        <td>${fmt(curr)}</td>
        <td>${fmt(diff)}</td>
        <td>${fmt(r.static_water_level_m)}</td>
        <td>${fmt(r.dynamic_water_level_m)}</td>
        <td>${fmt(r.pumping_hours)}</td>
        <td>${esc(notes)}</td>
      </tr>`);
      shown++;
    }

    tblReadings.innerHTML = out.join('');
    if (shown === 0) setStatus('No readings match the current filter.');
    else setStatus(`Showing ${shown} of ${rows.length} readings`);
  }

  function setStatus(text, isError=false){
    rlStatus.textContent = text;
    rlStatus.style.color = isError ? '#ef4444' : '';
  }

  function esc(s){ return (s ?? '').toString().replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function fmt(n){ return Number.isFinite(+n) ? (Math.round(+n*100)/100).toLocaleString() : ''; }

})();