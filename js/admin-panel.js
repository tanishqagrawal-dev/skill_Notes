window.getViewerUrl = function(url, title, id) { if (id) return '/pages/view?id=' + id; if (!url) return '#'; try { return '/pages/view?u=' + btoa(encodeURIComponent(url)) + '&t=' + btoa(encodeURIComponent(title || 'Document')); } catch(e) { return url; } };
/**
 * admin-panel.js — Premium Admin Control Center v3
 * - Superadmin: manages everything + assigns Co-Admins per college
 * - Co-Admin: sees only their assigned college's notes
 * window.initAdminPanel(containerEl?) is called by dashboard.js renderTabContent
 */

(function () {
  const SUPABASE_URL = 'https://begbdglouistmaughmot.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJlZ2JkZ2xvdWlzdG1hdWdobW90Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyODMxMDEsImV4cCI6MjA5NDg1OTEwMX0.sKOHb6jifGH4P8ZFrc5tkPPkButNtfx1mJj9o-zC-rs';
  const SUPER_ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
  const AP_API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? ''
    : 'https://skil-matrix-server.onrender.com';

  // ── Inject CSS once ─────────────────────────────────────────────────────
  if (!document.getElementById('ap-styles')) {
    const s = document.createElement('style');
    s.id = 'ap-styles';
    s.textContent = `
        #ap-content, #ap-content * { box-sizing: border-box; }
        .ap { padding: 2rem; min-height: 80vh; width: 100%; max-width: 100%; overflow-x: hidden; container-type: inline-size; container-name: ap; }
        .ap-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1rem; margin-bottom:2.5rem; }
        .ap-head h1 { margin:0; font-size:clamp(1.5rem,4vw,2.2rem); font-weight:800;
            background:linear-gradient(135deg,#a78bfa,#60a5fa,#34d399);
            -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; }
        .ap-head p { margin:.3rem 0 0; color:rgba(255,255,255,.4); font-size:.9rem; }
        .ap-badge { display:inline-flex; align-items:center; gap:.4rem;
            background:linear-gradient(135deg,rgba(167,139,250,.18),rgba(96,165,250,.18));
            border:1px solid rgba(167,139,250,.4); color:#a78bfa;
            font-size:.72rem; font-weight:700; padding:.35rem .85rem; border-radius:20px;
            text-transform:uppercase; letter-spacing:.06em; }
        .ap-badge .dot { width:7px;height:7px;border-radius:50%;background:#a78bfa;
            box-shadow:0 0 8px #a78bfa; animation:ap-blink 2s infinite; }
        @keyframes ap-blink { 0%,100%{opacity:1} 50%{opacity:.3} }

        .ap-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:1rem; margin-bottom:2.5rem; }
        .ap-stat { background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.07);
            border-radius:16px; padding:1.4rem 1.5rem; position:relative; overflow:hidden;
            transition:transform .2s,border-color .2s; }
        .ap-stat:hover { transform:translateY(-2px); border-color:rgba(255,255,255,.14); }
        .ap-stat::after { content:''; position:absolute; top:0;left:0;right:0; height:2px; border-radius:16px 16px 0 0; }
        .ap-stat.c1::after { background:linear-gradient(90deg,#a78bfa,#7c3aed); }
        .ap-stat.c2::after { background:linear-gradient(90deg,#34d399,#059669); }
        .ap-stat.c3::after { background:linear-gradient(90deg,#60a5fa,#2563eb); }
        .ap-stat.c4::after { background:linear-gradient(90deg,#fb923c,#ea580c); }
        .ap-stat-ico { font-size:1.5rem; margin-bottom:.6rem; }
        .ap-stat-n { font-size:2rem; font-weight:800; color:#fff; line-height:1; }
        .ap-stat-lbl { font-size:.78rem; color:rgba(255,255,255,.4); margin-top:.25rem; }

        .ap-box { background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.07); border-radius:18px; overflow:hidden; margin-bottom:1.5rem; }
        .ap-box-head { display:flex; align-items:center; justify-content:space-between;
            padding:1.3rem 1.75rem; border-bottom:1px solid rgba(255,255,255,.06); }
        .ap-box-title { display:flex; align-items:center; gap:.7rem; font-size:1rem;
            font-weight:700; color:#fff; }
        .ap-live-dot { width:8px;height:8px;border-radius:50%;background:#f59e0b;
            box-shadow:0 0 10px #f59e0b88; animation:ap-blink 2s infinite; }
        .ap-ref-btn { background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1);
            color:rgba(255,255,255,.55); font-size:.78rem; padding:.45rem .9rem;
            border-radius:9px; cursor:pointer; transition:all .2s; }
        .ap-ref-btn:hover { background:rgba(255,255,255,.12); color:#fff; }

        .ap-list { padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:.85rem; }
        .ap-item { background:rgba(255,255,255,.025); border:1px solid rgba(255,255,255,.07);
            border-radius:13px; padding:1.1rem 1.4rem;
            display:grid; grid-template-columns:minmax(0,1fr) auto; gap:1rem; align-items:center;
            transition:all .25s; max-width:100%; }
        .ap-item > * { min-width:0; }
        .ap-item:hover { background:rgba(255,255,255,.05); border-color:rgba(167,139,250,.22); }
        .ap-item.removing { opacity:0; transform:translateX(30px); pointer-events:none; }

        .ap-tags { display:flex; flex-wrap:wrap; gap:.4rem; margin-bottom:.55rem; }
        .ap-tag { font-size:.67rem; font-weight:700; padding:.2rem .55rem; border-radius:6px;
            text-transform:uppercase; letter-spacing:.04em; max-width:100%; word-break:break-word; }
        .ap-tag.subject { background:rgba(167,139,250,.14); color:#a78bfa; border:1px solid rgba(167,139,250,.22); }
        .ap-tag.college { background:rgba(96,165,250,.12); color:#60a5fa; border:1px solid rgba(96,165,250,.2); }
        .ap-tag.branch  { background:rgba(52,211,153,.12); color:#34d399; border:1px solid rgba(52,211,153,.2); }
        .ap-tag.sem     { background:rgba(251,146,60,.12); color:#fb923c; border:1px solid rgba(251,146,60,.2); }

        .ap-title { font-size:.95rem; font-weight:700; color:#fff; white-space:nowrap;
            overflow:hidden; text-overflow:ellipsis; margin-bottom:.25rem; }
        .ap-meta  { font-size:.75rem; color:rgba(255,255,255,.38); word-break:break-word; }
        .ap-meta span { color:rgba(255,255,255,.6); }
        .ap-time  { font-size:.7rem; color:rgba(255,255,255,.28); margin-top:.15rem; }

        .ap-actions { display:flex; gap:.5rem; flex-wrap:wrap; max-width:100%; min-width:0; }
        .apb { display:inline-flex; align-items:center; gap:.35rem; padding:.5rem 1rem;
            border-radius:9px; font-size:.8rem; font-weight:700; cursor:pointer;
            border:none; transition:all .2s; white-space:nowrap; }
        .apb-view { background:rgba(255,255,255,.07); color:rgba(255,255,255,.65);
            border:1px solid rgba(255,255,255,.12); text-decoration:none; }
        .apb-view:hover { background:rgba(255,255,255,.13); color:#fff; }
        .apb-ok { background:linear-gradient(135deg,#10b981,#059669); color:#fff;
            box-shadow:0 4px 14px rgba(16,185,129,.28); }
        .apb-ok:hover { box-shadow:0 6px 20px rgba(16,185,129,.45); transform:translateY(-1px); }
        .apb-no { background:rgba(239,68,68,.1); color:#f87171;
            border:1px solid rgba(239,68,68,.22); }
        .apb-no:hover { background:rgba(239,68,68,.2); transform:translateY(-1px); }
        .apb:disabled { opacity:.45; cursor:not-allowed; transform:none !important; }

        .ap-empty { text-align:center; padding:4rem 2rem; }
        .ap-empty-ico { font-size:3rem; margin-bottom:.75rem;
            filter:drop-shadow(0 0 18px rgba(52,211,153,.4)); }
        .ap-empty h3 { color:#fff; font-size:1.15rem; font-weight:700; margin:.5rem 0; }
        .ap-empty p  { color:rgba(255,255,255,.38); font-size:.88rem; }

        .ap-loader { text-align:center; padding:3.5rem 2rem; color:rgba(255,255,255,.38); }
        .ap-spin { width:38px;height:38px;border:3px solid rgba(167,139,250,.2);
            border-top-color:#a78bfa; border-radius:50%;
            animation:ap-spin .75s linear infinite; margin:0 auto .9rem; }
        @keyframes ap-spin { to { transform:rotate(360deg); } }
        .ap-err { text-align:center; padding:3rem; color:#f87171; font-size:.9rem; }

        /* Top-level page toolbar */
        .ap-page-toolbar { display:flex; gap:.5rem; margin-bottom:1.5rem; flex-wrap:wrap; 
            background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.07);
            border-radius:14px; padding:.5rem; }
        .ap-page-tab { flex:1; min-width:130px; display:flex; align-items:center; justify-content:center;
            gap:.45rem; padding:.65rem 1.1rem; border-radius:10px; font-size:.85rem; font-weight:700;
            cursor:pointer; border:none; background:transparent; color:rgba(255,255,255,.4);
            transition:all .22s; }
        .ap-page-tab:hover { background:rgba(255,255,255,.06); color:rgba(255,255,255,.75); }
        .ap-page-tab.active { background:linear-gradient(135deg,rgba(167,139,250,.22),rgba(96,165,250,.15));
            color:#fff; border:1px solid rgba(167,139,250,.35);
            box-shadow:0 2px 12px rgba(167,139,250,.18); }
        .ap-page-tab.active span { filter:drop-shadow(0 0 6px rgba(167,139,250,.8)); }
        .ap-page { display:none; }
        .ap-page.active { display:block; }

        /* Shared responsive helpers */
        .ap-two-col { display:grid; grid-template-columns:1fr 1fr; gap:1.25rem; }
        .ap-sb-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); gap:1rem; }
        .ap-filter-group { display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center; max-width:100%; }
        .ap-modal-card { width:min(480px, 94vw); max-height:90vh; overflow-y:auto; padding:clamp(1.1rem,3vw,2rem); }


        /* Co-Admin Manager */
        .ca-form { display:grid; grid-template-columns:1fr 1fr 1fr auto; gap:.75rem; align-items:end; padding:1.25rem 1.5rem; border-bottom:1px solid rgba(255,255,255,.06); }
        .ca-form input, .ca-form select { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12);
            color:#fff; border-radius:9px; padding:.55rem 1rem; font-size:.85rem; outline:none; }
        .ca-form input::placeholder { color:rgba(255,255,255,.3); }
        .ca-form input:focus, .ca-form select:focus { border-color:#a78bfa; }
        .ca-form select option { background:#1a1a2e; }
        .ca-form .apb-ok { height:38px; }
        .ca-row { display:grid; grid-template-columns:1fr 1.2fr auto; gap:.75rem; align-items:center;
            background:rgba(255,255,255,.025); border:1px solid rgba(255,255,255,.07); border-radius:11px;
            padding:.85rem 1.2rem; transition:all .2s; }
        .ca-row:hover { border-color:rgba(167,139,250,.25); }
        .ca-email { font-size:.88rem; font-weight:600; color:#fff; }
        .ca-college { font-size:.78rem; color:#60a5fa; background:rgba(96,165,250,.1); padding:.2rem .6rem; border-radius:6px; }
        .ca-badge { font-size:.68rem; font-weight:700; background:rgba(167,139,250,.15); color:#a78bfa;
            border:1px solid rgba(167,139,250,.3); padding:.2rem .55rem; border-radius:5px; text-transform:uppercase; }
        .ca-notice { background:linear-gradient(135deg,rgba(167,139,250,.06),rgba(96,165,250,.04));
            border:1px solid rgba(167,139,250,.15); border-radius:12px; padding:1rem 1.5rem;
            font-size:.82rem; color:rgba(255,255,255,.5); margin-bottom:1.5rem; line-height:1.6; }

        /* Content Manager */
        .cm-tabs { display:flex; gap:.5rem; padding:1rem 1.5rem 0; border-bottom:1px solid rgba(255,255,255,.06);
            overflow-x:auto; flex-wrap:nowrap; -webkit-overflow-scrolling:touch; scrollbar-width:none; }
        .cm-tabs::-webkit-scrollbar { display:none; }
        .cm-tab { padding:.5rem 1rem; border-radius:8px 8px 0 0; font-size:.8rem; font-weight:700;
            cursor:pointer; border:none; background:transparent; color:rgba(255,255,255,.4); transition:all .2s;
            border-bottom:2px solid transparent; white-space:nowrap; flex-shrink:0; }
        .cm-tab.active { color:#a78bfa; border-bottom-color:#a78bfa; background:rgba(167,139,250,.07); }
        .cm-tab:hover:not(.active) { color:rgba(255,255,255,.7); }
        .cm-panel { padding:1.25rem 1.5rem; display:none; flex-direction:column; gap:.75rem; }
        .cm-panel.active { display:flex; }
        .cm-row { display:grid; grid-template-columns:1fr auto; gap:.75rem; align-items:center;
            background:rgba(255,255,255,.025); border:1px solid rgba(255,255,255,.07);
            border-radius:11px; padding:.85rem 1.2rem; transition:all .2s; }
        .cm-row:hover { border-color:rgba(167,139,250,.25); }
        .cm-name { font-size:.9rem; font-weight:600; color:#fff; }
        .cm-meta { font-size:.75rem; color:rgba(255,255,255,.4); margin-top:.15rem; }
        .cm-actions { display:flex; gap:.4rem; }
        .cm-filter { display:flex; gap:.6rem; flex-wrap:wrap; margin-bottom:.5rem; }
        .cm-filter select, .cm-filter input:not([type="checkbox"]) { flex:1; min-width:120px;
            background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12);
            color:#fff; border-radius:9px; padding:.45rem .8rem; font-size:.82rem; outline:none; }
        .cm-filter input[type="checkbox"] { width:16px; height:16px; accent-color:#a78bfa; cursor:pointer; flex:0 0 auto; min-width:0; padding:0; margin:0; }
        .cm-filter select option { background:#1a1a2e; }
        .cm-add-form { background:rgba(167,139,250,.04); border:1px solid rgba(167,139,250,.15);
            border-radius:12px; padding:1.1rem 1.25rem; display:flex; flex-direction:column; gap:.65rem; }
        .cm-add-form input, .cm-add-form select, .cm-add-form textarea { 
            background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12);
            color:#fff; border-radius:9px; padding:.5rem .9rem; font-size:.83rem; outline:none; width:100%; box-sizing:border-box; }
        .cm-add-form textarea { min-height:80px; resize:vertical; font-family:inherit; }
        .cm-add-form input::placeholder, .cm-add-form textarea::placeholder { color:rgba(255,255,255,.3); }
        .cm-add-form input:focus, .cm-add-form select:focus, .cm-add-form textarea:focus { border-color:#a78bfa; }
        .cm-add-form select option { background:#1a1a2e; }
        .cm-row-grid { display:grid; grid-template-columns:1fr 1fr; gap:.6rem; }
        .cm-syllabus-area { background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.08);
            border-radius:9px; padding:.75rem; color:rgba(255,255,255,.65); font-size:.82rem; line-height:1.6;
            min-height:60px; white-space:pre-wrap; }


        /* Real-Time Analytics Styles */
        .ap-real-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1.25rem; margin-bottom: 2rem; }
        .ap-real-card { background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 14px; padding: 1.2rem; position: relative; }
        .ap-real-card-val { font-size: 1.8rem; font-weight: 800; color: #fff; margin-top: 0.4rem; }
        .ap-real-card-lbl { font-size: 0.75rem; color: rgba(255,255,255,0.45); text-transform: uppercase; letter-spacing: 0.05em; }
        .ap-real-flex-sections { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
        @media(max-width: 900px) { .ap-real-flex-sections { grid-template-columns: 1fr; } }
        .ap-progress-item { margin-bottom: 1rem; }
        .ap-progress-lbl { display: flex; justify-content: space-between; font-size: 0.8rem; color: rgba(255,255,255,0.7); margin-bottom: 0.35rem; }
        .ap-progress-lbl span:nth-child(2) { color: #a78bfa; font-weight: bold; }
        .ap-progress-track { background: rgba(255,255,255,0.05); height: 8px; border-radius: 4px; overflow: hidden; }
        .ap-progress-fill { background: linear-gradient(90deg, #7c3aed, #a78bfa); height: 100%; border-radius: 4px; width: 0%; transition: width 0.8s cubic-bezier(0.4, 0, 0.2, 1); }
        .ap-progress-fill.c2 { background: linear-gradient(90deg, #059669, #34d399); }
        .ap-progress-fill.c3 { background: linear-gradient(90deg, #2563eb, #60a5fa); }
        .ap-progress-fill.c4 { background: linear-gradient(90deg, #ea580c, #fb923c); }
        .ap-table-wrap { overflow-x: auto; background: rgba(0, 0, 0, 0.15); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; margin-bottom: 1.5rem; }
        .ap-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.85rem; }
        .ap-table th { padding: 0.9rem 1.2rem; background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.5); font-weight: 700; border-bottom: 1px solid rgba(255,255,255,0.08); text-transform: uppercase; font-size: 0.72rem; letter-spacing: 0.05em; }
        .ap-table td { padding: 0.9rem 1.2rem; color: rgba(255,255,255,0.85); border-bottom: 1px solid rgba(255,255,255,0.04); }
        .ap-table tr:last-child td { border-bottom: none; }
        .ap-table tr:hover td { background: rgba(255,255,255,0.015); }

        @container ap (max-width: 860px) {
            .ap-page-toolbar {
                flex-wrap: nowrap;
                overflow-x: auto;
                -webkit-overflow-scrolling: touch;
                scrollbar-width: thin;
                scrollbar-color: rgba(167,139,250,.45) rgba(255,255,255,.04);
                scroll-snap-type: x proximity;
                gap: .4rem;
                padding: .45rem .45rem .55rem;
            }
            .ap-page-toolbar::-webkit-scrollbar { height: 4px; }
            .ap-page-toolbar::-webkit-scrollbar-track { background: rgba(255,255,255,.04); border-radius: 999px; }
            .ap-page-toolbar::-webkit-scrollbar-thumb { background: rgba(167,139,250,.45); border-radius: 999px; }
            .ap-page-tab {
                flex: 0 0 auto;
                min-width: auto;
                padding: .55rem .9rem;
                font-size: .8rem;
                white-space: nowrap;
                scroll-snap-align: start;
            }
        }

        @container ap (max-width: 720px) {
            .ap-box-head { flex-wrap: wrap; gap: .75rem; padding: 1rem 1.1rem; }
            .ap-item { grid-template-columns: 1fr !important; padding: .95rem 1rem; gap: .75rem; }
            .ap-title { white-space: normal; word-break: break-word; }
            .ap-actions { width: 100%; justify-content: flex-start; }
            .ap-two-col { grid-template-columns: 1fr !important; }
            .ca-form { grid-template-columns: 1fr !important; padding: 1rem; }
            .ca-row { grid-template-columns: 1fr !important; gap: .5rem; }
            .ap-filter-group { width: 100%; }
            .ap-filter-group select,
            .ap-filter-group input { flex: 1 1 140px; min-width: 0 !important; width: 100%; }
            #ap-sub-search { min-width: 0 !important; flex: 1 1 160px; }
            .cm-filter select, .cm-filter input:not([type="checkbox"]) { min-width: 0; flex: 1 1 140px; }
        }

        @media(max-width: 960px) {
            .ap-page-toolbar {
                flex-wrap: nowrap;
                overflow-x: auto;
                -webkit-overflow-scrolling: touch;
                scrollbar-width: thin;
                scrollbar-color: rgba(167,139,250,.45) rgba(255,255,255,.04);
                scroll-snap-type: x proximity;
                gap: .4rem;
                padding: .45rem .45rem .55rem;
            }
            .ap-page-toolbar::-webkit-scrollbar { height: 4px; }
            .ap-page-toolbar::-webkit-scrollbar-track { background: rgba(255,255,255,.04); border-radius: 999px; }
            .ap-page-toolbar::-webkit-scrollbar-thumb { background: rgba(167,139,250,.45); border-radius: 999px; }
            .ap-page-tab {
                flex: 0 0 auto;
                min-width: auto;
                padding: .55rem .9rem;
                font-size: .8rem;
                white-space: nowrap;
                scroll-snap-align: start;
            }
            .ca-form { grid-template-columns: 1fr 1fr !important; }
        }

        @media(max-width: 768px) {
            .ap-head { margin-bottom: 1.25rem; }
            .ap-box-head { flex-wrap: wrap; gap: .75rem; padding: 1rem 1.1rem; }
            .ap-list { padding: .85rem; }
            .cm-tabs { padding: .85rem 1rem 0; }
            .cm-panel { padding: .9rem; }
            .ap-item { grid-template-columns: 1fr !important; padding: .95rem 1rem; gap: .75rem; }
            .ap-title { white-space: normal; word-break: break-word; }
            .ap-actions { width: 100%; justify-content: flex-start; }
            .ap-two-col { grid-template-columns: 1fr !important; }
            .ca-form { grid-template-columns: 1fr !important; padding: 1rem; }
            .ca-row { grid-template-columns: 1fr !important; gap: .5rem; }
            .ap-filter-group { width: 100%; }
            .ap-filter-group select,
            .ap-filter-group input { flex: 1 1 140px; min-width: 0 !important; width: 100%; }
            #ap-sub-search { min-width: 0 !important; flex: 1 1 160px; }
            .cm-filter select, .cm-filter input:not([type="checkbox"]) { min-width: 0; flex: 1 1 140px; }
        }

        @media(max-width: 480px) {
            .ap { padding: 0.65rem; }
            .ap-stats { grid-template-columns: repeat(2, 1fr); gap: .65rem; margin-bottom: 1.25rem; }
            .ap-stat { padding: .95rem 1rem; }
            .ap-stat-n { font-size: 1.55rem; }
            .ap-box { border-radius: 14px; }
            .ap-box-head { padding: .85rem .9rem; }
            .ap-list { padding: .7rem; gap: .65rem; }
            .ap-item { padding: .85rem; }
            .apb { padding: .48rem .72rem; font-size: .76rem; flex: 1 1 auto; justify-content: center; }
            .cm-row { grid-template-columns: 1fr; gap: .6rem; padding: .8rem; }
            .cm-actions { width: 100%; flex-wrap: wrap; }
            .cm-row-grid { grid-template-columns: 1fr; }
            .cm-add-form { padding: .85rem !important; }
            .ap-real-grid { grid-template-columns: 1fr 1fr; gap: .75rem; }
            .ap-table th, .ap-table td { padding: .65rem .75rem; font-size: .78rem; }
        }
        `;
    document.head.appendChild(s);
  }

  // ── Get or lazy-init Supabase ────────────────────────────────────────────
  function getSB() {
    if (window._apSB) return Promise.resolve(window._apSB);
    return import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm').then(({ createClient }) => {
      window._apSB = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return window._apSB;
    });
  }

  async function getAllSBs() {
    if (window._apAllSBs) return window._apAllSBs;

    let clients = [await getSB()]; // default primary

    try {
      // Fetch dynamic storage configuration (federated)
      const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? ''
        : 'https://skil-matrix-server.onrender.com';
      const res = await fetch(`${API_BASE}/api/storage-config`);
      if (res.ok) {
        const configs = await res.json();
        if (configs.databases && configs.databases.length > 0) {
          // Only load createClient if not already loaded, but getSB does it.
          // Wait for import since we might need it.
          const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
          clients = configs.databases.map(dbConfig =>
            createClient(dbConfig.url, dbConfig.key)
          );
        }
      }
    } catch (e) {
      console.error("Failed to fetch storage configs for admin panel:", e);
    }

    window._apAllSBs = clients;
    return clients;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  function animNum(el, target, dur = 600) {
    if (!el) return;
    let start = null;
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / dur, 1);
      el.textContent = Math.round(p * target);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function fmtDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function getCurrentUser() {
    return window.currentUser
      || window.authStatus?.data?.currentUser
      || JSON.parse(localStorage.getItem('auth_user_full') || '{}');
  }

  function isSuperAdmin(u) {
    return u?.email && SUPER_ADMIN_EMAILS.includes(u.email.toLowerCase());
  }

  function isCoAdmin(u) {
    return u?.role === 'coadmin' && u?.assignedCollege;
  }

  function canAccessPanel(u) {
    return isSuperAdmin(u) || isCoAdmin(u);
  }

  // ── Core init ────────────────────────────────────────────────────────────
  async function initAdminPanel(container) {
    const wrap = container
      || document.getElementById('ap-content')
      || document.getElementById('admin-panel');

    if (!wrap) { console.error('[AdminPanel] No container found'); return; }

    const u = getCurrentUser();
    const superAdmin = isSuperAdmin(u);

    // Check co-admin permissions via Supabase
    let assignedCollege = null;
    let assignedCollegeName = '';
    let assignedBranch = null;
    let assignedBranchName = '';

    if (!superAdmin) {
      try {
        const sb = await getSB();
        const { data: caList } = await sb.from('co_admins').select('*').eq('email', u?.email?.toLowerCase()).limit(1);
        const caData = caList && caList.length > 0 ? caList[0] : null;
        if (caData) {
          assignedCollege = caData.college_id;
          assignedCollegeName = caData.college_name;
          assignedBranch = caData.branch_id || null;
          assignedBranchName = caData.branch_name || '';

          // Update user object dynamically
          if (window.currentUser) {
            window.currentUser.role = 'coadmin';
            window.currentUser.assignedCollege = assignedCollege;
            window.currentUser.assignedCollegeName = assignedCollegeName;
            window.currentUser.assignedBranch = assignedBranch;
            window.currentUser.assignedBranchName = assignedBranchName;
          }
        } else {
          wrap.innerHTML = `<div style="text-align:center;padding:4rem;color:#f87171">
                        <div style="font-size:3rem">🚫</div>
                        <h2 style="margin:1rem 0">Access Denied</h2>
                        <p style="color:rgba(255,255,255,.4)">You do not have admin privileges.</p>
                    </div>`;
          return;
        }
      } catch (e) {
        wrap.innerHTML = `<div style="text-align:center;padding:4rem;color:#f87171">
                    <div style="font-size:3rem">🚫</div>
                    <h2>Access Denied</h2>
                    <p style="color:rgba(255,255,255,.4)">Could not verify permissions.</p>
                </div>`;
        return;
      }
    }

    const roleLabel = superAdmin ? 'Super Admin' : `Co-Admin · ${assignedCollegeName || assignedCollege}${assignedBranchName ? ` (${assignedBranchName})` : ''}`;

    wrap.innerHTML = `
          <div class="ap">
            <div class="ap-head">
              <div>
                <h1>${superAdmin ? '🛡️ Admin Control Center' : '🏫 College Admin Panel'}</h1>
                <p>${superAdmin ? 'Manage everything across all colleges' : `Managing notes for: ${assignedCollegeName || assignedCollege}`}</p>
              </div>
              <div class="ap-badge"><span class="dot"></span>${roleLabel}</div>
            </div>

            ${!superAdmin ? `<div class="ca-notice">
              ℹ️ You have been assigned as <strong>Co-Admin</strong> for <strong>${assignedCollegeName || assignedCollege}</strong>${assignedBranchName ? ` (Branch: <strong>${assignedBranchName}</strong>)` : ''}.
              You can approve or reject notes submitted for your college${assignedBranchName ? ` and branch` : ''} only.
            </div>` : ''}

            <!-- Stats always visible -->
            <div class="ap-stats">
              <div class="ap-stat c1">
                <div class="ap-stat-ico">📥</div>
                <div class="ap-stat-n" id="ap-s-pending">—</div>
                <div class="ap-stat-lbl">Pending${!superAdmin ? ' (Your College)' : ''}</div>
              </div>
              <div class="ap-stat c2">
                <div class="ap-stat-ico">✅</div>
                <div class="ap-stat-n" id="ap-s-approved">—</div>
                <div class="ap-stat-lbl">Approved${!superAdmin ? ' (Your College)' : ''}</div>
              </div>
              <div class="ap-stat c3">
                <div class="ap-stat-ico">📚</div>
                <div class="ap-stat-n" id="ap-s-total">—</div>
                <div class="ap-stat-lbl">Total Submissions</div>
              </div>
              <div class="ap-stat c4">
                <div class="ap-stat-ico">${superAdmin ? '👥' : '🏫'}</div>
                <div class="ap-stat-n" id="ap-s-colleges">—</div>
                <div class="ap-stat-lbl">${superAdmin ? 'Co-Admins' : 'College'}</div>
              </div>
            </div>

            <!-- ── TOP-LEVEL PAGE TOOLBAR ── -->
            <div class="ap-page-toolbar">
              <button class="ap-page-tab active" id="aptab-notes" onclick="window._apPage('notes',this)">
                <span>📋</span> Notes Review
              </button>
              <button class="ap-page-tab" id="aptab-content" onclick="window._apPage('content',this)">
                <span>🗂️</span> Content Manager
              </button>
              ${superAdmin ? `<button class="ap-page-tab" id="aptab-coadmin" onclick="window._apPage('coadmin',this)">
                <span>👥</span> Co-Admin Management
              </button>
              <button class="ap-page-tab" id="aptab-pricing" onclick="window._apPage('pricing',this)">
                <span>💰</span> Pricing & Coupons
              </button>
              <button class="ap-page-tab" id="aptab-subscriptions" onclick="window._apPage('subscriptions',this)">
                <span>💎</span> Subscriptions
              </button>
              <button class="ap-page-tab" id="aptab-analytics" onclick="window._apPage('analytics',this)">
                <span>📊</span> Analytics
              </button>` : ''}
              <button class="ap-page-tab" id="aptab-referrals" onclick="window._apPage('referrals',this)">
                <span>🔗</span> Referrals
              </button>
              <button class="ap-page-tab" id="aptab-coders" onclick="window._apPage('coders',this)">
                <span>💻</span> Elite Coders
              </button>
              <button class="ap-page-tab" id="aptab-academic" onclick="window._apPage('academic',this)">
                <span>🎓</span> Academic Elite
              </button>
              <button class="ap-page-tab" id="aptab-neurosprint" onclick="window._apPage('neurosprint',this)">
                <span>🧠</span> NeuroSprint
              </button>
              <button class="ap-page-tab" id="aptab-timetable" onclick="window._apPage('timetable',this)">
                <span>⏰</span> Timetable
              </button>
            </div>

            <!-- ── PAGE: NOTES REVIEW ── -->
            <div class="ap-page active" id="appage-notes">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span class="ap-live-dot"></span>
                    Pending Submissions${!superAdmin ? ` — ${assignedCollegeName}` : ''}
                  </div>
                  <button class="ap-ref-btn" id="ap-refresh-btn">↻ Refresh</button>
                </div>
                <div class="ap-list" id="ap-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Fetching pending submissions…</p></div>
                </div>
              </div>

              <div class="ap-box">
                <div class="ap-box-head" style="flex-wrap:wrap; gap:1rem;">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 10px #34d39988;display:inline-block"></span>
                    Approved Notes${!superAdmin ? ` — ${assignedCollegeName}` : ''}
                  </div>
                  <div class="ap-filter-group">
                    ${superAdmin ? `
                    <select id="ap-app-filter-college" style="padding:0.35rem 1.8rem 0.35rem 0.75rem; border-radius:6px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.03) url(&quot;data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='50' fill='%23ffffff'><polygon points='0,0 100,0 50,50'/></svg>&quot;) no-repeat; background-position: right 0.75rem center; background-size: 8px 6px; appearance:none; -webkit-appearance:none; -moz-appearance:none; color:#fff; font-size:0.8rem; cursor:pointer; outline:none; transition: border-color 0.2s;" onchange="window._apFilterApprovedNotes()">
                      <option value="" style="background:#1a1a1a;color:#fff;">All Colleges</option>
                    </select>
                    ` : ''}
                    <select id="ap-app-filter-branch" style="padding:0.35rem 1.8rem 0.35rem 0.75rem; border-radius:6px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.03) url(&quot;data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='50' fill='%23ffffff'><polygon points='0,0 100,0 50,50'/></svg>&quot;) no-repeat; background-position: right 0.75rem center; background-size: 8px 6px; appearance:none; -webkit-appearance:none; -moz-appearance:none; color:#fff; font-size:0.8rem; cursor:pointer; outline:none; transition: border-color 0.2s;" onchange="window._apFilterApprovedNotes()">
                      <option value="" style="background:#1a1a1a;color:#fff;">All Branches</option>
                    </select>
                    <select id="ap-app-filter-sem" style="padding:0.35rem 1.8rem 0.35rem 0.75rem; border-radius:6px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.03) url(&quot;data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='50' fill='%23ffffff'><polygon points='0,0 100,0 50,50'/></svg>&quot;) no-repeat; background-position: right 0.75rem center; background-size: 8px 6px; appearance:none; -webkit-appearance:none; -moz-appearance:none; color:#fff; font-size:0.8rem; cursor:pointer; outline:none; transition: border-color 0.2s;" onchange="window._apFilterApprovedNotes()">
                      <option value="" style="background:#1a1a1a;color:#fff;">All Semesters</option>
                    </select>
                    <input type="text" id="ap-app-filter-subject" placeholder="Filter by Subject..." style="padding:0.35rem 0.75rem; border-radius:6px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.03); color:#fff; font-size:0.8rem; min-width:160px; outline:none; transition: border-color 0.2s;" onfocus="this.style.borderColor='var(--primary)'" onblur="this.style.borderColor='rgba(255,255,255,0.12)'" onkeyup="window._apFilterApprovedNotes()" />
                  </div>
                </div>
                <div class="ap-list" id="ap-approved-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Fetching approved notes…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: CONTENT MANAGER ── -->
            <div class="ap-page" id="appage-content">
              <div class="ap-box" id="ap-content-mgr">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#60a5fa;box-shadow:0 0 10px #60a5fa88;display:inline-block"></span>
                    Content Manager${!superAdmin ? ` — ${assignedCollegeName}` : ''}
                  </div>
                  <span style="font-size:.75rem;color:rgba(255,255,255,.35);">Manage subjects, syllabus &amp; note titles</span>
                </div>
                <div class="cm-tabs">
                  <button class="cm-tab active" onclick="window._cmTab('subjects',this)">📚 Subjects</button>
                  <button class="cm-tab" onclick="window._cmTab('syllabus',this)">📋 Syllabus</button>
                  <button class="cm-tab" onclick="window._cmTab('notes-titles',this)">✏️ Edit Note Titles</button>
                  ${superAdmin ? `<button class="cm-tab" onclick="window._cmTab('colleges',this)">🏫 Colleges</button>` : ''}
                  ${superAdmin ? `<button class="cm-tab" onclick="window._cmTab('streams-branches',this)">🎓 Streams &amp; Branches</button>` : ''}
                </div>

                <!-- Subjects Panel -->
                <div class="cm-panel active" id="cm-subjects">
                  <div class="cm-filter">
                    ${superAdmin ? `<select id="cm-s-college" onchange="window._cmLoadSubjects()">
                      <option value="">All Colleges</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>
                      ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                    </select>` : `<input type="text" value="${assignedCollegeName || assignedCollege}" disabled style="opacity:.6" />`}
                    <select id="cm-s-branch" ${!superAdmin && assignedBranch ? 'disabled' : ''} onchange="window._cmLoadSubjects()">
                      ${!superAdmin && assignedBranch ? `<option value="${assignedBranch}">${assignedBranchName || assignedBranch.toUpperCase()}</option>` : `
                      <option value="">All Branches</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                      ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                      `}
                    </select>
                    <select id="cm-s-sem" onchange="window._cmLoadSubjects()">
                      <option value="">All Semesters</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Semesters</option>
                      ${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="Semester ${s}">Semester ${s}</option>`).join('')}
                    </select>
                  </div>
                  <div class="cm-add-form">
                    <div style="font-size:.8rem;font-weight:700;color:#a78bfa;margin-bottom:.25rem">➕ Add New Subject</div>
                    <div class="cm-row-grid">
                      <input type="text" id="cm-new-subject-name" placeholder="Subject Name (e.g. Data Structures)" />
                      <input type="text" id="cm-new-subject-code" placeholder="Code (e.g. CS301)" />
                    </div>
                    <div class="cm-row-grid">
                      <select id="cm-new-subject-college" ${!superAdmin ? 'disabled' : ''}>
                        ${superAdmin ? `<option value="">Select College</option><option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}` : `<option value="${assignedCollege}">${assignedCollegeName}</option>`}
                      </select>
                      <select id="cm-new-subject-branch" ${!superAdmin && assignedBranch ? 'disabled' : ''}>
                        ${!superAdmin && assignedBranch ? `<option value="${assignedBranch}">${assignedBranchName || assignedBranch.toUpperCase()}</option>` : `
                        <option value="">Select Branch</option>
                        <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                        ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                        `}
                      </select>
                    </div>
                    <select id="cm-new-subject-sem">
                      <option value="">Select Semester</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Semesters</option>
                      ${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="Semester ${s}">Semester ${s}</option>`).join('')}
                    </select>
                    <textarea id="cm-new-subject-desc" placeholder="Short description (optional)"></textarea>
                    <button class="apb apb-ok" style="align-self:flex-start" onclick="window._cmAddSubject()">+ Add Subject</button>
                  </div>
                  <div id="cm-subjects-list"><div class="ap-loader"><div class="ap-spin"></div><p>Loading subjects…</p></div></div>
                </div>

                <!-- Syllabus Panel -->
                <div class="cm-panel" id="cm-syllabus">
                  <div style="font-size:.82rem;color:rgba(255,255,255,.4);margin-bottom:.5rem">Select college, branch and semester to view or edit syllabus</div>
                  <div class="cm-filter">
                    ${superAdmin ? `<select id="cm-syl-college" onchange="window._cmLoadSyllabusList()">
                      <option value="">Select College</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>
                      ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                    </select>` : `<input type="text" value="${assignedCollegeName || assignedCollege}" disabled style="opacity:.6" />`}
                    <select id="cm-syl-branch" ${!superAdmin && assignedBranch ? 'disabled' : ''} onchange="window._cmLoadSyllabusList()">
                      ${!superAdmin && assignedBranch ? `<option value="${assignedBranch}">${assignedBranchName || assignedBranch.toUpperCase()}</option>` : `
                      <option value="">Select Branch</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                      ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                      `}
                    </select>
                    <select id="cm-syl-sem" onchange="window._cmLoadSyllabusList()">
                      <option value="">Select Semester</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Semesters</option>
                      ${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="Semester ${s}">Semester ${s}</option>`).join('')}
                    </select>
                  </div>
                  <div id="cm-syllabus-list"><div style="color:rgba(255,255,255,.3);font-size:.85rem;padding:1rem">← Use the filters above to load subjects</div></div>
                </div>

                <!-- Edit Note Titles Panel -->
                <div class="cm-panel" id="cm-notes-titles">
                  <div style="font-size:.82rem;color:rgba(255,255,255,.4);margin-bottom:.5rem">Rename or delete approved notes directly</div>
                  <div id="cm-notes-title-list"><div class="ap-loader"><div class="ap-spin"></div><p>Loading approved notes…</p></div></div>
                </div>
                
                ${superAdmin ? `
                <!-- Colleges Panel -->
                <div class="cm-panel" id="cm-colleges">
                  <div class="cm-add-form">
                    <div style="font-size:.8rem;font-weight:700;color:#a78bfa;margin-bottom:.25rem">➕ Add New College</div>
                    <div class="cm-row-grid">
                      <input type="text" id="cm-new-college-id" placeholder="College ID (e.g. mit-pune, no spaces)" />
                      <input type="text" id="cm-new-college-name" placeholder="College Name (e.g. MIT Pune)" />
                    </div>
                    
                    <div id="cm-logo-dropzone" style="margin-top: .6rem; border: 2px dashed rgba(255,255,255,.2); border-radius: 9px; padding: 1.5rem; text-align: center; cursor: pointer; background: rgba(255,255,255,.02); transition: all 0.2s;" ondragover="event.preventDefault(); this.style.borderColor='#a78bfa'; this.style.background='rgba(167,139,250,.05)';" ondragleave="this.style.borderColor='rgba(255,255,255,.2)'; this.style.background='rgba(255,255,255,.02)';" ondrop="window._cmHandleLogoDrop(event)" onclick="if(event.target.id !== 'cm-new-college-logo-file') document.getElementById('cm-new-college-logo-file')?.click()">
                        <div style="font-size: 2rem; margin-bottom: 0.5rem; color: rgba(255,255,255,.5);" id="cm-logo-preview">🖼️</div>
                        <div style="font-size: 0.85rem; color: rgba(255,255,255,.7);">Drag & drop logo image here or click to browse</div>
                        <input type="file" id="cm-new-college-logo-file" accept="image/*" style="display: none;" onchange="window._cmHandleLogoFile(this.files[0])" />
                    </div>
                    <div style="text-align: center; font-size: 0.75rem; color: rgba(255,255,255,.4); margin: 0.5rem 0;">OR</div>
                    <input type="text" id="cm-new-college-logo-url" placeholder="Paste College Logo URL or Emoji" style="background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12); color:#fff; border-radius:9px; padding:.5rem .9rem; font-size:.83rem; outline:none; width:100%; box-sizing:border-box;" />
                    
                    <button id="cm-add-college-btn" class="btn-action" style="margin-top:.75rem;width:100%" onclick="window._cmAddCollege()">
                      <i class="fas fa-plus"></i> Add College
                    </button>
                  </div>
                  <div style="font-size:.82rem;color:rgba(255,255,255,.4);margin-top:1rem;margin-bottom:.5rem">Existing Colleges</div>
                  <div id="cm-colleges-list" style="display:flex;flex-direction:column;gap:.5rem;max-height:400px;overflow-y:auto;padding-right:.25rem">
                    <div class="ap-loader"><div class="ap-spin"></div><p>Loading colleges…</p></div>
                  </div>
                </div>

                <!-- Streams & Branches Panel (Super Admin Only) -->
                <div class="cm-panel" id="cm-streams-branches">
                  <div class="cm-filter" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;">
                    <select id="cm-sb-college" onchange="window._cmLoadStreamsBranches()" style="flex:1;min-width:220px;">
                      <option value="">— Select College to Manage —</option>
                      ${(window.GlobalData?.colleges || []).map(c => `<option value="${String(c.id).replace(/"/g, '&quot;')}">${String(c.name).replace(/</g, '&lt;')}</option>`).join('')}
                    </select>
                    <label style="display:flex;align-items:center;gap:.4rem;font-size:.8rem;color:rgba(255,255,255,.65);cursor:pointer;">
                      <input type="checkbox" id="cm-sb-show-archived" onchange="window._cmLoadStreamsBranches()" />
                      Show Archived
                    </label>
                    <button class="apb apb-ok" id="cm-sb-copy-global-btn" onclick="window._cmCopyGlobalTemplate()" style="white-space:nowrap;">
                      📋 Copy Global Template
                    </button>
                  </div>

                  <div id="cm-sb-empty-hint" style="display:none;padding:1.25rem;text-align:center;background:rgba(255,255,255,.02);border:1px dashed rgba(255,255,255,.15);border-radius:12px;margin-bottom:1rem;color:rgba(255,255,255,.6);">
                    No streams or branches configured for this college yet. Add a stream below or click <strong>Copy Global Template</strong>.
                  </div>

                  <div class="ap-sb-grid" style="margin-top:.75rem;">
                    <!-- Streams Column -->
                    <div class="cm-add-form" style="margin:0;">
                      <div style="font-size:.85rem;font-weight:700;color:#a78bfa;margin-bottom:.35rem">🎓 College Streams (Programs)</div>
                      <div class="cm-row-grid">
                        <input type="text" id="cm-sb-stream-key" placeholder="Key (e.g. btech, immutable)" />
                        <input type="text" id="cm-sb-stream-name" placeholder="Name (e.g. B.Tech)" />
                      </div>
                      <div class="cm-row-grid" style="margin-top:.4rem;">
                        <input type="text" id="cm-sb-stream-icon" placeholder="Icon (e.g. 🎓)" value="🎓" />
                        <button class="apb apb-ok" onclick="window._cmAddStream()">+ Add Stream</button>
                      </div>
                      <div id="cm-sb-streams-list" style="display:flex;flex-direction:column;gap:.5rem;margin-top:.75rem;max-height:360px;overflow-y:auto;"></div>
                    </div>

                    <!-- Branches Column (Direct stream_id ownership) -->
                    <div class="cm-add-form" style="margin:0;">
                      <div style="font-size:.85rem;font-weight:700;color:#60a5fa;margin-bottom:.35rem">🌿 College Branches (Owned by Stream)</div>
                      <select id="cm-sb-branch-stream" onchange="window._cmRenderBranchesList()" style="width:100%;margin-bottom:.4rem;">
                        <option value="">— Select Parent Stream —</option>
                      </select>
                      <div class="cm-row-grid">
                        <input type="text" id="cm-sb-branch-key" placeholder="Key (e.g. cse, immutable)" />
                        <input type="text" id="cm-sb-branch-name" placeholder="Name (e.g. Computer Science)" />
                      </div>
                      <div class="cm-row-grid" style="margin-top:.4rem;">
                        <input type="text" id="cm-sb-branch-icon" placeholder="Icon (e.g. 💻)" value="💻" />
                        <button class="apb apb-ok" onclick="window._cmAddBranch()">+ Add Branch</button>
                      </div>
                      <div id="cm-sb-branches-list" style="display:flex;flex-direction:column;gap:.5rem;margin-top:.75rem;max-height:320px;overflow-y:auto;"></div>
                    </div>
                  </div>

                  <!-- Global Copy-Only Templates Section (Collapsed by Default to avoid visual duplication) -->
                  <details id="cm-gt-details" style="margin-top:1.5rem;padding-top:1.1rem;border-top:1px solid rgba(255,255,255,.1);">
                    <summary style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;cursor:pointer;list-style:none;user-select:none;">
                      <div>
                        <div style="font-size:.9rem;font-weight:700;color:#fbbf24;">🌐 Global Copy-Only Templates <span style="font-size:.75rem;font-weight:500;color:rgba(255,255,255,.45);">(Optional Blueprints ▾)</span></div>
                        <div style="font-size:.75rem;color:rgba(255,255,255,.5);">Copied into colleges on demand — edits here never alter existing colleges.</div>
                      </div>
                      <button type="button" class="apb apb-view" onclick="event.preventDefault();document.getElementById('cm-gt-details').open=true;window._cmLoadGlobalTemplates()">↻ Refresh Templates</button>
                    </summary>
                    <div class="ap-sb-grid" style="margin-top:.85rem;">
                      <div class="cm-add-form" style="margin:0;">
                        <div style="font-size:.82rem;font-weight:700;color:#fbbf24;margin-bottom:.35rem">Global Stream Templates</div>
                        <div class="cm-row-grid">
                          <input type="text" id="cm-gt-stream-key" placeholder="Key (e.g. btech)" />
                          <input type="text" id="cm-gt-stream-name" placeholder="Name (e.g. B.Tech)" />
                        </div>
                        <div class="cm-row-grid" style="margin-top:.4rem;">
                          <input type="text" id="cm-gt-stream-icon" placeholder="Icon" value="🎓" />
                          <button class="apb apb-ok" onclick="window._cmAddGlobalStreamTemplate()">+ Add Template</button>
                        </div>
                        <div id="cm-gt-streams-list" style="display:flex;flex-direction:column;gap:.45rem;margin-top:.75rem;max-height:260px;overflow-y:auto;"></div>
                      </div>
                      <div class="cm-add-form" style="margin:0;">
                        <div style="font-size:.82rem;font-weight:700;color:#34d399;margin-bottom:.35rem">Global Branch Templates</div>
                        <select id="cm-gt-branch-stream" onchange="window._cmRenderGlobalBranches()" style="width:100%;margin-bottom:.4rem;">
                          <option value="">— Select Global Stream Template —</option>
                        </select>
                        <div class="cm-row-grid">
                          <input type="text" id="cm-gt-branch-key" placeholder="Key (e.g. cse)" />
                          <input type="text" id="cm-gt-branch-name" placeholder="Name (e.g. Computer Science)" />
                        </div>
                        <div class="cm-row-grid" style="margin-top:.4rem;">
                          <input type="text" id="cm-gt-branch-icon" placeholder="Icon" value="💻" />
                          <button class="apb apb-ok" onclick="window._cmAddGlobalBranchTemplate()">+ Add Template</button>
                        </div>
                        <div id="cm-gt-branches-list" style="display:flex;flex-direction:column;gap:.45rem;margin-top:.75rem;max-height:220px;overflow-y:auto;"></div>
                      </div>
                    </div>
                  </details>
                </div>
                ` : ''}
              </div>
            </div>

            <!-- ── PAGE: CO-ADMIN MANAGEMENT (superadmin only) ── -->
            ${superAdmin ? `
            <div class="ap-page" id="appage-coadmin">
              <div class="ap-box" id="ap-coadmin-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#a78bfa;box-shadow:0 0 10px #a78bfa88;display:inline-block"></span>
                    Co-Admin Management
                  </div>
                  <span style="font-size:.75rem;color:rgba(255,255,255,.35);">Assign moderators per college</span>
                </div>
                <div class="ca-form" style="grid-template-columns: 1fr 1fr 1fr auto;">
                  <input type="email" id="ca-email-input" placeholder="Enter user email (e.g. john@college.edu)" />
                  <select id="ca-college-select">
                    <option value="">— Select College —</option>
                    ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}" data-name="${c.name}">${c.name}</option>`).join('')}
                  </select>
                  <select id="ca-branch-select">
                    <option value="">— All Branches —</option>
                    ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}" data-name="${b.name}">${b.name}</option>`).join('')}
                  </select>
                  <button class="apb apb-ok" onclick="window._apAssignCoAdmin()">+ Assign</button>
                </div>
                <div class="ap-list" id="ap-coadmin-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading co-admins…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: PRICING & COUPONS (superadmin only) ── -->
            <div class="ap-page" id="appage-pricing">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#eab308;box-shadow:0 0 10px #eab30888;display:inline-block"></span>
                    Dynamic Pricing Config
                  </div>
                  <button class="ap-ref-btn" onclick="window._apSavePricing()">💾 Save Pricing</button>
                </div>
                <div class="ap-list" id="ap-pricing-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading pricing…</p></div>
                </div>
              </div>

              <!-- Timeline / Flash Sale Offer -->
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#93c5fd;box-shadow:0 0 10px #93c5fd88;display:inline-block"></span>
                    Timeline Discount Offer (Countdown Sale)
                    <span id="tl-offer-status" style="font-size:0.68rem;font-weight:800;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.5);margin-left:6px;">OFF</span>
                  </div>
                  <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                    <button class="ap-ref-btn" style="border-color:rgba(248,113,113,0.3);color:#f87171;" onclick="window._apClearTimelineOffer()">✕ Clear</button>
                    <button class="ap-ref-btn" onclick="window._apSaveTimelineOffer()">💾 Save Offer</button>
                  </div>
                </div>
                <div style="padding:1.25rem 1.5rem;display:flex;flex-direction:column;gap:0.85rem;">
                  <label style="display:inline-flex;align-items:center;gap:0.6rem;cursor:pointer;font-size:0.86rem;font-weight:600;color:#fff;width:fit-content;">
                    <input type="checkbox" id="tl-offer-enabled" style="width:16px;height:16px;accent-color:#93c5fd;cursor:pointer;" />
                    Enable Timeline Offer on Subscription Page (auto-discounts plan prices while active)
                  </label>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.75rem;">
                    <input type="text" id="tl-offer-title" placeholder="Offer Title (e.g. Exam Season Flash Sale)" maxlength="50" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    <input type="number" id="tl-offer-discount" placeholder="Discount % (1-90)" min="1" max="90" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    <select id="tl-offer-target" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;">
                      <option value="all" style="background:#1a1a2e;">All Paid Plans</option>
                      <option value="pro" style="background:#1a1a2e;">Premium Scholar Only</option>
                      <option value="codetantra" style="background:#1a1a2e;">CodeTantra Hub Only</option>
                    </select>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0.75rem;align-items:end;">
                    <div>
                      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);margin-bottom:0.35rem;">Start Date &amp; Time (Optional — starts immediately if blank)</div>
                      <input type="datetime-local" id="tl-offer-start" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.5rem .85rem;font-size:.83rem;outline:none;" />
                    </div>
                    <div>
                      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.35rem;gap:0.5rem;">
                        <span style="font-size:0.72rem;color:rgba(255,255,255,0.45);">End Date &amp; Time</span>
                        <label style="display:inline-flex;align-items:center;gap:0.35rem;font-size:0.72rem;color:#93c5fd;cursor:pointer;">
                          <input type="checkbox" id="tl-offer-no-expiry" style="width:13px;height:13px;accent-color:#93c5fd;cursor:pointer;" onchange="document.getElementById('tl-offer-end').disabled=this.checked; if(this.checked) document.getElementById('tl-offer-end').value='';" />
                          No End Date
                        </label>
                      </div>
                      <input type="datetime-local" id="tl-offer-end" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.5rem .85rem;font-size:.83rem;outline:none;" />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Seasonal & Custom Coupons -->
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#10b981;box-shadow:0 0 10px #10b98188;display:inline-block"></span>
                    Seasonal Offers &amp; Custom Coupons
                  </div>
                </div>
                <div style="padding:1.25rem 1.5rem;border-bottom:1px solid rgba(255,255,255,0.06);display:flex;flex-direction:column;gap:0.85rem;">
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0.75rem;align-items:end;">
                    <div>
                      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);margin-bottom:0.35rem;">Coupon Code *</div>
                      <input type="text" id="cpn-code-input" placeholder="e.g. DIWALI30" style="width:100%;text-transform:uppercase;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    </div>
                    <div>
                      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);margin-bottom:0.35rem;">Discount % *</div>
                      <input type="number" id="cpn-discount-input" placeholder="1 - 100" min="1" max="100" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    </div>
                    <div>
                      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);margin-bottom:0.35rem;">Max Uses (Blank = Unlimited)</div>
                      <input type="number" id="cpn-maxuses-input" placeholder="Unlimited" min="1" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    </div>
                    <div>
                      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);margin-bottom:0.35rem;">Seasonal Tag (Optional)</div>
                      <input type="text" id="cpn-label-input" placeholder="e.g. Exam Offer" maxlength="28" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .9rem;font-size:.85rem;outline:none;" />
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.85rem;">
                    <div style="display:flex;align-items:center;flex-wrap:wrap;gap:1rem;">
                      <label style="display:inline-flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.82rem;color:#fff;font-weight:600;">
                        <input type="checkbox" id="cpn-never-expires" checked style="width:15px;height:15px;accent-color:#10b981;cursor:pointer;" onchange="var el=document.getElementById('cpn-expiry-input'); el.disabled=this.checked; if(this.checked) el.value='';" />
                        Non-Expirable (Never Expires)
                      </label>
                      <input type="datetime-local" id="cpn-expiry-input" disabled title="Uncheck Non-Expirable to set an expiry date" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.42rem .75rem;font-size:.8rem;outline:none;" />
                      <label style="display:inline-flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.82rem;color:rgba(255,255,255,0.82);">
                        <input type="checkbox" id="cpn-seasonal-check" checked style="width:15px;height:15px;accent-color:#10b981;cursor:pointer;" />
                        Show in <strong>Seasonal Offers</strong> on Subscription Page
                      </label>
                    </div>
                    <button class="apb apb-ok" style="height:38px;padding:0 1.25rem;" onclick="window._apAddCoupon()">+ Add Coupon</button>
                  </div>
                </div>
                <div class="ap-list" id="ap-coupons-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading coupons…</p></div>
                </div>
              </div>
            </div>
            
            <!-- ── PAGE: SUBSCRIPTIONS & PAYMENTS (superadmin only) ── -->
            <div class="ap-page" id="appage-subscriptions">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#8b5cf6;box-shadow:0 0 10px #8b5cf688;display:inline-block"></span>
                    User Subscriptions & Payments
                  </div>
                  <div class="ap-filter-group">
                    <input type="text" id="ap-sub-search" placeholder="Search by Name, Email or UID..." style="padding:0.35rem 0.5rem;border-radius:6px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.05);color:#fff;font-size:0.85rem;min-width:240px;" onkeyup="window._apSearchSubs(this.value)" />
                    <button class="ap-ref-btn" onclick="window._apLoadSubscriptions()">↻ Refresh</button>
                  </div>
                </div>
                <div class="ap-list" id="ap-subs-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading subscriptions…</p></div>
                </div>
              </div>
            </div>` : ''}

            <!-- ── PAGE: REFERRALS ── -->
            <div class="ap-page" id="appage-referrals">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#00d2ff;box-shadow:0 0 10px #00d2ff88;display:inline-block"></span>
                    Referral Tracker
                  </div>
                  <button class="ap-ref-btn" onclick="window._apLoadReferrals()">↻ Refresh</button>
                </div>
                <div class="ap-list" id="ap-referrals-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading referrals…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: CODERS ── -->
            <div class="ap-page" id="appage-coders">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#fb923c;box-shadow:0 0 10px #fb923c88;display:inline-block"></span>
                    Elite Coders Activity
                  </div>
                  <button class="ap-ref-btn" onclick="window._apLoadCoders()">↻ Refresh</button>
                </div>
                <div class="ap-list" id="ap-coders-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading coders data…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: ACADEMIC ── -->
            <div class="ap-page" id="appage-academic">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#7B61FF;box-shadow:0 0 10px #7B61FF88;display:inline-block"></span>
                    Academic Elite Activity
                  </div>
                  <button class="ap-ref-btn" onclick="window._apLoadAcademic()">↻ Refresh</button>
                </div>
                <div class="ap-list" id="ap-academic-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading academic data…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: NEUROSPRINT ── -->
            <div class="ap-page" id="appage-neurosprint">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#00F2FF;box-shadow:0 0 10px #00F2FF88;display:inline-block"></span>
                    NeuroSprint Pro Activity
                  </div>
                  <button class="ap-ref-btn" onclick="window._apLoadNeuroSprint()">↻ Refresh</button>
                </div>
                <div class="ap-list" id="ap-neurosprint-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading NeuroSprint data…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: TIMETABLE ── -->
            <div class="ap-page" id="appage-timetable">
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#f43f5e;box-shadow:0 0 10px #f43f5e88;display:inline-block"></span>
                    Exam Timetable Manager
                  </div>
                  <span style="font-size:.75rem;color:rgba(255,255,255,.35);">Add and manage upcoming exams</span>
                </div>
                
                <div class="cm-add-form" style="border-radius: 0; border-left: none; border-right: none; border-top: none;">
                    <div style="font-size:.8rem;font-weight:700;color:#f43f5e;margin-bottom:.25rem">➕ Schedule Exam</div>
                    <div class="cm-row-grid">
                      <select id="tt-college">
                        ${superAdmin ? `<option value="">Select College</option><option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}` : `<option value="${assignedCollege}">${assignedCollegeName}</option>`}
                      </select>
                      <select id="tt-branch" ${!superAdmin && assignedBranch ? 'disabled' : ''} onchange="if(window._ttUpdateSubjects) window._ttUpdateSubjects()">
                        ${!superAdmin && assignedBranch ? `<option value="${assignedBranch}">${assignedBranchName || assignedBranch.toUpperCase()}</option>` : `
                        <option value="">Select Branch</option>
                        <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                        ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                        `}
                      </select>
                    </div>
                    <div class="cm-row-grid">
                        <select id="tt-sem" onchange="if(window._ttUpdateSubjects) window._ttUpdateSubjects()">
                        <option value="">Select Semester</option>
                        <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Semesters</option>
                        ${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="Semester ${s}">Semester ${s}</option>`).join('')}
                        </select>
                        <select id="tt-subject-select">
                            <option value="">Select Subject</option>
                        </select>
                    </div>
                    <div class="cm-row-grid" style="margin-top: 10px;">
                        <input type="text" id="tt-subject-manual" placeholder="Or enter Custom Subject manually" />
                        <input type="datetime-local" id="tt-date" style="color: white; color-scheme: dark; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12); padding: .5rem .9rem; border-radius: 9px;" />
                    </div>
                    <div style="margin-top: 10px;">
                        <button class="apb apb-ok" onclick="window._ttAddExam()" style="width: 100%;">+ Schedule Exam</button>
                    </div>
                </div>
                
                <div class="ap-list" id="tt-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading timetable…</p></div>
                </div>
              </div>
            </div>

            <!-- ── PAGE: ANALYTICS ── -->
            <div class="ap-page" id="appage-analytics">
              ${superAdmin ? `
              <div class="ap-box">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#00e5ff;box-shadow:0 0 10px #00e5ff88;display:inline-block"></span>
                    Dashboard Stats Configuration (Overrides)
                  </div>
                  <span style="font-size:.75rem;color:rgba(255,255,255,.35);">Override the 4 stats boxes on the main dashboard</span>
                </div>
                
                <div class="cm-add-form" style="border-radius: 0; border: none; padding: 2rem;">
                  <p style="margin-bottom: 1.5rem; color: rgba(255,255,255,0.6); font-size: 0.9rem;">
                    Enter the display value you want for each stat (e.g. <code>5.5k+</code>, <code>200</code>). Leave blank to use the automatically calculated default.
                  </p>
                  
                  <div class="ap-two-col" style="margin-bottom: 1.5rem;">
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #00ff94; margin-bottom: 0.5rem; text-transform: uppercase;">🎓 Total Students</label>
                      <input type="text" id="admin-stat-students" placeholder="e.g. 561+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(0,255,148,0.3); color: white;" />
                    </div>
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #00e5ff; margin-bottom: 0.5rem; text-transform: uppercase;">👁️ Total Views</label>
                      <input type="text" id="admin-stat-views" placeholder="e.g. 10k+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(0,229,255,0.3); color: white;" />
                    </div>
                  </div>
                  
                  <div class="ap-two-col" style="margin-bottom: 2rem;">
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #7b61ff; margin-bottom: 0.5rem; text-transform: uppercase;">📥 Total Downloads</label>
                      <input type="text" id="admin-stat-downloads" placeholder="e.g. 5.1k+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(123,97,255,0.3); color: white;" />
                    </div>
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #f1c40f; margin-bottom: 0.5rem; text-transform: uppercase;">📚 Total Resources</label>
                      <input type="text" id="admin-stat-resources" placeholder="e.g. 300+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(241,196,15,0.3); color: white;" />
                    </div>
                  </div>
                  
                  <button class="apb apb-ok" onclick="window._apSaveAnalyticsConfig()" style="width: 100%; padding: 1rem; font-size: 1rem; font-weight: bold;">💾 Save Configuration</button>
                </div>
              </div>
              ` : ''}

              <!-- Real-time Database Analytics -->
              <div class="ap-box" style="margin-top: 1.5rem;">
                <div class="ap-box-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#10b981;box-shadow:0 0 10px #10b98188;display:inline-block"></span>
                    📊 Real-Time Database Analytics
                  </div>
                  <button class="ap-ref-btn" onclick="window._apLoadRealAnalytics()" id="ap-real-refresh-btn">↻ Refresh Metrics</button>
                </div>
                <div id="ap-real-analytics-container" style="padding: 2rem; background: rgba(255,255,255,0.01);">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Fetching database metrics...</p></div>
                </div>
              </div>
            </div>

          </div>`;


    // ── Page switcher ─────────────────────────────────────────────────────
    window._apPage = function (name, btn) {
      document.querySelectorAll('.ap-page-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.ap-page').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const page = document.getElementById('appage-' + name);
      if (page) page.classList.add('active');

      if (name === 'analytics') {
        if (typeof window._apPopulateAnalytics === 'function') {
          window._apPopulateAnalytics();
        }
        if (typeof window._apLoadRealAnalytics === 'function') {
          window._apLoadRealAnalytics();
        }
      }
    };


    document.getElementById('ap-refresh-btn').onclick = () => refresh(assignedCollege);

    // Store assignedCollege for content manager
    window._apCurrentCollege = assignedCollege;
    window._apCurrentCollegeName = assignedCollegeName;
    window._apCurrentBranch = assignedBranch;
    window._apCurrentBranchName = assignedBranchName;
    window._apIsSuperAdmin = superAdmin;

    try {
      const sb = await getSB();
      await Promise.all([
        loadStats(sb, assignedCollege, assignedBranch),
        loadList(sb, assignedCollege, assignedBranch),
        loadApproved(sb, assignedCollege, assignedBranch),
        superAdmin ? loadCoAdmins(sb) : Promise.resolve(),
        loadCmSubjects(sb, assignedCollege, assignedBranch),
        loadCmNoteTitles(sb, assignedCollege, assignedBranch),
        loadReferrals(sb),
        loadCoders(sb),
        loadAcademic(sb),
        loadNeuroSprint(sb),
        window._ttLoadExams(),
        superAdmin ? window._apLoadPricing() : Promise.resolve()
      ]);
      if (!superAdmin && assignedBranch && window._ttUpdateSubjects) {
        setTimeout(() => window._ttUpdateSubjects(), 100);
      }
    } catch (e) {
      console.error('[AdminPanel] Init error:', e);
      const list = document.getElementById('ap-list');
      if (list) list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  }

  // ── Refresh ──────────────────────────────────────────────────────────────
  async function refresh(assignedCollege, assignedBranch) {
    const list = document.getElementById('ap-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    const aList = document.getElementById('ap-approved-list');
    if (aList) aList.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      const u = getCurrentUser();
      const col = assignedCollege || (isCoAdmin(u) ? u.assignedCollege : null);
      const br = assignedBranch || (isCoAdmin(u) ? u.assignedBranch : null);
      await Promise.all([loadStats(sb, col, br), loadList(sb, col, br), loadApproved(sb, col, br)]);
    } catch (e) {
      if (list) list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  }

  // ── Stats ────────────────────────────────────────────────────────────────
  async function loadStats(ignoredSb, college = null, branch = null) {
    const clients = await getAllSBs();

    let pending = 0;
    let approved = 0;

    for (const client of clients) {
      let pQuery = client.from('pending_notes').select('branch');
      let aQuery = client.from('approved_notes').select('branch');
      if (college) { pQuery = pQuery.eq('college', college); aQuery = aQuery.eq('college', college); }

      const [{ data: pData }, { data: aData }] = await Promise.all([pQuery, aQuery]);

      if (pData) {
        let filteredP = pData;
        if (branch) {
          const branchObj = window.GlobalData?.branches?.find(b => b.id === branch);
          const bName = branchObj ? branchObj.name.toLowerCase() : branch.toLowerCase();
          const bId = branch.toLowerCase();
          filteredP = pData.filter(n => n.branch && (n.branch.toLowerCase() === bName || n.branch.toLowerCase() === bId));
        }
        pending += filteredP.length;
      }
      if (aData) {
        let filteredA = aData;
        if (branch) {
          const branchObj = window.GlobalData?.branches?.find(b => b.id === branch);
          const bName = branchObj ? branchObj.name.toLowerCase() : branch.toLowerCase();
          const bId = branch.toLowerCase();
          filteredA = aData.filter(n => n.branch && (n.branch.toLowerCase() === bName || n.branch.toLowerCase() === bId));
        }
        approved += filteredA.length;
      }
    }

    const primarySb = await getSB();
    const u = getCurrentUser();
    const superAdmin = isSuperAdmin(u);
    let extraCount;

    if (superAdmin) {
      const { data: caList } = await primarySb.from('co_admins').select('email');
      extraCount = caList?.length || 0;
    } else {
      extraCount = 1; // 1 college for co-admin
    }

    animNum(document.getElementById('ap-s-pending'), pending || 0);
    animNum(document.getElementById('ap-s-approved'), approved || 0);
    animNum(document.getElementById('ap-s-total'), (pending || 0) + (approved || 0));
    animNum(document.getElementById('ap-s-colleges'), extraCount);
  }

  // ── Pending List ─────────────────────────────────────────────────────────
  async function loadList(ignoredSb, college = null, branch = null) {
    const list = document.getElementById('ap-list');
    if (!list) return;

    try {
      const clients = await getAllSBs();
      const promises = clients.map((client, idx) => {
        let q = client.from('pending_notes').select('*').order('created_at', { ascending: false });
        if (college) q = q.eq('college', college);
        return q.then(res => ({ ...res, dbIndex: idx })); // Keep track of which db it came from
      });

      const results = await Promise.all(promises);
      let data = [];
      let hasError = false;
      let errMsg = '';
      results.forEach(res => {
        if (res.error) {
          hasError = true;
          errMsg = res.error.message;
        } else if (res.data) {
          res.data.forEach(item => { item._dbIndex = res.dbIndex; });
          data = data.concat(res.data);
        }
      });

      if (hasError && data.length === 0) throw new Error(errMsg);

      // Filter combined results by branch ID or Name client-side
      if (branch) {
        const branchObj = window.GlobalData?.branches?.find(b => b.id === branch);
        const bName = branchObj ? branchObj.name.toLowerCase() : branch.toLowerCase();
        const bId = branch.toLowerCase();
        data = data.filter(n => n.branch && (n.branch.toLowerCase() === bName || n.branch.toLowerCase() === bId));
      }

      // Sort combined results
      data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      if (!data || data.length === 0) {
        list.innerHTML = `
                  <div class="ap-empty">
                    <div class="ap-empty-ico">🎉</div>
                    <h3>All caught up!</h3>
                    <p>No pending submissions${college ? ` for ${college}` : ''} right now.</p>
                  </div>`;
        return;
      }

      list.innerHTML = data.map((n, i) => `
              <div class="ap-item" id="ap-n-${n.id}" data-dbindex="${n._dbIndex}" style="animation-delay:${i * 40}ms">
                <div>
                  <div class="ap-tags">
                    ${n.subject ? `<span class="ap-tag subject">${n.subject}</span>` : ''}
                    ${n.college ? `<span class="ap-tag college">${n.college}</span>` : ''}
                    ${n.branch ? `<span class="ap-tag branch">${n.branch}</span>` : ''}
                    ${n.semester ? `<span class="ap-tag sem">Sem ${n.semester}</span>` : ''}
                    ${n.type && n.type !== 'notes' ? `<span class="ap-tag" style="background:rgba(251,191,36,.1);color:#fbbf24;border:1px solid rgba(251,191,36,.2)">${n.type.toUpperCase()}</span>` : ''}
                  </div>
                  <div class="ap-title" title="${n.title || ''}">${n.title || 'Untitled Note'}</div>
                  <div class="ap-meta">Uploaded by <span>${n.uploader_name || (n.uploader_email ? n.uploader_email.split('@')[0] : 'Unknown')}</span></div>
                  ${n.created_at ? `<div class="ap-time">${fmtDate(n.created_at)}</div>` : ''}
                </div>
                  <div style="margin-top: 10px; display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" id="ap-dl-${n.id}" style="accent-color: var(--primary); cursor: pointer; width: 16px; height: 16px;">
                    <label for="ap-dl-${n.id}" style="color: var(--text-dim); font-size: 0.85rem; cursor: pointer;">Allow users to download this file</label>
                  </div>
                </div>
                <div class="ap-actions" style="margin-top: 15px;">
                  ${n.file_url ? `<a href="${n.file_url}" target="_blank" class="apb apb-view">👁 View</a>` : ''}
                  <button class="apb apb-ok" onclick="window._apApprove('${n.id}', ${n._dbIndex})">✓ Approve</button>
                  <button class="apb apb-no" onclick="window._apReject('${n.id}', ${n._dbIndex})">✕ Reject</button>
                </div>
              </div>`).join('');
    } catch (e) {
      console.error("loadList err", e);
      list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  }

  // ── Approved List ────────────────────────────────────────────────────────
  let loadedApprovedNotes = [];

  window._apFilterApprovedNotes = function () {
    const collegeVal = document.getElementById('ap-app-filter-college')?.value || '';
    const branchVal = document.getElementById('ap-app-filter-branch')?.value || '';
    const semVal = document.getElementById('ap-app-filter-sem')?.value || '';
    const subjectVal = document.getElementById('ap-app-filter-subject')?.value?.toLowerCase() || '';

    const filtered = loadedApprovedNotes.filter(n => {
      if (collegeVal && n.college !== collegeVal) return false;
      if (branchVal && n.branch !== branchVal) return false;
      if (semVal && !n.semester.toLowerCase().includes(semVal.toLowerCase())) return false;
      if (subjectVal && (!n.subject || !n.subject.toLowerCase().includes(subjectVal))) return false;
      return true;
    });

    renderApprovedListItems(filtered);
  };

  function renderApprovedListItems(data) {
    const list = document.getElementById('ap-approved-list');
    if (!list) return;

    if (!data || data.length === 0) {
      list.innerHTML = `
              <div class="ap-empty" style="padding:2rem">
                <div class="ap-empty-ico">📭</div>
                <h3>No matching approved notes</h3>
                <p>Try modifying your filters.</p>
              </div>`;
      return;
    }

    list.innerHTML = data.map((n, i) => {
      const colObj = window.GlobalData?.colleges?.find(c => c.id === n.college) || { name: n.college ? n.college.toUpperCase() : '' };
      const collegeLabel = colObj.name;
      const semLabel = n.semester ? (n.semester.toLowerCase().includes('sem') ? n.semester : `Sem ${n.semester}`) : '';

      return `
              <div class="ap-item" id="ap-a-${n.id}" data-dbindex="${n._dbIndex}" style="animation-delay:${i * 40}ms">
                <div>
                  <div class="ap-tags">
                    ${n.subject ? `<span class="ap-tag subject">${n.subject}</span>` : ''}
                    ${collegeLabel ? `<span class="ap-tag college">${collegeLabel}</span>` : ''}
                    ${n.branch ? `<span class="ap-tag branch">${n.branch.toUpperCase()}</span>` : ''}
                    ${semLabel ? `<span class="ap-tag sem">${semLabel}</span>` : ''}
                    ${n.type && n.type !== 'notes' ? `<span class="ap-tag" style="background:rgba(251,191,36,.1);color:#fbbf24;border:1px solid rgba(251,191,36,.2)">${n.type.toUpperCase()}</span>` : ''}
                    <span class="ap-tag" style="background:rgba(52,211,153,.1);color:#34d399;border:1px solid rgba(52,211,153,.2)">✓ LIVE</span>
                  </div>
                  <div class="ap-title" title="${n.title || ''}">${n.title || 'Untitled Note'}</div>
                  <div class="ap-meta">By <span>${n.uploader_name || (n.uploader_email ? n.uploader_email.split('@')[0] : 'Unknown')}</span></div>
                  ${n.created_at ? `<div class="ap-time">${fmtDate(n.created_at)}</div>` : ''}
                </div>
                <div style="margin-top: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                  <div>
                    <span class="ap-tag" style="background: ${n.allow_download !== false ? 'rgba(0, 255, 136, 0.1)' : 'rgba(255, 107, 107, 0.1)'}; color: ${n.allow_download !== false ? '#00ff88' : '#ff6b6b'}; border: 1px solid ${n.allow_download !== false ? 'rgba(0, 255, 136, 0.2)' : 'rgba(255, 107, 107, 0.2)'};">
                      ${n.allow_download !== false ? '✅ Downloadable' : '❌ View Only'}
                    </span>
                  </div>
                  <div class="ap-actions" style="margin-top: 0;">
                    ${n.file_url ? `<a href="${n.file_url}" target="_blank" class="apb apb-view">👁 View</a>` : ''}
                    <button class="apb" style="background: rgba(255,255,255,0.05); color: var(--text-main);" onclick="window._apToggleDownload('${n.id}', ${n.allow_download !== false}, ${n._dbIndex})">
                      ${n.allow_download !== false ? 'Disable DL' : 'Enable DL'}
                    </button>
                    <button class="apb apb-no" onclick="window._apDeleteApproved('${n.id}', ${n._dbIndex})">🗑 Delete</button>
                  </div>
                </div>
              </div>`;
    }).join('');
  }

  function populateFilterDropdowns(data) {
    const collegeSelect = document.getElementById('ap-app-filter-college');
    const branchSelect = document.getElementById('ap-app-filter-branch');
    const semSelect = document.getElementById('ap-app-filter-sem');

    const prevCollege = collegeSelect?.value || '';
    const prevBranch = branchSelect?.value || '';
    const prevSem = semSelect?.value || '';

    if (collegeSelect) {
      const uniqueColleges = [...new Set(data.map(n => n.college).filter(Boolean))];
      let html = '<option value="" style="background:#1a1a1a;color:#fff;">All Colleges</option>';
      uniqueColleges.forEach(colId => {
        const colObj = window.GlobalData?.colleges?.find(c => c.id === colId) || { name: colId.toUpperCase() };
        html += `<option value="${colId}" style="background:#1a1a1a;color:#fff;">${colObj.name}</option>`;
      });
      collegeSelect.innerHTML = html;
      collegeSelect.value = prevCollege;
    }

    if (branchSelect) {
      const uniqueBranches = [...new Set(data.map(n => n.branch).filter(Boolean))];
      let html = '<option value="" style="background:#1a1a1a;color:#fff;">All Branches</option>';
      uniqueBranches.forEach(branch => {
        html += `<option value="${branch}" style="background:#1a1a1a;color:#fff;">${branch.toUpperCase()}</option>`;
      });
      branchSelect.innerHTML = html;
      branchSelect.value = prevBranch;
    }

    if (semSelect) {
      const uniqueSemesters = [...new Set(data.map(n => n.semester).filter(Boolean))];
      uniqueSemesters.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

      let html = '<option value="" style="background:#1a1a1a;color:#fff;">All Semesters</option>';
      uniqueSemesters.forEach(sem => {
        const semLabel = sem.toLowerCase().includes('sem') ? sem : `Sem ${sem}`;
        html += `<option value="${sem}" style="background:#1a1a1a;color:#fff;">${semLabel}</option>`;
      });
      semSelect.innerHTML = html;
      semSelect.value = prevSem;
    }
  }

  async function loadApproved(ignoredSb, college = null, branch = null) {
    const list = document.getElementById('ap-approved-list');
    if (!list) return;

    try {
      const clients = await getAllSBs();
      const promises = clients.map((client, idx) => {
        let q = client.from('approved_notes').select('*').order('created_at', { ascending: false });
        if (college) q = q.eq('college', college);
        return q.then(res => ({ ...res, dbIndex: idx }));
      });

      const results = await Promise.all(promises);
      let data = [];
      let hasError = false;
      let errMsg = '';
      results.forEach(res => {
        if (res.error) {
          hasError = true;
          errMsg = res.error.message;
        } else if (res.data) {
          res.data.forEach(item => { item._dbIndex = res.dbIndex; });
          data = data.concat(res.data);
        }
      });

      if (hasError && data.length === 0) throw new Error(errMsg);

      // Filter combined results by branch ID or Name client-side
      if (branch) {
        const branchObj = window.GlobalData?.branches?.find(b => b.id === branch);
        const bName = branchObj ? branchObj.name.toLowerCase() : branch.toLowerCase();
        const bId = branch.toLowerCase();
        data = data.filter(n => n.branch && (n.branch.toLowerCase() === bName || n.branch.toLowerCase() === bId));
      }

      data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      loadedApprovedNotes = data;
      populateFilterDropdowns(data);
      renderApprovedListItems(data);
    } catch (e) {
      console.error("loadApproved err", e);
      list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  }

  // ── Co-Admin List (superadmin only) ──────────────────────────────────────
  async function loadCoAdmins(sb) {
    const list = document.getElementById('ap-coadmin-list');
    if (!list) return;

    const { data, error } = await sb.from('co_admins').select('*').order('created_at', { ascending: false });
    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }

    if (!data || data.length === 0) {
      list.innerHTML = `
              <div class="ap-empty">
                <div class="ap-empty-ico">👥</div>
                <h3>No Co-Admins assigned</h3>
                <p>Use the form above to assign a co-admin to a college.</p>
              </div>`;
      return;
    }

    list.innerHTML = data.map(ca => {
      const branchLabel = ca.branch_name ? ` | 🌿 ${ca.branch_name}` : ' | 🌐 All Branches';
      return `
          <div class="ca-row" id="ca-${ca.id}" style="grid-template-columns: 1fr 1.2fr auto;">
            <div class="ca-email">📧 ${ca.email}</div>
            <div class="ca-college">🏫 ${ca.college_name || ca.college_id}${branchLabel}</div>
            <button class="apb apb-no" style="padding:.4rem .8rem;font-size:.75rem;" onclick="window._apRemoveCoAdmin('${ca.id}', '${ca.email}')">✕ Remove</button>
          </div>`;
    }).join('');
  }

  // ── Helper: Verify active college/stream/branch before write ────────────
  async function _apVerifyActiveAcademicContext(collegeRef, streamRef, branchRef) {
    const params = new URLSearchParams();
    if (collegeRef) params.set('college', collegeRef);
    if (streamRef) params.set('stream', streamRef);
    if (branchRef) params.set('branch', branchRef);
    try {
      const resp = await fetch(`${AP_API_BASE}/api/academic/validate?${params.toString()}`);
      const json = await resp.json().catch(() => ({}));
      if (resp.status === 400 || resp.status === 409) {
        throw new Error(json.error || 'Selected college, stream, or branch is archived or invalid.');
      }
      if (resp.ok && json.valid) return json;
    } catch (err) {
      if (err && /archived|does not exist|belong to stream|required/i.test(err.message || '')) {
        throw err;
      }
    }
    return { valid: true, college: null, stream: null, branch: null };
  }

  // ── Actions: Approve ─────────────────────────────────────────────────────
  window._apApprove = async function (id, dbIndex = 0) {
    const el = document.getElementById(`ap-n-${id}`);
    const btns = el ? el.querySelectorAll('.apb') : [];
    btns.forEach(b => { b.disabled = true; });

    try {
      const clients = await getAllSBs();
      const sb = clients[dbIndex] || clients[0];
      const { data: notes, error: fe } = await sb.from('pending_notes').select('*').eq('id', id).limit(1);
      if (fe) throw fe;
      if (!notes || notes.length === 0) throw new Error("Note not found or already processed.");
      const note = notes[0];

      // Branch restriction verification
      if (!window._apIsSuperAdmin && window._apCurrentBranch) {
        const branchObj = window.GlobalData?.branches?.find(b => b.id === window._apCurrentBranch);
        const bName = branchObj ? branchObj.name.toLowerCase() : window._apCurrentBranch.toLowerCase();
        const bId = window._apCurrentBranch.toLowerCase();
        const noteBranch = (note.branch || '').toLowerCase();
        if (noteBranch !== bName && noteBranch !== bId) {
          throw new Error("You are not authorized to approve notes for other branches.");
        }
      }

      const dlCheck = document.getElementById(`ap-dl-${id}`);
      const allowDl = dlCheck ? dlCheck.checked : true;

      await _apVerifyActiveAcademicContext(note.college, note.stream, note.branch);

      const { error: ie } = await sb.from('approved_notes').insert([{
        college: note.college, stream: note.stream, branch: note.branch,
        semester: note.semester, subject: note.subject, title: note.title,
        file_url: note.file_url, uploader_email: note.uploader_email,
        uploader_name: note.uploader_name || (note.uploader_email ? note.uploader_email.split('@')[0] : 'Scholar'),
        type: note.type || 'notes',
        status: 'approved',
        allow_download: allowDl
      }]);
      if (ie) throw ie;

      const { error: de } = await sb.from('pending_notes').delete().eq('id', id);
      if (de) throw de;

      if (el) { el.classList.add('removing'); setTimeout(() => el.remove(), 300); }
      if (window.showToast) window.showToast('✅ Note approved and published!');

      const u = getCurrentUser();
      const col = isSuperAdmin(u) ? null : (u.assignedCollege || null);
      const br = isSuperAdmin(u) ? null : (u.assignedBranch || null);
      await Promise.all([loadStats(null, col, br), loadApproved(null, col, br)]);

    } catch (e) {
      console.error('[AP] Approve error:', e);
      btns.forEach(b => { b.disabled = false; });
      if (window.showToast) window.showToast('❌ Approve failed: ' + e.message, 'error');
    }
  };

  // ── Actions: Reject ──────────────────────────────────────────────────────
  window._apReject = async function (id, dbIndex = 0) {
    if (!confirm('Reject and permanently delete this submission?')) return;
    const el = document.getElementById(`ap-n-${id}`);
    const btns = el ? el.querySelectorAll('.apb') : [];
    btns.forEach(b => { b.disabled = true; });

    try {
      const clients = await getAllSBs();
      const sb = clients[dbIndex] || clients[0];

      // Branch restriction verification
      if (!window._apIsSuperAdmin && window._apCurrentBranch) {
        const { data: notes } = await sb.from('pending_notes').select('branch').eq('id', id).limit(1);
        if (notes && notes.length > 0) {
          const branchObj = window.GlobalData?.branches?.find(b => b.id === window._apCurrentBranch);
          const bName = branchObj ? branchObj.name.toLowerCase() : window._apCurrentBranch.toLowerCase();
          const bId = window._apCurrentBranch.toLowerCase();
          const noteBranch = (notes[0].branch || '').toLowerCase();
          if (noteBranch !== bName && noteBranch !== bId) {
            throw new Error("You are not authorized to reject notes for other branches.");
          }
        }
      }

      const { error } = await sb.from('pending_notes').delete().eq('id', id);
      if (error) throw error;

      if (el) { el.classList.add('removing'); setTimeout(() => el.remove(), 300); }
      if (window.showToast) window.showToast('🗑 Submission rejected.');

      const u = getCurrentUser();
      const col = isSuperAdmin(u) ? null : (u.assignedCollege || null);
      const br = isSuperAdmin(u) ? null : (u.assignedBranch || null);
      await loadStats(null, col, br);

    } catch (e) {
      console.error('[AP] Reject error:', e);
      btns.forEach(b => { b.disabled = false; });
      if (window.showToast) window.showToast('❌ Reject failed: ' + e.message, 'error');
    }
  };

  // ── Actions: Delete Approved ─────────────────────────────────────────────
  window._apDeleteApproved = async function (id, dbIndex = 0) {
    if (!confirm('Permanently delete this approved note? It will be removed for all users.')) return;
    const el = document.getElementById(`ap-a-${id}`);
    const cntEl = document.getElementById(`cnt-${id}`);
    const btns = el ? el.querySelectorAll('.apb') : [];
    btns.forEach(b => { b.disabled = true; });

    try {
      const clients = await getAllSBs();
      const sb = clients[dbIndex] || clients[0];

      // Branch restriction verification
      if (!window._apIsSuperAdmin && window._apCurrentBranch) {
        const { data: notes } = await sb.from('approved_notes').select('branch').eq('id', id).limit(1);
        if (notes && notes.length > 0) {
          const branchObj = window.GlobalData?.branches?.find(b => b.id === window._apCurrentBranch);
          const bName = branchObj ? branchObj.name.toLowerCase() : window._apCurrentBranch.toLowerCase();
          const bId = window._apCurrentBranch.toLowerCase();
          const noteBranch = (notes[0].branch || '').toLowerCase();
          if (noteBranch !== bName && noteBranch !== bId) {
            throw new Error("You are not authorized to delete notes for other branches.");
          }
        }
      }

      const { error } = await sb.from('approved_notes').delete().eq('id', id);
      if (error) throw error;

      if (el) { el.classList.add('removing'); setTimeout(() => el.remove(), 300); }
      if (cntEl) { cntEl.classList.add('removing'); setTimeout(() => cntEl.remove(), 300); }
      if (window.showToast) window.showToast('🗑 Note removed from public library.');

      const u = getCurrentUser();
      const col = isSuperAdmin(u) ? null : (u.assignedCollege || null);
      const br = isSuperAdmin(u) ? null : (u.assignedBranch || null);
      await loadStats(null, col, br);

    } catch (e) {
      console.error('[AP] Delete approved error:', e);
      btns.forEach(b => { b.disabled = false; });
      if (window.showToast) window.showToast('❌ Delete failed: ' + e.message, 'error');
    }
  };

  // ── Actions: Assign Co-Admin (superadmin only) ───────────────────────────
  window._apAssignCoAdmin = async function () {
    const emailInput = document.getElementById('ca-email-input');
    const collegeSelect = document.getElementById('ca-college-select');
    const branchSelect = document.getElementById('ca-branch-select');
    const email = emailInput?.value?.trim().toLowerCase();
    const collegeId = collegeSelect?.value;
    const collegeName = collegeSelect?.options[collegeSelect.selectedIndex]?.dataset?.name || collegeId;
    const branchId = branchSelect?.value || null;
    const branchName = branchSelect?.options[branchSelect.selectedIndex]?.dataset?.name || '';

    if (!email || !email.includes('@')) {
      if (window.showToast) window.showToast('❌ Please enter a valid email.', 'error');
      return;
    }
    if (!collegeId) {
      if (window.showToast) window.showToast('❌ Please select a college.', 'error');
      return;
    }

    const u = getCurrentUser();
    try {
      const ctx = await _apVerifyActiveAcademicContext(collegeId, null, branchId);
      const resolvedBranchUuid = ctx?.branch?.id || null;
      const sb = await getSB();

      // Check if already exists
      const { data: existing } = await sb.from('co_admins').select('id').eq('email', email);
      if (existing && existing.length > 0) {
        // Update college assignment
        const { error } = await sb.from('co_admins').update({
          college_id: collegeId,
          college_name: collegeName,
          branch_id: branchId,
          branch_name: branchName,
          academic_branch_id: resolvedBranchUuid
        }).eq('email', email);
        if (error) throw error;
        if (window.showToast) window.showToast(`✅ Co-Admin updated: ${email} → ${collegeName}${branchName ? ` (${branchName})` : ''}`);
      } else {
        const { error } = await sb.from('co_admins').insert([{
          email,
          college_id: collegeId,
          college_name: collegeName,
          branch_id: branchId,
          branch_name: branchName,
          academic_branch_id: resolvedBranchUuid,
          assigned_by: u?.email || 'admin'
        }]);
        if (error) throw error;
        if (window.showToast) window.showToast(`✅ ${email} assigned as Co-Admin for ${collegeName}${branchName ? ` (${branchName})` : ''}`);
      }

      emailInput.value = '';
      collegeSelect.value = '';
      if (branchSelect) branchSelect.value = '';
      await loadCoAdmins(await getSB());
      await loadStats(await getSB(), null);

    } catch (e) {
      console.error('[AP] Assign co-admin error:', e);
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    }
  };

  window._apToggleDownload = async function (id, currentStatus, dbIndex = 0) {
    if (!confirm(`Are you sure you want to ${currentStatus ? 'disable' : 'enable'} downloading for this note?`)) return;
    const clients = await getAllSBs();
    const sb = clients[dbIndex] || clients[0];
    const { error } = await sb.from('approved_notes').update({ allow_download: !currentStatus }).eq('id', id);
    if (error) {
      if (window.showToast) window.showToast('❌ Update failed: ' + error.message, 'error');
    } else {
      if (window.showToast) window.showToast('✅ Download status updated!');
      const u = getCurrentUser();
      const col = isSuperAdmin(u) ? null : (u.assignedCollege || null);
      const br = isSuperAdmin(u) ? null : (u.assignedBranch || null);
      loadApproved(null, col, br);
    }
  };

  // ── Actions: Remove Co-Admin ─────────────────────────────────────────────
  window._apRemoveCoAdmin = async function (id, email) {
    if (!confirm(`Remove co-admin access for ${email}?`)) return;
    try {
      const sb = await getSB();
      const { error } = await sb.from('co_admins').delete().eq('id', id);
      if (error) throw error;

      const el = document.getElementById(`ca-${id}`);
      if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
      if (window.showToast) window.showToast(`🗑 Co-admin removed: ${email}`);
      await loadStats(await getSB(), null);
    } catch (e) {
      console.error('[AP] Remove co-admin error:', e);
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // CONTENT MANAGER FUNCTIONS
  // ══════════════════════════════════════════════════════════════════════════

  // Tab switcher
  window._cmTab = function (panel, btn) {
    document.querySelectorAll('.cm-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.cm-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    const el = document.getElementById(`cm-${panel}`);
    if (el) el.classList.add('active');

    if (panel === 'colleges' && window._cmLoadColleges) {
      window._cmLoadColleges();
    }
    if (panel === 'streams-branches' && window._cmLoadStreamsBranches) {
      window._cmLoadStreamsBranches();
    }
  };

  // ── Subjects ─────────────────────────────────────────────────────────────
  async function loadCmSubjects(sb, college = null, branch = null) {
    const list = document.getElementById('cm-subjects-list');
    if (!list) return;

    let q = sb.from('college_subjects').select('*').order('created_at', { ascending: false });
    if (college) q = q.eq('college_id', college);
    if (branch) q = q.eq('branch_id', branch);

    const { data, error } = await q;
    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }

    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty" style="padding:2rem">
              <div class="ap-empty-ico">📚</div>
              <h3>No custom subjects yet</h3>
              <p>Use the form above to add subjects for a college.</p>
            </div>`;
      return;
    }

    const isSuper = window._apIsSuperAdmin;
    list.innerHTML = data.map(s => {
      const colObj = window.GlobalData?.colleges?.find(c => c.id === s.college_id) || { name: s.college_id.toUpperCase() };
      return `
              <div class="cm-row" id="cms-${s.id}">
                <div>
                  <div class="cm-name">${s.subject_name} ${s.subject_code ? `<span style="font-size:.72rem;color:#60a5fa;margin-left:.4rem">${s.subject_code}</span>` : ''}</div>
                  <div class="cm-meta">${colObj.name} · ${s.branch_id || 'All Branches'} · ${s.semester || 'All Sems'}</div>
                </div>
                <div class="cm-actions">
                  <button class="apb apb-ok" style="padding:.35rem .7rem;font-size:.75rem;margin-right:.4rem" onclick="window._cmEditSubject('${s.id}')">✏️</button>
                  ${isSuper ? `<button class="apb apb-no" style="padding:.35rem .7rem;font-size:.75rem" onclick="window._cmDeleteSubject('${s.id}')">🗑</button>` : ''}
                </div>
              </div>`;
    }).join('');
  }

  window._cmLoadSubjects = async function () {
    const college = document.getElementById('cm-s-college')?.value || window._apCurrentCollege || null;
    const branch = document.getElementById('cm-s-branch')?.value || null;
    const sem = document.getElementById('cm-s-sem')?.value || null;
    const list = document.getElementById('cm-subjects-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Loading…</p></div>`;
    try {
      const sb = await getSB();
      let q = sb.from('college_subjects').select('*').order('created_at', { ascending: false });
      if (college) q = q.eq('college_id', college);
      if (branch) q = q.eq('branch_id', branch);
      if (sem) q = q.eq('semester', sem);
      const { data, error } = await q;
      if (error) throw error;
      if (!data || data.length === 0) {
        list.innerHTML = `<div style="color:rgba(255,255,255,.4);padding:1.5rem;text-align:center">No subjects found for this filter.</div>`;
        return;
      }
      const isSuper = window._apIsSuperAdmin;
      list.innerHTML = data.map(s => {
        const colObj = window.GlobalData?.colleges?.find(c => c.id === s.college_id) || { name: s.college_id.toUpperCase() };
        return `
                  <div class="cm-row" id="cms-${s.id}">
                    <div>
                      <div class="cm-name">${s.subject_name} ${s.subject_code ? `<span style="font-size:.72rem;color:#60a5fa;margin-left:.4rem">${s.subject_code}</span>` : ''}</div>
                      <div class="cm-meta">${colObj.name} · ${s.branch_id || '—'} · ${s.semester || '—'}</div>
                      ${s.description ? `<div class="cm-meta" style="margin-top:.2rem">${s.description}</div>` : ''}
                    </div>
                    <div class="cm-actions">
                      <button class="apb apb-ok" style="padding:.35rem .7rem;font-size:.75rem;margin-right:.4rem" onclick="window._cmEditSubject('${s.id}')">✏️ Edit</button>
                      ${isSuper ? `<button class="apb apb-no" style="padding:.35rem .7rem;font-size:.75rem" onclick="window._cmDeleteSubject('${s.id}')">🗑 Delete</button>` : ''}
                    </div>
                  </div>`;
      }).join('');
    } catch (e) {
      if (list) list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ── Colleges (Super Admin Only) ───────────────────────────────────────────
  window._cmLoadColleges = function () {
    const list = document.getElementById('cm-colleges-list');
    if (!list) return;

    const colleges = window.GlobalData?.colleges || [];
    if (colleges.length === 0) {
      list.innerHTML = `<div style="color:rgba(255,255,255,.4);padding:1.5rem;text-align:center">No colleges found.</div>`;
      return;
    }

    list.innerHTML = colleges.map(c => {
      const safeLogo = String(c.logo || '').trim();
      const isSafeImg = /^(https?:\/\/|assets\/|\.\.\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(safeLogo);
      const logoHtml = safeLogo
        ? isSafeImg
          ? `<img src="${escapeHtml(safeLogo)}" style="width: 32px; height: 32px; object-fit: contain; border-radius: 4px; margin-right: 12px; background: white; padding: 2px;" />`
          : `<span style="font-size: 1.5rem; margin-right: 12px;">${escapeHtml(safeLogo)}</span>`
        : `<span style="font-size: 1.5rem; margin-right: 12px;">🏛️</span>`;

      return `
            <div class="cm-row" id="cm-col-${escapeHtml(c.id)}">
                <div style="display: flex; align-items: center;">
                  ${logoHtml}
                  <div>
                    <div class="cm-name">${escapeHtml(c.name)}</div>
                    <div class="cm-meta">ID: ${escapeHtml(c.id)}</div>
                  </div>
                </div>
                <div class="cm-actions">
                  <!-- Delete option removed by request -->
                </div>
            </div>
        `}).join('');
  };

  let pendingLogoFile = null;

  window._cmHandleLogoDrop = function (e) {
    e.preventDefault();
    const dropzone = document.getElementById('cm-logo-dropzone');
    if (dropzone) {
      dropzone.style.borderColor = 'rgba(255,255,255,.2)';
      dropzone.style.background = 'rgba(255,255,255,.02)';
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      window._cmHandleLogoFile(e.dataTransfer.files[0]);
    }
  };

  window._cmHandleLogoFile = function (file) {
    if (!file || !file.type.startsWith('image/')) {
      if (window.showToast) window.showToast('❌ Please select a valid image file.', 'error');
      return;
    }
    pendingLogoFile = file;
    const reader = new FileReader();
    reader.onload = function (e) {
      const preview = document.getElementById('cm-logo-preview');
      if (preview) {
        preview.innerHTML = `<img src="${e.target.result}" style="max-height: 60px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);" />`;
      }
    };
    reader.readAsDataURL(file);
  };

  window._cmAddCollege = async function () {
    const idInput = document.getElementById('cm-new-college-id');
    const nameInput = document.getElementById('cm-new-college-name');
    const urlInput = document.getElementById('cm-new-college-logo-url');
    const btn = document.getElementById('cm-add-college-btn');

    const id = idInput?.value?.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '-');
    const name = nameInput?.value?.trim();
    let logo = urlInput?.value?.trim() || '';

    if (!id || !name) {
      if (window.showToast) window.showToast('❌ Both ID and Name are required.', 'error');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="ap-spin" style="width:16px;height:16px;margin:0;display:inline-block;"></span> Adding...`;
    }

    try {
      if (!window.firebaseServices) throw new Error("Firebase services not loaded.");
      const { auth } = window.firebaseServices;

      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required.');

      // Upload local file via backend Supabase Storage endpoint (avoids Firebase Storage hangs)
      if (pendingLogoFile) {
        const dataBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Failed to read selected logo file.'));
          reader.readAsDataURL(pendingLogoFile);
        });
        const upResp = await fetch(`${AP_API_BASE}/api/academic/college-logo`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            college_id: id,
            contentType: pendingLogoFile.type || 'image/png',
            dataBase64
          })
        });
        const upPayload = await upResp.json();
        if (!upResp.ok || !upPayload.url) {
          throw new Error(upPayload.error || 'Failed to upload college logo.');
        }
        logo = upPayload.url;
      }

      const resp = await fetch(`${AP_API_BASE}/api/academic/colleges`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ id, name, logo: logo || null })
      });
      const payload = await resp.json();
      if (!resp.ok) throw new Error(payload.error || 'Failed to save college.');

      if (window.showToast) window.showToast('✅ College saved canonically!', 'success');
      if (typeof window.refreshAcademicData === 'function') await window.refreshAcademicData();

      if (idInput) idInput.value = '';
      if (nameInput) nameInput.value = '';
      if (urlInput) urlInput.value = '';

      pendingLogoFile = null;
      const preview = document.getElementById('cm-logo-preview');
      if (preview) preview.innerHTML = '🖼️';

      // GlobalData updates automatically via onSnapshot, reload UI after delay
      setTimeout(() => { if (window._cmLoadColleges) window._cmLoadColleges(); }, 800);
    } catch (e) {
      console.error(e);
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-plus"></i> Add College`;
      }
    }
  };

  // Listen for colleges update to refresh UI automatically
  window.addEventListener('collegesUpdated', () => {
    if (document.getElementById('cm-colleges')?.classList.contains('active')) {
      if (window._cmLoadColleges) window._cmLoadColleges();
    }
    const sbCol = document.getElementById('cm-sb-college');
    if (sbCol && window.GlobalData?.colleges) {
      const cur = sbCol.value;
      sbCol.innerHTML = `<option value="">— Select College to Manage —</option>` +
        window.GlobalData.colleges.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
      if (cur) sbCol.value = cur;
    }
  });

  // ── Streams & Branches (Super Admin Only — Direct stream_id + Versioned + Archive-Only) ──
  async function parseJsonResponse(res) {
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch (_) {
      throw new Error(`API returned non-JSON response (HTTP ${res.status}). Ensure the local/backend server is running the latest server.js.`);
    }
  }

  async function academicFetch(url, options = {}) {
    const token = await window.firebaseServices?.auth?.currentUser?.getIdToken();
    if (!token) throw new Error('Super Admin authentication token required.');
    const targetUrl = url.startsWith('/') ? `${AP_API_BASE}${url}` : url;
    const res = await fetch(targetUrl, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
    const data = await parseJsonResponse(res);
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  let _cmAcademicCache = { streams: [], branches: [] };
  let _cmGlobalCache = { streams: [], branches: [] };

  async function confirmArchiveWithDependencies(entityType, entityObj) {
    if (!entityObj.is_active) {
      return confirm(`Restore ${entityType} "${entityObj.name}"?`);
    }
    try {
      const dep = await academicFetch(`/api/academic/dependencies/${encodeURIComponent(entityType)}/${encodeURIComponent(entityObj.id)}`);
      const c = dep.dependencies || {};
      const lines = [
        `Archive ${entityType} "${entityObj.name}" (v${entityObj.version})?`,
        '',
        `Dependencies detected:`,
        ...(entityType === 'stream' ? [`• Child Branches: ${c.childBranches ?? 0}`] : []),
        `• Subjects: ${c.subjects ?? 0}`,
        `• Co-Admins: ${c.coAdmins ?? 0}`,
        `• Approved Notes: ${c.approvedNotes ?? 0}`,
        `• Pending Notes: ${c.pendingNotes ?? 0}`,
        '',
        `Archiving hides it from new selections while preserving all existing notes, subjects, and URLs.`
      ];
      return confirm(lines.join('\n'));
    } catch (err) {
      // Fail-closed: if dependency check fails (e.g. 503), warn Super Admin clearly
      return confirm(`⚠️ Dependency check unavailable (${err.message}).\nStill archive ${entityType} "${entityObj.name}"?`);
    }
  }

  window._cmRenderBranchesList = function () {
    const branchesList = document.getElementById('cm-sb-branches-list');
    if (!branchesList) return;
    const selectedStreamId = document.getElementById('cm-sb-branch-stream')?.value || '';
    const list = (selectedStreamId
      ? _cmAcademicCache.branches.filter(b => b.stream_id === selectedStreamId)
      : _cmAcademicCache.branches
    ).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    if (list.length === 0) {
      if (_cmAcademicCache.streams.length === 0 && _cmAcademicCache.branches.length === 0) {
        branchesList.innerHTML = '';
      } else {
        branchesList.innerHTML = `<div style="color:rgba(255,255,255,.35);font-size:.82rem;padding:1rem;">${selectedStreamId ? 'No branches under this stream yet.' : 'No branches yet.'}</div>`;
      }
      return;
    }
    const streamNameById = new Map(_cmAcademicCache.streams.map(s => [s.id, s.name]));
    branchesList.innerHTML = list.map(b => {
      const archivedBadge = b.is_active ? '' : `<span style="font-size:.68rem;color:#f87171;margin-left:.35rem;">[ARCHIVED]</span>`;
      const stName = streamNameById.get(b.stream_id) || 'Unknown Stream';
      return `
            <div class="cm-row" style="opacity:${b.is_active ? '1' : '0.55'};">
              <div>
                <div class="cm-name">${escapeHtml(b.icon)} ${escapeHtml(b.name)} ${archivedBadge}</div>
                <div class="cm-meta">Key: ${escapeHtml(b.branch_key)} · Stream: ${escapeHtml(stName)} · v${Number(b.version || 1)}</div>
              </div>
              <div class="cm-actions" style="display:flex;gap:.3rem;">
                <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-branch" data-id="${escapeHtml(b.id)}" title="Rename">✏️</button>
                <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem" data-action="toggle-branch" data-id="${escapeHtml(b.id)}" title="${b.is_active ? 'Archive' : 'Restore'}">${b.is_active ? '📦' : '♻️'}</button>
              </div>
            </div>`;
    }).join('');
  };

  window._cmLoadStreamsBranches = async function () {
    const collegeSel = document.getElementById('cm-sb-college');
    if (collegeSel) {
      let cols = window.GlobalData?.colleges || [];
      try {
        const treeRes = await fetch(`${AP_API_BASE}/api/academic/tree`);
        if (treeRes.ok) {
          const treeData = await treeRes.json();
          if (treeData.success && Array.isArray(treeData.colleges) && treeData.colleges.length > 0) {
            cols = treeData.colleges;
            if (window.GlobalData) window.GlobalData.colleges = cols;
          }
        }
      } catch (_) { }
      const prevCol = collegeSel.value;
      collegeSel.innerHTML = `<option value="">— Select College to Manage —</option>` +
        cols.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
      if (prevCol && cols.some(c => c.id === prevCol)) collegeSel.value = prevCol;
    }
    const collegeId = collegeSel?.value;
    const showArchived = document.getElementById('cm-sb-show-archived')?.checked;
    const streamsList = document.getElementById('cm-sb-streams-list');
    const branchesList = document.getElementById('cm-sb-branches-list');
    const streamSel = document.getElementById('cm-sb-branch-stream');
    const emptyHint = document.getElementById('cm-sb-empty-hint');
    if (!streamsList || !branchesList) return;

    window._cmLoadGlobalTemplates?.();

    if (!collegeId) {
      streamsList.innerHTML = '';
      branchesList.innerHTML = '';
      if (streamSel) streamSel.innerHTML = `<option value="">— Select Parent Stream —</option>`;
      if (emptyHint) {
        emptyHint.innerHTML = 'Select a college above to manage its streams and branches.';
        emptyHint.style.display = 'block';
      }
      return;
    }

    streamsList.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div></div>`;
    branchesList.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div></div>`;

    try {
      const q = `${AP_API_BASE}/api/academic/tree?college_id=${encodeURIComponent(collegeId)}${showArchived ? '&include_archived=true' : ''}`;
      const res = await fetch(q);
      const data = await parseJsonResponse(res);
      if (!res.ok) throw new Error(data.error || 'Failed to load academic tree');

      _cmAcademicCache = {
        streams: data.streams || [],
        branches: data.branches || []
      };

      if (streamSel) {
        const prevVal = streamSel.value;
        const activeStreams = _cmAcademicCache.streams.filter(s => s.is_active);
        streamSel.innerHTML = `<option value="">— All / Select Parent Stream —</option>` +
          activeStreams.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</option>`).join('');
        if (activeStreams.some(s => s.id === prevVal)) streamSel.value = prevVal;
      }

      if (emptyHint) {
        emptyHint.innerHTML = 'No streams or branches configured for this college yet. Add a stream below or click <strong>Copy Global Template</strong>.';
        emptyHint.style.display = (_cmAcademicCache.streams.length === 0 && _cmAcademicCache.branches.length === 0) ? 'block' : 'none';
      }

      if (_cmAcademicCache.streams.length === 0) {
        streamsList.innerHTML = _cmAcademicCache.branches.length === 0
          ? ''
          : `<div style="color:rgba(255,255,255,.35);font-size:.82rem;padding:1rem;">No streams yet.</div>`;
      } else {
        streamsList.innerHTML = _cmAcademicCache.streams.map(s => {
          const childCount = _cmAcademicCache.branches.filter(b => b.stream_id === s.id && b.is_active).length;
          const archivedBadge = s.is_active ? '' : `<span style="font-size:.68rem;color:#f87171;margin-left:.35rem;">[ARCHIVED]</span>`;
          return `
                    <div class="cm-row" style="opacity:${s.is_active ? '1' : '0.55'};">
                      <div>
                        <div class="cm-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)} ${archivedBadge}</div>
                        <div class="cm-meta">Key: ${escapeHtml(s.stream_key)} · ${childCount} branch(es) · v${Number(s.version || 1)}</div>
                      </div>
                      <div class="cm-actions" style="display:flex;gap:.3rem;flex-wrap:wrap;">
                        <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-stream" data-id="${escapeHtml(s.id)}" title="Rename">✏️</button>
                        <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem" data-action="toggle-stream" data-id="${escapeHtml(s.id)}" title="${s.is_active ? 'Archive' : 'Restore'}">${s.is_active ? '📦' : '♻️'}</button>
                      </div>
                    </div>`;
        }).join('');
      }

      window._cmRenderBranchesList();

      streamsList.onclick = async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const st = _cmAcademicCache.streams.find(x => x.id === id);
        if (!st) return;
        if (btn.dataset.action === 'edit-stream') {
          const newName = prompt('Rename stream (key stays permanent):', st.name);
          if (!newName || newName.trim() === st.name) return;
          try {
            await academicFetch(`/api/academic/streams/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ name: newName.trim(), expected_version: st.version })
            });
            window.showToast?.('✅ Stream updated!', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
            if (err.status === 409) await window._cmLoadStreamsBranches();
          }
        } else if (btn.dataset.action === 'toggle-stream') {
          if (!(await confirmArchiveWithDependencies('stream', st))) return;
          try {
            await academicFetch(`/api/academic/streams/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ is_active: !st.is_active, expected_version: st.version })
            });
            window.showToast?.(st.is_active ? '📦 Stream archived.' : '♻️ Stream restored.', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
            if (err.status === 409) await window._cmLoadStreamsBranches();
          }
        }
      };

      branchesList.onclick = async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const br = _cmAcademicCache.branches.find(x => x.id === id);
        if (!br) return;
        if (btn.dataset.action === 'edit-branch') {
          const newName = prompt('Rename branch (key stays permanent):', br.name);
          if (!newName || newName.trim() === br.name) return;
          try {
            await academicFetch(`/api/academic/branches/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ name: newName.trim(), expected_version: br.version })
            });
            window.showToast?.('✅ Branch updated!', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
            if (err.status === 409) await window._cmLoadStreamsBranches();
          }
        } else if (btn.dataset.action === 'toggle-branch') {
          if (!(await confirmArchiveWithDependencies('branch', br))) return;
          try {
            await academicFetch(`/api/academic/branches/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ is_active: !br.is_active, expected_version: br.version })
            });
            window.showToast?.(br.is_active ? '📦 Branch archived.' : '♻️ Branch restored.', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
            if (err.status === 409) await window._cmLoadStreamsBranches();
          }
        }
      };
    } catch (err) {
      streamsList.innerHTML = `<div class="ap-err">⚠️ ${escapeHtml(err.message)}</div>`;
      branchesList.innerHTML = '';
    }
  };

  window._cmAddStream = async function () {
    const college_id = document.getElementById('cm-sb-college')?.value;
    const stream_key = document.getElementById('cm-sb-stream-key')?.value?.trim().toLowerCase();
    const name = document.getElementById('cm-sb-stream-name')?.value?.trim();
    const icon = document.getElementById('cm-sb-stream-icon')?.value?.trim() || '🎓';
    if (!college_id || !stream_key || !name) {
      window.showToast?.('❌ College, Stream Key, and Name are required.', 'error');
      return;
    }
    try {
      await academicFetch('/api/academic/streams', {
        method: 'POST',
        body: JSON.stringify({ college_id, stream_key, name, icon })
      });
      document.getElementById('cm-sb-stream-key').value = '';
      document.getElementById('cm-sb-stream-name').value = '';
      window.showToast?.('✅ Stream added!', 'success');
      await window._cmLoadStreamsBranches();
      window.refreshAcademicData?.();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  window._cmAddBranch = async function () {
    const stream_id = document.getElementById('cm-sb-branch-stream')?.value;
    const branch_key = document.getElementById('cm-sb-branch-key')?.value?.trim().toLowerCase();
    const name = document.getElementById('cm-sb-branch-name')?.value?.trim();
    const icon = document.getElementById('cm-sb-branch-icon')?.value?.trim() || '💻';
    if (!stream_id || !branch_key || !name) {
      window.showToast?.('❌ Parent Stream, Branch Key, and Name are required.', 'error');
      return;
    }
    try {
      await academicFetch('/api/academic/branches', {
        method: 'POST',
        body: JSON.stringify({ stream_id, branch_key, name, icon })
      });
      document.getElementById('cm-sb-branch-key').value = '';
      document.getElementById('cm-sb-branch-name').value = '';
      window.showToast?.('✅ Branch added!', 'success');
      await window._cmLoadStreamsBranches();
      window.refreshAcademicData?.();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  window._cmCopyGlobalTemplate = async function () {
    const college_id = document.getElementById('cm-sb-college')?.value;
    if (!college_id) { window.showToast?.('❌ Select a college first.', 'error'); return; }
    if (!confirm(`Copy global stream & branch templates into "${college_id}"? This creates independent records for this college.`)) return;
    try {
      const res = await academicFetch('/api/academic/copy-global-template', {
        method: 'POST',
        body: JSON.stringify({ college_id })
      });
      if (res.copied === false) {
        window.showToast?.(`⚠️ ${res.message || 'No active global templates to copy.'}`, 'error');
        return;
      }
      window.showToast?.(`✅ Copied ${res.streams} streams & ${res.branches} branches!`, 'success');
      await window._cmLoadStreamsBranches();
      window.refreshAcademicData?.();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  // ── Global Copy-Only Templates CRUD ─────────────────────────────────────
  window._cmRenderGlobalBranches = function () {
    const listEl = document.getElementById('cm-gt-branches-list');
    if (!listEl) return;
    const stId = document.getElementById('cm-gt-branch-stream')?.value || '';
    const list = (stId
      ? _cmGlobalCache.branches.filter(b => b.stream_template_id === stId)
      : _cmGlobalCache.branches
    ).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    if (list.length === 0) {
      listEl.innerHTML = `<div style="color:rgba(255,255,255,.35);font-size:.8rem;padding:.75rem;">No global branch templates.</div>`;
      return;
    }
    listEl.innerHTML = list.map(b => `
          <div class="cm-row" style="opacity:${b.is_active ? '1' : '0.55'};">
            <div>
              <div class="cm-name">${escapeHtml(b.icon)} ${escapeHtml(b.name)}</div>
              <div class="cm-meta">Key: ${escapeHtml(b.branch_key)} · v${Number(b.version || 1)}</div>
            </div>
            <div class="cm-actions" style="display:flex;gap:.3rem;">
              <button class="apb apb-ok" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="edit-br" data-id="${escapeHtml(b.id)}">✏️</button>
              <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="toggle-br" data-id="${escapeHtml(b.id)}">${b.is_active ? '📦' : '♻️'}</button>
            </div>
          </div>`).join('');
  };

  window._cmLoadGlobalTemplates = async function () {
    const strEl = document.getElementById('cm-gt-streams-list');
    const brEl = document.getElementById('cm-gt-branches-list');
    const sel = document.getElementById('cm-gt-branch-stream');
    if (!strEl || !brEl) return;
    try {
      const res = await fetch(`${AP_API_BASE}/api/academic/global-templates`);
      const data = await parseJsonResponse(res);
      if (!res.ok) throw new Error(data.error || 'Failed to load global templates');
      _cmGlobalCache = { streams: data.streams || [], branches: data.branches || [] };

      if (sel) {
        const prev = sel.value;
        sel.innerHTML = `<option value="">— Select Global Stream Template —</option>` +
          _cmGlobalCache.streams.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</option>`).join('');
        if (_cmGlobalCache.streams.some(s => s.id === prev)) sel.value = prev;
      }

      strEl.innerHTML = _cmGlobalCache.streams.length === 0
        ? `<div style="color:rgba(255,255,255,.35);font-size:.8rem;padding:.75rem;">No global stream templates yet.</div>`
        : _cmGlobalCache.streams.map(s => `
                  <div class="cm-row">
                    <div>
                      <div class="cm-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</div>
                      <div class="cm-meta">Key: ${escapeHtml(s.stream_key)} · v${Number(s.version || 1)}</div>
                    </div>
                    <div class="cm-actions" style="display:flex;gap:.3rem;">
                      <button class="apb apb-ok" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="edit-st" data-id="${escapeHtml(s.id)}">✏️</button>
                      <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="toggle-st" data-id="${escapeHtml(s.id)}">${s.is_active ? '📦' : '♻️'}</button>
                    </div>
                  </div>`).join('');

      window._cmRenderGlobalBranches();

      strEl.onclick = async (e) => {
        const btn = e.target.closest('button[data-gt-action]');
        if (!btn) return;
        const s = _cmGlobalCache.streams.find(x => x.id === btn.dataset.id);
        if (!s) return;
        if (btn.dataset.gtAction === 'edit-st') {
          const n = prompt('Rename global stream template:', s.name);
          if (!n || n.trim() === s.name) return;
          try {
            await academicFetch(`/api/academic/global-templates/streams/${encodeURIComponent(s.id)}`, {
              method: 'PATCH', body: JSON.stringify({ name: n.trim(), expected_version: s.version })
            });
            window.showToast?.('✅ Global stream template updated!', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); if (err.status === 409) await window._cmLoadGlobalTemplates(); }
        } else if (btn.dataset.gtAction === 'toggle-st') {
          try {
            await academicFetch(`/api/academic/global-templates/streams/${encodeURIComponent(s.id)}`, {
              method: 'PATCH', body: JSON.stringify({ is_active: !s.is_active, expected_version: s.version })
            });
            window.showToast?.('📦 Global stream template updated.', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); if (err.status === 409) await window._cmLoadGlobalTemplates(); }
        }
      };

      brEl.onclick = async (e) => {
        const btn = e.target.closest('button[data-gt-action]');
        if (!btn) return;
        const b = _cmGlobalCache.branches.find(x => x.id === btn.dataset.id);
        if (!b) return;
        if (btn.dataset.gtAction === 'edit-br') {
          const n = prompt('Rename global branch template:', b.name);
          if (!n || n.trim() === b.name) return;
          try {
            await academicFetch(`/api/academic/global-templates/branches/${encodeURIComponent(b.id)}`, {
              method: 'PATCH', body: JSON.stringify({ name: n.trim(), expected_version: b.version })
            });
            window.showToast?.('✅ Global branch template updated!', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); if (err.status === 409) await window._cmLoadGlobalTemplates(); }
        } else if (btn.dataset.gtAction === 'toggle-br') {
          try {
            await academicFetch(`/api/academic/global-templates/branches/${encodeURIComponent(b.id)}`, {
              method: 'PATCH', body: JSON.stringify({ is_active: !b.is_active, expected_version: b.version })
            });
            window.showToast?.('📦 Global branch template updated.', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); if (err.status === 409) await window._cmLoadGlobalTemplates(); }
        }
      };
    } catch (err) {
      strEl.innerHTML = `<div class="ap-err">⚠️ ${escapeHtml(err.message)}</div>`;
    }
  };

  window._cmAddGlobalStreamTemplate = async function () {
    const stream_key = document.getElementById('cm-gt-stream-key')?.value?.trim().toLowerCase();
    const name = document.getElementById('cm-gt-stream-name')?.value?.trim();
    const icon = document.getElementById('cm-gt-stream-icon')?.value?.trim() || '🎓';
    if (!stream_key || !name) { window.showToast?.('❌ Key and Name required.', 'error'); return; }
    try {
      await academicFetch('/api/academic/global-templates/streams', {
        method: 'POST', body: JSON.stringify({ stream_key, name, icon })
      });
      document.getElementById('cm-gt-stream-key').value = '';
      document.getElementById('cm-gt-stream-name').value = '';
      window.showToast?.('✅ Global stream template added!', 'success');
      await window._cmLoadGlobalTemplates();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  window._cmAddGlobalBranchTemplate = async function () {
    const stream_template_id = document.getElementById('cm-gt-branch-stream')?.value;
    const branch_key = document.getElementById('cm-gt-branch-key')?.value?.trim().toLowerCase();
    const name = document.getElementById('cm-gt-branch-name')?.value?.trim();
    const icon = document.getElementById('cm-gt-branch-icon')?.value?.trim() || '💻';
    if (!stream_template_id || !branch_key || !name) { window.showToast?.('❌ Stream Template, Key, and Name required.', 'error'); return; }
    try {
      await academicFetch('/api/academic/global-templates/branches', {
        method: 'POST', body: JSON.stringify({ stream_template_id, branch_key, name, icon })
      });
      document.getElementById('cm-gt-branch-key').value = '';
      document.getElementById('cm-gt-branch-name').value = '';
      window.showToast?.('✅ Global branch template added!', 'success');
      await window._cmLoadGlobalTemplates();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  // ── Add Subject ─────────────────────────────────────────────────────────
  window._cmAddSubject = async function () {
    const name = document.getElementById('cm-new-subject-name')?.value?.trim();
    const code = document.getElementById('cm-new-subject-code')?.value?.trim();
    const college = document.getElementById('cm-new-subject-college')?.value || window._apCurrentCollege;
    const branch = document.getElementById('cm-new-subject-branch')?.value;
    const sem = document.getElementById('cm-new-subject-sem')?.value;
    const desc = document.getElementById('cm-new-subject-desc')?.value?.trim();

    if (!name) { if (window.showToast) window.showToast('❌ Subject name is required.', 'error'); return; }
    if (!college) { if (window.showToast) window.showToast('❌ Please select a college.', 'error'); return; }
    if (!branch) { if (window.showToast) window.showToast('❌ Please select a branch.', 'error'); return; }
    if (!sem) { if (window.showToast) window.showToast('❌ Please select a semester.', 'error'); return; }

    const u = getCurrentUser();
    try {
      const streamVal = document.getElementById('cm-new-subject-stream')?.value || null;
      const ctx = await _apVerifyActiveAcademicContext(college, streamVal, branch);
      const sb = await getSB();
      const payload = {
        college_id: college,
        branch_id: branch,
        semester: sem,
        subject_name: name,
        subject_code: code || null,
        description: desc || null,
        created_by: u?.email || 'admin'
      };
      if (ctx?.stream?.id && ctx?.branch?.id) {
        payload.academic_stream_id = ctx.stream.id;
        payload.academic_branch_id = ctx.branch.id;
      }
      const { error } = await sb.from('college_subjects').insert([payload]);
      if (error) throw error;
      if (window.showToast) window.showToast(`✅ Subject "${name}" added!`);
      // Clear form
      ['cm-new-subject-name', 'cm-new-subject-code', 'cm-new-subject-desc'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
      });
      await loadCmSubjects(await getSB(), window._apCurrentCollege || null);
      if (typeof window.refreshCustomSubjectsForSearch === 'function') {
        await window.refreshCustomSubjectsForSearch();
      }
    } catch (e) {
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    }
  };

  window._cmDeleteSubject = async function (id) {
    if (!window._apIsSuperAdmin) {
      if (window.showToast) window.showToast('❌ Only Super Admins can delete subjects.', 'error');
      else alert('❌ Only Super Admins can delete subjects.');
      return;
    }
    if (!confirm('Delete this custom subject?')) return;
    try {
      const sb = await getSB();
      const { error } = await sb.from('college_subjects').delete().eq('id', id);
      if (error) throw error;
      const el = document.getElementById(`cms-${id}`);
      if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
      if (window.showToast) window.showToast('🗑 Subject deleted.');
      if (typeof window.refreshCustomSubjectsForSearch === 'function') {
        await window.refreshCustomSubjectsForSearch();
      }
    } catch (e) {
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    }
  };

  window._cmEditSubject = async function (id) {
    try {
      const sb = await getSB();
      const { data, error } = await sb.from('college_subjects').select('*').eq('id', id).single();
      if (error) throw error;

      // Open the edit modal with 'data'
      openCmEditSubjectModal(data);
    } catch (e) {
      if (window.showToast) window.showToast('❌ Failed to fetch subject: ' + e.message, 'error');
    }
  };

  function openCmEditSubjectModal(s) {
    let modal = document.getElementById('cm-edit-subject-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'cm-edit-subject-modal';
    modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.8); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            z-index: 10000; display: flex; align-items: center; justify-content: center;
            opacity: 1; transition: opacity 0.3s ease;
        `;

    const superAdmin = window._apIsSuperAdmin;

    modal.innerHTML = `
            <div class="glass-card ap-modal-card" style="background: #1a1a2e; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; position: relative;" onclick="event.stopPropagation()">
                <button onclick="document.getElementById('cm-edit-subject-modal').remove()" style="position: absolute; top: 1rem; right: 1rem; background: none; border: none; color: #fff; font-size: 1.5rem; cursor: pointer;">&times;</button>
                
                <h3 class="font-heading" style="margin-bottom: 1.5rem; color: #a78bfa;">✏️ Edit Subject</h3>
                
                <div class="cm-add-form" style="display: flex; flex-direction: column; gap: 1rem; background: none; border: none; padding: 0;">
                    <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                        <label style="font-size: 0.8rem; color: var(--text-dim);">Subject Name</label>
                        <input type="text" id="cm-edit-subject-name" placeholder="Subject Name" value="${s.subject_name || ''}" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white;" />
                    </div>
                    
                    <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                        <label style="font-size: 0.8rem; color: var(--text-dim);">Subject Code</label>
                        <input type="text" id="cm-edit-subject-code" placeholder="Code (e.g. CS301)" value="${s.subject_code || ''}" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white;" />
                    </div>

                    <div class="ap-two-col" style="gap: 1rem;">
                        <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                            <label style="font-size: 0.8rem; color: var(--text-dim);">College</label>
                            <select id="cm-edit-subject-college" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white;" ${!superAdmin ? 'disabled' : ''}>
                                <option value="global" ${s.college_id === 'global' ? 'selected' : ''}>🌐 Global</option>
                                ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}" ${s.college_id === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
                            </select>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                            <label style="font-size: 0.8rem; color: var(--text-dim);">Branch</label>
                            <select id="cm-edit-subject-branch" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white;">
                                <option value="global" ${s.branch_id === 'global' ? 'selected' : ''}>🌐 Global / All Branches</option>
                                ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}" ${s.branch_id === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                        <label style="font-size: 0.8rem; color: var(--text-dim);">Semester</label>
                        <select id="cm-edit-subject-sem" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white;">
                            <option value="global" ${s.semester === 'global' ? 'selected' : ''}>🌐 Global / All Semesters</option>
                            ${[1, 2, 3, 4, 5, 6, 7, 8].map(sem => `<option value="Semester ${sem}" ${s.semester === `Semester ${sem}` ? 'selected' : ''}>Semester ${sem}</option>`).join('')}
                        </select>
                    </div>

                    <div style="display: flex; flex-direction: column; gap: 0.25rem;">
                        <label style="font-size: 0.8rem; color: var(--text-dim);">Description</label>
                        <textarea id="cm-edit-subject-desc" placeholder="Short description (optional)" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.2); color: white; min-height: 80px;">${s.description || ''}</textarea>
                    </div>

                    <div style="display: flex; gap: 1rem; margin-top: 1rem; width: 100%;">
                        <button class="apb apb-no" style="flex: 1; text-align: center; justify-content: center;" onclick="document.getElementById('cm-edit-subject-modal').remove()">Cancel</button>
                        <button class="apb apb-ok" id="btn-save-edited-subject" style="flex: 1; text-align: center; justify-content: center;" onclick="window._cmSaveEditedSubject('${s.id}')">Save Changes</button>
                    </div>
                </div>
            </div>
        `;

    document.body.appendChild(modal);

    modal.onclick = (e) => {
      if (e.target === modal) modal.remove();
    };
  }

  window._cmSaveEditedSubject = async function (id) {
    const name = document.getElementById('cm-edit-subject-name')?.value?.trim();
    const code = document.getElementById('cm-edit-subject-code')?.value?.trim();
    const college = document.getElementById('cm-edit-subject-college')?.value;
    const branch = document.getElementById('cm-edit-subject-branch')?.value;
    const sem = document.getElementById('cm-edit-subject-sem')?.value;
    const desc = document.getElementById('cm-edit-subject-desc')?.value?.trim();

    if (!name) { if (window.showToast) window.showToast('❌ Subject name is required.', 'error'); return; }
    if (!college) { if (window.showToast) window.showToast('❌ Please select a college.', 'error'); return; }
    if (!branch) { if (window.showToast) window.showToast('❌ Please select a branch.', 'error'); return; }
    if (!sem) { if (window.showToast) window.showToast('❌ Please select a semester.', 'error'); return; }

    const btn = document.getElementById('btn-save-edited-subject');
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'Saving...';
    }

    try {
      const sb = await getSB();
      const { error } = await sb.from('college_subjects').update({
        college_id: college,
        branch_id: branch,
        semester: sem,
        subject_name: name,
        subject_code: code || null,
        description: desc || null
      }).eq('id', id);

      if (error) throw error;

      if (window.showToast) window.showToast('✅ Subject updated successfully!');
      document.getElementById('cm-edit-subject-modal')?.remove();

      // Reload the subjects list
      if (window._cmLoadSubjects) await window._cmLoadSubjects();
      else await loadCmSubjects(sb, window._apCurrentCollege || null);

      if (typeof window.refreshCustomSubjectsForSearch === 'function') {
        await window.refreshCustomSubjectsForSearch();
      }
    } catch (e) {
      if (window.showToast) window.showToast('❌ Failed to update subject: ' + e.message, 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerText = 'Save Changes';
      }
    }
  };

  // ── Syllabus ─────────────────────────────────────────────────────────────
  window._cmLoadSyllabusList = async function () {
    const college = document.getElementById('cm-syl-college')?.value || window._apCurrentCollege || null;
    const branch = document.getElementById('cm-syl-branch')?.value || null;
    const sem = document.getElementById('cm-syl-sem')?.value || null;
    const list = document.getElementById('cm-syllabus-list');
    if (!college || !branch || !sem) {
      if (list) list.innerHTML = `<div style="color:rgba(255,255,255,.3);font-size:.85rem;padding:1rem">← Select college, branch and semester</div>`;
      return;
    }
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Loading subjects…</p></div>`;
    try {
      const sb = await getSB();
      const { data, error } = await sb.from('college_subjects').select('*')
        .eq('college_id', college).eq('branch_id', branch).eq('semester', sem);
      if (error) throw error;

      // Also show GlobalData subjects for this branch/semester
      const gdKey = `${branch}-${sem}`;
      const gdSubjects = (window.GlobalData?.subjects?.[gdKey] || []).map(s => ({
        id: `gd_${s.id}`, subject_name: s.name, subject_code: s.code,
        description: s.description || '', syllabus: s.description || '', _isGlobal: true
      }));

      // Filter out global subjects that have been overridden by custom ones
      const customNames = new Set((data || []).map(s => (s.subject_name || '').toLowerCase()));
      const filteredGd = gdSubjects.filter(s => !customNames.has((s.subject_name || '').toLowerCase()));

      const combined = [...filteredGd, ...(data || [])];

      if (combined.length === 0) {
        list.innerHTML = `<div style="color:rgba(255,255,255,.3);padding:1.5rem;text-align:center">No subjects found. Add subjects in the Subjects tab first.</div>`;
        return;
      }

      list.innerHTML = combined.map(s => `
              <div class="cm-row" style="flex-direction:column;align-items:stretch;grid-template-columns:1fr" id="syl-${s.id}">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.6rem">
                  <div>
                    <div class="cm-name">${s.subject_name} ${s.subject_code ? `<span style="font-size:.7rem;color:#60a5fa">(${s.subject_code})</span>` : ''}</div>
                    ${s._isGlobal ? '<span style="font-size:.65rem;color:#34d399">Built-in subject</span>' : '<span style="font-size:.65rem;color:#a78bfa">Custom subject</span>'}
                  </div>
                  <button class="apb apb-ok" style="padding:.35rem .8rem;font-size:.75rem" onclick="window._cmEditSyllabus('${s.id}','${encodeURIComponent(s.subject_name)}')">✏️ Edit Syllabus</button>
                </div>
                <div class="cm-syllabus-area" id="syl-text-${s.id}">${s.syllabus || s.description || '<span style="color:rgba(255,255,255,.25)">No syllabus added yet</span>'}</div>
              </div>`).join('');
    } catch (e) {
      if (list) list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  };

  window._cmEditSyllabus = async function (id, nameEncoded) {
    const name = decodeURIComponent(nameEncoded);
    const currentText = document.getElementById(`syl-text-${id}`)?.innerText || '';
    const newSyllabus = prompt(`Edit syllabus for "${name}":\n(You can use plain text or HTML)`, currentText === 'No syllabus added yet' ? '' : currentText);
    if (newSyllabus === null) return; // cancelled

    try {
      const sb = await getSB();
      if (id.startsWith('gd_')) {
        // Store as a custom subject syllabus override
        const realId = id.replace('gd_', '');
        const college = document.getElementById('cm-syl-college')?.value || window._apCurrentCollege;
        const branch = document.getElementById('cm-syl-branch')?.value;
        const sem = document.getElementById('cm-syl-sem')?.value;
        const { error } = await sb.from('college_subjects').upsert([{
          college_id: college, branch_id: branch, semester: sem,
          subject_name: name, subject_code: '', syllabus: newSyllabus,
          created_by: getCurrentUser()?.email || 'admin'
        }], { onConflict: 'college_id,branch_id,semester,subject_name' });
        if (error) throw error;
      } else {
        const { error } = await sb.from('college_subjects').update({ syllabus: newSyllabus }).eq('id', id);
        if (error) throw error;
      }
      const el = document.getElementById(`syl-text-${id}`);
      if (el) el.innerText = newSyllabus || 'No syllabus added yet';
      if (window.showToast) window.showToast('✅ Syllabus updated!');
    } catch (e) {
      if (window.showToast) window.showToast('❌ Failed: ' + e.message, 'error');
    }
  };

  // ── Note Titles ───────────────────────────────────────────────────────────
  async function loadCmNoteTitles(ignoredSb, college = null, branch = null) {
    const list = document.getElementById('cm-notes-title-list');
    if (!list) return;

    try {
      const clients = await getAllSBs();
      const promises = clients.map((client, idx) => {
        let q = client.from('approved_notes').select('id, title, subject, college, type, branch').order('created_at', { ascending: false });
        if (college) q = q.eq('college', college);
        return q.then(res => ({ ...res, dbIndex: idx })); // Keep track of which db it came from
      });

      const results = await Promise.all(promises);
      let data = [];
      let hasError = false;
      let errMsg = '';
      results.forEach(res => {
        if (res.error) {
          hasError = true;
          errMsg = res.error.message;
        } else if (res.data) {
          res.data.forEach(item => { item._dbIndex = res.dbIndex; });
          data = data.concat(res.data);
        }
      });

      if (hasError && data.length === 0) throw new Error(errMsg);

      // Filter combined results by branch ID or Name client-side
      if (branch) {
        const branchObj = window.GlobalData?.branches?.find(b => b.id === branch);
        const bName = branchObj ? branchObj.name.toLowerCase() : branch.toLowerCase();
        const bId = branch.toLowerCase();
        data = data.filter(n => n.branch && (n.branch.toLowerCase() === bName || n.branch.toLowerCase() === bId));
      }

      // Sort combined results
      data.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      if (!data || data.length === 0) {
        list.innerHTML = `<div class="ap-empty" style="padding:2rem"><div class="ap-empty-ico">📝</div><h3>No approved notes</h3><p>Notes appear here once approved.</p></div>`;
        return;
      }

      list.innerHTML = data.map(n => `
              <div class="cm-row" id="cnt-${n.id}">
                <div>
                  <div class="cm-name" id="cnt-title-${n.id}">${n.title}</div>
                  <div class="cm-meta">${n.subject || ''} · ${n.college || ''} ${n.type && n.type !== 'notes' ? `· ${n.type}` : ''}</div>
                </div>
                <div class="cm-actions">
                  <button class="apb apb-view" style="padding:.35rem .7rem;font-size:.75rem" onclick="window._cmRenameNote('${n.id}', ${n._dbIndex})">✏️ Rename</button>
                  <button class="apb apb-no" style="padding:.35rem .7rem;font-size:.75rem" onclick="window._apDeleteApproved('${n.id}', ${n._dbIndex})">🗑</button>
                </div>
              </div>`).join('');
    } catch (e) {
      list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  }

  window._cmRenameNote = async function (id, dbIndex = 0) {
    const currentTitle = document.getElementById(`cnt-title-${id}`)?.innerText || '';
    const newTitle = prompt(`Rename note:`, currentTitle);
    if (!newTitle || newTitle.trim() === currentTitle) return;

    try {
      const clients = await getAllSBs();
      const sb = clients[dbIndex] || clients[0];

      // Branch restriction verification
      if (!window._apIsSuperAdmin && window._apCurrentBranch) {
        const { data: notes } = await sb.from('approved_notes').select('branch').eq('id', id).limit(1);
        if (notes && notes.length > 0) {
          const branchObj = window.GlobalData?.branches?.find(b => b.id === window._apCurrentBranch);
          const bName = branchObj ? branchObj.name.toLowerCase() : window._apCurrentBranch.toLowerCase();
          const bId = window._apCurrentBranch.toLowerCase();
          const noteBranch = (notes[0].branch || '').toLowerCase();
          if (noteBranch !== bName && noteBranch !== bId) {
            throw new Error("You are not authorized to edit notes for other branches.");
          }
        }
      }

      const { error } = await sb.from('approved_notes').update({ title: newTitle.trim() }).eq('id', id);
      if (error) throw error;
      const el = document.getElementById(`cnt-title-${id}`);
      if (el) el.innerText = newTitle.trim();
      const apEl = document.querySelector(`#ap-a-${id} .ap-title`);
      if (apEl) apEl.innerText = newTitle.trim();
      if (window.showToast) window.showToast('✅ Note renamed successfully!');
    } catch (e) {
      if (window.showToast) window.showToast('❌ Rename failed: ' + e.message, 'error');
    }
  };

  // ── Referrals Tracker ───────────────────────────────────────────────────
  async function loadReferrals(sb) {
    const list = document.getElementById('ap-referrals-list');
    if (!list) return;

    const { data, error } = await sb.from('profiles')
      .select('id, name, email, referral_count, referral_points')
      .gt('referral_count', 0)
      .order('referral_count', { ascending: false });

    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }
    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty"><div class="ap-empty-ico">🔗</div><h3>No Referrals Yet</h3><p>Users haven't referred anyone yet.</p></div>`;
      return;
    }

    list.innerHTML = data.map((u, i) => `
          <div class="ap-item" style="animation-delay:${i * 40}ms">
            <div>
              <div class="ap-title" style="margin-bottom:0.25rem">${u.name || 'Scholar'}</div>
              <div class="ap-meta">${u.email}</div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:bold; color:#00d2ff; font-size:1.1rem">${u.referral_count} <span style="font-size:0.75rem; font-weight:normal; color:rgba(255,255,255,0.5)">Refs</span></div>
              <div style="color:#9d50bb; font-size:0.85rem">+${u.referral_points} XP</div>
            </div>
          </div>
        `).join('');
  }

  window._apLoadReferrals = async function () {
    const list = document.getElementById('ap-referrals-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      await loadReferrals(sb);
    } catch (e) { }
  };

  // ── Coders Tracker ───────────────────────────────────────────────────
  async function loadCoders(sb) {
    const list = document.getElementById('ap-coders-list');
    if (!list) return;

    const { data, error } = await sb.from('users')
      .select('id, name, email, coding_xp, coding_streak')
      .gt('coding_xp', 0)
      .order('coding_xp', { ascending: false });

    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }
    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty"><div class="ap-empty-ico">💻</div><h3>No Coders Yet</h3><p>Users haven't earned any Coding XP.</p></div>`;
      return;
    }

    list.innerHTML = data.map((u, i) => `
          <div class="ap-item" style="animation-delay:${i * 40}ms">
            <div>
              <div class="ap-title" style="margin-bottom:0.25rem">${u.name || 'Scholar'}</div>
              <div class="ap-meta">${u.email}</div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:bold; color:#fb923c; font-size:1.1rem">${u.coding_xp || 0} <span style="font-size:0.75rem; font-weight:normal; color:rgba(255,255,255,0.5)">XP</span></div>
              <div style="color:#34d399; font-size:0.85rem">🔥 ${u.coding_streak || 0} Day Streak</div>
            </div>
          </div>
        `).join('');
  }

  window._apLoadCoders = async function () {
    const list = document.getElementById('ap-coders-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      await loadCoders(sb);
    } catch (e) { }
  };

  // ── Academic Elite Tracker ───────────────────────────────────────────
  async function loadAcademic(sb) {
    const list = document.getElementById('ap-academic-list');
    if (!list) return;

    const { data, error } = await sb.from('users')
      .select('id, name, email, xp')
      .gt('xp', 0)
      .order('xp', { ascending: false });

    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }
    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty"><div class="ap-empty-ico">🎓</div><h3>No Academic Data</h3></div>`;
      return;
    }

    list.innerHTML = data.map((u, i) => `
          <div class="ap-item" style="animation-delay:${i * 40}ms">
            <div>
              <div class="ap-title" style="margin-bottom:0.25rem">${u.name || 'Scholar'}</div>
              <div class="ap-meta">${u.email}</div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:bold; color:#7B61FF; font-size:1.1rem">${(u.xp || 0).toLocaleString()} <span style="font-size:0.75rem; font-weight:normal; color:rgba(255,255,255,0.5)">XP</span></div>
            </div>
          </div>
        `).join('');
  }

  window._apLoadAcademic = async function () {
    const list = document.getElementById('ap-academic-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      await loadAcademic(sb);
    } catch (e) { }
  };

  // ── NeuroSprint Pro Tracker ──────────────────────────────────────────
  async function loadNeuroSprint(sb) {
    const list = document.getElementById('ap-neurosprint-list');
    if (!list) return;

    const { data, error } = await sb.from('users')
      .select('id, name, email, focusminutes')
      .gt('focusminutes', 0)
      .order('focusminutes', { ascending: false });

    if (error) { list.innerHTML = `<div class="ap-err">⚠️ ${error.message}</div>`; return; }
    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty"><div class="ap-empty-ico">🧠</div><h3>No Focus Data</h3></div>`;
      return;
    }

    list.innerHTML = data.map((u, i) => `
          <div class="ap-item" style="animation-delay:${i * 40}ms">
            <div>
              <div class="ap-title" style="margin-bottom:0.25rem">${u.name || 'Scholar'}</div>
              <div class="ap-meta">${u.email}</div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:bold; color:#00F2FF; font-size:1.1rem">${(u.focusminutes || 0).toLocaleString()} <span style="font-size:0.75rem; font-weight:normal; color:rgba(255,255,255,0.5)">Minutes</span></div>
            </div>
          </div>
        `).join('');
  }

  window._apLoadNeuroSprint = async function () {
    const list = document.getElementById('ap-neurosprint-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      await loadNeuroSprint(sb);
    } catch (e) { }
  };

  // ── Admin button visibility ───────────────────────────────────────────────
  async function syncAdminBtn() {
    const btn = document.getElementById('admin-panel-btn');
    if (!btn) return;
    const u = getCurrentUser();
    if (isSuperAdmin(u)) { btn.style.display = 'flex'; return; }

    // Check co-admin table
    try {
      const sb = await getSB();
      const { data } = await sb.from('co_admins').select('email').eq('email', u?.email?.toLowerCase()).single();
      btn.style.display = data ? 'flex' : 'none';
      if (data && window.currentUser) {
        window.currentUser.role = 'coadmin';
      }
    } catch (e) {
      btn.style.display = 'none';
    }
  }

  syncAdminBtn();
  window.addEventListener('auth-ready', syncAdminBtn);
  setTimeout(syncAdminBtn, 2000);

  // ── Dynamic Pricing Config ───────────────────────────────────────────────
  let localPricingConfig = { plans: {}, coupons: {} };

  function _getPricingApiBase() {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return (window.location.port === '5500' || window.location.port === '5501')
        ? 'http://localhost:3000'
        : window.location.origin;
    }
    return 'https://skil-matrix-server.onrender.com';
  }

  async function _getAdminAuthHeaders(includeJson = false) {
    const headers = includeJson ? { 'Content-Type': 'application/json' } : {};
    try {
      const fbAuth = window.firebaseServices && window.firebaseServices.auth;
      if (fbAuth && typeof fbAuth.authStateReady === 'function') {
        await fbAuth.authStateReady();
      }
      const fbUser = fbAuth && fbAuth.currentUser;
      if (fbUser && typeof fbUser.getIdToken === 'function') {
        const token = await fbUser.getIdToken();
        if (token) headers['Authorization'] = `Bearer ${token}`;
      }
    } catch (e) {}
    return headers;
  }

  window._apLoadPricing = async function () {
    try {
      let plans = null, coupons = null;
      try {
        const headers = await _getAdminAuthHeaders(false);
        const res = await fetch(`${_getPricingApiBase()}/api/admin/pricing-config?_t=${Date.now()}`, {
          cache: 'no-store',
          headers
        });
        if (res.ok) {
          const d = await res.json();
          if (d && d.success && d.config) {
            plans = d.config.plans || {};
            coupons = d.config.coupons || {};
          }
        }
      } catch (e) {}

      if (!plans) {
        try {
          const res = await fetch(`${_getPricingApiBase()}/api/pricing-config?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const d = await res.json();
            if (d && d.success && d.config) {
              plans = d.config.plans || {};
              coupons = d.config.coupons || {};
            }
          }
        } catch (e) {}
      }

      if (!plans) {
        const sb = await getSB();
        const { data, error } = await sb.from('pricing_config').select('*').eq('id', 1).single();
        if (error) throw error;
        if (data) {
          plans = data.plans || {};
          coupons = data.coupons || {};
        }
      }

      if (plans) {
        localPricingConfig = { plans, coupons: coupons || {} };
        renderPricingConfig();
      } else {
        throw new Error("Could not load pricing");
      }
    } catch (e) {
      console.error("Pricing error:", e);
      const list = document.getElementById('ap-pricing-list');
      if (list) list.innerHTML = `<div class="ap-err">⚠️ Failed to load pricing config. Make sure the server is running.</div>`;
    }
  };

  function toLocalInputVal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function renderPricingConfig() {
    const pList = document.getElementById('ap-pricing-list');
    const cList = document.getElementById('ap-coupons-list');
    if (!pList || !cList) return;

    // Render Plans (skip metadata keys like _timelineOffer)
    let pHTML = '';
    for (const [planId, plan] of Object.entries(localPricingConfig.plans || {})) {
      if (planId.startsWith('_') || !plan || typeof plan !== 'object') continue;
      pHTML += `
            <div class="ap-item">
                <div>
                    <div class="ap-title" style="margin-bottom:0.25rem">${plan.name} <span style="font-size:0.75rem; color:rgba(255,255,255,0.4)">(${planId})</span></div>
                    <div class="ap-meta">Duration: ${plan.durationDays} Days</div>
                </div>
                <div style="display:flex; align-items:center; gap:0.5rem">
                    <span style="color:rgba(255,255,255,0.5)">₹</span>
                    <input type="number" id="price-input-${planId}" value="${plan.amount / 100}" 
                           style="background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12); color:#fff; border-radius:6px; padding:.3rem .5rem; font-size:.9rem; width:80px; text-align:right" />
                </div>
            </div>`;
    }
    pList.innerHTML = pHTML;

    // Populate Timeline Offer fields
    const offer = (localPricingConfig.plans && localPricingConfig.plans._timelineOffer) || {};
    const tlEn = document.getElementById('tl-offer-enabled');
    const tlTitle = document.getElementById('tl-offer-title');
    const tlDisc = document.getElementById('tl-offer-discount');
    const tlTarget = document.getElementById('tl-offer-target');
    const tlStart = document.getElementById('tl-offer-start');
    const tlEnd = document.getElementById('tl-offer-end');
    const tlNoExp = document.getElementById('tl-offer-no-expiry');
    const tlStatus = document.getElementById('tl-offer-status');
    if (tlEn) tlEn.checked = !!offer.enabled;
    if (tlTitle) tlTitle.value = offer.title || '';
    if (tlDisc) tlDisc.value = offer.discountPercent || '';
    if (tlTarget) tlTarget.value = offer.targetPlan || 'all';
    if (tlStart) tlStart.value = toLocalInputVal(offer.startAt);
    if (tlNoExp && tlEnd) {
      const noEnd = offer.enabled && !offer.endAt;
      tlNoExp.checked = noEnd;
      tlEnd.disabled = noEnd;
      tlEnd.value = noEnd ? '' : toLocalInputVal(offer.endAt);
    }
    if (tlStatus) {
      const now = Date.now();
      const sMs = offer.startAt ? new Date(offer.startAt).getTime() : 0;
      const eMs = offer.endAt ? new Date(offer.endAt).getTime() : Infinity;
      if (!offer.enabled || !(Number(offer.discountPercent) > 0)) {
        tlStatus.textContent = 'OFF';
        tlStatus.style.background = 'rgba(255,255,255,0.06)';
        tlStatus.style.color = 'rgba(255,255,255,0.5)';
      } else if (sMs > now) {
        tlStatus.textContent = 'SCHEDULED';
        tlStatus.style.background = 'rgba(251,191,36,0.16)';
        tlStatus.style.color = '#fbbf24';
      } else if (eMs <= now) {
        tlStatus.textContent = 'EXPIRED';
        tlStatus.style.background = 'rgba(248,113,113,0.16)';
        tlStatus.style.color = '#f87171';
      } else {
        tlStatus.textContent = `LIVE · ${offer.discountPercent}% OFF`;
        tlStatus.style.background = 'rgba(16,185,129,0.18)';
        tlStatus.style.color = '#34d399';
      }
    }

    let cHTML = '';
    const coupons = Object.entries(localPricingConfig.coupons || {});
    if (coupons.length === 0) {
      cHTML = `<div class="ap-empty" style="padding: 2rem;"><div class="ap-empty-ico" style="font-size: 2rem;">🎫</div><p>No custom coupons added yet.</p></div>`;
    } else {
      const nowMs = Date.now();
      for (const [code, val] of coupons) {
        const isObj = typeof val === 'object' && val !== null;
        const discount = isObj ? val.discount : val;
        const isSeasonal = isObj && !!val.isSeasonal;
        const isExpired = isObj && val.expiresAt && new Date(val.expiresAt).getTime() <= nowMs;
        const isMaxed = isObj && val.maxUses && (val.uses || 0) >= val.maxUses;
        const hasExpiry = isObj && !!val.expiresAt;

        const safeCode = escapeHtml(code);
        const safeLabel = (isObj && val.label) ? escapeHtml(val.label) : '';
        const labelStr = safeLabel ? ` <span style="background:rgba(147,197,253,0.14);color:#93c5fd;padding:2px 7px;border-radius:6px;font-size:0.7rem;font-weight:700;margin-left:6px;">${safeLabel}</span>` : '';
        let statusBadge = '';
        if (isExpired) {
          statusBadge = `<span style="background:rgba(248,113,113,0.16);color:#f87171;border:1px solid rgba(248,113,113,0.3);padding:2px 7px;border-radius:6px;font-size:0.68rem;font-weight:800;margin-left:6px;">EXPIRED</span>`;
        } else if (isMaxed) {
          statusBadge = `<span style="background:rgba(251,191,36,0.16);color:#fbbf24;border:1px solid rgba(251,191,36,0.3);padding:2px 7px;border-radius:6px;font-size:0.68rem;font-weight:800;margin-left:6px;">MAXED OUT</span>`;
        } else if (isSeasonal) {
          statusBadge = `<span style="background:rgba(16,185,129,0.16);color:#34d399;border:1px solid rgba(16,185,129,0.3);padding:2px 7px;border-radius:6px;font-size:0.68rem;font-weight:800;margin-left:6px;">SEASONAL LIVE</span>`;
        } else {
          statusBadge = `<span style="background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.45);padding:2px 7px;border-radius:6px;font-size:0.68rem;font-weight:700;margin-left:6px;">PRIVATE</span>`;
        }
        const nonExpBadge = !hasExpiry
          ? `<span style="background:rgba(214,184,124,0.14);color:#ebd5a7;border:1px solid rgba(214,184,124,0.3);padding:2px 7px;border-radius:6px;font-size:0.66rem;font-weight:700;margin-left:6px;">NON-EXPIRABLE</span>`
          : '';
        const usesStr = isObj && val.maxUses ? ` • Uses: ${val.uses || 0}/${val.maxUses}` : ' • Unlimited uses';
        const expStr = hasExpiry ? ` • Expires: ${new Date(val.expiresAt).toLocaleString('en-IN', { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })}` : '';

        cHTML += `
                <div class="ap-item">
                    <div>
                        <div class="ap-title" style="margin-bottom:0.25rem; font-family: monospace; letter-spacing: 1px; color: #10b981;">${safeCode}${statusBadge}${nonExpBadge}${labelStr}</div>
                        <div class="ap-meta">${Number(discount)}% Discount${usesStr}${expStr}</div>
                    </div>
                    <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
                        ${hasExpiry ? `<button class="apb" style="padding:.35rem .7rem;font-size:.75rem;background:rgba(214,184,124,0.14);border:1px solid rgba(214,184,124,0.32);color:#ebd5a7;" data-code="${safeCode}" onclick="window._apMakeCouponNonExpirable(this.dataset.code)">∞ Make Non-Expirable</button>` : ''}
                        <button class="apb" style="padding:.35rem .7rem;font-size:.75rem;background:rgba(147,197,253,0.12);border:1px solid rgba(147,197,253,0.28);color:#bfdbfe;" data-code="${safeCode}" onclick="window._apToggleSeasonalCoupon(this.dataset.code)">${isSeasonal ? 'Hide Offer' : 'Show Seasonal'}</button>
                        <button class="apb apb-no" style="padding:.35rem .7rem;font-size:.75rem" data-code="${safeCode}" onclick="window._apRemoveCoupon(this.dataset.code)">🗑 Remove</button>
                    </div>
                </div>`;
      }
    }
    cList.innerHTML = cHTML;
  }

  window._apSavePricing = async function () {
    // Collect updated prices safely (ignore metadata keys like _timelineOffer)
    for (const planId of Object.keys(localPricingConfig.plans || {})) {
      if (planId.startsWith('_')) continue;
      const el = document.getElementById(`price-input-${planId}`);
      if (el) {
        const val = parseFloat(el.value);
        if (isNaN(val) || val < 0) {
          alert(`Please enter a valid price for ${planId}.`);
          return false;
        }
        localPricingConfig.plans[planId].amount = Math.round(val * 100); // convert back to paise safely
      }
    }

    try {
      const u = getCurrentUser();
      const uid = u ? (u.uid || u.id) : null;
      let saved = false;

      if (uid) {
        try {
          const headers = await _getAdminAuthHeaders(true);
          const res = await fetch(`${_getPricingApiBase()}/api/admin/pricing-config`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              plans: localPricingConfig.plans,
              coupons: localPricingConfig.coupons
            })
          });
          const data = await res.json();
          if (res.ok && data && data.success) saved = true;
        } catch (backendErr) {
          console.warn('Backend pricing save fallback to Supabase:', backendErr);
        }
      }

      if (!saved) {
        const sb = await getSB();
        const { error } = await sb.from('pricing_config').upsert({
          id: 1,
          plans: localPricingConfig.plans,
          coupons: localPricingConfig.coupons
        });
        if (error) throw new Error(error.message || 'Failed to save pricing configuration');
      }

      // Broadcast instant update across open tabs / dashboard modules
      try {
        localStorage.setItem('skm_pricing_sync_ts', String(Date.now()));
        window.dispatchEvent(new CustomEvent('pricing-config-updated', { detail: localPricingConfig }));
      } catch (e) {}

      if (window.showToast) window.showToast('✅ Pricing configuration saved!');
      else alert('✅ Pricing configuration saved!');
      return true;
    } catch (e) {
      console.error("Save Pricing Error:", e);
      alert('❌ ' + e.message);
      return false;
    }
  };

  window._apSaveTimelineOffer = async function () {
    const enabled = !!document.getElementById('tl-offer-enabled')?.checked;
    const title = (document.getElementById('tl-offer-title')?.value || '').trim() || 'Limited Time Offer';
    const discountPercent = parseFloat(document.getElementById('tl-offer-discount')?.value);
    const targetPlan = document.getElementById('tl-offer-target')?.value || 'all';
    const startVal = document.getElementById('tl-offer-start')?.value || '';
    const noEnd = !!document.getElementById('tl-offer-no-expiry')?.checked;
    const endVal = noEnd ? '' : (document.getElementById('tl-offer-end')?.value || '');

    if (enabled && (isNaN(discountPercent) || discountPercent <= 0 || discountPercent > 90)) {
      alert('Please enter a valid timeline offer discount between 1% and 90%.');
      return;
    }
    if (startVal && endVal && new Date(endVal) <= new Date(startVal)) {
      alert('End Date & Time must be after Start Date & Time.');
      return;
    }
    if (enabled && endVal && new Date(endVal).getTime() <= Date.now()) {
      alert('End Date & Time is already in the past. Please choose a future time or check "No End Date".');
      return;
    }

    if (!localPricingConfig.plans) localPricingConfig.plans = {};
    localPricingConfig.plans._timelineOffer = {
      enabled,
      title,
      discountPercent: isNaN(discountPercent) ? 0 : discountPercent,
      targetPlan,
      startAt: startVal ? new Date(startVal).toISOString() : null,
      endAt: endVal ? new Date(endVal).toISOString() : null
    };

    await window._apSavePricing();
    renderPricingConfig();
  };

  window._apClearTimelineOffer = async function () {
    if (localPricingConfig.plans && localPricingConfig.plans._timelineOffer) {
      delete localPricingConfig.plans._timelineOffer;
    }
    await window._apSavePricing();
    renderPricingConfig();
  };

  window._apAddCoupon = async function () {
    const codeInput = document.getElementById('cpn-code-input');
    const discountInput = document.getElementById('cpn-discount-input');
    const maxUsesInput = document.getElementById('cpn-maxuses-input');
    const labelInput = document.getElementById('cpn-label-input');
    const neverExpCheck = document.getElementById('cpn-never-expires');
    const expiryInput = document.getElementById('cpn-expiry-input');
    const seasonalCheck = document.getElementById('cpn-seasonal-check');
    if (!codeInput || !discountInput) return;

    const code = codeInput.value.trim().toUpperCase();
    const discount = parseFloat(discountInput.value);
    const maxUses = maxUsesInput ? parseInt(maxUsesInput.value) : NaN;
    const label = labelInput ? labelInput.value.trim() : '';
    const neverExpires = neverExpCheck ? !!neverExpCheck.checked : true;
    const expiryVal = (!neverExpires && expiryInput) ? expiryInput.value : '';
    const isSeasonal = seasonalCheck ? !!seasonalCheck.checked : false;

    if (!code || isNaN(discount) || discount <= 0 || discount > 100) {
      alert('Please enter a valid code and a discount between 1 and 100.');
      return;
    }
    if (!neverExpires && !expiryVal) {
      alert('Please pick an expiry date/time or keep "Non-Expirable" checked.');
      return;
    }
    if (!neverExpires && expiryVal && new Date(expiryVal).getTime() <= Date.now()) {
      alert('Coupon expiry date & time must be in the future, or keep "Non-Expirable" checked.');
      return;
    }

    if (!localPricingConfig.coupons) localPricingConfig.coupons = {};

    const obj = { discount, uses: 0, isSeasonal, expiresAt: null };
    if (!isNaN(maxUses) && maxUses > 0) obj.maxUses = maxUses;
    if (label) obj.label = label;
    if (expiryVal) obj.expiresAt = new Date(expiryVal).toISOString();

    localPricingConfig.coupons[code] = obj;

    codeInput.value = '';
    discountInput.value = '';
    if (maxUsesInput) maxUsesInput.value = '';
    if (labelInput) labelInput.value = '';
    if (expiryInput) {
      expiryInput.value = '';
      expiryInput.disabled = true;
    }
    if (neverExpCheck) neverExpCheck.checked = true;

    await window._apSavePricing();
    renderPricingConfig();
  };

  window._apMakeCouponNonExpirable = async function (code) {
    if (!localPricingConfig.coupons || localPricingConfig.coupons[code] === undefined) return;
    const cur = localPricingConfig.coupons[code];
    if (typeof cur === 'object' && cur !== null) {
      cur.expiresAt = null;
    } else {
      localPricingConfig.coupons[code] = { discount: Number(cur), uses: 0, isSeasonal: false, expiresAt: null };
    }
    await window._apSavePricing();
    renderPricingConfig();
  };

  window._apToggleSeasonalCoupon = async function (code) {
    if (!localPricingConfig.coupons || localPricingConfig.coupons[code] === undefined) return;
    const cur = localPricingConfig.coupons[code];
    if (typeof cur === 'object' && cur !== null) {
      cur.isSeasonal = !cur.isSeasonal;
    } else {
      localPricingConfig.coupons[code] = { discount: Number(cur), uses: 0, isSeasonal: true };
    }
    await window._apSavePricing();
    renderPricingConfig();
  };

  window._apRemoveCoupon = async function (code) {
    if (!confirm(`Are you sure you want to remove coupon ${code}?`)) return;
    if (localPricingConfig.coupons && localPricingConfig.coupons[code]) {
      delete localPricingConfig.coupons[code];
      await window._apSavePricing();
      renderPricingConfig();
    }
  };

  let allSubs = [];
  window._apLoadSubscriptions = async function () {
    const list = document.getElementById('ap-subs-list');
    if (!list) return;
    list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Loading subscriptions…</p></div>`;
    try {
      const apiUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? ((window.location.port === '5500' || window.location.port === '5501') ? 'http://localhost:3000' : window.location.origin) : 'https://skil-matrix-server.onrender.com';
      const headers = await _getAdminAuthHeaders(false);
      const res = await fetch(`${apiUrl}/api/admin/subscriptions`, { headers });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      allSubs = data.users;
      window._apRenderSubs(allSubs);
    } catch (e) {
      list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  };

  window._apSearchSubs = function (q) {
    if (!q) return window._apRenderSubs(allSubs);
    q = q.toLowerCase();
    const filtered = allSubs.filter(u =>
      u.uid.toLowerCase().includes(q) ||
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.plan_id && u.plan_id.toLowerCase().includes(q)) ||
      (u.active_plan_id && u.active_plan_id.toLowerCase().includes(q))
    );
    window._apRenderSubs(filtered);
  };

  window._apRenderSubs = function (rows) {
    const list = document.getElementById('ap-subs-list');
    if (!list) return;
    if (rows.length === 0) {
      list.innerHTML = `<div class="ap-empty">No subscriptions found</div>`;
      return;
    }

    let html = `
        <div style="overflow-x:auto; margin-top: 1rem; border-radius: 12px; border: 1px solid rgba(255,255,255,0.06); background: rgba(255,255,255,0.01);">
            <table style="width:100%; border-collapse:collapse; text-align:left; font-size:0.82rem; color: rgba(255,255,255,0.85);">
                <thead>
                    <tr style="border-bottom:1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.02); color:rgba(255,255,255,0.5); font-weight:600;">
                        <th style="padding:0.9rem 1.25rem;">User Details</th>
                        <th style="padding:0.9rem 1.25rem;">Active Plan Status</th>
                        <th style="padding:0.9rem 1.25rem;">Transaction</th>
                        <th style="padding:0.9rem 1.25rem;">Date & Time</th>
                        <th style="padding:0.9rem 1.25rem; text-align:right;">Actions</th>
                    </tr>
                </thead>
                <tbody>
        `;

    html += rows.map(r => {
      const isActive = r.active_plan_id !== 'free' && (!r.plan_expiry || new Date(r.plan_expiry) > new Date());
      const statusBadge = isActive
        ? `<span class="ap-tag" style="background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3);font-size:0.65rem;padding:2px 6px;border-radius:4px;font-weight:600;">ACTIVE</span>`
        : `<span class="ap-tag" style="background:rgba(255,255,255,0.05);color:rgba(255,255,255,0.4);border:1px solid rgba(255,255,255,0.1);font-size:0.65rem;padding:2px 6px;border-radius:4px;font-weight:600;">INACTIVE</span>`;

      const planDisplay = `<strong style="color:#a78bfa; font-weight:700;">${r.active_plan_id.toUpperCase()}</strong> ${statusBadge}`;
      const expiryDisplay = r.plan_expiry && isActive
        ? `<div style="font-size:0.7rem;color:rgba(255,255,255,0.4);margin-top:0.25rem;">📅 ${new Date(r.plan_expiry).toLocaleDateString()} ${new Date(r.plan_expiry).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>`
        : '';

      const transactionText = r.type === 'payment'
        ? `<span style="color:#34d399;font-weight:700;font-size:0.9rem;">₹${r.amount}</span> <span style="font-size:0.75rem;opacity:0.75;">(Paid: ${r.plan_id.toUpperCase()})</span>`
        : `<span style="color:rgba(255,255,255,0.35);font-size:0.75rem;">🎁 System Grant</span>`;

      return `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.05); transition: background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.015)'" onmouseout="this.style.background='transparent'">
                    <td style="padding:0.9rem 1.25rem;">
                        <div class="ap-title" id="ap-name-${escapeHtml(r.uid)}" style="font-size:0.95rem;font-weight:700;color:#fff;margin-bottom:0.25rem">${escapeHtml(r.name || 'Unknown User')}</div>
                        <div style="font-size:0.75rem;color:rgba(255,255,255,0.4);display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;">
                            <span id="ap-email-${escapeHtml(r.uid)}">📧 ${escapeHtml(r.email || 'N/A')}</span>
                            <span style="opacity:0.3;">|</span>
                            <span style="font-family:monospace;font-size:0.7rem;opacity:0.75;">🔑 ${escapeHtml(r.uid)}</span>
                        </div>
                    </td>
                    <td style="padding:0.9rem 1.25rem;">
                        <div>${planDisplay}</div>
                        ${expiryDisplay}
                    </td>
                    <td style="padding:0.9rem 1.25rem;">
                        ${transactionText}
                    </td>
                    <td style="padding:0.9rem 1.25rem; color:rgba(255,255,255,0.6); font-size:0.78rem;">
                        🕒 ${new Date(r.date).toLocaleString()}
                    </td>
                    <td style="padding:0.9rem 1.25rem; text-align:right;">
                        ${isActive ? `
                            <button class="apb apb-no" style="padding:0.35rem 0.7rem;font-size:0.72rem;border-radius:6px;font-weight:600;" onclick="window._apUpdateSub('${r.uid}','cancel')">Cancel</button>
                        ` : '<span style="color:rgba(255,255,255,0.25);font-size:0.75rem;">—</span>'}
                    </td>
                </tr>
            `;
    }).join('');

    html += `
                </tbody>
            </table>
        </div>
        `;

    list.innerHTML = html;

    // Asynchronously check and load fallback info from client-side Firestore for any unknown users
    rows.forEach(async r => {
      if ((!r.name || r.name === 'Unknown User' || !r.email || r.email === 'N/A') && window.firebaseServices) {
        try {
          const { db, doc, getDoc } = window.firebaseServices;
          const docSnap = await getDoc(doc(db, 'users', r.uid));
          if (docSnap.exists()) {
            const data = docSnap.data();
            const name = data.name || data.displayName || '';
            const email = data.email || '';
            if (name) {
              r.name = name;
              const nameEls = document.querySelectorAll(`[id="ap-name-${r.uid}"]`);
              nameEls.forEach(el => el.textContent = name);
            }
            if (email) {
              r.email = email;
              const emailEls = document.querySelectorAll(`[id="ap-email-${r.uid}"]`);
              emailEls.forEach(el => el.innerHTML = `📧 ${email}`);
            }
          }
        } catch (err) {
          console.warn("Client-side fallback profile load failed for:", r.uid, err);
        }
      }
    });
  };

  window._apUpdateSub = async function (uid, action) {
    if (action === 'cancel') {
      if (!confirm(`Are you sure you want to cancel the active plan for ${uid}?`)) return;
      await _executeSubUpdate({ targetUid: uid, action: 'cancel' });
    } else if (action === 'grant') {
      const planId = prompt("Enter plan ID (e.g. 'pro' or 'codetantra'):", "pro");
      if (!planId) return;
      const days = prompt("Enter duration in days:", "30");
      if (!days || isNaN(days)) return;
      await _executeSubUpdate({ targetUid: uid, action: 'grant', planId, durationDays: days });
    }
  };

  async function _executeSubUpdate(payload) {
    try {
      const apiUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? ((window.location.port === '5500' || window.location.port === '5501') ? 'http://localhost:3000' : window.location.origin) : 'https://skil-matrix-server.onrender.com';
      const headers = await _getAdminAuthHeaders(true);
      const res = await fetch(`${apiUrl}/api/admin/update-subscription`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        alert("✅ Success: " + data.message);
        window._apLoadSubscriptions(); // Refresh
      } else {
        alert("❌ Failed: " + data.error);
      }
    } catch (e) {
      alert("Error: " + e.message);
    }
  }

  // ── Expose globally ───────────────────────────────────────────────────────
  window.initAdminPanel = initAdminPanel;
  console.log('[AdminPanel] ✅ v3 Registered with Co-Admin Support');
  // ── Timetable Manager ──────────────────────────────────────────────────
  window._ttLoadExams = async function () {
    const list = document.getElementById('tt-list');
    if (!list) return;
    list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Loading timetable…</p></div>`;
    try {
      const sb = await getSB();
      let q = sb.from('exam_timetable').select('*').order('exam_date', { ascending: true });
      if (!window._apIsSuperAdmin) {
        q = q.eq('college', window._apCurrentCollege);
        if (window._apCurrentBranch) q = q.eq('branch', window._apCurrentBranch);
      }
      const { data, error } = await q;
      if (error) throw error;
      if (!data || data.length === 0) {
        list.innerHTML = `<div class="ap-empty"><h3>No exams scheduled</h3></div>`;
        return;
      }
      list.innerHTML = data.map(ex => `
                <div class="cm-row" id="tt-ex-${ex.id}">
                    <div>
                        <div class="cm-name">${ex.subject}</div>
                        <div class="ap-tags" style="margin-top: 5px;">
                            <span class="ap-tag college">${ex.college}</span>
                            <span class="ap-tag branch">${ex.branch}</span>
                            <span class="ap-tag sem">${ex.semester}</span>
                        </div>
                        <div class="cm-meta" style="color: #34d399; font-weight: bold; font-size: 0.85rem; margin-top: 4px;">${new Date(ex.exam_date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                    </div>
                    <div class="cm-actions">
                        <button class="apb apb-no" onclick="window._ttDeleteExam('${ex.id}')">Delete</button>
                    </div>
                </div>
            `).join('');
    } catch (e) {
      list.innerHTML = `<div class="ap-err">⚠️ ${e.message}</div>`;
    }
  };

  window._ttUpdateSubjects = function () {
    const branch = document.getElementById('tt-branch')?.value;
    const sem = document.getElementById('tt-sem')?.value;
    const sel = document.getElementById('tt-subject-select');
    if (!sel) return;

    let opts = [`<option value="">Select Subject</option>`];
    if (branch && sem && window.GlobalData && window.GlobalData.subjects) {
      const key = `${branch}-${sem}`;
      if (window.GlobalData.subjects[key]) {
        const addOpts = window.GlobalData.subjects[key].map(s => {
          const code = s.code ? ` (${s.code})` : '';
          return `<option value="${s.name}${code}">${s.name}${code}</option>`;
        });
        opts = opts.concat(addOpts);
      }
    }
    sel.innerHTML = opts.join('');
  };

  window._ttAddExam = async function () {
    const college = document.getElementById('tt-college').value;
    const branch = document.getElementById('tt-branch').value;
    const semester = document.getElementById('tt-sem').value;
    const selSubj = document.getElementById('tt-subject-select').value.trim();
    const manSubj = document.getElementById('tt-subject-manual').value.trim();
    const subject = manSubj || selSubj;
    const dateVal = document.getElementById('tt-date').value;

    if (!college || !branch || !semester || !subject || !dateVal) return alert('Fill all required fields');

    try {
      const sb = await getSB();
      const { error } = await sb.from('exam_timetable').insert([{
        college, branch, semester, subject, exam_date: new Date(dateVal).toISOString()
      }]);
      if (error) throw error;
      document.getElementById('tt-subject-select').value = '';
      document.getElementById('tt-subject-manual').value = '';
      document.getElementById('tt-date').value = '';
      window._ttLoadExams();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  };

  window._ttDeleteExam = async function (id) {
    if (!confirm('Delete this exam?')) return;
    try {
      const sb = await getSB();
      const { error } = await sb.from('exam_timetable').delete().eq('id', id);
      if (error) throw error;
      document.getElementById('tt-ex-' + id).remove();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  };

  window._apSaveAnalyticsConfig = async function () {
    const students = document.getElementById('admin-stat-students').value.trim();
    const views = document.getElementById('admin-stat-views').value.trim();
    const downloads = document.getElementById('admin-stat-downloads').value.trim();
    const resources = document.getElementById('admin-stat-resources').value.trim();

    const btn = document.querySelector('#appage-analytics .apb-ok');
    const originalText = btn.innerText;
    btn.innerText = 'Saving...';
    btn.disabled = true;

    try {
      const sb = await getSB();
      const { error } = await sb.from('dashboard_stats').upsert({
        id: 1,
        students: students,
        views: views,
        downloads: downloads,
        resources: resources
      });

      if (error) throw error;

      // Update local cache so Dashboard tab shows changes instantly
      if (!window.globalAnalyticsData) window.globalAnalyticsData = {};
      window.globalAnalyticsData.adminTotalStudents = students;
      window.globalAnalyticsData.adminTotalViews = views;
      window.globalAnalyticsData.adminTotalDownloads = downloads;
      window.globalAnalyticsData.adminTotalResources = resources;

      if (window.showToast) window.showToast('✅ Analytics configuration saved! Check your dashboard.');
      else alert('✅ Analytics configuration saved! Check your dashboard.');
    } catch (e) {
      console.error("Failed to save analytics config:", e);
      alert('❌ Failed: ' + e.message);
    } finally {
      btn.innerText = originalText;
      btn.disabled = false;
    }
  };

  window._apPopulateAnalytics = async function () {
    try {
      const sb = await getSB();
      const { data, error } = await sb.from('dashboard_stats').select('*').eq('id', 1).single();
      if (error) {
        console.warn("Could not fetch dashboard stats from Supabase:", error);
        return;
      }

      if (data) {
        const studentsEl = document.getElementById('admin-stat-students');
        const viewsEl = document.getElementById('admin-stat-views');
        const downloadsEl = document.getElementById('admin-stat-downloads');
        const resourcesEl = document.getElementById('admin-stat-resources');

        if (studentsEl && data.students) studentsEl.value = data.students;
        if (viewsEl && data.views) viewsEl.value = data.views;
        if (downloadsEl && data.downloads) downloadsEl.value = data.downloads;
        if (resourcesEl && data.resources) resourcesEl.value = data.resources;
      }
    } catch (e) {
      console.error("Error populating analytics config:", e);
    }
  };

  // ── Real-Time Database Analytics ─────────────────────────────────────────
  window._apLoadRealAnalytics = async function () {
    const container = document.getElementById('ap-real-analytics-container');
    if (!container) return;

    if (!window._apIsSuperAdmin) {
      container.innerHTML = `<div class="ap-err">⚠️ Access Denied: Analytics are reserved for Super Admins.</div>`;
      return;
    }

    container.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Compiling live database metrics…</p></div>`;

    try {
      const clients = await getAllSBs();
      const results = await Promise.all(
        clients.map(c => c.from('approved_notes').select('*'))
      );

      let allNotes = [];
      results.forEach(res => { if (res.data) allNotes = allNotes.concat(res.data); });

      // ── Merge pre-existing Drive/Global notes ────────────────────────
      // These are hardcoded in globalNotes.js and never reach approved_notes
      const gn = window.globalNotes || {};
      let driveCount = 0;
      for (const collegeKey in gn) {
        const subjectsObj = gn[collegeKey];
        if (!subjectsObj || typeof subjectsObj !== 'object') continue;
        for (const subjectKey in subjectsObj) {
          const items = subjectsObj[subjectKey];
          if (!Array.isArray(items)) continue;
          items.forEach(item => {
            // Normalize to same shape used by approved_notes
            allNotes.push({
              id: item.id || `drive-${driveCount}`,
              type: item.type || 'notes',
              college: item.collegeId || item.college || collegeKey || 'unknown',
              semester: item.semester || null,
              branch: item.branch || null,
              uploader_email: '__drive__',
              uploader_name: 'Drive (Pre-existing)',
              created_at: null,
              _isDrive: true
            });
            driveCount++;
          });
        }
      }

      // Scope to assigned college if Co-Admin
      const isSuper = window._apIsSuperAdmin;
      const col = window._apCurrentCollege;
      if (!isSuper && col) allNotes = allNotes.filter(n => n.college === col);

      if (allNotes.length === 0) {
        container.innerHTML = `
                    <div class="ap-empty" style="padding:2rem;">
                        <div class="ap-empty-ico">📊</div>
                        <h3>No Approved Notes Yet</h3>
                        <p>Real-time metrics will appear as soon as notes are approved.</p>
                    </div>`;
        return;
      }

      const total = allNotes.length;
      const supabaseCount = allNotes.filter(n => !n._isDrive).length;
      const driveTotal = allNotes.filter(n => n._isDrive).length;

      // Helpers
      const getColName = id => (window.GlobalData?.colleges?.find(c => c.id === id)?.name) || id || 'Unknown';
      const typify = t => {
        const s = (t || '').toLowerCase();
        if (s === 'notes') return 'notes';
        if (s === 'pyqs') return 'pyqs';
        if (s === 'practicals' || s === 'practical' || s.includes('lab')) return 'practicals';
        if (s === 'formula' || s.includes('formula')) return 'formula';
        return 'others';
      };

      // Counts
      const typeCounts = { notes: 0, pyqs: 0, practicals: 0, formula: 0, others: 0 };
      const collegeMap = {};  // { name: { notes,pyqs,practicals,formula,others,total } }
      const semMap = {};
      const branchMap = {};
      const uploaderMap = {};

      allNotes.forEach(n => {
        const t = typify(n.type);
        typeCounts[t]++;

        // College
        const cName = getColName(n.college);
        if (!collegeMap[cName]) collegeMap[cName] = { notes: 0, pyqs: 0, practicals: 0, formula: 0, others: 0, total: 0 };
        collegeMap[cName][t]++;
        collegeMap[cName].total++;

        // Semester (Drive notes have no semester — skip from sem chart)
        if (!n._isDrive) {
          const sem = n.semester || 'Unspecified';
          semMap[sem] = (semMap[sem] || 0) + 1;
        }

        // Branch (Drive notes have no branch — skip from branch chart)
        if (!n._isDrive) {
          const br = (n.branch || 'Unspecified').toUpperCase();
          branchMap[br] = (branchMap[br] || 0) + 1;
        }

        // Uploaders — skip the drive pseudo-uploader from leaderboard
        if (!n._isDrive) {
          const email = (n.uploader_email || 'anonymous').toLowerCase();
          const name = n.uploader_name || email.split('@')[0];
          if (!uploaderMap[email]) uploaderMap[email] = { name, count: 0 };
          uploaderMap[email].count++;
        }
      });

      // Newest upload
      const dates = allNotes.map(n => new Date(n.created_at)).filter(d => !isNaN(d));
      const newestStr = dates.length
        ? new Date(Math.max(...dates)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';

      // Most popular type
      const mostPopular = Object.entries(typeCounts)
        .sort((a, b) => b[1] - a[1])[0][0].toUpperCase();

      // Unique uploaders
      const uniqueUploaders = Object.keys(uploaderMap).length;

      // Top contributors
      const topUploaders = Object.entries(uploaderMap)
        .map(([email, info]) => ({ email, ...info }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      // Pct helper
      const pct = n => total > 0 ? ((n / total) * 100).toFixed(1) : '0.0';

      // Type labels
      const typeLabels = {
        notes: '📄 Notes',
        pyqs: '📝 PYQs (Previous Year Questions)',
        practicals: '⚗️ Practical / Lab Work',
        formula: '🔢 Formula Sheets',
        others: '❓ Others'
      };
      const typeFills = ['', 'c2', 'c3', 'c4', ''];

      container.innerHTML = `
                <!-- Summary Cards -->
                <div class="ap-real-grid">
                  <div class="ap-real-card" style="border-left:3px solid #10b981;">
                    <div class="ap-real-card-lbl">Total Documents (Real)</div>
                    <div class="ap-real-card-val">${total}</div>
                    <div style="margin-top:.6rem;display:flex;gap:.5rem;flex-wrap:wrap;">
                      <span style="font-size:.72rem;background:rgba(16,185,129,.15);color:#10b981;padding:.2rem .5rem;border-radius:4px;">📁 Drive: ${driveTotal}</span>
                      <span style="font-size:.72rem;background:rgba(167,139,250,.15);color:#a78bfa;padding:.2rem .5rem;border-radius:4px;">☁️ Supabase: ${supabaseCount}</span>
                    </div>
                  </div>
                  <div class="ap-real-card" style="border-left:3px solid #a78bfa;">
                    <div class="ap-real-card-lbl">Unique Contributors</div>
                    <div class="ap-real-card-val">${uniqueUploaders}</div>
                    <div style="margin-top:.6rem;font-size:.72rem;color:rgba(255,255,255,.35);">+ Drive pre-existing</div>
                  </div>
                  <div class="ap-real-card" style="border-left:3px solid #00e5ff;">
                    <div class="ap-real-card-lbl">Most Uploaded Type</div>
                    <div class="ap-real-card-val" style="font-size:1.2rem;margin-top:.6rem;">${mostPopular}</div>
                  </div>
                  <div class="ap-real-card" style="border-left:3px solid #f1c40f;">
                    <div class="ap-real-card-lbl">Latest Upload</div>
                    <div class="ap-real-card-val" style="font-size:1.2rem;margin-top:.6rem;">${newestStr}</div>
                  </div>
                </div>

                <div class="ap-real-flex-sections">
                  <!-- Type distribution -->
                  <div>
                    <h3 style="font-size:.95rem;color:#fff;font-weight:700;margin-bottom:1.25rem;">📁 Document Type Distribution</h3>
                    ${Object.entries(typeCounts).map(([key, cnt], i) => `
                      <div class="ap-progress-item">
                        <div class="ap-progress-lbl">
                          <span>${typeLabels[key]}</span>
                          <span>${cnt} (${pct(cnt)}%)</span>
                        </div>
                        <div class="ap-progress-track">
                          <div class="ap-progress-fill ${typeFills[i]}" style="width:${pct(cnt)}%"></div>
                        </div>
                      </div>
                    `).join('')}
                  </div>

                  <!-- Top contributors -->
                  <div>
                    <h3 style="font-size:.95rem;color:#fff;font-weight:700;margin-bottom:1.25rem;">🏆 Top Contributors</h3>
                    <div class="ap-table-wrap">
                      <table class="ap-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Scholar</th>
                            <th>Email</th>
                            <th style="text-align:right;">Uploads</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${topUploaders.map((u, i) => `
                            <tr>
                              <td style="font-weight:bold;color:${i === 0 ? '#f1c40f' : i === 1 ? '#e1e1e1' : i === 2 ? '#cd7f32' : 'rgba(255,255,255,.4)'};">${i + 1}</td>
                              <td style="font-weight:600;color:#fff;">${u.name}</td>
                              <td style="color:rgba(255,255,255,.5);font-size:.78rem;">${u.email}</td>
                              <td style="text-align:right;font-weight:800;color:#10b981;">${u.count}</td>
                            </tr>
                          `).join('')}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <!-- College-wise breakdown -->
                <h3 style="font-size:.95rem;color:#fff;font-weight:700;margin:2rem 0 1.25rem;display:flex;align-items:center;gap:.5rem;">🏫 College-Wise Breakdown</h3>
                <div class="ap-table-wrap">
                  <table class="ap-table">
                    <thead>
                      <tr>
                        <th>College / Institution</th>
                        <th style="text-align:center;">Notes</th>
                        <th style="text-align:center;">PYQs</th>
                        <th style="text-align:center;">Practicals</th>
                        <th style="text-align:center;">Formula</th>
                        <th style="text-align:center;">Others</th>
                        <th style="text-align:right;color:#a78bfa;">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${Object.entries(collegeMap)
          .sort((a, b) => b[1].total - a[1].total)
          .map(([name, s]) => `
                          <tr>
                            <td style="font-weight:700;color:#fff;max-width:220px;white-space:normal;">${name}</td>
                            <td style="text-align:center;">${s.notes}</td>
                            <td style="text-align:center;">${s.pyqs}</td>
                            <td style="text-align:center;">${s.practicals}</td>
                            <td style="text-align:center;">${s.formula}</td>
                            <td style="text-align:center;color:rgba(255,255,255,.4);">${s.others}</td>
                            <td style="text-align:right;font-weight:800;color:#a78bfa;">${s.total}</td>
                          </tr>
                        `).join('')}
                    </tbody>
                  </table>
                </div>

                <!-- Semester & Branch -->
                <div class="ap-real-flex-sections" style="margin-top:2rem;">
                  <div>
                    <h3 style="font-size:.95rem;color:#fff;font-weight:700;margin-bottom:1.25rem;">📅 Semester Distribution</h3>
                    <div class="ap-table-wrap">
                      <table class="ap-table">
                        <thead><tr><th>Semester</th><th style="text-align:right;">Count</th></tr></thead>
                        <tbody>
                          ${Object.entries(semMap).sort((a, b) => b[1] - a[1]).map(([sem, cnt]) => `
                            <tr>
                              <td style="font-weight:600;color:#fff;">${sem}</td>
                              <td style="text-align:right;font-weight:800;color:#34d399;">${cnt}</td>
                            </tr>
                          `).join('')}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 style="font-size:.95rem;color:#fff;font-weight:700;margin-bottom:1.25rem;">🔬 Branch Distribution</h3>
                    <div class="ap-table-wrap">
                      <table class="ap-table">
                        <thead><tr><th>Branch / Dept</th><th style="text-align:right;">Count</th></tr></thead>
                        <tbody>
                          ${Object.entries(branchMap).sort((a, b) => b[1] - a[1]).map(([br, cnt]) => `
                            <tr>
                              <td style="font-weight:600;color:#fff;">${br}</td>
                              <td style="text-align:right;font-weight:800;color:#60a5fa;">${cnt}</td>
                            </tr>
                          `).join('')}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <p style="font-size:.72rem;color:rgba(255,255,255,.25);margin-top:1rem;text-align:right;">
                  Last refreshed: ${new Date().toLocaleString('en-IN')} · ${total} total records pulled live from database
                </p>
            `;

      // Animate progress bars after render
      requestAnimationFrame(() => {
        document.querySelectorAll('.ap-progress-fill').forEach(el => {
          const w = el.style.width;
          el.style.width = '0%';
          requestAnimationFrame(() => { el.style.width = w; });
        });
      });

    } catch (e) {
      console.error('[AdminPanel] _apLoadRealAnalytics error:', e);
      container.innerHTML = `<div class="ap-err">⚠️ Failed to load real analytics: ${e.message}</div>`;
    }
  };

})();
