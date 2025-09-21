(function(){
  'use strict';

  const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.APP_CONFIG || {};
  const sb = (window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY)
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  // Expose globally for other modules
  window.$sb = sb;

  const $ = (id) => document.getElementById(id);

  // Tabs
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    const id = btn.getAttribute('data-tab');
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    document.getElementById(id)?.classList.add('active');
  });

  // Net status
  const netStatus = $('netStatus');
  function updateNetStatus(){
    netStatus.textContent = navigator.onLine ? 'Online' : 'Offline';
  }
  window.addEventListener('online', updateNetStatus);
  window.addEventListener('offline', updateNetStatus);
  updateNetStatus();

  // Wells form submit
  const formWell = $('formWell');
  const msgWell = $('msgWell');

  function setMsg(el, text, err){
    if (!el) return;
    el.textContent = text || '';
    el.style.color = err ? '#ef4444' : '#065f46';
  }

  formWell?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sb) { setMsg(msgWell, 'Supabase not configured.', true); return; }
    const fd = new FormData(formWell);
    const payload = Object.fromEntries(fd.entries());
    // numeric conversions
    ['x','y','z','well_depth_m','casing_depth_m','pump_capacity_m3_per_hr','design_capacity_m3_per_year','drilling_year']
      .forEach(k => { if (payload[k] === '') payload[k] = null; else payload[k] = Number(payload[k]); });
    try{
      const { error } = await sb.from('wells').insert(payload);
      if (error) throw error;
      setMsg(msgWell, 'Saved.');
      formWell.reset();
      // refresh dependent dropdowns (if loaded)
      document.dispatchEvent(new CustomEvent('wells:changed'));
    }catch(err){
      setMsg(msgWell, err.message || 'Error', true);
    }
  });

})();