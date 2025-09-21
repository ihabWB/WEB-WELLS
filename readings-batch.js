// Monthly Readings: Single Entry (classic) + Batch Entry grid
(function(){
  'use strict';

  const sb = window.$sb;
  if (!sb) return;
  const $ = (id) => document.getElementById(id);

  // Mode toggle
  const btnModeSingle = $('btnModeSingle');
  const btnModeBatch  = $('btnModeBatch');
  const readingsSingle = $('readingsSingle');
  const readingsBatch  = $('readingsBatch');

  // Single entry elements
  const singleWell   = $('singleWell');
  const singleDate   = $('singleDate');
  const singleAbs    = $('singleAbs');
  const singleLast   = $('singleLast');
  const singleCurr   = $('singleCurr');
  const singleHours  = $('singleHours');
  const singleStatic = $('singleStatic');
  const singleDynamic= $('singleDynamic');
  const singleNotes  = $('singleNotes');
  const btnSingleSave= $('btnSingleSave');
  const singleStatus = $('singleStatus');

  // Batch elements
  const rbDefaultWell = $('rbDefaultWell');
  const rbAddRow = $('rbAddRow');
  const rbDuplicateLast = $('rbDuplicateLast');
  const rbClear = $('rbClear');
  const rbSaveAll = $('rbSaveAll');
  const rbTbody = $('rbTbody');
  const rbStatus = $('rbStatus');

  // Data
  const wells = [];
  let rows = [];
  let seq = 1;
  let singleAbsTouched = false;

  init();

  async function init(){
    await loadWells();
    setMode('single');

    // Single bindings
    ['input','change'].forEach(evt=>{
      singleLast?.addEventListener(evt, onMetersChange);
      singleCurr?.addEventListener(evt, onMetersChange);
    });
    singleAbs?.addEventListener('input', ()=> { singleAbsTouched = String(singleAbs.value||'').trim() !== ''; });
    $('formReadingSingle')?.addEventListener('submit', (e)=>{ e.preventDefault(); onSingleSave(); });
    btnSingleSave?.addEventListener('click', onSingleSave);

    // Batch grid default row
    addRow();
    rbAddRow?.addEventListener('click', ()=> addRow());
    rbDuplicateLast?.addEventListener('click', duplicateLast);
    rbClear?.addEventListener('click', ()=> { rows = []; renderBatch(); setBatchStatus('Cleared.'); });
    rbSaveAll?.addEventListener('click', saveAllBatch);

    // Mode switch
    btnModeSingle?.addEventListener('click', ()=> setMode('single'));
    btnModeBatch?.addEventListener('click', ()=> setMode('batch'));

    // Refresh wells dropdowns when wells change
    document.addEventListener('wells:changed', async () => {
      await loadWells();
      renderBatch();
    });
  }

  function setMode(mode){
    const isSingle = mode === 'single';
    readingsSingle.style.display = isSingle ? '' : 'none';
    readingsBatch.style.display  = isSingle ? 'none' : '';
    btnModeSingle?.classList.toggle('active', isSingle);
    btnModeBatch?.classList.toggle('active', !isSingle);
  }

  async function loadWells(){
    try{
      const { data, error } = await sb.from('wells')
        .select('well_id, well_code')
        .order('well_code', { ascending:true })
        .limit(5000);
      if (error) throw error;
      wells.length = 0;
      (data||[]).forEach(w => wells.push(w));
      // Populate selects
      if (singleWell){
        singleWell.innerHTML = wells.map(w => `<option value="${w.well_id}">${esc(w.well_code)}</option>`).join('');
      }
      if (rbDefaultWell){
        rbDefaultWell.innerHTML = wells.map(w => `<option value="${w.well_id}">${esc(w.well_code)}</option>`).join('');
      }
    }catch(e){
      setSingleStatus('Failed to load wells list.', true);
      setBatchStatus('Failed to load wells list.', true);
    }
  }

  // Single entry
  function onMetersChange(){
    if (singleAbsTouched) return;
    const l = Number(singleLast.value);
    const c = Number(singleCurr.value);
    if (Number.isFinite(l) && Number.isFinite(c)) {
      singleAbs.value = String(c - l);
    } else {
      singleAbs.value = '';
    }
  }

  async function onSingleSave(){
    setSingleStatus('Saving…');
    const payloadBase = {
      well_id: singleWell?.value || '',
      reading_date: singleDate?.value || '',
      meter_last_m3: valNumOrNull(singleLast?.value),
      meter_current_m3: valNumOrNull(singleCurr?.value),
      static_water_level_m: valNumOrNull(singleStatic?.value),
      dynamic_water_level_m: valNumOrNull(singleDynamic?.value),
      pumping_hours: valNumOrNull(singleHours?.value),
      notes: (singleNotes?.value || '') || null
    };
    if (!payloadBase.well_id) return setSingleStatus('Select a well.', true);
    if (!payloadBase.reading_date) return setSingleStatus('Select a date.', true);
    if (isFiniteNum(payloadBase.meter_last_m3) && isFiniteNum(payloadBase.meter_current_m3) && payloadBase.meter_current_m3 < payloadBase.meter_last_m3)
      return setSingleStatus('Meter current is less than last (DB constraint).', true);

    const manualAbs = (String(singleAbs?.value || '').trim() !== '') ? Number(singleAbs.value) : null;

    let warnedManual = false;
    try{
      const withAbs = manualAbs!=null
        ? { ...payloadBase, monthly_abstraction_m3: manualAbs }
        : { ...payloadBase, monthly_abstraction_m3: null };
      const { error } = await sb.from('monthly_readings')
        .upsert(withAbs, { onConflict: 'well_id,year,month', ignoreDuplicates: false });
      if (error) {
        if (/generated|cannot insert|immutable column/i.test(error.message||'')) {
          warnedManual = true;
          const { error: e2 } = await sb.from('monthly_readings')
            .upsert(payloadBase, { onConflict: 'well_id,year,month', ignoreDuplicates: false });
          if (e2) throw e2;
        } else throw error;
      }
      setSingleStatus(warnedManual ? 'Saved (manual abstraction ignored by DB; apply schema migration).' : 'Saved.');
    }catch(e){
      setSingleStatus(`Error: ${e.message}`, true);
    }
  }

  function setSingleStatus(msg, err){
    singleStatus.textContent = msg;
    singleStatus.style.color = err ? '#ef4444' : '';
  }

  // Batch grid
  function addRow(seed){
    const defWell = rbDefaultWell?.value || (wells[0]?.well_id || '');
    const today = new Date().toISOString().slice(0,10);
    rows.push({
      rid: seq++,
      well_id: seed?.well_id ?? defWell,
      date: seed?.date ?? today,
      last: seed?.last ?? '',
      curr: seed?.curr ?? '',
      abs: seed?.abs ?? '',
      manualAbs: seed?.manualAbs ?? false,
      static: seed?.static ?? '',
      dynamic: seed?.dynamic ?? '',
      hours: seed?.hours ?? '',
      notes: seed?.notes ?? '',
      err: ''
    });
    renderBatch();
  }

  function duplicateLast(){
    const last = rows[rows.length-1];
    if (!last) { addRow(); return; }
    addRow({
      well_id: last.well_id,
      date: last.date,
      last: last.curr || last.last,
      curr: '',
      abs: '',
      manualAbs: false,
      static: '',
      dynamic: '',
      hours: '',
      notes: ''
    });
  }

  function renderBatch(){
    const wOpts = wells.map(w => `<option value="${w.well_id}">${esc(w.well_code)}</option>`).join('');
    rbTbody.innerHTML = rows.map((r, idx)=>{
      const auto = calcAuto(r.last, r.curr);
      const absShown = r.manualAbs ? r.abs : (r.abs!=='' ? r.abs : (auto ?? ''));
      return `<tr class="${r.err?'row-error':''}" data-rid="${r.rid}">
        <td>${idx+1}</td>
        <td><select class="inp well">${wOpts.replace(\`value=\"${r.well_id}\"\`, \`value=\"${r.well_id}\" selected\`)}</select></td>
        <td><input type="date" class="inp date" value="${esc(r.date||'')}"/></td>
        <td><input type="number" step="any" class="inp last" value="${esc(r.last)}"/></td>
        <td><input type="number" step="any" class="inp curr" value="${esc(r.curr)}"/></td>
        <td>
          <input type="number" step="any" class="inp abs" value="${esc(absShown)}" placeholder="${auto ?? ''}" ${r.manualAbs?'':'data-auto="1'} />
          <small class="hint">${r.manualAbs?'manual':'auto'}</small>
        </td>
        <td><input type="number" step="any" class="inp static" value="${esc(r.static)}"/></td>
        <td><input type="number" step="any" class="inp dynamic" value="${esc(r.dynamic)}"/></td>
        <td><input type="number" step="any" class="inp hours" value="${esc(r.hours)}"/></td>
        <td><input class="inp notes" value="${esc(r.notes)}"/></td>
        <td>${r.err ? `<span class="badge badge-err">${esc(r.err)}</span>` : `<span class="badge badge-ok">OK</span>`}</td>
        <td><button type="button" class="btnRowDel">✕</button></td>
      </tr>`;
    }).join('');

    rbTbody.querySelectorAll('tr').forEach(tr=>{
      const rid = Number(tr.getAttribute('data-rid'));
      const row = rows.find(x=>x.rid===rid); if (!row) return;

      tr.querySelector('.well')?.addEventListener('change', e => { row.well_id = e.target.value; validateRow(row); updateRowView(tr, row); });
      tr.querySelector('.date')?.addEventListener('change', e => { row.date = e.target.value; validateRow(row); updateRowView(tr, row); });
      tr.querySelector('.last')?.addEventListener('input', e => { row.last = e.target.value; if(!row.manualAbs) row.abs=''; validateRow(row); updateRowView(tr, row); });
      tr.querySelector('.curr')?.addEventListener('input', e => { row.curr = e.target.value; if(!row.manualAbs) row.abs=''; validateRow(row); updateRowView(tr, row); });
      tr.querySelector('.abs')?.addEventListener('input', e => { row.abs = e.target.value; row.manualAbs = String(e.target.value).trim() !== ''; validateRow(row); updateRowView(tr, row); });
      tr.querySelector('.static')?.addEventListener('input', e => { row.static = e.target.value; });
      tr.querySelector('.dynamic')?.addEventListener('input', e => { row.dynamic = e.target.value; });
      tr.querySelector('.hours')?.addEventListener('input', e => { row.hours = e.target.value; });
      tr.querySelector('.notes')?.addEventListener('input', e => { row.notes = e.target.value; });
      tr.querySelector('.btnRowDel')?.addEventListener('click', ()=> { rows = rows.filter(x=>x.rid!==rid); renderBatch(); });

      validateRow(row); updateRowView(tr, row);
    });
  }

  function updateRowView(tr, row){
    tr.classList.toggle('row-error', !!row.err);
    const statusTd = tr.children[10];
    if (statusTd) statusTd.innerHTML = row.err ? `<span class="badge badge-err">${esc(row.err)}</span>` : `<span class="badge badge-ok">OK</span>`;
    const absEl = tr.querySelector('.abs');
    if (absEl && !row.manualAbs) absEl.placeholder = (calcAuto(row.last,row.curr) ?? '').toString();
    const hint = tr.querySelector('.hint');
    if (hint) hint.textContent = row.manualAbs ? 'manual' : 'auto';
  }

  function validateRow(r){
    r.err = '';
    if (!r.well_id) { r.err='Well required'; return; }
    if (!r.date) { r.err='Date required'; return; }
    const lOk = r.last==='' || Number.isFinite(Number(r.last));
    const cOk = r.curr==='' || Number.isFinite(Number(r.curr));
    const aOk = r.abs==='' || Number.isFinite(Number(r.abs));
    if (!lOk || !cOk || !aOk) { r.err='Invalid number'; return; }
    if (r.last!=='' && r.curr!=='' && Number(r.curr) < Number(r.last)) { r.err='Current < Last'; return; }
  }

  async function saveAllBatch(){
    setBatchStatus('Saving…');
    rows.forEach(validateRow);
    const bad = rows.filter(r=>r.err);
    if (bad.length){ setBatchStatus(`Fix ${bad.length} row(s).`, true); renderBatch(); return; }

    const payload = rows.map(r => ({
      well_id: r.well_id,
      reading_date: r.date,
      meter_last_m3: valNumOrNull(r.last),
      meter_current_m3: valNumOrNull(r.curr),
      monthly_abstraction_m3: r.manualAbs ? valNumOrNull(r.abs) : null,
      static_water_level_m: valNumOrNull(r.static),
      dynamic_water_level_m: valNumOrNull(r.dynamic),
      pumping_hours: valNumOrNull(r.hours),
      notes: (r.notes||'') || null
    }));

    let warnedManual = false;
    try{
      const { error } = await sb.from('monthly_readings')
        .upsert(payload, { onConflict: 'well_id,year,month', ignoreDuplicates: false });
      if (error) {
        if (/generated|cannot insert|immutable column/i.test(error.message||'')) {
          warnedManual = true;
          const payloadNoAbs = payload.map(p => { const { monthly_abstraction_m3, ...rest } = p; return rest; });
          const { error: e2 } = await sb.from('monthly_readings')
            .upsert(payloadNoAbs, { onConflict: 'well_id,year,month', ignoreDuplicates: false });
          if (e2) throw e2;
        } else throw error;
      }
      setBatchStatus(warnedManual ? 'Saved (manual abstraction ignored by DB; apply schema migration).' : `Saved ${payload.length} row(s).`);
    }catch(e){
      setBatchStatus(`Error: ${e.message}`, true);
    }
  }

  // Utils
  function calcAuto(last, curr){
    const l = Number(last), c = Number(curr);
    if (!Number.isFinite(l) || !Number.isFinite(c)) return null;
    return c - l;
  }
  function valNumOrNull(v){
    if (v===undefined || v===null) return null;
    const s = String(v).trim();
    if (s==='') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  function isFiniteNum(n){ return typeof n==='number' && Number.isFinite(n); }
  function setBatchStatus(msg, err){
    rbStatus.textContent = msg;
    rbStatus.style.color = err ? '#ef4444' : '';
  }
  function esc(s){ return (s ?? '').toString().replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

})();