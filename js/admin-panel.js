window.getViewerUrl = function (url, title, id) { if (id) return '/pages/view?id=' + id; if (!url) return '#'; try { return '/pages/view?u=' + btoa(encodeURIComponent(url)) + '&t=' + btoa(encodeURIComponent(title || 'Document')); } catch (e) { return url; } };
/**
 * admin-panel.js — Premium Admin Control Center v3
 * - Superadmin: manages everything + assigns Co-Admins per college
 * - Co-Admin: sees only their assigned college's notes
 * window.initAdminPanel(containerEl?) is called by dashboard.js renderTabContent
 */

(function () {
  const SUPER_ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
  const AP_API_BASE = window.SKM_API_BASE
    ? String(window.SKM_API_BASE).replace(/\/+$/, '')
    : ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? ((window.location.port === '5500' || window.location.port === '5501') ? 'http://localhost:3005' : '')
      : 'https://skil-matrix-server.onrender.com');

  // ── Inject CSS once ─────────────────────────────────────────────────────
  if (!document.getElementById('ap-styles')) {
    const s = document.createElement('style');
    s.id = 'ap-styles';
    s.textContent = `
        #ap-content, #ap-content * { box-sizing: border-box; }
        .ap { padding: 2rem; min-height: 80vh; width: 100%; max-width: 100%; overflow-x: hidden; container-type: inline-size; container-name: ap; background: radial-gradient(circle at 50% 0%, rgba(255,255,255,.025) 0%, #020203 55%, #000000 100%); color: #f4f4f5; }
        .ap-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1rem; margin-bottom:2.2rem; }
        .ap-head h1 { margin:0; font-size:clamp(1.5rem,4vw,2.2rem); font-weight:800; letter-spacing:-0.02em;
            background:linear-gradient(135deg,#ffffff,#d4d4d8,#a1a1aa);
            -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; }
        .ap-head p { margin:.3rem 0 0; color:#71717a; font-size:.9rem; }
        .ap-badge { display:inline-flex; align-items:center; gap:.45rem;
            background:#09090b; border:1px solid rgba(255,255,255,.16); color:#f4f4f5;
            font-size:.72rem; font-weight:700; padding:.38rem .9rem; border-radius:20px;
            text-transform:uppercase; letter-spacing:.06em; box-shadow: inset 0 1px 0 rgba(255,255,255,.06); }
        .ap-badge .dot { width:7px;height:7px;border-radius:50%;background:#10b981;
            box-shadow:0 0 8px #10b981; animation:ap-blink 2s infinite; }
        @keyframes ap-blink { 0%,100%{opacity:1} 50%{opacity:.3} }

        .ap-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:1rem; margin-bottom:2.2rem; }
        .ap-stat { background:#070709; border:1px solid rgba(255,255,255,.08);
            border-radius:16px; padding:1.4rem 1.5rem; position:relative; overflow:hidden;
            box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 12px 32px rgba(0,0,0,.55);
            transition:transform .2s,border-color .2s,background .2s; }
        .ap-stat:hover { transform:translateY(-2px); background:#0b0b0e; border-color:rgba(255,255,255,.16); }
        .ap-stat::after { content:''; position:absolute; top:0;left:0;right:0; height:2px; border-radius:16px 16px 0 0; }
        .ap-stat.c1::after { background:linear-gradient(90deg,#a78bfa,#7c3aed); }
        .ap-stat.c2::after { background:linear-gradient(90deg,#34d399,#059669); }
        .ap-stat.c3::after { background:linear-gradient(90deg,#e4e4e7,#71717a); }
        .ap-stat.c4::after { background:linear-gradient(90deg,#fb923c,#ea580c); }
        .ap-stat-ico { font-size:1.5rem; margin-bottom:.6rem; }
        .ap-stat-n { font-size:2rem; font-weight:800; color:#fafafa; line-height:1; }
        .ap-stat-lbl { font-size:.78rem; color:#71717a; margin-top:.25rem; }

        .ap-box { background:#060608; border:1px solid rgba(255,255,255,.08); border-radius:18px; overflow:hidden; margin-bottom:1.5rem; box-shadow: inset 0 1px 0 rgba(255,255,255,.04), 0 18px 46px rgba(0,0,0,.65); }
        .ap-box-head { display:flex; align-items:center; justify-content:space-between;
            padding:1.25rem 1.65rem; border-bottom:1px solid rgba(255,255,255,.07); background:#08080b; }
        .ap-box-title { display:flex; align-items:center; gap:.7rem; font-size:1rem;
            font-weight:700; color:#fafafa; }
        .ap-live-dot { width:8px;height:8px;border-radius:50%;background:#f59e0b;
            box-shadow:0 0 10px #f59e0b88; animation:ap-blink 2s infinite; }
        .ap-ref-btn { background:#0d0d11; border:1px solid rgba(255,255,255,.12);
            color:#a1a1aa; font-size:.78rem; font-weight:600; padding:.45rem .9rem;
            border-radius:9px; cursor:pointer; transition:all .2s; }
        .ap-ref-btn:hover { background:#16161c; border-color:rgba(255,255,255,.22); color:#fff; }

        .ap-list { padding:1.25rem 1.5rem; display:flex; flex-direction:column; gap:.85rem; }
        .ap-item { background:#09090c; border:1px solid rgba(255,255,255,.07);
            border-radius:13px; padding:1.1rem 1.4rem;
            display:grid; grid-template-columns:minmax(0,1fr) auto; gap:1rem; align-items:center;
            transition:all .22s; max-width:100%; }
        .ap-item > * { min-width:0; }
        .ap-item:hover { background:#0e0e13; border-color:rgba(255,255,255,.16); }
        .ap-item.removing { opacity:0; transform:translateX(30px); pointer-events:none; }

        .ap-tags { display:flex; flex-wrap:wrap; gap:.4rem; margin-bottom:.55rem; }
        .ap-tag { font-size:.67rem; font-weight:700; padding:.2rem .55rem; border-radius:6px;
            text-transform:uppercase; letter-spacing:.04em; max-width:100%; word-break:break-word; }
        .ap-tag.subject { background:rgba(167,139,250,.12); color:#c4b5fd; border:1px solid rgba(167,139,250,.22); }
        .ap-tag.college { background:rgba(255,255,255,.06); color:#e4e4e7; border:1px solid rgba(255,255,255,.14); }
        .ap-tag.branch  { background:rgba(52,211,153,.11); color:#34d399; border:1px solid rgba(52,211,153,.2); }
        .ap-tag.sem     { background:rgba(251,146,60,.11); color:#fb923c; border:1px solid rgba(251,146,60,.2); }

        .ap-title { font-size:.95rem; font-weight:700; color:#fafafa; white-space:nowrap;
            overflow:hidden; text-overflow:ellipsis; margin-bottom:.25rem; }
        .ap-meta  { font-size:.75rem; color:#71717a; word-break:break-word; }
        .ap-meta span { color:#a1a1aa; }
        .ap-time  { font-size:.7rem; color:#52525b; margin-top:.15rem; }

        .ap-actions { display:flex; gap:.5rem; flex-wrap:wrap; max-width:100%; min-width:0; }
        .apb { display:inline-flex; align-items:center; gap:.35rem; padding:.5rem 1rem;
            border-radius:9px; font-size:.8rem; font-weight:700; cursor:pointer;
            border:none; transition:all .2s; white-space:nowrap; }
        .apb-view { background:#111115; color:#d4d4d8;
            border:1px solid rgba(255,255,255,.13); text-decoration:none; }
        .apb-view:hover { background:#1a1a21; color:#fff; border-color:rgba(255,255,255,.24); }
        .apb-ok { background:linear-gradient(135deg,#10b981,#059669); color:#fff;
            box-shadow:0 4px 14px rgba(16,185,129,.22); }
        .apb-ok:hover { box-shadow:0 6px 20px rgba(16,185,129,.38); transform:translateY(-1px); }
        .apb-no { background:rgba(239,68,68,.1); color:#f87171;
            border:1px solid rgba(239,68,68,.24); }
        .apb-no:hover { background:rgba(239,68,68,.18); transform:translateY(-1px); }
        .apb:disabled { opacity:.45; cursor:not-allowed; transform:none !important; }

        .ap-empty { text-align:center; padding:4rem 2rem; }
        .ap-empty-ico { font-size:3rem; margin-bottom:.75rem;
            filter:drop-shadow(0 0 18px rgba(52,211,153,.3)); }
        .ap-empty h3 { color:#fafafa; font-size:1.15rem; font-weight:700; margin:.5rem 0; }
        .ap-empty p  { color:#71717a; font-size:.88rem; }

        .ap-loader { text-align:center; padding:3.5rem 2rem; color:#9A958C; font-weight:500; }
        .ap-spin { width:34px;height:34px;border:2.5px solid rgba(230,194,122,.20);
            border-top-color:#E6C27A; border-radius:50%;
            animation:ap-spin .75s linear infinite; margin:0 auto .85rem; }
        body.dash-light-mode .ap-loader { color:#5A5045; }
        body.dash-light-mode .ap-spin { border-color:rgba(138,90,16,.20); border-top-color:#8A5A10; }
        @keyframes ap-spin { to { transform:rotate(360deg); } }
        .ap-err { text-align:center; padding:3rem; color:#f87171; font-size:.9rem; }

        /* Top-level page toolbar */
        .ap-page-toolbar { display:flex; gap:.45rem; margin-bottom:1.5rem; flex-wrap:wrap; 
            background:#060608; border:1px solid rgba(255,255,255,.08);
            border-radius:14px; padding:.45rem; box-shadow: inset 0 1px 0 rgba(255,255,255,.04); }
        .ap-page-tab { flex:1; min-width:130px; display:flex; align-items:center; justify-content:center;
            gap:.45rem; padding:.65rem 1.05rem; border-radius:10px; font-size:.84rem; font-weight:700;
            cursor:pointer; border:1px solid transparent; background:transparent; color:#71717a;
            transition:all .2s; }
        .ap-page-tab:hover { background:#0d0d11; color:#e4e4e7; }
        .ap-page-tab.active { background:linear-gradient(180deg,#18181f 0%,#0e0e13 100%);
            color:#ffffff; border:1px solid rgba(255,255,255,.18);
            box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 6px 18px rgba(0,0,0,.6); }
        .ap-page-tab.active span { filter:drop-shadow(0 0 6px rgba(255,255,255,.35)); }
        .ap-page { display:none; }
        .ap-page.active { display:block; }

        /* Shared responsive helpers */
        .ap-two-col { display:grid; grid-template-columns:1fr 1fr; gap:1.25rem; }
        .ap-sb-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); gap:1rem; }
        .ap-filter-group { display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center; max-width:100%; }
        .ap-modal-card { width:min(480px, 94vw); max-height:90vh; overflow-y:auto; padding:clamp(1.1rem,3vw,2rem); }


        /* Co-Admin Manager */
        .ca-form { display:grid; grid-template-columns:1fr 1fr 1fr auto; gap:.75rem; align-items:end; padding:1.25rem 1.5rem; border-bottom:1px solid rgba(255,255,255,.07); background:#07070a; }
        .ca-form input, .ca-form select { background:#030304; border:1px solid rgba(255,255,255,.12);
            color:#fafafa; border-radius:9px; padding:.55rem 1rem; font-size:.85rem; outline:none; }
        .ca-form input::placeholder { color:#52525b; }
        .ca-form input:focus, .ca-form select:focus { border-color:rgba(255,255,255,.35); }
        .ca-form select option { background:#09090b; color:#fafafa; }
        .ca-form .apb-ok { height:38px; }
        .ca-row { display:grid; grid-template-columns:1fr 1.2fr auto; gap:.75rem; align-items:center;
            background:#09090c; border:1px solid rgba(255,255,255,.07); border-radius:11px;
            padding:.85rem 1.2rem; transition:all .2s; }
        .ca-row:hover { border-color:rgba(255,255,255,.18); background:#0d0d12; }
        .ca-email { font-size:.88rem; font-weight:600; color:#fafafa; }
        .ca-college { font-size:.78rem; color:#d4d4d8; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); padding:.2rem .6rem; border-radius:6px; }
        .ca-badge { font-size:.68rem; font-weight:700; background:rgba(255,255,255,.07); color:#e4e4e7;
            border:1px solid rgba(255,255,255,.15); padding:.2rem .55rem; border-radius:5px; text-transform:uppercase; }
        .ca-notice { background:#08080b; border:1px solid rgba(255,255,255,.09); border-radius:12px; padding:1rem 1.5rem;
            font-size:.82rem; color:#a1a1aa; margin-bottom:1.5rem; line-height:1.6; }

        /* Content Manager */
        .cm-tabs { display:flex; gap:.5rem; padding:1rem 1.5rem 0; border-bottom:1px solid rgba(255,255,255,.07);
            overflow-x:auto; flex-wrap:nowrap; -webkit-overflow-scrolling:touch; scrollbar-width:none; background:#070709; }
        .cm-tabs::-webkit-scrollbar { display:none; }
        .cm-tab { padding:.5rem 1rem; border-radius:8px 8px 0 0; font-size:.8rem; font-weight:700;
            cursor:pointer; border:none; background:transparent; color:#71717a; transition:all .2s;
            border-bottom:2px solid transparent; white-space:nowrap; flex-shrink:0; }
        .cm-tab.active { color:#ffffff; border-bottom-color:#a78bfa; background:#101015; }
        .cm-tab:hover:not(.active) { color:#d4d4d8; }
        .cm-panel { padding:1.25rem 1.5rem; display:none; flex-direction:column; gap:.75rem; }
        .cm-panel.active { display:flex; }
        .cm-row { display:grid; grid-template-columns:1fr auto; gap:.75rem; align-items:center;
            background:#09090c; border:1px solid rgba(255,255,255,.07);
            border-radius:11px; padding:.85rem 1.2rem; transition:all .2s; }
        .cm-row:hover { border-color:rgba(255,255,255,.18); background:#0d0d12; }
        .cm-name { font-size:.9rem; font-weight:600; color:#fafafa; }
        .cm-meta { font-size:.75rem; color:#71717a; margin-top:.15rem; }
        .cm-actions { display:flex; gap:.4rem; }
        .cm-filter { display:flex; gap:.6rem; flex-wrap:wrap; margin-bottom:.5rem; }
        .cm-filter select, .cm-filter input:not([type="checkbox"]) { flex:1; min-width:120px;
            background:#030304; border:1px solid rgba(255,255,255,.12);
            color:#fafafa; border-radius:9px; padding:.45rem .8rem; font-size:.82rem; outline:none; }
        .cm-filter input[type="checkbox"] { width:16px; height:16px; accent-color:#a78bfa; cursor:pointer; flex:0 0 auto; min-width:0; padding:0; margin:0; }
        .cm-filter select option { background:#09090b; color:#fafafa; }
        .cm-add-form { background:#08080b; border:1px solid rgba(255,255,255,.09);
            border-radius:12px; padding:1.1rem 1.25rem; display:flex; flex-direction:column; gap:.65rem; }
        .cm-add-form input, .cm-add-form select, .cm-add-form textarea { 
            background:#030304; border:1px solid rgba(255,255,255,.12);
            color:#fafafa; border-radius:9px; padding:.5rem .9rem; font-size:.83rem; outline:none; width:100%; box-sizing:border-box; }
        .cm-add-form textarea { min-height:80px; resize:vertical; font-family:inherit; }
        .cm-add-form input::placeholder, .cm-add-form textarea::placeholder { color:#52525b; }
        .cm-add-form input:focus, .cm-add-form select:focus, .cm-add-form textarea:focus { border-color:rgba(255,255,255,.35); }
        .cm-add-form select option { background:#09090b; color:#fafafa; }
        .cm-row-grid { display:grid; grid-template-columns:1fr 1fr; gap:.6rem; }
        .cm-syllabus-area { background:#040406; border:1px solid rgba(255,255,255,.08);
            border-radius:9px; padding:.75rem; color:#d4d4d8; font-size:.82rem; line-height:1.6;
            min-height:60px; white-space:pre-wrap; }


        /* Real-Time Analytics Styles */
        .ap-real-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1.25rem; margin-bottom: 2rem; }
        .ap-real-card { background: #08080b; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 1.2rem; position: relative; box-shadow: inset 0 1px 0 rgba(255,255,255,0.04); }
        .ap-real-card-val { font-size: 1.8rem; font-weight: 800; color: #fafafa; margin-top: 0.4rem; }
        .ap-real-card-lbl { font-size: 0.75rem; color: #71717a; text-transform: uppercase; letter-spacing: 0.05em; }
        .ap-real-flex-sections { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
        @media(max-width: 900px) { .ap-real-flex-sections { grid-template-columns: 1fr; } }
        .ap-progress-item { margin-bottom: 1rem; }
        .ap-progress-lbl { display: flex; justify-content: space-between; font-size: 0.8rem; color: #d4d4d8; margin-bottom: 0.35rem; }
        .ap-progress-lbl span:nth-child(2) { color: #c4b5fd; font-weight: bold; }
        .ap-progress-track { background: #030304; border: 1px solid rgba(255,255,255,0.06); height: 8px; border-radius: 4px; overflow: hidden; }
        .ap-progress-fill { background: linear-gradient(90deg, #7c3aed, #a78bfa); height: 100%; border-radius: 4px; width: 0%; transition: width 0.8s cubic-bezier(0.4, 0, 0.2, 1); }
        .ap-progress-fill.c2 { background: linear-gradient(90deg, #059669, #34d399); }
        .ap-progress-fill.c3 { background: linear-gradient(90deg, #52525b, #e4e4e7); }
        .ap-progress-fill.c4 { background: linear-gradient(90deg, #ea580c, #fb923c); }
        .ap-table-wrap { overflow-x: auto; background: #040406; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; margin-bottom: 1.5rem; }
        .ap-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.85rem; }
        .ap-table th { padding: 0.9rem 1.2rem; background: #08080b; color: #71717a; font-weight: 700; border-bottom: 1px solid rgba(255,255,255,0.08); text-transform: uppercase; font-size: 0.72rem; letter-spacing: 0.05em; }
        .ap-table td { padding: 0.9rem 1.2rem; color: #e4e4e7; border-bottom: 1px solid rgba(255,255,255,0.05); }
        .ap-table tr:last-child td { border-bottom: none; }
        .ap-table tr:hover td { background: #0b0b0f; }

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

        /* Admin Subscriptions & Billing Console (Obsidian Black) */
        .ap-sub-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .85rem; margin: 1rem 1.25rem .25rem; }
        .ap-sub-kpi { background: #08080b; border: 1px solid rgba(255,255,255,.08); border-radius: 12px; padding: .9rem 1rem; display: flex; flex-direction: column; gap: .25rem; box-shadow: inset 0 1px 0 rgba(255,255,255,.04); }
        .ap-sub-kpi-lbl { font-size: .7rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #71717a; }
        .ap-sub-kpi-val { font-size: 1.35rem; font-weight: 800; color: #fafafa; line-height: 1.2; }
        .ap-sub-kpi-sub { font-size: .72rem; color: #71717a; }
        .ap-sub-controls { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
        .ap-sub-ctrl-input, .ap-sub-ctrl-sel { padding: .42rem .65rem; border-radius: 8px; border: 1px solid rgba(255,255,255,.13); background: #030304; color: #fafafa; font-size: .8rem; outline: none; }
        .ap-sub-ctrl-sel option { background: #09090b; color: #fafafa; }
        .ap-sub-ctrl-input:focus, .ap-sub-ctrl-sel:focus { border-color: rgba(255,255,255,.35); }
        .ap-sub-btn-pri { padding: .44rem .82rem; border-radius: 8px; border: 1px solid rgba(167,139,250,.4); background: linear-gradient(135deg,#6d28d9,#4c1d95); color: #fff; font-size: .78rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: .35rem; }
        .ap-sub-btn-pri:hover { filter: brightness(1.1); }
        .ap-sub-btn-sec { padding: .42rem .72rem; border-radius: 8px; border: 1px solid rgba(255,255,255,.13); background: #0d0d11; color: #e4e4e7; font-size: .78rem; font-weight: 600; cursor: pointer; }
        .ap-sub-btn-sec:hover { background: #16161c; color: #fff; }
        .ap-sub-act-row { display: inline-flex; flex-wrap: wrap; gap: .35rem; justify-content: flex-end; align-items: center; }
        .ap-sub-act { padding: .3rem .58rem; border-radius: 6px; font-size: .72rem; font-weight: 600; border: 1px solid rgba(255,255,255,.1); cursor: pointer; background: #111115; color: #e4e4e7; white-space: nowrap; }
        .ap-sub-act:hover { background: #1a1a21; border-color: rgba(255,255,255,.22); }
        .ap-sub-act.ok { background: rgba(16,185,129,.12); color: #34d399; border-color: rgba(16,185,129,.28); }
        .ap-sub-act.pri { background: rgba(167,139,250,.12); color: #c4b5fd; border-color: rgba(167,139,250,.28); }
        .ap-sub-act.warn { background: rgba(245,158,11,.12); color: #fbbf24; border-color: rgba(245,158,11,.28); }
        .ap-sub-act.no { background: rgba(239,68,68,.12); color: #f87171; border-color: rgba(239,68,68,.28); }
        .ap-sub-copy { border: 1px solid rgba(255,255,255,.08); background: #111115; color: #a1a1aa; border-radius: 4px; padding: 1px 5px; font-size: .66rem; cursor: pointer; margin-left: 4px; }
        .ap-sub-copy:hover { background: #1d1d24; color: #fff; }
        .ap-sub-modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,.86); backdrop-filter: blur(10px); z-index: 99999; display: none; align-items: center; justify-content: center; padding: 1rem; }
        .ap-sub-modal-bg.open { display: flex; }
        .ap-sub-modal { width: 100%; max-width: 520px; background: #070709; border: 1px solid rgba(255,255,255,.15); border-radius: 16px; color: #f4f4f5; box-shadow: 0 28px 72px rgba(0,0,0,.85); overflow: hidden; max-height: 90vh; overflow-y: auto; }
        .ap-sub-modal-hd { display: flex; align-items: center; justify-content: space-between; padding: 1rem 1.25rem; border-bottom: 1px solid rgba(255,255,255,.08); background: #0b0b0e; }
        .ap-sub-modal-hd h4 { margin: 0; font-size: 1rem; font-weight: 700; color: #fff; }
        .ap-sub-modal-close { background: #141418; border: 1px solid rgba(255,255,255,.14); color: #d4d4d8; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; font-weight: 700; }
        .ap-sub-modal-bd { padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: .85rem; }
        .ap-sub-field label { display: block; font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #71717a; margin-bottom: .32rem; }
        .ap-sub-field input, .ap-sub-field select { width: 100%; box-sizing: border-box; padding: .55rem .75rem; border-radius: 9px; border: 1px solid rgba(255,255,255,.14); background: #020203; color: #fafafa; font-size: .84rem; outline: none; }
        .ap-sub-field select option { background: #09090b; color: #fafafa; }
        .ap-sub-presets { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .35rem; }
        .ap-sub-preset { padding: .28rem .58rem; border-radius: 6px; border: 1px solid rgba(255,255,255,.14); background: #111115; color: #e4e4e7; font-size: .72rem; font-weight: 600; cursor: pointer; }
        .ap-sub-preset:hover { background: #1a1a22; border-color: rgba(167,139,250,.4); }
        .ap-sub-kv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
        .ap-sub-kv { background: #040406; border: 1px solid rgba(255,255,255,.08); border-radius: 9px; padding: .6rem .75rem; }
        .ap-sub-kv span { display: block; font-size: .67rem; text-transform: uppercase; color: #71717a; margin-bottom: 2px; }
        .ap-sub-kv strong { font-size: .8rem; color: #f4f4f5; word-break: break-all; }
        .ap-sub-details-row { display: none; background: #030304; }
        .ap-sub-details-row.open { display: table-row; }
        .ap-sub-exp-box { padding: 1rem 1.15rem; border-bottom: 1px solid rgba(255,255,255,.1); border-left: 3px solid #a78bfa; display: flex; flex-direction: column; gap: .85rem; }
        .ap-sub-profile-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .55rem; }
        .ap-sub-tx-wrap { overflow-x: auto; border: 1px solid rgba(255,255,255,.08); border-radius: 10px; background: #050507; }
        .ap-sub-tx-table { width: 100%; border-collapse: collapse; font-size: .76rem; }
        .ap-sub-tx-table th { padding: .55rem .75rem; text-align: left; font-size: .68rem; text-transform: uppercase; letter-spacing: .04em; color: #71717a; border-bottom: 1px solid rgba(255,255,255,.08); background: #09090c; }
        .ap-sub-tx-table td { padding: .6rem .75rem; border-bottom: 1px solid rgba(255,255,255,.05); color: #e4e4e7; vertical-align: middle; }
        .ap-sub-tx-table tr:last-child td { border-bottom: none; }
        .ap-sub-chevron { display: inline-block; transition: transform .18s ease; margin-right: 3px; }
        .ap-sub-chevron.open { transform: rotate(180deg); }
        @media(max-width: 820px) {
          .ap-sub-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); margin: .85rem .85rem .15rem; }
          .ap-sub-kv-grid, .ap-sub-profile-grid { grid-template-columns: 1fr 1fr; }
          .ap-sub-controls { width: 100%; gap: .45rem; }
          .ap-sub-ctrl-input { flex: 1 1 100% !important; min-width: 0 !important; width: 100%; }
          .ap-sub-ctrl-sel { flex: 1 1 140px; min-width: 0; }
          .ap-sub-btn-pri, .ap-sub-btn-sec { flex: 1 1 auto; justify-content: center; min-height: 36px; }
          .ap-sub-table-wrap { border: none !important; background: transparent !important; overflow: visible !important; }
          .ap-sub-table, .ap-sub-table tbody { display: block; width: 100%; }
          .ap-sub-table thead { display: none; }
          .ap-sub-main-row {
            display: flex !important;
            flex-direction: column;
            gap: .55rem;
            padding: .9rem;
            margin-bottom: .7rem;
            border: 1px solid rgba(255,255,255,.09) !important;
            border-radius: 12px;
            background: #07070a !important;
          }
          .ap-sub-main-row.has-open-details {
            margin-bottom: 0;
            border-bottom-left-radius: 0;
            border-bottom-right-radius: 0;
            border-bottom-color: rgba(167,139,250,.28) !important;
          }
          .ap-sub-main-row td {
            display: block !important;
            width: 100% !important;
            padding: 0 !important;
            text-align: left !important;
            white-space: normal !important;
          }
          .ap-sub-main-row td[data-label]::before {
            content: attr(data-label);
            display: block;
            font-size: .64rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: .06em;
            color: #71717a;
            margin-bottom: .18rem;
          }
          .ap-sub-act-row { width: 100%; justify-content: flex-start; padding-top: .35rem; border-top: 1px solid rgba(255,255,255,.06); }
          .ap-sub-act { padding: .38rem .68rem; font-size: .74rem; }
          .ap-sub-details-row.open {
            display: block !important;
            width: 100%;
            margin-bottom: .75rem;
            border: 1px solid rgba(167,139,250,.25);
            border-top: none;
            border-radius: 0 0 12px 12px;
            overflow: hidden;
          }
          .ap-sub-details-row td { display: block !important; width: 100% !important; }
          .ap-sub-exp-box { padding: .85rem; }
          .ap-sub-tx-wrap { max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
        }
        @media(max-width: 560px) {
          .ap-sub-kv-grid, .ap-sub-profile-grid { grid-template-columns: 1fr; }
          .ap-sub-modal-bg { padding: .55rem; align-items: flex-end; }
          .ap-sub-modal { border-radius: 18px; max-height: 92dvh; -webkit-overflow-scrolling: touch; }
          .ap-sub-modal-bd { padding: 1rem; }
          .ap-sub-modal-bd > div:last-child button { flex: 1 1 120px; min-height: 40px; justify-content: center; }
        }
        @media(max-width: 390px) {
          .ap-sub-kpis { grid-template-columns: 1fr; }
        }
        `;
    document.head.appendChild(s);
  }

  // ── Get or lazy-init Cloudflare DB Client ────────────────────────────────
  function getSB() {
    if (window._apSB) return Promise.resolve(window._apSB);
    if (window.skilDb) {
      window._apSB = window.skilDb;
      return Promise.resolve(window._apSB);
    }
    return import('./db-client.js?v=1.0').then(({ dbClient }) => {
      window._apSB = dbClient;
      return window._apSB;
    });
  }

  async function getAllSBs() {
    if (window._apAllSBs) return window._apAllSBs;
    const clients = [await getSB()];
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

  // ── Multi-branch Co-Admin helpers (comma-separated, zero DB migration) ───
  function _parseBranchList(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.map(v => String(v || '').trim()).filter(Boolean);
    return String(val).split(',').map(v => v.trim()).filter(Boolean);
  }
  function _getAssignedBranchPairs(assignedBranchVal, assignedBranchNameVal) {
    const ids = _parseBranchList(assignedBranchVal);
    const names = _parseBranchList(assignedBranchNameVal);
    return ids.map((id, i) => ({ id, name: names[i] || id.toUpperCase() }));
  }
  function _buildCoAdminBranchSelectHtml(assignedBranchVal, assignedBranchNameVal, placeholder) {
    const pairs = _getAssignedBranchPairs(assignedBranchVal, assignedBranchNameVal);
    if (pairs.length === 1) {
      return {
        disabled: true,
        options: `<option value="${escapeHtml(pairs[0].id)}">${escapeHtml(pairs[0].name)}</option>`
      };
    }
    if (pairs.length > 1) {
      return {
        disabled: false,
        options: `<option value="">${escapeHtml(placeholder || 'All My Branches')}</option>` +
          pairs.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')
      };
    }
    return { disabled: false, options: '' };
  }
  function _matchesAssignedBranch(noteBranch, assignedBranchVal) {
    const ids = _parseBranchList(assignedBranchVal);
    if (ids.length === 0) return true; // All Branches
    const nb = String(noteBranch || '').trim().toLowerCase();
    if (!nb) return false;
    return ids.some(id => {
      const bObj = window.GlobalData?.branches?.find(b => b.id === id);
      const bName = bObj ? bObj.name.toLowerCase() : id.toLowerCase();
      return nb === bName || nb === id.toLowerCase();
    });
  }
  window._caSelectedBranches = window._caSelectedBranches || [];
  window._apRenderCaBranchChips = function () {
    const tray = document.getElementById('ca-branch-chips');
    if (!tray) return;
    const list = window._caSelectedBranches || [];
    if (list.length === 0) {
      tray.innerHTML = `<span style="font-size:.72rem;color:rgba(255,255,255,.38);">No branches selected — choose <strong>🌐 All Branches</strong> or pick one or more branches.</span>`;
      return;
    }
    const isAll = list.length === 1 && list[0].id === '__all__';
    if (isAll) {
      tray.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.4);color:#bae6fd;font-size:.72rem;font-weight:600;">
          🌐 All Branches (Full College)
          <button type="button" onclick="window._caSelectedBranches=[];window._apRenderCaBranchChips();" style="background:none;border:none;color:#f87171;cursor:pointer;font-size:.82rem;line-height:1;padding:0;" title="Remove">×</button>
        </span>`;
      return;
    }
    tray.innerHTML = list.map((b, i) => `
      <span style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:rgba(167,139,250,.14);border:1px solid rgba(167,139,250,.38);color:#e9d5ff;font-size:.72rem;font-weight:600;">
        🌿 ${escapeHtml(b.name || b.id)}
        <button type="button" onclick="window._apRemoveCaBranchChip(${i})" style="background:none;border:none;color:#f87171;cursor:pointer;font-size:.82rem;line-height:1;padding:0;" title="Remove branch">×</button>
      </span>
    `).join('') + `<button type="button" onclick="window._caSelectedBranches=[];window._apRenderCaBranchChips();" style="background:none;border:none;color:rgba(255,255,255,.45);font-size:.7rem;cursor:pointer;text-decoration:underline;margin-left:4px;">Clear all</button>`;
  };
  window._apAddCaBranchChip = function (selectEl) {
    if (!selectEl) return;
    const id = String(selectEl.value || '').trim();
    if (!id) return;
    if (id === '__all__') {
      window._caSelectedBranches = [{ id: '__all__', name: 'All Branches' }];
    } else {
      const name = selectEl.options[selectEl.selectedIndex]?.dataset?.name || selectEl.options[selectEl.selectedIndex]?.text || id;
      window._caSelectedBranches = (window._caSelectedBranches || []).filter(b => b.id !== '__all__');
      if (!window._caSelectedBranches.some(b => b.id === id)) {
        window._caSelectedBranches.push({ id, name });
      }
    }
    selectEl.value = '';
    window._apRenderCaBranchChips();
  };
  window._apRemoveCaBranchChip = function (idx) {
    window._caSelectedBranches = (window._caSelectedBranches || []).filter((_, i) => i !== idx);
    window._apRenderCaBranchChips();
  };
  window._apEditCoAdmin = function (email, collegeId, branchIdsCsv, branchNamesCsv) {
    const emailInput = document.getElementById('ca-email-input');
    const collegeSelect = document.getElementById('ca-college-select');
    if (emailInput) emailInput.value = email || '';
    if (collegeSelect) {
      collegeSelect.value = collegeId || '';
      if (typeof window._apRefreshBranchDropdowns === 'function') window._apRefreshBranchDropdowns();
    }
    const ids = _parseBranchList(branchIdsCsv);
    const names = _parseBranchList(branchNamesCsv);
    window._caSelectedBranches = ids.length > 0
      ? ids.map((id, i) => ({ id, name: names[i] || id }))
      : [{ id: '__all__', name: 'All Branches' }];
    window._apRenderCaBranchChips();
    emailInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    emailInput?.focus();
    if (window.showToast) window.showToast(`✏️ Editing branches for ${email}`);
  };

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

    // Check co-admin permissions strictly only when u.email exists
    let assignedCollege = null;
    let assignedCollegeName = '';
    let assignedBranch = null;
    let assignedBranchName = '';

    if (!superAdmin) {
      if (!u?.email) {
        wrap.innerHTML = `<div class="ap-err" style="margin:2rem;">⛔ Access Restricted: Please sign in.</div>`;
        return;
      }
      try {
        const sb = await getSB();
        const { data: caList } = await sb.from('co_admins').select('*').ilike('email', u.email.trim()).limit(1);
        const caData = caList && caList.length > 0 ? caList[0] : null;
        if (caData) {
          assignedCollege = caData.college_id;
          assignedCollegeName = caData.college_name;
          assignedBranch = caData.branch_id || null;
          assignedBranchName = caData.branch_name || '';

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
              </button>
              <button class="ap-page-tab" id="aptab-arena" onclick="window._apPage('arena',this)">
                <span>🏆</span> Coding Arena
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
                    ${superAdmin ? `<select id="cm-s-college" onchange="window._apRefreshBranchDropdowns?.();window._apRefreshSemesterDropdowns?.();window._cmLoadSubjects()">
                      <option value="">All Colleges</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>
                      ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                    </select>` : `<input type="text" value="${assignedCollegeName || assignedCollege}" disabled style="opacity:.6" />`}
                    ${(() => {
        const bm = (!superAdmin && assignedBranch) ? _buildCoAdminBranchSelectHtml(assignedBranch, assignedBranchName, 'All My Branches') : null;
        return `<select id="cm-s-branch" ${bm && bm.disabled ? 'disabled' : ''} onchange="window._apRefreshSemesterDropdowns?.();window._cmLoadSubjects()">
                        ${bm ? bm.options : `
                        <option value="">All Branches</option>
                        <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                        ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                        `}
                      </select>`;
      })()}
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
                      <select id="cm-new-subject-college" ${!superAdmin ? 'disabled' : ''} onchange="window._apRefreshBranchDropdowns?.();window._apRefreshSemesterDropdowns?.()">
                        ${superAdmin ? `<option value="">Select College</option><option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}` : `<option value="${assignedCollege}">${assignedCollegeName}</option>`}
                      </select>
                      ${(() => {
        const bm = (!superAdmin && assignedBranch) ? _buildCoAdminBranchSelectHtml(assignedBranch, assignedBranchName, 'Select Branch') : null;
        return `<select id="cm-new-subject-branch" ${bm && bm.disabled ? 'disabled' : ''} onchange="window._apRefreshSemesterDropdowns?.()">
                          ${bm ? bm.options : `
                          <option value="">Select Branch</option>
                          <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                          ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                          `}
                        </select>`;
      })()}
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
                    ${superAdmin ? `<select id="cm-syl-college" onchange="window._apRefreshBranchDropdowns?.();window._apRefreshSemesterDropdowns?.();window._cmLoadSyllabusList()">
                      <option value="">Select College</option>
                      <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>
                      ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                    </select>` : `<input type="text" value="${assignedCollegeName || assignedCollege}" disabled style="opacity:.6" />`}
                    ${(() => {
        const bm = (!superAdmin && assignedBranch) ? _buildCoAdminBranchSelectHtml(assignedBranch, assignedBranchName, 'Select Branch') : null;
        return `<select id="cm-syl-branch" ${bm && bm.disabled ? 'disabled' : ''} onchange="window._apRefreshSemesterDropdowns?.();window._cmLoadSyllabusList()">
                        ${bm ? bm.options : `
                        <option value="">Select Branch</option>
                        <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                        ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                        `}
                      </select>`;
      })()}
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
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:1rem;margin-bottom:.5rem;gap:.75rem;flex-wrap:wrap;">
                    <div style="font-size:.82rem;color:rgba(255,255,255,.4)">Existing Colleges</div>
                    <label style="display:flex;align-items:center;gap:.4rem;font-size:.8rem;color:rgba(255,255,255,.65);cursor:pointer;">
                      <input type="checkbox" id="cm-colleges-show-archived" onchange="window._cmLoadColleges()" />
                      Show Archived
                    </label>
                  </div>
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
                        <select id="cm-sb-stream-mode" title="Delivery Mode">
                          <option value="on-campus">🏫 On-Campus</option>
                          <option value="online-hybrid">🌐 Online / Hybrid</option>
                          <option value="online">💻 Online</option>
                          <option value="hybrid">🔀 Hybrid</option>
                        </select>
                      </div>
                      <div style="margin-top:.4rem;">
                        <button class="apb apb-ok" style="width:100%;" onclick="window._cmAddStream()">+ Add Stream</button>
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
                      <div class="cm-row-grid" style="margin-top:.4rem;grid-template-columns:1fr 1fr auto;">
                        <input type="text" id="cm-sb-branch-icon" placeholder="Icon (e.g. 💻)" value="💻" />
                        <input type="number" id="cm-sb-branch-semesters" min="1" max="12" value="8" placeholder="Semesters (1-12)" title="Total Semesters (1-12)" />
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
                  <select id="ca-college-select" onchange="window._caSelectedBranches=[];window._apRenderCaBranchChips();if(window._apRefreshBranchDropdowns)window._apRefreshBranchDropdowns();">
                    <option value="">— Select College —</option>
                    ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}" data-name="${c.name}">${c.name}</option>`).join('')}
                  </select>
                  <select id="ca-branch-select" onchange="window._apAddCaBranchChip(this)">
                    <option value="">— Select Branch —</option>
                    <option value="__all__" data-name="All Branches">🌐 All Branches</option>
                    ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}" data-name="${b.name}">${b.name}</option>`).join('')}
                  </select>
                  <button class="apb apb-ok" onclick="window._apAssignCoAdmin()">+ Assign / Save</button>
                </div>
                <div id="ca-branch-chips" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:0 1.25rem .85rem;min-height:22px;">
                  <span style="font-size:.72rem;color:rgba(255,255,255,.38);">No branches selected — choose <strong>🌐 All Branches</strong> or pick one or more branches.</span>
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
                      <option value="all" style="background:#09090b;">All Paid Plans</option>
                      <option value="pro" style="background:#09090b;">Premium Scholar Only</option>
                      <option value="coding_arena" style="background:#09090b;">Coding Arena Premium Only</option>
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

              <!-- Global Time-Limited Access & Banner Studio -->
              <div class="ap-box" style="border:1px solid rgba(251,191,36,0.22);background:linear-gradient(180deg, rgba(251,191,36,0.03) 0%, rgba(255,255,255,0.01) 100%);">
                <div class="ap-box-head">
                  <div class="ap-box-title">
                    <span style="width:9px;height:9px;border-radius:50%;background:#fbbf24;box-shadow:0 0 10px #fbbf2488;display:inline-block"></span>
                    Global Flash Access &amp; Festival Banner Studio
                    <span id="gp-status-badge" style="font-size:0.68rem;font-weight:800;padding:2px 9px;border-radius:999px;background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.5);margin-left:6px;">OFF</span>
                  </div>
                  <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                    <button class="ap-ref-btn" style="border-color:rgba(248,113,113,0.35);color:#f87171;" onclick="window._apStopGlobalPromo()">✕ Stop Now</button>
                    <button class="ap-ref-btn" style="border-color:rgba(251,191,36,0.45);background:rgba(251,191,36,0.12);color:#fbbf24;font-weight:700;" onclick="window._apActivateGlobalPromo()">⚡ Activate Live</button>
                  </div>
                </div>
                <div style="padding:1.25rem 1.5rem;display:flex;flex-direction:column;gap:1.1rem;">

                  <!-- Section 1: Offer & Duration -->
                  <div style="background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.07);border-radius:12px;padding:1rem;">
                    <div style="font-size:0.7rem;font-weight:800;letter-spacing:0.08em;color:#fbbf24;text-transform:uppercase;margin-bottom:0.75rem;">1. Offer Rules &amp; Duration (Logged-in Users Only)</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0.75rem;">
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Offer Mode</div>
                        <select id="gp-mode" onchange="window._apOnPromoModeChange()" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;">
                          <option value="free_plan" style="background:#09090b;">Free Plan Unlock (No Payment)</option>
                          <option value="discount" style="background:#09090b;">Global % Discount (1–100%)</option>
                        </select>
                      </div>
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Target Plan</div>
                        <select id="gp-target" onchange="window._apPreviewGlobalPromo()" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;">
                          <option value="pro" style="background:#09090b;">Scholar PRO (All Features)</option>
                          <option value="coding_arena" style="background:#09090b;">Coding Arena Premium</option>
                          <option value="all" style="background:#09090b;">All Plans (Discount Mode)</option>
                        </select>
                      </div>
                      <div id="gp-discount-wrap" style="display:none;">
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Discount % (1–100)</div>
                        <input type="number" id="gp-discount" min="1" max="100" value="50" oninput="window._apPreviewGlobalPromo()" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;" />
                      </div>
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Duration (Hours)</div>
                        <div style="display:flex;gap:0.35rem;align-items:center;flex-wrap:wrap;">
                          <input type="number" id="gp-hours" min="1" max="720" value="24" oninput="window._apPreviewGlobalPromo()" style="width:76px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.52rem .65rem;font-size:.84rem;outline:none;" />
                          <button type="button" class="apb" style="padding:.4rem .55rem;font-size:.72rem;" onclick="document.getElementById('gp-hours').value=12;window._apPreviewGlobalPromo(true);">12h</button>
                          <button type="button" class="apb" style="padding:.4rem .55rem;font-size:.72rem;" onclick="document.getElementById('gp-hours').value=24;window._apPreviewGlobalPromo(true);">24h</button>
                          <button type="button" class="apb" style="padding:.4rem .55rem;font-size:.72rem;" onclick="document.getElementById('gp-hours').value=48;window._apPreviewGlobalPromo(true);">48h</button>
                          <button type="button" class="apb" style="padding:.4rem .55rem;font-size:.72rem;" onclick="document.getElementById('gp-hours').value=168;window._apPreviewGlobalPromo(true);">7d</button>
                        </div>
                      </div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0.75rem;align-items:end;margin-top:0.25rem;">
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Alert Display Style</div>
                        <select id="gp-display-style" onchange="window._apPreviewGlobalPromo(true)" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;">
                          <option value="banner" style="background:#09090b;">🎯 Top Strip + Dashboard Card</option>
                          <option value="floating" style="background:#09090b;">💬 Floating Corner Alert Card</option>
                          <option value="pop_alert" style="background:#09090b;">⚡ One-Time Flash Pop-Alert + Strip</option>
                        </select>
                      </div>
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Schedule Start (Optional — blank = Now)</div>
                        <input type="datetime-local" id="gp-starts-at" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.5rem .75rem;font-size:.82rem;outline:none;color-scheme:dark;" />
                      </div>
                      <label style="display:flex;align-items:center;gap:0.5rem;padding:0.55rem 0.75rem;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:9px;cursor:pointer;font-size:0.8rem;color:rgba(255,255,255,0.85);">
                        <input type="checkbox" id="gp-hide-pro" style="accent-color:#38bdf8;width:15px;height:15px;" />
                        Hide for Existing Paid PRO Users
                      </label>
                    </div>
                  </div>

                  <!-- Section 2: Festival Theme, Effects & Media Upload -->
                  <div style="background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.07);border-radius:12px;padding:1rem;display:flex;flex-direction:column;gap:0.85rem;">
                    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
                      <div style="font-size:0.7rem;font-weight:800;letter-spacing:0.08em;color:#38bdf8;text-transform:uppercase;">2. Festival Theme, Looping Effects &amp; Custom Media</div>
                      <button type="button" class="apb" onclick="window._apFillFestivalCopy()" style="padding:0.28rem 0.65rem;font-size:0.72rem;border-color:rgba(251,191,36,0.35);color:#fbbf24;">✨ Auto-Fill Festival Copy</button>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0.75rem;">
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Theme Preset</div>
                        <select id="gp-theme" onchange="window._apOnPromoThemeChange()" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;">
                          <option value="default" style="background:#09090b;">Default Sleek (Dark Slate)</option>
                          <option value="diwali" style="background:#09090b;">🪔 Diwali Special (Gold &amp; Maroon)</option>
                          <option value="dussehra" style="background:#09090b;">🏹 Dussehra (Saffron &amp; Crimson)</option>
                          <option value="holi" style="background:#09090b;">🎨 Holi (Vibrant Violet)</option>
                          <option value="christmas" style="background:#09090b;">❄️ Winter / Christmas (Frost)</option>
                          <option value="monsoon" style="background:#09090b;">🌧️ Monsoon / Rainy Season</option>
                          <option value="exam_boost" style="background:#09090b;">🚀 Exam Boost (Royal Indigo &amp; Gold)</option>
                          <option value="custom" style="background:#09090b;">🎛️ Custom Colors</option>
                        </select>
                      </div>
                      <div>
                        <div style="font-size:0.72rem;color:rgba(255,255,255,0.5);margin-bottom:0.35rem;">Looping Background Effect</div>
                        <select id="gp-effect" onchange="window._apPreviewGlobalPromo()" style="width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.84rem;outline:none;">
                          <option value="none" style="background:#09090b;">None (Clean Gradient)</option>
                          <option value="fireworks" style="background:#09090b;">🎆 3D Diwali Fireworks (Loop)</option>
                          <option value="party_popper" style="background:#09090b;">🥳 Real 3D Party Popper Cannons (Loop)</option>
                          <option value="diyas" style="background:#09090b;">🪔 Floating Diya Embers (Loop)</option>
                          <option value="snow" style="background:#09090b;">❄️ Crystal Snowfall Effect (Loop)</option>
                          <option value="rain" style="background:#09090b;">🌧️ Monsoon Rain Effect (Loop)</option>
                          <option value="holi" style="background:#09090b;">🎨 Holi Color Clouds (Loop)</option>
                          <option value="confetti" style="background:#09090b;">🎉 3D Celebration Confetti (Loop)</option>
                          <option value="petals" style="background:#09090b;">🌸 Marigold / Rose Petals (Loop)</option>
                          <option value="sparkles" style="background:#09090b;">✨ Twinkling Sparkles (Loop)</option>
                        </select>
                      </div>
                      <div id="gp-custom-colors" style="display:none;gap:0.65rem;align-items:end;">
                        <div>
                          <div style="font-size:0.68rem;color:rgba(255,255,255,0.5);margin-bottom:0.25rem;">Bg</div>
                          <input type="color" id="gp-bg-color" value="#0f172a" oninput="window._apPreviewGlobalPromo()" style="width:42px;height:36px;border:none;background:none;cursor:pointer;" />
                        </div>
                        <div>
                          <div style="font-size:0.68rem;color:rgba(255,255,255,0.5);margin-bottom:0.25rem;">Accent</div>
                          <input type="color" id="gp-accent-color" value="#38bdf8" oninput="window._apPreviewGlobalPromo()" style="width:42px;height:36px;border:none;background:none;cursor:pointer;" />
                        </div>
                        <div>
                          <div style="font-size:0.68rem;color:rgba(255,255,255,0.5);margin-bottom:0.25rem;">Text</div>
                          <input type="color" id="gp-text-color" value="#f8fafc" oninput="window._apPreviewGlobalPromo()" style="width:42px;height:36px;border:none;background:none;cursor:pointer;" />
                        </div>
                      </div>
                    </div>

                    <!-- Custom Banner Media Upload (Image / Video) -->
                    <div style="display:grid;grid-template-columns:1fr auto auto;gap:0.6rem;align-items:center;">
                      <input type="text" id="gp-media-url" placeholder="Custom Banner Image / Looping Video URL (or upload →)" oninput="window._apPreviewGlobalPromo()" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.83rem;outline:none;" />
                      <label class="ap-ref-btn" style="cursor:pointer;margin:0;border-color:rgba(56,189,248,0.35);color:#38bdf8;">
                        📤 Upload Image/Video
                        <input type="file" id="gp-media-file" accept="image/*,video/mp4,video/webm" style="display:none;" onchange="window._apUploadPromoMedia(this)" />
                      </label>
                      <button type="button" class="apb" style="padding:.5rem .75rem;font-size:.78rem;" onclick="document.getElementById('gp-media-url').value='';document.getElementById('gp-media-type').value='image';window._apPreviewGlobalPromo();">Clear</button>
                      <input type="hidden" id="gp-media-type" value="image" />
                    </div>

                    <!-- Custom Text -->
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0.75rem;">
                      <input type="text" id="gp-badge" placeholder="Badge (e.g. 🪔 DIWALI SPECIAL)" oninput="window._apPreviewGlobalPromo()" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.83rem;outline:none;" />
                      <input type="text" id="gp-title" placeholder="Headline (e.g. 24H Free Pro Access!)" oninput="window._apPreviewGlobalPromo()" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.83rem;outline:none;" />
                      <input type="text" id="gp-sub" placeholder="Subtitle (optional)" oninput="window._apPreviewGlobalPromo()" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.83rem;outline:none;" />
                      <input type="text" id="gp-cta" placeholder="Button Text (e.g. Active ✓ / Claim)" oninput="window._apPreviewGlobalPromo()" style="background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:.55rem .85rem;font-size:.83rem;outline:none;" />
                    </div>
                  </div>

                  <!-- Live Preview -->
                  <div>
                    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.55rem;">
                      <div style="font-size:0.7rem;font-weight:700;letter-spacing:0.08em;color:rgba(255,255,255,0.45);">LIVE BANNER PREVIEW (EXACT SITE RENDER)</div>
                      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;" id="gp-preview-mode-tabs">
                        <button type="button" class="apb" data-gpmode="card" onclick="window._apSetPromoPreviewMode('card')" style="padding:0.28rem 0.65rem;font-size:0.72rem;background:rgba(56,189,248,0.18);border-color:rgba(56,189,248,0.45);color:#7dd3fc;">📊 Dashboard Card</button>
                        <button type="button" class="apb" data-gpmode="strip" onclick="window._apSetPromoPreviewMode('strip')" style="padding:0.28rem 0.65rem;font-size:0.72rem;">🏠 Public Top Strip</button>
                        <button type="button" class="apb" data-gpmode="mobile" onclick="window._apSetPromoPreviewMode('mobile')" style="padding:0.28rem 0.65rem;font-size:0.72rem;">📱 Mobile (390px)</button>
                      </div>
                    </div>
                    <div id="gp-live-preview-frame" style="width:100%;transition:max-width 0.2s ease;margin:0 auto;border-radius:12px;overflow:hidden;">
                      <div id="gp-live-preview"></div>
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

              <!-- Extend / Edit Coupon Limit Modal -->
              <div class="ap-sub-modal-bg" id="ap-coupon-edit-modal" onclick="if(event.target===this) window._apCloseCouponEdit()">
                <div class="ap-sub-modal" role="dialog" aria-modal="true">
                  <div class="ap-sub-modal-hd">
                    <h4 id="ap-cpn-e-title">Extend Coupon Limit</h4>
                    <button type="button" class="ap-sub-modal-close" onclick="window._apCloseCouponEdit()">✕</button>
                  </div>
                  <div class="ap-sub-modal-bd">
                    <input type="hidden" id="ap-cpn-e-code" />
                    <div class="ap-sub-kv-grid">
                      <div class="ap-sub-kv"><span>Coupon Code</span><strong id="ap-cpn-e-code-lbl" style="font-family:monospace;color:#34d399;">—</strong></div>
                      <div class="ap-sub-kv"><span>Current Redemptions</span><strong id="ap-cpn-e-uses-lbl">0</strong></div>
                    </div>

                    <div class="ap-sub-kv-grid">
                      <div class="ap-sub-field">
                        <label for="ap-cpn-e-discount">Discount (%)</label>
                        <input type="number" id="ap-cpn-e-discount" min="1" max="100" />
                      </div>
                      <div class="ap-sub-field">
                        <label for="ap-cpn-e-label">Seasonal Tag (Optional)</label>
                        <input type="text" id="ap-cpn-e-label" maxlength="28" placeholder="e.g. Exam Offer" />
                      </div>
                    </div>

                    <div class="ap-sub-field">
                      <label for="ap-cpn-e-maxuses">Max Uses Limit (Leave blank for Unlimited)</label>
                      <input type="number" id="ap-cpn-e-maxuses" min="1" placeholder="Unlimited" />
                      <div class="ap-sub-presets">
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponUses(1)">+1 Use</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponUses(5)">+5 Uses</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponUses(10)">+10 Uses</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponUses(25)">+25 Uses</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apSetCouponUnlimited()">∞ Unlimited</button>
                      </div>
                      <label style="display:inline-flex;align-items:center;gap:0.45rem;margin-top:0.55rem;text-transform:none;letter-spacing:0;font-weight:600;color:#e4e4e7;cursor:pointer;">
                        <input type="checkbox" id="ap-cpn-e-resetuses" style="width:15px;height:15px;accent-color:#10b981;" />
                        Reset used count back to 0
                      </label>
                    </div>

                    <div class="ap-sub-field">
                      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.35rem;">
                        <label for="ap-cpn-e-expiry" style="margin:0;">Expiry Date &amp; Time Limit</label>
                        <label style="display:inline-flex;align-items:center;gap:0.4rem;margin:0;text-transform:none;letter-spacing:0;font-weight:600;color:#ebd5a7;cursor:pointer;">
                          <input type="checkbox" id="ap-cpn-e-noexp" style="width:14px;height:14px;accent-color:#ebd5a7;" onchange="var el=document.getElementById('ap-cpn-e-expiry'); el.disabled=this.checked; if(this.checked) el.value='';" />
                          Non-Expirable
                        </label>
                      </div>
                      <input type="datetime-local" id="ap-cpn-e-expiry" />
                      <div class="ap-sub-presets">
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponDays(1)">+1 Day</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponDays(7)">+7 Days</button>
                        <button type="button" class="ap-sub-preset" onclick="window._apBumpCouponDays(30)">+30 Days</button>
                      </div>
                    </div>

                    <div id="ap-cpn-e-fb" style="font-size:0.78rem;min-height:1rem;"></div>
                    <div style="display:flex;justify-content:flex-end;gap:0.55rem;">
                      <button type="button" class="ap-sub-btn-sec" onclick="window._apCloseCouponEdit()">Cancel</button>
                      <button type="button" class="ap-sub-btn-pri" id="ap-cpn-e-save" onclick="window._apSaveCouponLimit()">Save Extended Limit</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <!-- ── PAGE: SUBSCRIPTIONS & PAYMENTS (superadmin only) ── -->
            <div class="ap-page" id="appage-subscriptions">
              <div class="ap-box">
                <div class="ap-box-head" style="flex-wrap:wrap;gap:0.85rem;">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#8b5cf6;box-shadow:0 0 10px #8b5cf688;display:inline-block"></span>
                    Subscriptions &amp; Billing Control
                  </div>
                  <div class="ap-sub-controls">
                    <input type="text" id="ap-sub-search" class="ap-sub-ctrl-input" placeholder="Search Name, Email, UID, Phone, Pay ID…" style="min-width:220px;" oninput="window._apFilterSubs()" />
                    <select id="ap-sub-filter" class="ap-sub-ctrl-sel" onchange="window._apFilterSubs()">
                      <option value="all">All Valid Users</option>
                      <option value="paid">Paid Only (₹ &gt; 0)</option>
                      <option value="active">Active Only</option>
                      <option value="expiring">Expiring ≤ 7 Days</option>
                      <option value="inactive">Inactive / Expired</option>
                      <option value="coupon">100% Coupons</option>
                      <option value="grant">Active Grants</option>
                      <option value="pro">Pro Plan Tier</option>
                      <option value="coding_arena">Coding Arena Tier</option>
                    </select>
                    <button type="button" class="ap-sub-btn-pri" onclick="window._apOpenSubModal()">+ Grant / Manage</button>
                    <button type="button" class="ap-sub-btn-sec" onclick="window._apExportSubsCsv()">⬇ Export CSV</button>
                    <button type="button" class="ap-ref-btn" onclick="window._apLoadSubscriptions(true)">↻ Refresh</button>
                  </div>
                </div>

                <div class="ap-sub-kpis" id="ap-subs-kpis">
                  <div class="ap-sub-kpi"><span class="ap-sub-kpi-lbl">Revenue</span><span class="ap-sub-kpi-val">—</span><span class="ap-sub-kpi-sub">Loading…</span></div>
                  <div class="ap-sub-kpi"><span class="ap-sub-kpi-lbl">Active Members</span><span class="ap-sub-kpi-val">—</span><span class="ap-sub-kpi-sub">Loading…</span></div>
                  <div class="ap-sub-kpi"><span class="ap-sub-kpi-lbl">Expiring ≤ 7d</span><span class="ap-sub-kpi-val">—</span><span class="ap-sub-kpi-sub">Loading…</span></div>
                  <div class="ap-sub-kpi"><span class="ap-sub-kpi-lbl">Coupons &amp; Grants</span><span class="ap-sub-kpi-val">—</span><span class="ap-sub-kpi-sub">Loading…</span></div>
                </div>

                <div class="ap-list" id="ap-subs-list">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading subscriptions…</p></div>
                </div>
              </div>

              <!-- Admin Manage / Grant Modal -->
              <div class="ap-sub-modal-bg" id="ap-sub-manage-modal" onclick="if(event.target===this) window._apCloseSubModal()">
                <div class="ap-sub-modal" role="dialog" aria-modal="true">
                  <div class="ap-sub-modal-hd">
                    <h4 id="ap-sub-modal-title">Manage User Subscription</h4>
                    <button type="button" class="ap-sub-modal-close" onclick="window._apCloseSubModal()">✕</button>
                  </div>
                  <div class="ap-sub-modal-bd">
                    <div class="ap-sub-field">
                      <label for="ap-sub-m-target">User Email or Firebase UID</label>
                      <input type="text" id="ap-sub-m-target" placeholder="e.g. student@gmail.com or Firebase UID" />
                    </div>
                    <div class="ap-sub-kv-grid">
                      <div class="ap-sub-field">
                        <label for="ap-sub-m-action">Action</label>
                        <select id="ap-sub-m-action" onchange="window._apOnSubModalActionChange()">
                          <option value="grant">Grant New / Switch Plan</option>
                          <option value="extend">Extend Current Validity (+Days)</option>
                          <option value="set_expiry">Set Exact Expiry Date</option>
                          <option value="cancel">Cancel / Revoke to Free</option>
                        </select>
                      </div>
                      <div class="ap-sub-field" id="ap-sub-m-plan-wrap">
                        <label for="ap-sub-m-plan">Membership Plan</label>
                        <select id="ap-sub-m-plan">
                          <option value="pro">Premium Scholar (pro)</option>
                          <option value="coding_arena">Coding Arena Premium (coding_arena)</option>
                        </select>
                      </div>
                    </div>
                    <div class="ap-sub-field" id="ap-sub-m-days-wrap">
                      <label for="ap-sub-m-days">Duration (Days)</label>
                      <input type="number" id="ap-sub-m-days" min="1" max="3650" value="30" />
                      <div class="ap-sub-presets">
                        <button type="button" class="ap-sub-preset" onclick="document.getElementById('ap-sub-m-days').value=7">+7d</button>
                        <button type="button" class="ap-sub-preset" onclick="document.getElementById('ap-sub-m-days').value=30">30d (1mo)</button>
                        <button type="button" class="ap-sub-preset" onclick="document.getElementById('ap-sub-m-days').value=90">90d (3mo)</button>
                        <button type="button" class="ap-sub-preset" onclick="document.getElementById('ap-sub-m-days').value=180">180d (6mo)</button>
                        <button type="button" class="ap-sub-preset" onclick="document.getElementById('ap-sub-m-days').value=365">365d (1yr)</button>
                      </div>
                    </div>
                    <div class="ap-sub-field" id="ap-sub-m-date-wrap" style="display:none;">
                      <label for="ap-sub-m-date">Exact Expiry Date &amp; Time</label>
                      <input type="datetime-local" id="ap-sub-m-date" />
                    </div>
                    <div id="ap-sub-m-fb" style="font-size:0.78rem;min-height:1.1rem;"></div>
                    <div style="display:flex;justify-content:flex-end;gap:0.55rem;padding-top:0.25rem;">
                      <button type="button" class="ap-sub-btn-sec" onclick="window._apCloseSubModal()">Cancel</button>
                      <button type="button" class="ap-sub-btn-pri" id="ap-sub-m-submit" onclick="window._apSubmitSubModal()">Apply Changes</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Admin Receipt & Gateway Proof Modal -->
              <div class="ap-sub-modal-bg" id="ap-sub-receipt-modal" onclick="if(event.target===this) window._apCloseReceiptModal()">
                <div class="ap-sub-modal" style="max-width:600px;" role="dialog" aria-modal="true">
                  <div class="ap-sub-modal-hd">
                    <h4 id="ap-sub-r-title">Transaction &amp; Invoice Proof</h4>
                    <button type="button" class="ap-sub-modal-close" onclick="window._apCloseReceiptModal()">✕</button>
                  </div>
                  <div class="ap-sub-modal-bd" id="ap-sub-r-body"></div>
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

            ${superAdmin ? `<!-- ── PAGE: SUPER ADMIN CODING ARENA LEADERBOARD ── -->
            <div class="ap-page" id="appage-arena">
              <div class="ap-box">
                <div class="ap-box-head" style="flex-wrap:wrap;gap:0.75rem;">
                  <div class="ap-box-title">
                    <span style="width:8px;height:8px;border-radius:50%;background:#fbbf24;box-shadow:0 0 10px #fbbf2488;display:inline-block"></span>
                    Coding Arena Leaderboard Control <span style="font-size:0.66rem;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(245,158,11,0.16);color:#fbbf24;border:1px solid rgba(245,158,11,0.35);">SUPER ADMIN ONLY</span>
                  </div>
                  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    <div style="display:inline-flex;align-items:center;gap:4px;background:#0e1117;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:3px 6px;">
                      <button type="button" title="Previous Month" onclick="window._apArenaShiftMonth(-1)" style="background:rgba(255,255,255,0.05);border:none;color:#cbd5e1;width:26px;height:26px;border-radius:6px;cursor:pointer;font-size:0.95rem;line-height:1;">‹</button>
                      <select id="ap-arena-month-sel" onchange="window._apArenaOnPeriodChange()" style="color-scheme:dark;background:#0e1117;color:#f4f4f5;border:none;padding:4px 6px;font-size:0.8rem;font-weight:700;cursor:pointer;outline:none;border-radius:6px;">
                        <option value="01">Jan</option><option value="02">Feb</option><option value="03">Mar</option>
                        <option value="04">Apr</option><option value="05">May</option><option value="06">Jun</option>
                        <option value="07">Jul</option><option value="08">Aug</option><option value="09">Sep</option>
                        <option value="10">Oct</option><option value="11">Nov</option><option value="12">Dec</option>
                      </select>
                      <select id="ap-arena-year-sel" onchange="window._apArenaOnPeriodChange()" style="color-scheme:dark;background:#0e1117;color:#fbbf24;border:none;padding:4px 6px;font-size:0.8rem;font-weight:800;cursor:pointer;outline:none;border-radius:6px;">
                        <option value="2025">2025</option>
                        <option value="2026">2026</option>
                        <option value="2027">2027</option>
                        <option value="2028">2028</option>
                        <option value="2029">2029</option>
                        <option value="2030">2030</option>
                      </select>
                      <button type="button" title="Next Month" onclick="window._apArenaShiftMonth(1)" style="background:rgba(255,255,255,0.05);border:none;color:#cbd5e1;width:26px;height:26px;border-radius:6px;cursor:pointer;font-size:0.95rem;line-height:1;">›</button>
                    </div>
                    <button class="ap-ref-btn" onclick="window._apLoadArenaAdmin()">↻ Refresh</button>
                  </div>
                </div>
                <div id="ap-arena-body" style="padding:1rem;">
                  <div class="ap-loader"><div class="ap-spin"></div><p>Loading Coding Arena leaderboard…</p></div>
                </div>
              </div>
            </div>` : ''}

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
                      ${(() => {
        const bm = (!superAdmin && assignedBranch) ? _buildCoAdminBranchSelectHtml(assignedBranch, assignedBranchName, 'Select Branch') : null;
        return `<select id="tt-branch" ${bm && bm.disabled ? 'disabled' : ''} onchange="if(window._ttUpdateSubjects) window._ttUpdateSubjects()">
                          ${bm ? bm.options : `
                          <option value="">Select Branch</option>
                          <option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>
                          ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                          `}
                        </select>`;
      })()}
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
                  <span style="font-size:.75rem;color:rgba(255,255,255,.35);">Override the 3 analytics cards on the main dashboard</span>
                </div>
                
                <div class="cm-add-form" style="border-radius: 0; border: none; padding: 2rem;">
                  <p style="margin-bottom: 1.5rem; color: rgba(255,255,255,0.6); font-size: 0.9rem;">
                    Enter the display value you want for each stat (e.g. <code>5.5k+</code>, <code>350+</code>). Leave blank to use the automatically calculated default.
                  </p>
                  
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #00ff94; margin-bottom: 0.5rem; text-transform: uppercase;">🎓 Active Scholars</label>
                      <input type="text" id="admin-stat-students" placeholder="e.g. 561+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(0,255,148,0.3); color: white;" />
                    </div>
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #00e5ff; margin-bottom: 0.5rem; text-transform: uppercase;">👁️ Total Reach</label>
                      <input type="text" id="admin-stat-views" placeholder="e.g. 10k+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(0,229,255,0.3); color: white;" />
                    </div>
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: bold; color: #f1c40f; margin-bottom: 0.5rem; text-transform: uppercase;">📚 Study Resources</label>
                      <input type="text" id="admin-stat-resources" placeholder="e.g. 350+" style="width: 100%; padding: 0.8rem; border-radius: 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(241,196,15,0.3); color: white;" />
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
                <div id="ap-real-analytics-container" style="padding: 2rem; background: #040406;">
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
      } else if (name === 'subscriptions') {
        if (typeof window._apLoadSubscriptions === 'function') {
          window._apLoadSubscriptions();
        }
      } else if (name === 'arena') {
        if (typeof window._apLoadArenaAdmin === 'function') {
          window._apLoadArenaAdmin();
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
        superAdmin ? window._apLoadPricing() : Promise.resolve(),
        superAdmin ? window._apLoadSubscriptions().catch(() => { }) : Promise.resolve()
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
          filteredP = pData.filter(n => _matchesAssignedBranch(n.branch, branch));
        }
        pending += filteredP.length;
      }
      if (aData) {
        let filteredA = aData;
        if (branch) {
          filteredA = aData.filter(n => _matchesAssignedBranch(n.branch, branch));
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

      // Filter combined results by assigned branch(es) client-side
      if (branch) {
        data = data.filter(n => _matchesAssignedBranch(n.branch, branch));
      }

      // Sort combined results
      data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      if (!data || data.length === 0) {
        list.innerHTML = `
                  <div class="ap-empty" style="padding:1.65rem 1.25rem;min-height:auto;">
                    <div class="ap-empty-ico" style="font-size:1.9rem;margin-bottom:0.45rem;">🎉</div>
                    <h3 style="margin:0 0 0.25rem;font-size:1rem;">All caught up!</h3>
                    <p style="margin:0;font-size:0.82rem;">No pending submissions${college ? ` for ${college}` : ''} right now.</p>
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
                  ${(n.id || n.file_url) ? `<a href="${window.getViewerUrl(n.file_url, n.title, n.id)}" target="_blank" class="apb apb-view">👁 View</a>` : ''}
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
                    ${(n.id || n.file_url) ? `<a href="${window.getViewerUrl(n.file_url, n.title, n.id)}" target="_blank" class="apb apb-view">👁 View</a>` : ''}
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

      // Filter combined results by assigned branch(es) client-side
      if (branch) {
        data = data.filter(n => _matchesAssignedBranch(n.branch, branch));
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
      const bNames = _parseBranchList(ca.branch_name);
      const branchLabel = bNames.length > 0
        ? bNames.map(n => `<span style="display:inline-flex;align-items:center;padding:2px 8px;margin:2px 3px 2px 0;border-radius:999px;background:rgba(167,139,250,.12);border:1px solid rgba(167,139,250,.28);color:#e9d5ff;font-size:.7rem;font-weight:600;">🌿 ${escapeHtml(n)}</span>`).join('')
        : `<span style="color:rgba(255,255,255,.55);font-size:.76rem;">🌐 All Branches</span>`;
      const escEmail = String(ca.email || '').replace(/'/g, "\\'");
      const escCollege = String(ca.college_id || '').replace(/'/g, "\\'");
      const escBIds = String(ca.branch_id || '').replace(/'/g, "\\'");
      const escBNames = String(ca.branch_name || '').replace(/'/g, "\\'");
      return `
          <div class="ca-row" id="ca-${ca.id}" style="grid-template-columns: 1fr 1.4fr auto auto;">
            <div class="ca-email">📧 ${escapeHtml(ca.email)}</div>
            <div class="ca-college" style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">🏫 ${escapeHtml(ca.college_name || ca.college_id)} <span style="opacity:.35;margin:0 3px;">|</span> ${branchLabel}</div>
            <button class="apb" style="padding:.4rem .75rem;font-size:.75rem;background:rgba(167,139,250,.14);border:1px solid rgba(167,139,250,.35);color:#ddd6fe;" onclick="window._apEditCoAdmin('${escEmail}','${escCollege}','${escBIds}','${escBNames}')">✎ Edit</button>
            <button class="apb apb-no" style="padding:.4rem .8rem;font-size:.75rem;" onclick="window._apRemoveCoAdmin('${ca.id}', '${escEmail}')">✕ Remove</button>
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

      // Update status in-place so D1 preserves id, r2_key, legacy_file_url, and file_size
      const { error: ue } = await sb.from('pending_notes').update({
        status: 'approved',
        allow_download: allowDl,
        uploader_name: note.uploader_name || (note.uploader_email ? note.uploader_email.split('@')[0] : 'Scholar')
      }).eq('id', id);
      if (ue) throw ue;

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

  // ── Actions: Assign Co-Admin (superadmin only, supports multiple branches) ─
  window._apAssignCoAdmin = async function () {
    const emailInput = document.getElementById('ca-email-input');
    const collegeSelect = document.getElementById('ca-college-select');
    const branchSelect = document.getElementById('ca-branch-select');
    const email = emailInput?.value?.trim().toLowerCase();
    const collegeId = collegeSelect?.value;
    const collegeName = collegeSelect?.options[collegeSelect.selectedIndex]?.dataset?.name || collegeId;

    // Include any branch currently selected in the dropdown + already added chips
    if (branchSelect && branchSelect.value) {
      window._apAddCaBranchChip(branchSelect);
    }
    const selectedBranches = window._caSelectedBranches || [];
    if (selectedBranches.length === 0) {
      if (window.showToast) window.showToast('❌ Please select at least one branch or choose All Branches.', 'error');
      return;
    }
    const isAllBranches = selectedBranches.length === 1 && selectedBranches[0].id === '__all__';
    const branchId = isAllBranches ? null : selectedBranches.map(b => b.id).join(',');
    const branchName = isAllBranches ? '' : selectedBranches.map(b => b.name).join(', ');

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
      const singleBranchId = (!isAllBranches && selectedBranches.length === 1) ? selectedBranches[0].id : null;
      const ctx = await _apVerifyActiveAcademicContext(collegeId, null, singleBranchId);
      const resolvedBranchUuid = (!isAllBranches && selectedBranches.length === 1) ? (ctx?.branch?.id || null) : null;
      const sb = await getSB();

      // Check if already exists
      const { data: existing } = await sb.from('co_admins').select('id').ilike('email', email);
      if (existing && existing.length > 0) {
        // Update college + multi-branch assignment
        const { error } = await sb.from('co_admins').update({
          email,
          college_id: collegeId,
          college_name: collegeName,
          branch_id: branchId,
          branch_name: branchName,
          academic_branch_id: resolvedBranchUuid
        }).eq('id', existing[0].id);
        if (error) throw error;
        if (window.showToast) window.showToast(`✅ Co-Admin updated: ${email} → ${collegeName}${branchName ? ` (${branchName})` : ' (All Branches)'}`);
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
        if (window.showToast) window.showToast(`✅ ${email} assigned as Co-Admin for ${collegeName}${branchName ? ` (${branchName})` : ' (All Branches)'}`);
      }
      // Keep users.role synced for this email
      sb.from('users').update({ role: 'coadmin' }).ilike('email', email).then(() => { }).catch(() => { });

      emailInput.value = '';
      collegeSelect.value = '';
      if (branchSelect) branchSelect.value = '';
      window._caSelectedBranches = [];
      window._apRenderCaBranchChips();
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
      if (email) {
        sb.from('users').update({ role: 'user' }).ilike('email', email.trim()).then(() => { }).catch(() => { });
      }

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
    if (branch) {
      const bIds = _parseBranchList(branch);
      if (bIds.length === 1) q = q.eq('branch_id', bIds[0]);
      else if (bIds.length > 1) q = q.in('branch_id', bIds);
    }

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
      if (branch) {
        const bIds = _parseBranchList(branch);
        if (bIds.length === 1) q = q.eq('branch_id', bIds[0]);
        else if (bIds.length > 1) q = q.in('branch_id', bIds);
      }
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
  window._cmLoadColleges = async function () {
    const list = document.getElementById('cm-colleges-list');
    if (!list) return;

    const showArchived = !!document.getElementById('cm-colleges-show-archived')?.checked;
    let colleges = window.GlobalData?.colleges || [];
    try {
      const sb = await getSB();
      const { data, error } = await sb.from('colleges').select('id, name, logo, status, is_active').order('name');
      if (!error && Array.isArray(data)) {
        colleges = data;
      }
    } catch (_) { }

    const visible = colleges.filter(c => {
      const status = String(c.status || 'active').toLowerCase();
      const isArchived = c.is_active === false || c.is_active === 0 || status === 'archived';
      return showArchived ? true : !isArchived;
    });

    if (visible.length === 0) {
      list.innerHTML = `<div style="color:rgba(255,255,255,.4);padding:1.5rem;text-align:center">No colleges found.</div>`;
      return;
    }

    list.innerHTML = visible.map(c => {
      const status = String(c.status || 'active').toLowerCase();
      const isArchived = c.is_active === false || c.is_active === 0 || status === 'archived';
      const archivedBadge = isArchived ? `<span style="font-size:.68rem;color:#f87171;margin-left:.35rem;">[ARCHIVED]</span>` : '';
      const safeLogo = String(c.logo || '').trim();
      const isSafeImg = /^(https?:\/\/|assets\/|\.\.\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(safeLogo);
      const logoHtml = safeLogo
        ? isSafeImg
          ? `<img src="${escapeHtml(safeLogo)}" style="width: 32px; height: 32px; object-fit: contain; border-radius: 4px; margin-right: 12px; background: white; padding: 2px;" />`
          : `<span style="font-size: 1.5rem; margin-right: 12px;">${escapeHtml(safeLogo)}</span>`
        : `<span style="font-size: 1.5rem; margin-right: 12px;">🏛️</span>`;

      return `
            <div class="cm-row" id="cm-col-${escapeHtml(c.id)}" style="opacity:${isArchived ? '0.55' : '1'};">
                <div style="display: flex; align-items: center;">
                  ${logoHtml}
                  <div>
                    <div class="cm-name">${escapeHtml(c.name)} ${archivedBadge}</div>
                    <div class="cm-meta">ID: ${escapeHtml(c.id)}</div>
                  </div>
                </div>
                <div class="cm-actions" style="display:flex;gap:.3rem;flex-wrap:wrap;">
                  <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem" data-action="toggle-college" data-id="${escapeHtml(c.id)}" data-archived="${isArchived ? '1' : '0'}" title="${isArchived ? 'Restore' : 'Archive'}">${isArchived ? '♻️' : '📦'}</button>
                  <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem;background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#fca5a5;" data-action="delete-college" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}" title="Delete Permanently">🗑️</button>
                </div>
            </div>
        `}).join('');

    list.onclick = async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === 'toggle-college') {
        const isArchived = btn.dataset.archived === '1';
        await window._cmToggleArchiveCollege(id, isArchived);
      } else if (action === 'delete-college') {
        await window._cmDeleteCollege(id, btn.dataset.name || id, btn);
      }
    };
  };

  window._cmToggleArchiveCollege = async function (id, currentlyArchived) {
    const label = currentlyArchived ? 'Restore' : 'Archive';
    if (!confirm(`${label} college "${id}"?\n\n${currentlyArchived ? 'It will reappear in Notes Hub.' : 'It will be hidden from Notes Hub while keeping all existing data safe.'}`)) return;
    try {
      const sb = await getSB();
      const { error } = await sb.from('colleges').update({
        is_active: currentlyArchived ? true : false,
        status: currentlyArchived ? 'active' : 'archived'
      }).eq('id', id);
      if (error) throw new Error(error.message || `Failed to ${label.toLowerCase()} college.`);
      try {
        sessionStorage.removeItem('skilmatrix_cached_colleges');
        sessionStorage.removeItem('skilmatrix_cached_colleges_time');
      } catch (_) { }
      window.showToast?.(currentlyArchived ? '♻️ College restored!' : '📦 College archived!', 'success');
      if (typeof window.refreshAcademicData === 'function') await window.refreshAcademicData();
      if (window._cmLoadColleges) await window._cmLoadColleges();
    } catch (err) {
      window.showToast?.('❌ ' + err.message, 'error');
    }
  };

  window._cmDeleteCollege = async function (id, name, triggerBtn = null) {
    if (!window._cmDeletingColleges) window._cmDeletingColleges = new Set();
    if (window._cmDeletingColleges.has(id)) {
      window.showToast?.('⏳ Deletion already in progress for this college…', 'error');
      return;
    }
    const safeFolder = String(name || id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || id;
    if (!confirm(`PERMANENTLY DELETE college "${name}" (${id})?\n\n• Deletes its streams & branches from the database\n• Removes its logo(s) from R2 storage\n• Moves any uploaded notes into R2 folder: deleted-colleges/${safeFolder}/\n\nThis action cannot be undone.`)) return;

    window._cmDeletingColleges.add(id);
    const btn = triggerBtn || document.querySelector(`#cm-col-${CSS?.escape ? CSS.escape(id) : id} button[data-action="delete-college"]`);
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳'; }

    try {
      const token = await window.firebaseServices?.auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Super Admin authentication token required.');
      const cfApiBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');

      let totalMoved = 0;
      let totalSkippedMissing = 0;
      let skipMissing = false;
      let lastResult = null;
      const MAX_BATCHES = 30;
      for (let batch = 0; batch < MAX_BATCHES; batch++) {
        const resp = await fetch(`${cfApiBase}/api/admin/colleges/archive-storage`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ college_id: id, college_name: name, skip_missing: skipMissing })
        });
        const result = await resp.json().catch(() => ({}));
        lastResult = result;
        totalMoved += Number(result.moved_notes || 0);
        totalSkippedMissing += Number(result.skipped_missing || 0);
        if (btn && result.remaining_notes > 0) {
          const doneCount = totalMoved + totalSkippedMissing;
          btn.innerHTML = `⏳ ${doneCount}/${doneCount + Number(result.remaining_notes || 0)}`;
        }

        if (result.failed_moves > 0) {
          const missingCount = Array.isArray(result.missing_notes) ? result.missing_notes.length : 0;
          if (!skipMissing && missingCount > 0 && missingCount === result.failed_moves) {
            const sample = result.missing_notes.slice(0, 5).map(m => `• ${m.r2_key}`).join('\n');
            if (confirm(`${missingCount} note record(s) point to missing files in R2:\n${sample}\n\nSkip these missing R2 object(s) and continue deleting "${name}"?`)) {
              skipMissing = true;
              continue;
            }
          }
          throw new Error(result.error || `Aborted: ${result.failed_moves} note file(s) failed to move (${totalMoved} moved, ${result.remaining_notes || 0} remaining). College was NOT deleted.`);
        }
        if (!resp.ok) {
          throw new Error(result.error || `Failed to delete college (HTTP ${resp.status}).`);
        }
        if (!result.remaining_notes || result.deleted_college) {
          break;
        }
      }

      if (!lastResult?.deleted_college) {
        throw new Error(`Archive incomplete: ${lastResult?.remaining_notes || 'unknown'} note(s) still remaining. Click Delete again to continue.`);
      }

      try {
        sessionStorage.removeItem('skilmatrix_cached_colleges');
        sessionStorage.removeItem('skilmatrix_cached_colleges_time');
      } catch (_) { }
      const parts = [];
      if (totalMoved) parts.push(`${totalMoved} note(s) moved to ${lastResult.archive_folder}/`);
      if (totalSkippedMissing) parts.push(`${totalSkippedMissing} missing R2 ref(s) skipped`);
      if (lastResult.deleted_logos) parts.push(`${lastResult.deleted_logos} logo(s) deleted`);
      if (lastResult.deleted_streams || lastResult.deleted_branches) parts.push(`${lastResult.deleted_streams || 0} stream(s) & ${lastResult.deleted_branches || 0} branch(es) removed`);
      if (lastResult.deleted_subjects) parts.push(`${lastResult.deleted_subjects} subject(s) removed`);
      if (lastResult.deleted_co_admins) parts.push(`${lastResult.deleted_co_admins} co-admin(s) removed`);
      if (lastResult.deleted_timetable) parts.push(`${lastResult.deleted_timetable} timetable row(s) removed`);
      const detail = parts.length ? ` (${parts.join(', ')})` : '';
      window.showToast?.(`🗑️ College deleted${detail}.`, 'success');
      if (typeof window.refreshAcademicData === 'function') await window.refreshAcademicData();
      if (window._cmLoadColleges) await window._cmLoadColleges();
    } catch (err) {
      window.showToast?.('❌ ' + err.message, 'error');
    } finally {
      window._cmDeletingColleges.delete(id);
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml || '🗑️'; }
    }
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
      try {
        sessionStorage.removeItem('skilmatrix_cached_colleges');
        sessionStorage.removeItem('skilmatrix_cached_colleges_time');
      } catch (_) { }
      if (typeof window.refreshAcademicData === 'function') await window.refreshAcademicData();

      if (idInput) idInput.value = '';
      if (nameInput) nameInput.value = '';
      if (urlInput) urlInput.value = '';

      pendingLogoFile = null;
      const preview = document.getElementById('cm-logo-preview');
      if (preview) preview.innerHTML = '🖼️';

      if (window._cmLoadColleges) window._cmLoadColleges();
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

  function getLiveAdminBranches(collegeId) {
    const academic = window.GlobalData?.academic;
    if (academic?.loaded && Array.isArray(academic.branches) && academic.branches.length > 0) {
      const targetCol = collegeId && collegeId !== 'global' ? String(collegeId) : '';
      const filtered = academic.branches.filter(b =>
        b && b.is_active !== false && b.is_active !== 0 &&
        (!targetCol || b.college_id === targetCol)
      );
      const seen = new Map();
      for (const b of filtered) {
        const key = String(b.branch_key || b.id || '').trim();
        if (!key) continue;
        if (!seen.has(key)) seen.set(key, { id: key, name: b.name || key.toUpperCase() });
      }
      return Array.from(seen.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    }
    return (window.GlobalData?.branches || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }

  window._apRefreshBranchDropdowns = function () {
    const targets = [
      { id: 'cm-s-branch', collegeId: document.getElementById('cm-s-college')?.value || '', placeholder: 'All Branches', includeGlobal: true },
      { id: 'cm-new-subject-branch', collegeId: document.getElementById('cm-new-subject-college')?.value || '', placeholder: 'Select Branch', includeGlobal: true },
      { id: 'cm-syl-branch', collegeId: document.getElementById('cm-syl-college')?.value || '', placeholder: 'Select Branch', includeGlobal: true },
      { id: 'ca-branch-select', collegeId: document.getElementById('ca-college-select')?.value || '', placeholder: '— Select Branch —', includeGlobal: false, includeAllBranches: true },
      { id: 'tt-branch', collegeId: document.getElementById('tt-college')?.value || '', placeholder: 'Select Branch', includeGlobal: false }
    ];
    for (const t of targets) {
      const el = document.getElementById(t.id);
      if (!el || el.disabled) continue;
      const prev = el.value;
      const branches = getLiveAdminBranches(t.collegeId);
      const globalOpt = t.includeGlobal ? `<option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Branches</option>` : '';
      const allBranchesOpt = t.includeAllBranches ? `<option value="__all__" data-name="All Branches">🌐 All Branches</option>` : '';
      el.innerHTML = `<option value="">${escapeHtml(t.placeholder)}</option>` +
        globalOpt +
        allBranchesOpt +
        branches.map(b => `<option value="${escapeHtml(b.id)}" data-name="${escapeHtml(b.name)}">${escapeHtml(b.name)}</option>`).join('');
      if (prev && Array.from(el.options).some(o => o.value === prev)) {
        el.value = prev;
      }
    }
  };

  window._apRefreshCollegeDropdowns = function () {
    const colleges = window.GlobalData?.colleges || [];
    const targets = [
      { id: 'cm-s-college', placeholder: 'All Colleges', includeGlobal: true },
      { id: 'cm-new-subject-college', placeholder: 'Select College', includeGlobal: true },
      { id: 'cm-syl-college', placeholder: 'Select College', includeGlobal: true },
      { id: 'cm-sb-college', placeholder: '— Select College to Manage —', includeGlobal: false }
    ];
    for (const t of targets) {
      const el = document.getElementById(t.id);
      if (!el || el.disabled) continue;
      const prev = el.value;
      const globalOpt = t.includeGlobal ? `<option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global (Default for all)</option>` : '';
      el.innerHTML = `<option value="">${escapeHtml(t.placeholder)}</option>` +
        globalOpt +
        colleges.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
      if (prev && Array.from(el.options).some(o => o.value === prev)) {
        el.value = prev;
      }
    }
  };

  window._apRefreshSemesterDropdowns = function () {
    const getSemCount = (collegeId, branchId) => {
      if (!collegeId || collegeId === 'global' || !branchId || branchId === 'global') return 8;
      if (typeof window.GlobalData?.getSemesterCountForBranch === 'function') {
        const count = window.GlobalData.getSemesterCountForBranch(collegeId, null, branchId);
        if (count >= 1 && count <= 12) return count;
      }
      const match = (window.GlobalData?.academic?.branches || []).find(
        b => b.college_id === collegeId && (b.branch_key === branchId || b.id === branchId) && b.is_active !== false
      );
      if (match && match.total_semesters) {
        return Math.min(12, Math.max(1, parseInt(match.total_semesters, 10) || 8));
      }
      return 8;
    };

    const targets = [
      {
        id: 'cm-s-sem',
        collegeId: document.getElementById('cm-s-college')?.value || '',
        branchId: document.getElementById('cm-s-branch')?.value || '',
        placeholder: 'All Semesters',
        includeGlobal: true,
        autoSelectSingle: false
      },
      {
        id: 'cm-new-subject-sem',
        collegeId: document.getElementById('cm-new-subject-college')?.value || '',
        branchId: document.getElementById('cm-new-subject-branch')?.value || '',
        placeholder: 'Select Semester',
        includeGlobal: true,
        autoSelectSingle: true
      },
      {
        id: 'cm-syl-sem',
        collegeId: document.getElementById('cm-syl-college')?.value || '',
        branchId: document.getElementById('cm-syl-branch')?.value || '',
        placeholder: 'Select Semester',
        includeGlobal: true,
        autoSelectSingle: true
      }
    ];

    for (const t of targets) {
      const el = document.getElementById(t.id);
      if (!el || el.disabled) continue;
      const prev = el.value;
      const count = getSemCount(t.collegeId, t.branchId);
      const isLevel = typeof window.GlobalData?.isLevelBasedBranch === 'function'
        && t.collegeId && t.collegeId !== 'global'
        && t.branchId && t.branchId !== 'global'
        && window.GlobalData.isLevelBasedBranch(t.collegeId, null, t.branchId);

      const globalOpt = t.includeGlobal ? `<option value="global" style="color:#a78bfa;font-weight:bold;">🌐 Global / All Semesters</option>` : '';
      let semOpts = '';
      if (count === 1) {
        const label = isLevel ? 'Level / Default (Semester 1)' : 'Semester 1';
        semOpts = `<option value="Semester 1">${label}</option>`;
      } else {
        semOpts = Array.from({ length: count }, (_, i) => {
          const n = i + 1;
          return `<option value="Semester ${n}">Semester ${n}</option>`;
        }).join('');
      }

      el.innerHTML = `<option value="">${escapeHtml(t.placeholder)}</option>${globalOpt}${semOpts}`;
      if (prev && Array.from(el.options).some(o => o.value === prev)) {
        el.value = prev;
      } else if (t.autoSelectSingle && count === 1) {
        el.value = 'Semester 1';
      }
    }
  };

  window.addEventListener('academicDataUpdated', () => {
    window._apRefreshCollegeDropdowns?.();
    window._apRefreshBranchDropdowns?.();
    window._apRefreshSemesterDropdowns?.();
  });

  // Listen for colleges update to refresh UI automatically
  window.addEventListener('collegesUpdated', () => {
    window._apRefreshCollegeDropdowns?.();
    window._apRefreshBranchDropdowns?.();
    window._apRefreshSemesterDropdowns?.();
    if (document.getElementById('cm-colleges')?.classList.contains('active')) {
      if (window._cmLoadColleges) window._cmLoadColleges();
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
      const totalSems = Math.min(12, Math.max(1, parseInt(b.total_semesters, 10) || 8));
      return `
            <div class="cm-row" style="opacity:${b.is_active ? '1' : '0.55'};">
              <div>
                <div class="cm-name">${escapeHtml(b.icon)} ${escapeHtml(b.name)} ${archivedBadge}</div>
                <div class="cm-meta">Key: ${escapeHtml(b.branch_key)} · Stream: ${escapeHtml(stName)} · ${totalSems} sem(s) · v${Number(b.version || 1)}</div>
              </div>
              <div class="cm-actions" style="display:flex;gap:.3rem;">
                <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-branch-semesters" data-id="${escapeHtml(b.id)}" title="Set Semesters (${totalSems})">📅</button>
                <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-branch" data-id="${escapeHtml(b.id)}" title="Rename">✏️</button>
                <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem" data-action="toggle-branch" data-id="${escapeHtml(b.id)}" title="${b.is_active ? 'Archive' : 'Restore'}">${b.is_active ? '📦' : '♻️'}</button>
                <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem;background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#fca5a5;" data-action="delete-branch" data-id="${escapeHtml(b.id)}" title="Delete Permanently">🗑️</button>
              </div>
            </div>`;
    }).join('');
  };

  window._cmLoadStreamsBranches = async function () {
    const collegeSel = document.getElementById('cm-sb-college');
    if (collegeSel) {
      let cols = window.GlobalData?.colleges || [];
      try {
        const sb = await getSB();
        const colRes = await sb.from('colleges').select('id, name, logo, status').order('name');
        if (!colRes.error && Array.isArray(colRes.data) && colRes.data.length > 0) {
          cols = colRes.data;
          if (window.GlobalData) window.GlobalData.colleges = cols;
        }
      } catch (_) {
        try {
          const treeRes = await fetch(`${AP_API_BASE}/api/academic/tree`);
          if (treeRes.ok) {
            const treeData = await treeRes.json();
            if (treeData.success && Array.isArray(treeData.colleges) && treeData.colleges.length > 0) {
              cols = treeData.colleges;
              if (window.GlobalData) window.GlobalData.colleges = cols;
            }
          }
        } catch (__) { }
      }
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
      let data = null;
      try {
        const sb = await getSB();
        let sQ = sb.from('academic_streams').select('*').eq('college_id', collegeId).order('sort_order').order('name');
        let bQ = sb.from('academic_branches').select('*').eq('college_id', collegeId).order('sort_order').order('name');
        if (!showArchived) {
          sQ = sQ.eq('is_active', true);
          bQ = bQ.eq('is_active', true);
        }
        const [sRes, bRes] = await Promise.all([sQ, bQ]);
        if (!sRes.error && !bRes.error) {
          data = { success: true, streams: sRes.data || [], branches: bRes.data || [] };
        }
      } catch (_) { }

      if (!data || !data.success) {
        const q = `${AP_API_BASE}/api/academic/tree?college_id=${encodeURIComponent(collegeId)}${showArchived ? '&include_archived=true' : ''}`;
        const res = await fetch(q);
        if (res.ok) data = await parseJsonResponse(res);
      }

      if (!data || !data.success) {
        throw new Error('Failed to load streams and branches from database.');
      }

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
          const modeVal = String(s.delivery_mode || 'on-campus').toLowerCase();
          const modeLabel = modeVal === 'online' ? 'Online' : modeVal === 'hybrid' ? 'Hybrid' : modeVal === 'online-hybrid' ? 'Online / Hybrid' : 'On-Campus';
          const modeBadgeColor = modeVal === 'on-campus' ? 'rgba(255,255,255,0.45)' : '#22d3ee';
          return `
                    <div class="cm-row" style="opacity:${s.is_active ? '1' : '0.55'};">
                      <div>
                        <div class="cm-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)} ${archivedBadge}</div>
                        <div class="cm-meta">Key: ${escapeHtml(s.stream_key)} · <span style="color:${modeBadgeColor};font-weight:600;">${escapeHtml(modeLabel)}</span> · ${childCount} branch(es) · v${Number(s.version || 1)}</div>
                      </div>
                      <div class="cm-actions" style="display:flex;gap:.3rem;flex-wrap:wrap;">
                        <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-stream-mode" data-id="${escapeHtml(s.id)}" title="Set Mode (${escapeHtml(modeLabel)})">🌐</button>
                        <button class="apb apb-ok" style="padding:.3rem .55rem;font-size:.72rem" data-action="edit-stream" data-id="${escapeHtml(s.id)}" title="Rename">✏️</button>
                        <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem" data-action="toggle-stream" data-id="${escapeHtml(s.id)}" title="${s.is_active ? 'Archive' : 'Restore'}">${s.is_active ? '📦' : '♻️'}</button>
                        <button class="apb apb-no" style="padding:.3rem .55rem;font-size:.72rem;background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#fca5a5;" data-action="delete-stream" data-id="${escapeHtml(s.id)}" title="Delete Permanently">🗑️</button>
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
        if (btn.dataset.action === 'edit-stream-mode') {
          const curMode = String(st.delivery_mode || 'on-campus').toLowerCase();
          const input = prompt(`Set delivery mode for "${st.name}":\nType one of: on-campus, online-hybrid, online, hybrid`, curMode);
          if (input === null) return;
          const nextMode = input.trim().toLowerCase();
          if (!['on-campus', 'online-hybrid', 'online', 'hybrid'].includes(nextMode)) {
            window.showToast?.('❌ Valid modes: on-campus, online-hybrid, online, hybrid', 'error');
            return;
          }
          try {
            const sb = await getSB();
            const { error } = await sb.from('academic_streams').update({ delivery_mode: nextMode }).eq('id', id);
            if (error) throw new Error(error.message || 'Could not update delivery_mode (run database/add_stream_delivery_mode.sql first).');
            window.showToast?.(`✅ Mode updated to "${nextMode}"!`, 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
          }
          return;
        }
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
          if (!confirm(`${st.is_active ? 'Archive' : 'Restore'} stream "${st.name}"?`)) return;
          try {
            const sb = await getSB();
            const { error } = await sb.from('academic_streams').update({ is_active: !st.is_active }).eq('id', id);
            if (error) throw new Error(error.message || 'Failed to update stream.');
            window.showToast?.(st.is_active ? '📦 Stream archived.' : '♻️ Stream restored.', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
          }
        } else if (btn.dataset.action === 'delete-stream') {
          try {
            const sb = await getSB();
            const { data: childRows, error: childErr } = await sb.from('academic_branches').select('id').eq('stream_id', id);
            if (childErr) throw new Error(childErr.message || 'Failed to check child branches.');
            const childCount = Array.isArray(childRows) ? childRows.length : 0;
            const extra = childCount > 0 ? `\n\nThis will also permanently delete ${childCount} child branch(es) (including any archived ones) linked to this stream.` : '';
            if (!confirm(`PERMANENTLY DELETE stream "${st.name}"?${extra}\n\nThis action cannot be undone.`)) return;

            const token = await window.firebaseServices?.auth?.currentUser?.getIdToken();
            if (!token) throw new Error('Super Admin authentication token required.');
            const cfApiBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
            const resp = await fetch(`${cfApiBase}/api/admin/streams/delete`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({ stream_id: id })
            });
            const result = await resp.json().catch(() => ({}));
            if (!resp.ok || !result.success) {
              throw new Error(result.error || `Failed to delete stream (HTTP ${resp.status}).`);
            }
            const removed = Number(result.deleted_branches || 0);
            window.showToast?.(`🗑️ Stream deleted atomically${removed > 0 ? ` (${removed} child branch(es) removed)` : ''}.`, 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
          }
        }
      };

      branchesList.onclick = async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const br = _cmAcademicCache.branches.find(x => x.id === id);
        if (!br) return;
        if (btn.dataset.action === 'edit-branch-semesters') {
          const curSems = Math.min(12, Math.max(1, parseInt(br.total_semesters, 10) || 8));
          const input = prompt(`Set number of semesters for "${br.name}" (1 to 12):`, String(curSems));
          if (input === null) return;
          const nextSems = parseInt(input.trim(), 10);
          if (!Number.isInteger(nextSems) || nextSems < 1 || nextSems > 12) {
            window.showToast?.('❌ Please enter a valid number between 1 and 12.', 'error');
            return;
          }
          try {
            const sb = await getSB();
            const { error } = await sb.from('academic_branches').update({ total_semesters: nextSems }).eq('id', id);
            if (error) throw new Error(error.message || 'Failed to update semesters.');
            window.showToast?.(`✅ "${br.name}" updated to ${nextSems} semester(s)!`, 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
          }
        } else if (btn.dataset.action === 'edit-branch') {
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
          if (!confirm(`${br.is_active ? 'Archive' : 'Restore'} branch "${br.name}"?`)) return;
          try {
            const sb = await getSB();
            const { error } = await sb.from('academic_branches').update({ is_active: !br.is_active }).eq('id', id);
            if (error) throw new Error(error.message || 'Failed to update branch.');
            window.showToast?.(br.is_active ? '📦 Branch archived.' : '♻️ Branch restored.', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
          }
        } else if (btn.dataset.action === 'delete-branch') {
          if (!confirm(`PERMANENTLY DELETE branch "${br.name}"?\n\nThis action cannot be undone.`)) return;
          try {
            const sb = await getSB();
            const { error } = await sb.from('academic_branches').delete().eq('id', id);
            if (error) throw new Error(error.message || 'Failed to delete branch.');
            window.showToast?.('🗑️ Branch deleted permanently.', 'success');
            await window._cmLoadStreamsBranches();
            window.refreshAcademicData?.();
          } catch (err) {
            window.showToast?.('❌ ' + err.message, 'error');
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
    const delivery_mode = document.getElementById('cm-sb-stream-mode')?.value || 'on-campus';
    if (!college_id || !stream_key || !name) {
      window.showToast?.('❌ College, Stream Key, and Name are required.', 'error');
      return;
    }
    try {
      const created = await academicFetch('/api/academic/streams', {
        method: 'POST',
        body: JSON.stringify({ college_id, stream_key, name, icon, delivery_mode })
      });
      const createdId = created?.stream?.id || created?.id;
      const persistedMode = created?.stream?.delivery_mode;
      if (createdId && delivery_mode !== 'on-campus' && persistedMode !== delivery_mode) {
        try {
          const sb = await getSB();
          const { error: modeErr } = await sb.from('academic_streams').update({ delivery_mode }).eq('id', createdId);
          if (modeErr) console.warn('Could not save delivery_mode:', modeErr.message);
        } catch (e) { console.warn('delivery_mode fallback skipped:', e?.message); }
      }
      document.getElementById('cm-sb-stream-key').value = '';
      document.getElementById('cm-sb-stream-name').value = '';
      window.showToast?.(`✅ Stream added (${delivery_mode})!`, 'success');
      await window._cmLoadStreamsBranches();
      window.refreshAcademicData?.();
    } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
  };

  window._cmAddBranch = async function () {
    const stream_id = document.getElementById('cm-sb-branch-stream')?.value;
    const branch_key = document.getElementById('cm-sb-branch-key')?.value?.trim().toLowerCase();
    const name = document.getElementById('cm-sb-branch-name')?.value?.trim();
    const icon = document.getElementById('cm-sb-branch-icon')?.value?.trim() || '💻';
    const rawSems = parseInt(document.getElementById('cm-sb-branch-semesters')?.value, 10);
    const total_semesters = Number.isInteger(rawSems) ? Math.min(12, Math.max(1, rawSems)) : 8;
    if (!stream_id || !branch_key || !name) {
      window.showToast?.('❌ Parent Stream, Branch Key, and Name are required.', 'error');
      return;
    }
    try {
      const created = await academicFetch('/api/academic/branches', {
        method: 'POST',
        body: JSON.stringify({ stream_id, branch_key, name, icon, total_semesters })
      });
      const persistedSems = Number(created?.branch?.total_semesters || 8);
      if (persistedSems !== total_semesters) {
        const createdId = created?.branch?.id || created?.id;
        if (!createdId) throw new Error(`Branch created, but could not verify semesters (got ${persistedSems}).`);
        const sb = await getSB();
        const { error: semErr } = await sb.from('academic_branches').update({ total_semesters }).eq('id', createdId);
        if (semErr) throw new Error(`Branch created with ${persistedSems} sem(s), but updating to ${total_semesters} failed: ${semErr.message}`);
      }
      document.getElementById('cm-sb-branch-key').value = '';
      document.getElementById('cm-sb-branch-name').value = '';
      window.showToast?.(`✅ Branch added (${total_semesters} semesters)!`, 'success');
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
    const streamNameById = new Map((_cmGlobalCache.streams || []).map(s => [s.id, s.name]));
    listEl.innerHTML = list.map(b => {
      const parentName = streamNameById.get(b.stream_template_id) || 'Unknown Stream';
      const archivedBadge = b.is_active ? '' : `<span style="font-size:.68rem;color:#f87171;margin-left:.35rem;">[ARCHIVED]</span>`;
      return `
          <div class="cm-row" style="opacity:${b.is_active ? '1' : '0.55'};">
            <div>
              <div class="cm-name">${escapeHtml(b.icon)} ${escapeHtml(b.name)} ${archivedBadge}</div>
              <div class="cm-meta">Key: ${escapeHtml(b.branch_key)} · Stream: ${escapeHtml(parentName)} · v${Number(b.version || 1)}</div>
            </div>
            <div class="cm-actions" style="display:flex;gap:.3rem;">
              <button class="apb apb-ok" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="edit-br" data-id="${escapeHtml(b.id)}">✏️</button>
              <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="toggle-br" data-id="${escapeHtml(b.id)}">${b.is_active ? '📦' : '♻️'}</button>
              <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem;background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#fca5a5;" data-gt-action="delete-br" data-id="${escapeHtml(b.id)}" title="Delete Permanently">🗑️</button>
            </div>
          </div>`;
    }).join('');
  };

  window._cmLoadGlobalTemplates = async function () {
    const strEl = document.getElementById('cm-gt-streams-list');
    const brEl = document.getElementById('cm-gt-branches-list');
    const sel = document.getElementById('cm-gt-branch-stream');
    if (!strEl || !brEl) return;
    try {
      let data = null;
      try {
        const res = await fetch(`${AP_API_BASE}/api/academic/global-templates`);
        if (res.ok) data = await parseJsonResponse(res);
      } catch (_) { }

      if (!data || !data.success) {
        const sb = await getSB();
        const [gsRes, gbRes] = await Promise.all([
          sb.from('global_stream_templates').select('*').order('sort_order').order('name'),
          sb.from('global_branch_templates').select('*').order('sort_order').order('name')
        ]);
        if (gsRes.error) throw new Error(gsRes.error.message || 'Failed to load global stream templates');
        if (gbRes.error) throw new Error(gbRes.error.message || 'Failed to load global branch templates');
        data = { success: true, streams: gsRes.data || [], branches: gbRes.data || [] };
      }
      _cmGlobalCache = { streams: data.streams || [], branches: data.branches || [] };

      if (sel) {
        const prev = sel.value;
        sel.innerHTML = `<option value="">— Select Global Stream Template —</option>` +
          _cmGlobalCache.streams.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</option>`).join('');
        if (_cmGlobalCache.streams.some(s => s.id === prev)) sel.value = prev;
      }

      strEl.innerHTML = _cmGlobalCache.streams.length === 0
        ? `<div style="color:rgba(255,255,255,.35);font-size:.8rem;padding:.75rem;">No global stream templates yet.</div>`
        : _cmGlobalCache.streams.map(s => {
          const archivedBadge = s.is_active ? '' : `<span style="font-size:.68rem;color:#f87171;margin-left:.35rem;">[ARCHIVED]</span>`;
          return `
                  <div class="cm-row" style="opacity:${s.is_active ? '1' : '0.55'};">
                    <div>
                      <div class="cm-name">${escapeHtml(s.icon)} ${escapeHtml(s.name)} ${archivedBadge}</div>
                      <div class="cm-meta">Key: ${escapeHtml(s.stream_key)} · v${Number(s.version || 1)}</div>
                    </div>
                    <div class="cm-actions" style="display:flex;gap:.3rem;">
                      <button class="apb apb-ok" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="edit-st" data-id="${escapeHtml(s.id)}">✏️</button>
                      <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem" data-gt-action="toggle-st" data-id="${escapeHtml(s.id)}">${s.is_active ? '📦' : '♻️'}</button>
                      <button class="apb apb-no" style="padding:.25rem .5rem;font-size:.7rem;background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#fca5a5;" data-gt-action="delete-st" data-id="${escapeHtml(s.id)}" title="Delete Permanently">🗑️</button>
                    </div>
                  </div>`;
        }).join('');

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
        } else if (btn.dataset.gtAction === 'delete-st') {
          const childCount = _cmGlobalCache.branches.filter(b => b.stream_template_id === s.id).length;
          const extra = childCount > 0 ? `\n\nThis will also delete ${childCount} linked global branch template(s).` : '';
          if (!confirm(`PERMANENTLY DELETE global stream template "${s.name}"?${extra}\n\nExisting colleges are NOT affected.`)) return;
          try {
            const sb = await getSB();
            const { error: brErr } = await sb.from('global_branch_templates').delete().eq('stream_template_id', s.id);
            if (brErr) throw new Error(brErr.message || 'Failed to delete child global branch templates.');
            const { error } = await sb.from('global_stream_templates').delete().eq('id', s.id);
            if (error) throw new Error(error.message || 'Failed to delete global stream template.');
            window.showToast?.('🗑️ Global stream template deleted.', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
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
        } else if (btn.dataset.gtAction === 'delete-br') {
          if (!confirm(`PERMANENTLY DELETE global branch template "${b.name}"?\n\nExisting colleges are NOT affected.`)) return;
          try {
            const sb = await getSB();
            const { error } = await sb.from('global_branch_templates').delete().eq('id', b.id);
            if (error) throw new Error(error.message || 'Failed to delete global branch template.');
            window.showToast?.('🗑️ Global branch template deleted.', 'success');
            await window._cmLoadGlobalTemplates();
          } catch (err) { window.showToast?.('❌ ' + err.message, 'error'); }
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
            <div class="glass-card ap-modal-card" style="background: #070709; border: 1px solid rgba(255,255,255,0.14); border-radius: 16px; position: relative;" onclick="event.stopPropagation()">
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

      // Filter combined results by assigned branch(es) client-side
      if (branch) {
        data = data.filter(n => _matchesAssignedBranch(n.branch, branch));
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

  // ── Referrals Tracker (15 Unique Referrals = 1 Mo Free Scholar Pro) ──────
  async function loadReferrals(sb) {
    const list = document.getElementById('ap-referrals-list');
    if (!list) return;

    const { data, error } = await sb.from('users')
      .select('uid, full_name, email, referral_count, plan_id')
      .gt('referral_count', 0)
      .order('referral_count', { ascending: false });

    if (error) {
      list.innerHTML = `<div class="ap-err">⚠️ Could not load referrals: ${error.message}</div>`;
      return;
    }
    if (!data || data.length === 0) {
      list.innerHTML = `<div class="ap-empty"><div class="ap-empty-ico">🔗</div><h3>No Referrals Yet</h3><p>Users haven't referred anyone yet.</p></div>`;
      return;
    }

    list.innerHTML = data.map((u, i) => {
      const count = Number(u.referral_count || 0);
      const goal = 15;
      const pct = Math.min(100, Math.round((count / goal) * 100));
      const unlocked = count >= goal;
      const displayName = u.full_name || u.name || 'Scholar';
      return `
          <div class="ap-item" style="animation-delay:${i * 40}ms; display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap;">
            <div style="min-width:0; flex:1;">
              <div class="ap-title" style="margin-bottom:0.2rem; display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <span>${displayName}</span>
                ${unlocked ? `<span style="font-size:0.65rem; font-weight:700; color:#34d399; background:rgba(16,185,129,0.14); border:1px solid rgba(16,185,129,0.34); padding:2px 8px; border-radius:999px;">✓ Pro Unlocked</span>` : ''}
              </div>
              <div class="ap-meta">${u.email || '—'}</div>
              <div style="margin-top:6px; height:5px; width:100%; max-width:220px; background:rgba(255,255,255,0.08); border-radius:999px; overflow:hidden;">
                <div style="height:100%; width:${pct}%; background:${unlocked ? '#34d399' : '#e5c17b'}; border-radius:999px;"></div>
              </div>
            </div>
            <div style="text-align:right; flex-shrink:0;">
              <div style="font-weight:800; color:#e5c17b; font-size:1.12rem; font-family:'JetBrains Mono',monospace;">${count} <span style="font-size:0.75rem; font-weight:600; color:rgba(255,255,255,0.5);">/ ${goal} Refs</span></div>
              <div style="color:${unlocked ? '#34d399' : '#94a3b8'}; font-size:0.76rem; margin-top:2px;">${unlocked ? '1 Mo Scholar Pro Earned' : `${goal - count} more for 1 Mo Pro`}</div>
            </div>
          </div>`;
    }).join('');
  }

  window._apLoadReferrals = async function () {
    const list = document.getElementById('ap-referrals-list');
    if (list) list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Refreshing…</p></div>`;
    try {
      const sb = await getSB();
      await loadReferrals(sb);
    } catch (e) {
      if (list) list.innerHTML = `<div class="ap-err">⚠️ Refresh failed: ${e.message || 'Unknown error'}</div>`;
    }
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

  // ── Admin button visibility (2 Super Admins + verified Co-Admins only) ───
  async function syncAdminBtn() {
    const btn = document.getElementById('admin-panel-btn');
    if (!btn) return;
    const u = getCurrentUser();
    if (isSuperAdmin(u)) {
      btn.style.setProperty('display', 'flex', 'important');
      return;
    }
    if (!u || !u.email) {
      btn.style.setProperty('display', 'none', 'important');
      return;
    }
    try {
      const sb = await getSB();
      const { data } = await sb.from('co_admins').select('*').ilike('email', u.email.trim()).maybeSingle();
      if (data && data.email) {
        btn.style.setProperty('display', 'flex', 'important');
        if (window.currentUser) {
          window.currentUser.role = 'coadmin';
          window.currentUser.assignedCollege = data.college_id || '';
          window.currentUser.assignedCollegeName = data.college_name || '';
          window.currentUser.assignedBranch = data.branch_id || '';
          window.currentUser.assignedBranchName = data.branch_name || '';
        }
        try {
          const cached = JSON.parse(localStorage.getItem('auth_user_full') || '{}') || {};
          cached.role = 'coadmin';
          cached.assignedCollege = data.college_id || '';
          cached.assignedCollegeName = data.college_name || '';
          cached.assignedBranch = data.branch_id || '';
          cached.assignedBranchName = data.branch_name || '';
          localStorage.setItem('auth_user_full', JSON.stringify(cached));
        } catch (_) { }
        if (typeof window.updateUserProfileUI === 'function') {
          try { window.updateUserProfileUI(); } catch (_) { }
        }
      } else {
        btn.style.setProperty('display', 'none', 'important');
        if (window.currentUser && ['coadmin', 'co-admin'].includes(String(window.currentUser.role || '').toLowerCase())) {
          window.currentUser.role = 'user';
          delete window.currentUser.assignedCollege;
          delete window.currentUser.assignedCollegeName;
          delete window.currentUser.assignedBranch;
          delete window.currentUser.assignedBranchName;
          if (typeof window.updateUserProfileUI === 'function') {
            try { window.updateUserProfileUI(); } catch (_) { }
          }
        }
      }
    } catch (e) {
      btn.style.setProperty('display', 'none', 'important');
    }
  }

  syncAdminBtn();
  window.addEventListener('auth-ready', syncAdminBtn);
  setTimeout(syncAdminBtn, 2000);

  // ── Dynamic Pricing Config ───────────────────────────────────────────────
  let localPricingConfig = { plans: {}, coupons: {} };

  function _getPricingApiBase() {
    if (window.SKM_API_BASE) return String(window.SKM_API_BASE).replace(/\/+$/, '');
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return (window.location.port === '5500' || window.location.port === '5501')
        ? 'http://localhost:3005'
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
    } catch (e) { }
    return headers;
  }

  window._apLoadPricing = async function () {
    try {
      let plans = null, coupons = null;

      // Primary: Direct Cloudflare D1 (always live, never stale Render cache)
      try {
        const sb = await getSB();
        const { data, error } = await sb.from('pricing_config').select('*').eq('id', 1).single();
        if (!error && data && data.plans) {
          plans = data.plans;
          coupons = data.coupons || {};
        }
      } catch (e) { }

      // Fallback: Cloudflare Worker /api/pricing-config
      if (!plans) {
        try {
          const cfBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
          const res = await fetch(`${cfBase}/api/pricing-config?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const d = await res.json();
            if (d && d.success) {
              plans = d.plans || d.config?.plans || null;
              coupons = d.coupons || d.config?.coupons || {};
            }
          }
        } catch (e) { }
      }

      if (plans) {
        localPricingConfig = { plans, coupons: coupons || {} };
        renderPricingConfig();
        if (typeof window._apPopulateGlobalPromo === 'function') window._apPopulateGlobalPromo();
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
        const expStr = hasExpiry ? ` • Expires: ${new Date(val.expiresAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';

        cHTML += `
                <div class="ap-item">
                    <div>
                        <div class="ap-title" style="margin-bottom:0.25rem; font-family: monospace; letter-spacing: 1px; color: #10b981;">${safeCode}${statusBadge}${nonExpBadge}${labelStr}</div>
                        <div class="ap-meta">${Number(discount)}% Discount${usesStr}${expStr}</div>
                    </div>
                    <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
                        <button class="apb" style="padding:.35rem .7rem;font-size:.75rem;background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.32);color:#34d399;" data-code="${safeCode}" onclick="window._apOpenCouponEdit(this.dataset.code)">📈 Extend Limit</button>
                        ${hasExpiry ? `<button class="apb" style="padding:.35rem .7rem;font-size:.75rem;background:rgba(214,184,124,0.14);border:1px solid rgba(214,184,124,0.32);color:#ebd5a7;" data-code="${safeCode}" onclick="window._apMakeCouponNonExpirable(this.dataset.code)">∞ Make Non-Expirable</button>` : ''}
                        <button class="apb" style="padding:.35rem .7rem;font-size:.75rem;background:rgba(147,197,253,0.12);border:1px solid rgba(147,197,253,0.28);color:#bfdbfe;" data-code="${safeCode}" onclick="window._apToggleSeasonalCoupon(this.dataset.code)">${isSeasonal ? 'Hide Offer' : 'Show Seasonal'}</button>
                        <button class="apb apb-no" style="padding:.35rem .7rem;font-size:.75rem" data-code="${safeCode}" onclick="window._apRemoveCoupon(this.dataset.code)">🗑 Remove</button>
                    </div>
                </div>`;
      }
    }
    cList.innerHTML = cHTML;
  }

  window._apOnPromoModeChange = function () {
    const mode = document.getElementById('gp-mode')?.value || 'free_plan';
    const dw = document.getElementById('gp-discount-wrap');
    if (dw) dw.style.display = mode === 'discount' ? 'block' : 'none';
    window._apPreviewGlobalPromo();
  };

  window._apOnPromoThemeChange = function () {
    const theme = document.getElementById('gp-theme')?.value || 'default';
    const cc = document.getElementById('gp-custom-colors');
    if (cc) cc.style.display = theme === 'custom' ? 'flex' : 'none';
    const fxSel = document.getElementById('gp-effect');
    const presetFxMap = {
      default: 'sparkles',
      diwali: 'fireworks',
      dussehra: 'petals',
      holi: 'holi',
      christmas: 'snow',
      monsoon: 'rain',
      exam_boost: 'confetti'
    };
    if (fxSel && presetFxMap[theme] && !window._gpSkipAutoEffect) {
      fxSel.value = presetFxMap[theme];
    }
    window._apPreviewGlobalPromo();
  };

  const FESTIVAL_COPY_TEMPLATES = {
    default: { badge: '⚡ FLASH ACCESS LIVE', title: 'Limited-Time Scholar PRO Unlocked!', sub: 'Enjoy full access to premium notes, AI tools & coding solutions.', cta: 'Explore Now →' },
    diwali: { badge: '🪔 DIWALI SPECIAL GIFT', title: 'Shubh Deepawali — Free PRO Unlocked!', sub: 'Celebrate Diwali with unlimited notes, PYQs & AI study tools.', cta: 'Claim Diwali Gift →' },
    dussehra: { badge: '🏹 DUSSEHRA FLASH OFFER', title: 'Victory Over Exams — PRO Unlocked!', sub: 'Full access unlocked for limited hours across all subjects.', cta: 'Start Studying →' },
    holi: { badge: '🎨 HOLI COLOR FEST', title: 'Splash of Knowledge — Free PRO Access!', sub: 'Unlock all premium notes & tools this Holi season.', cta: 'Claim Holi Offer →' },
    christmas: { badge: '❄️ WINTER HOLIDAY SPECIAL', title: 'Winter Break Gift — PRO Unlocked!', sub: 'Warm up your exam prep with unlimited access for limited time.', cta: 'Unwrap Access →' },
    monsoon: { badge: '🌧️ MONSOON STUDY BOOST', title: 'Rainy Day Pass — Free PRO Unlocked!', sub: 'Stay indoors & ace your semester with full PRO features.', cta: 'Open Notes →' },
    exam_boost: { badge: '🚀 EXAM NIGHT BOOSTER', title: 'Last-Minute Exam Prep — PRO Unlocked!', sub: 'Zero limits on PYQs, AI solutions & cheat sheets tonight.', cta: 'Ace Your Exam →' }
  };

  window._apFillFestivalCopy = function () {
    const theme = document.getElementById('gp-theme')?.value || 'default';
    const tpl = FESTIVAL_COPY_TEMPLATES[theme] || FESTIVAL_COPY_TEMPLATES.default;
    if (document.getElementById('gp-badge')) document.getElementById('gp-badge').value = tpl.badge;
    if (document.getElementById('gp-title')) document.getElementById('gp-title').value = tpl.title;
    if (document.getElementById('gp-sub')) document.getElementById('gp-sub').value = tpl.sub;
    if (document.getElementById('gp-cta')) document.getElementById('gp-cta').value = tpl.cta;
    window._apPreviewGlobalPromo(true);
  };

  function _apReadPromoForm() {
    const hours = Math.max(1, Number(document.getElementById('gp-hours')?.value || 24));
    const mediaUrl = (document.getElementById('gp-media-url')?.value || '').trim();
    const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl) || document.getElementById('gp-media-type')?.value === 'video';
    const startsAtVal = (document.getElementById('gp-starts-at')?.value || '').trim();
    return {
      enabled: true,
      mode: document.getElementById('gp-mode')?.value || 'free_plan',
      targetPlan: document.getElementById('gp-target')?.value || 'pro',
      discountPercent: Math.min(100, Math.max(1, Number(document.getElementById('gp-discount')?.value || 50))),
      durationHours: hours,
      displayStyle: document.getElementById('gp-display-style')?.value || 'banner',
      startsAt: startsAtVal ? new Date(startsAtVal).toISOString() : '',
      hideForPro: !!document.getElementById('gp-hide-pro')?.checked,
      themePreset: document.getElementById('gp-theme')?.value || 'default',
      bgEffect: document.getElementById('gp-effect')?.value || 'none',
      bgColor: document.getElementById('gp-bg-color')?.value || '#0f172a',
      accentColor: document.getElementById('gp-accent-color')?.value || '#38bdf8',
      textColor: document.getElementById('gp-text-color')?.value || '#f8fafc',
      mediaUrl,
      mediaType: isVideo ? 'video' : 'image',
      badgeText: (document.getElementById('gp-badge')?.value || '').trim(),
      titleText: (document.getElementById('gp-title')?.value || '').trim(),
      subtitleText: (document.getElementById('gp-sub')?.value || '').trim(),
      ctaText: (document.getElementById('gp-cta')?.value || '').trim()
    };
  }

  let _gpPreviewTimer = null;
  let _gpPreviewMode = 'card';

  window._apSetPromoPreviewMode = function (mode) {
    _gpPreviewMode = (mode === 'strip' || mode === 'mobile') ? mode : 'card';
    document.querySelectorAll('#gp-preview-mode-tabs [data-gpmode]').forEach(btn => {
      const active = btn.dataset.gpmode === _gpPreviewMode;
      btn.style.background = active ? 'rgba(56,189,248,0.18)' : '';
      btn.style.borderColor = active ? 'rgba(56,189,248,0.45)' : '';
      btn.style.color = active ? '#7dd3fc' : '';
    });
    const frame = document.getElementById('gp-live-preview-frame');
    if (frame) {
      frame.style.maxWidth = _gpPreviewMode === 'mobile' ? '390px' : '100%';
      frame.style.border = _gpPreviewMode === 'mobile' ? '1px dashed rgba(255,255,255,0.18)' : 'none';
      frame.style.padding = _gpPreviewMode === 'mobile' ? '8px' : '0';
    }
    window._apPreviewGlobalPromo(true);
  };

  window._apPreviewGlobalPromo = function (immediate) {
    clearTimeout(_gpPreviewTimer);
    const run = () => {
      const box = document.getElementById('gp-live-preview');
      if (!box) return;
      const formPromo = _apReadPromoForm();
      const dStyle = formPromo.displayStyle || 'banner';
      const opts = {
        preview: true,
        dismissible: true,
        topStrip: _gpPreviewMode === 'strip' && dStyle === 'banner',
        mobilePreview: _gpPreviewMode === 'mobile',
        floating: dStyle === 'floating',
        popCard: dStyle === 'pop_alert'
      };
      if (window.SKMPromoBanner && typeof window.SKMPromoBanner.renderPromoBanner === 'function') {
        window.SKMPromoBanner.renderPromoBanner(box, formPromo, opts);
      } else {
        import('/js/promo-banner.js?v=1.0').then(() => {
          if (window.SKMPromoBanner) window.SKMPromoBanner.renderPromoBanner(box, formPromo, opts);
        }).catch(() => { });
      }
    };
    if (immediate === true) run();
    else _gpPreviewTimer = setTimeout(run, 160);
  };

  window._apPopulateGlobalPromo = function () {
    const p = localPricingConfig?.plans?.__global_promo__;
    const badgeEl = document.getElementById('gp-status-badge');
    if (p) {
      if (document.getElementById('gp-mode')) document.getElementById('gp-mode').value = p.mode || 'free_plan';
      if (document.getElementById('gp-target')) document.getElementById('gp-target').value = p.targetPlan || 'pro';
      if (document.getElementById('gp-discount')) document.getElementById('gp-discount').value = p.discountPercent || 50;
      if (document.getElementById('gp-hours')) document.getElementById('gp-hours').value = p.durationHours || 24;
      if (document.getElementById('gp-display-style')) document.getElementById('gp-display-style').value = p.displayStyle || 'banner';
      if (document.getElementById('gp-hide-pro')) document.getElementById('gp-hide-pro').checked = !!p.hideForPro;
      if (document.getElementById('gp-starts-at')) {
        if (p.startsAt && new Date(p.startsAt).getTime() > Date.now()) {
          const d = new Date(p.startsAt);
          const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          document.getElementById('gp-starts-at').value = localIso;
        } else {
          document.getElementById('gp-starts-at').value = '';
        }
      }
      if (document.getElementById('gp-theme')) document.getElementById('gp-theme').value = p.themePreset || 'default';
      if (document.getElementById('gp-effect')) document.getElementById('gp-effect').value = p.bgEffect || 'none';
      if (document.getElementById('gp-bg-color') && p.bgColor) document.getElementById('gp-bg-color').value = p.bgColor;
      if (document.getElementById('gp-accent-color') && p.accentColor) document.getElementById('gp-accent-color').value = p.accentColor;
      if (document.getElementById('gp-text-color') && p.textColor) document.getElementById('gp-text-color').value = p.textColor;
      if (document.getElementById('gp-media-url')) document.getElementById('gp-media-url').value = p.mediaUrl || '';
      if (document.getElementById('gp-media-type')) document.getElementById('gp-media-type').value = p.mediaType || 'image';
      if (document.getElementById('gp-badge')) document.getElementById('gp-badge').value = p.badgeText || '';
      if (document.getElementById('gp-title')) document.getElementById('gp-title').value = p.titleText || '';
      if (document.getElementById('gp-sub')) document.getElementById('gp-sub').value = p.subtitleText || '';
      if (document.getElementById('gp-cta')) document.getElementById('gp-cta').value = p.ctaText || '';
    }
    if (badgeEl) {
      const now = Date.now();
      const scheduled = p && p.enabled && p.startsAt && new Date(p.startsAt).getTime() > now;
      const active = p && p.enabled && !scheduled && (!p.expiresAt || new Date(p.expiresAt).getTime() > now);
      badgeEl.textContent = scheduled ? 'SCHEDULED' : (active ? 'ACTIVE LIVE' : 'OFF');
      badgeEl.style.background = scheduled ? 'rgba(245,158,11,0.18)' : (active ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.06)');
      badgeEl.style.color = scheduled ? '#fbbf24' : (active ? '#34d399' : 'rgba(255,255,255,0.5)');
    }
    window._apOnPromoModeChange();
    window._gpSkipAutoEffect = true;
    window._apOnPromoThemeChange();
    window._gpSkipAutoEffect = false;
  };

  window._apUploadPromoMedia = async function (input) {
    const file = input?.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      alert('Max file size is 25MB.');
      return;
    }
    try {
      const headers = await _getAdminAuthHeaders(true);
      delete headers['Content-Type'];
      headers['Content-Type'] = file.type || 'application/octet-stream';
      const safeName = `promo_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const cfBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
      const res = await fetch(`${cfBase}/api/storage/upload?bucket=promo-banners&path=${encodeURIComponent(safeName)}`, {
        method: 'POST',
        headers,
        body: await file.arrayBuffer()
      });
      const data = await res.json();
      if (!res.ok || !data.publicUrl) throw new Error(data.error || 'Upload failed');
      document.getElementById('gp-media-url').value = data.publicUrl;
      document.getElementById('gp-media-type').value = file.type.startsWith('video/') ? 'video' : 'image';
      window._apPreviewGlobalPromo();
      if (window.showToast) window.showToast('✅ Banner media uploaded!', 'success');
    } catch (e) {
      alert('Upload failed: ' + (e.message || 'Error'));
    } finally {
      input.value = '';
    }
  };

  window._apActivateGlobalPromo = async function () {
    const promo = _apReadPromoForm();
    const now = Date.now();
    const startMs = promo.startsAt ? new Date(promo.startsAt).getTime() : now;
    const validStart = Number.isFinite(startMs) ? startMs : now;
    promo.startsAt = new Date(validStart).toISOString();
    promo.expiresAt = new Date(validStart + promo.durationHours * 3600 * 1000).toISOString();
    promo.updatedAt = now;
    if (!localPricingConfig.plans) localPricingConfig.plans = {};
    localPricingConfig.plans.__global_promo__ = promo;
    const ok = await window._apSavePricing();
    if (ok) {
      const syncedPromo = validStart <= now ? promo : null;
      if (window.SKMPromoBanner && typeof window.SKMPromoBanner.syncLocalPromo === 'function') {
        window.SKMPromoBanner.syncLocalPromo(syncedPromo);
      } else {
        try {
          if (syncedPromo) localStorage.setItem('skm_promo_cache_v1', JSON.stringify(syncedPromo));
          else localStorage.removeItem('skm_promo_cache_v1');
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel('skm_promo_sync');
            ch.postMessage({ type: 'sync', promo: syncedPromo });
            ch.close();
          }
        } catch (_) { }
      }
      window._apPopulateGlobalPromo();
      if (window.showToast) window.showToast(validStart > now ? `🗓️ Offer scheduled for ${promo.durationHours}h!` : `⚡ Global offer active for ${promo.durationHours}h!`, 'success');
    }
  };

  window._apStopGlobalPromo = async function () {
    if (!localPricingConfig.plans) localPricingConfig.plans = {};
    const prev = localPricingConfig.plans.__global_promo__ || {};
    localPricingConfig.plans.__global_promo__ = { ...prev, enabled: false, updatedAt: Date.now() };
    const ok = await window._apSavePricing();
    if (ok) {
      if (window.SKMPromoBanner && typeof window.SKMPromoBanner.syncLocalPromo === 'function') {
        window.SKMPromoBanner.syncLocalPromo(null);
      } else {
        try {
          localStorage.removeItem('skm_promo_cache_v1');
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel('skm_promo_sync');
            ch.postMessage({ type: 'sync', promo: null });
            ch.close();
          }
        } catch (_) { }
      }
      window._apPopulateGlobalPromo();
      if (window.showToast) window.showToast('Global offer stopped.', 'info');
    }
  };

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
      // Primary: Save directly to Cloudflare D1 (updates D1 + clears pricing_config_v1 KV cache)
      const sb = await getSB();
      const { error } = await sb.from('pricing_config').upsert({
        id: 1,
        plans: localPricingConfig.plans,
        coupons: localPricingConfig.coupons
      });
      if (error) throw new Error(error.message || 'Failed to save pricing configuration');

      // Best-effort background sync to Render (non-blocking)
      try {
        const u = getCurrentUser();
        if (u && (u.uid || u.id)) {
          _getAdminAuthHeaders(true).then((headers) => {
            fetch(`${_getPricingApiBase()}/api/admin/pricing-config`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                plans: localPricingConfig.plans,
                coupons: localPricingConfig.coupons
              })
            }).catch(() => { });
          }).catch(() => { });
        }
      } catch (_) { }

      // Broadcast instant update across open tabs / dashboard modules
      try {
        localStorage.setItem('skm_pricing_sync_ts', String(Date.now()));
        window.dispatchEvent(new CustomEvent('pricing-config-updated', { detail: localPricingConfig }));
      } catch (e) { }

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

  function _toLocalDatetimeInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  window._apOpenCouponEdit = function (code) {
    const modal = document.getElementById('ap-coupon-edit-modal');
    if (!modal || !localPricingConfig.coupons || localPricingConfig.coupons[code] === undefined) return;
    const raw = localPricingConfig.coupons[code];
    const isObj = typeof raw === 'object' && raw !== null;
    const discount = isObj ? Number(raw.discount || 0) : Number(raw || 0);
    const uses = isObj ? Number(raw.uses || 0) : 0;
    const maxUses = (isObj && raw.maxUses) ? Number(raw.maxUses) : '';
    const label = (isObj && raw.label) ? String(raw.label) : '';
    const expiresAt = (isObj && raw.expiresAt) ? raw.expiresAt : null;

    document.getElementById('ap-cpn-e-code').value = code;
    document.getElementById('ap-cpn-e-title').textContent = `Extend Limit · ${code}`;
    document.getElementById('ap-cpn-e-code-lbl').textContent = code;
    document.getElementById('ap-cpn-e-uses-lbl').textContent = maxUses ? `${uses} / ${maxUses}` : `${uses} / Unlimited`;
    document.getElementById('ap-cpn-e-discount').value = discount;
    document.getElementById('ap-cpn-e-label').value = label;
    document.getElementById('ap-cpn-e-maxuses').value = maxUses;
    document.getElementById('ap-cpn-e-resetuses').checked = false;

    const noExp = !expiresAt;
    const noExpChk = document.getElementById('ap-cpn-e-noexp');
    const expInp = document.getElementById('ap-cpn-e-expiry');
    noExpChk.checked = noExp;
    expInp.disabled = noExp;
    expInp.value = noExp ? '' : _toLocalDatetimeInput(expiresAt);

    const fb = document.getElementById('ap-cpn-e-fb');
    if (fb) fb.textContent = '';
    modal.classList.add('open');
  };

  window._apCloseCouponEdit = function () {
    document.getElementById('ap-coupon-edit-modal')?.classList.remove('open');
  };

  window._apBumpCouponUses = function (delta) {
    const inp = document.getElementById('ap-cpn-e-maxuses');
    const code = document.getElementById('ap-cpn-e-code')?.value;
    const curObj = (code && localPricingConfig.coupons) ? localPricingConfig.coupons[code] : null;
    const usedNow = (curObj && typeof curObj === 'object') ? Number(curObj.uses || 0) : 0;
    const currentMax = parseInt(inp?.value || '', 10);
    const base = (!isNaN(currentMax) && currentMax > 0) ? Math.max(currentMax, usedNow) : usedNow;
    if (inp) inp.value = base + Number(delta || 1);
  };

  window._apSetCouponUnlimited = function () {
    const inp = document.getElementById('ap-cpn-e-maxuses');
    if (inp) inp.value = '';
  };

  window._apBumpCouponDays = function (days) {
    const noExpChk = document.getElementById('ap-cpn-e-noexp');
    const expInp = document.getElementById('ap-cpn-e-expiry');
    if (!expInp) return;
    if (noExpChk) noExpChk.checked = false;
    expInp.disabled = false;
    const curMs = expInp.value ? new Date(expInp.value).getTime() : 0;
    const baseMs = Math.max(Date.now(), isNaN(curMs) ? 0 : curMs);
    const nextDate = new Date(baseMs + Number(days || 1) * 24 * 60 * 60 * 1000);
    expInp.value = _toLocalDatetimeInput(nextDate.toISOString());
  };

  window._apSaveCouponLimit = async function () {
    const code = document.getElementById('ap-cpn-e-code')?.value;
    if (!code || !localPricingConfig.coupons || localPricingConfig.coupons[code] === undefined) return;
    const discount = parseFloat(document.getElementById('ap-cpn-e-discount')?.value);
    const label = (document.getElementById('ap-cpn-e-label')?.value || '').trim();
    const maxUsesRaw = (document.getElementById('ap-cpn-e-maxuses')?.value || '').trim();
    const maxUses = maxUsesRaw ? parseInt(maxUsesRaw, 10) : null;
    const resetUses = !!document.getElementById('ap-cpn-e-resetuses')?.checked;
    const noExp = !!document.getElementById('ap-cpn-e-noexp')?.checked;
    const expVal = (!noExp ? document.getElementById('ap-cpn-e-expiry')?.value : '') || '';
    const fb = document.getElementById('ap-cpn-e-fb');
    const btn = document.getElementById('ap-cpn-e-save');

    const showErr = (m) => { if (fb) { fb.style.color = '#f87171'; fb.textContent = m; } };
    if (isNaN(discount) || discount <= 0 || discount > 100) return showErr('Discount must be between 1% and 100%.');
    if (maxUses !== null && (isNaN(maxUses) || maxUses < 1)) return showErr('Max Uses must be at least 1, or leave blank for Unlimited.');
    if (!noExp && !expVal) return showErr('Pick an expiry date/time or check Non-Expirable.');

    const existing = localPricingConfig.coupons[code];
    const isObj = typeof existing === 'object' && existing !== null;
    const prevUses = isObj ? Number(existing.uses || 0) : 0;
    const prevSeasonal = isObj ? !!existing.isSeasonal : false;

    const updatedObj = {
      discount,
      uses: resetUses ? 0 : prevUses,
      isSeasonal: prevSeasonal,
      expiresAt: noExp ? null : new Date(expVal).toISOString()
    };
    if (maxUses !== null) updatedObj.maxUses = maxUses;
    if (label) updatedObj.label = label;

    localPricingConfig.coupons[code] = updatedObj;
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    const ok = await window._apSavePricing();
    if (btn) { btn.disabled = false; btn.textContent = 'Save Extended Limit'; }

    if (ok) {
      window._apCloseCouponEdit();
      renderPricingConfig();
    } else {
      showErr('Failed to save coupon limit.');
    }
  };

  let allSubs = [];
  let subSummaryCache = null;
  let _apSubsLoadInFlight = null;
  const _apExpandedSubUids = new Set();

  function _getSubActiveState(r) {
    const planId = String(r.active_plan_id || r.plan_id || 'free').toLowerCase();
    const expMs = r.plan_expiry ? new Date(r.plan_expiry).getTime() : null;
    const isActive = planId !== 'free' && (!expMs || expMs > Date.now());
    const daysLeft = (isActive && expMs) ? Math.max(0, Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000))) : null;
    const isExpiringSoon = Boolean(isActive && daysLeft !== null && daysLeft <= 7);
    return { planId, expMs, isActive, daysLeft, isExpiringSoon };
  }

  function _renderSubKpis(summary, rows) {
    const el = document.getElementById('ap-subs-kpis');
    if (!el) return;
    const s = summary || {};
    const rev = Number(s.totalRevenueRupees ?? rows.reduce((acc, r) => acc + Number(r.total_paid ?? r.amount ?? 0), 0));
    const revStr = rev.toFixed(2).replace(/\.00$/, '');
    const activeCnt = s.activeSubscriptions ?? rows.filter(r => _getSubActiveState(r).isActive).length;
    const expSoon = s.expiringSoon ?? 0;
    const paidCnt = s.paidPayments ?? rows.reduce((acc, r) => acc + (Array.isArray(r.transactions) ? r.transactions.filter(t => Number(t.amount) > 0).length : (Number(r.amount) > 0 ? 1 : 0)), 0);
    const coupCnt = s.couponActivations ?? rows.reduce((acc, r) => acc + (Array.isArray(r.transactions) ? r.transactions.filter(t => t.type === 'coupon').length : (r.type === 'coupon' ? 1 : 0)), 0);
    const grantCnt = s.grantCount ?? rows.filter(r => r.type === 'grant' && r.active_plan_id !== 'free').length;

    el.innerHTML = `
      <div class="ap-sub-kpi">
        <span class="ap-sub-kpi-lbl">Verified Revenue</span>
        <span class="ap-sub-kpi-val" style="color:#34d399;">₹${escapeHtml(revStr)}</span>
        <span class="ap-sub-kpi-sub">${paidCnt} paid transaction${paidCnt === 1 ? '' : 's'} · ${rows.length} user${rows.length === 1 ? '' : 's'}</span>
      </div>
      <div class="ap-sub-kpi">
        <span class="ap-sub-kpi-lbl">Active Members</span>
        <span class="ap-sub-kpi-val" style="color:#c4b5fd;">${activeCnt}</span>
        <span class="ap-sub-kpi-sub">Pro: ${s.proActive ?? '—'} · Arena: ${s.arenaActive ?? '—'}</span>
      </div>
      <div class="ap-sub-kpi">
        <span class="ap-sub-kpi-lbl">Expiring ≤ 7 Days</span>
        <span class="ap-sub-kpi-val" style="color:${expSoon > 0 ? '#fbbf24' : '#e2e8f0'};">${expSoon}</span>
        <span class="ap-sub-kpi-sub">${expSoon > 0 ? 'Needs renewal follow-up' : 'All memberships healthy'}</span>
      </div>
      <div class="ap-sub-kpi">
        <span class="ap-sub-kpi-lbl">Coupons &amp; Grants</span>
        <span class="ap-sub-kpi-val">${coupCnt + grantCnt}</span>
        <span class="ap-sub-kpi-sub">100% Coupons: ${coupCnt} · Active Grants: ${grantCnt}</span>
      </div>
    `;
  }

  function _getFilteredSubs() {
    const q = (document.getElementById('ap-sub-search')?.value || '').trim().toLowerCase();
    const filter = document.getElementById('ap-sub-filter')?.value || 'all';
    const base = Array.isArray(allSubs) ? allSubs : [];

    return base.filter(r => {
      const st = _getSubActiveState(r);
      const txs = Array.isArray(r.transactions) ? r.transactions : [];
      const hasPaidMoney = Number(r.total_paid ?? r.amount ?? 0) > 0 || txs.some(t => Number(t.amount) > 0);
      const hasCoupon = r.type === 'coupon' || txs.some(t => t.type === 'coupon');

      if (filter === 'active' && !st.isActive) return false;
      if (filter === 'expiring' && !st.isExpiringSoon) return false;
      if (filter === 'inactive' && st.isActive) return false;
      if (filter === 'paid' && !hasPaidMoney) return false;
      if (filter === 'coupon' && !hasCoupon) return false;
      if (filter === 'grant' && r.type !== 'grant') return false;
      if (filter === 'pro' && !String(r.active_plan_id || r.plan_id || '').toLowerCase().startsWith('pro')) return false;
      if (filter === 'coding_arena' && !String(r.active_plan_id || r.plan_id || '').toLowerCase().startsWith('coding_arena')) return false;

      if (!q) return true;
      const txParts = txs.flatMap(t => [
        t.plan_id, t.razorpay_payment_id, t.razorpay_order_id, t.phone,
        t.invoice?.invoiceNumber, t.invoice?.paymentMethod, t.invoice?.bankRef
      ]);
      const haystack = [
        r.uid, r.name, r.email, r.phone, r.plan_id, r.active_plan_id,
        r.razorpay_payment_id, r.razorpay_order_id,
        r.invoice?.invoiceNumber, r.invoice?.paymentMethod, r.invoice?.bankRef,
        ...txParts
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  window._apToggleSubDetails = function (uid) {
    if (!uid) return;
    if (_apExpandedSubUids.has(uid)) _apExpandedSubUids.delete(uid);
    else _apExpandedSubUids.add(uid);
    const mainRow = document.getElementById(`ap-sub-main-${uid}`);
    const detRow = document.getElementById(`ap-sub-exp-${uid}`);
    const chev = document.getElementById(`ap-sub-chev-${uid}`);
    const isOpen = _apExpandedSubUids.has(uid);
    if (mainRow) mainRow.classList.toggle('has-open-details', isOpen);
    if (detRow) detRow.classList.toggle('open', isOpen);
    if (chev) chev.classList.toggle('open', isOpen);
  };

  window._apFilterSubs = function () {
    window._apRenderSubs(_getFilteredSubs());
  };

  window._apSearchSubs = function () {
    window._apFilterSubs();
  };

  function _buildSubsFromD1(usersData, paymentsData) {
    const rejectedStatuses = new Set(['failed', 'fail', 'cancelled', 'canceled', 'error', 'refunded', 'pending', 'created', 'attempted']);
    const nowMs = Date.now();
    const userByUid = new Map();
    const userByEmail = new Map();
    (usersData || []).forEach(u => {
      if (!u) return;
      const uid = u.uid || u.id;
      if (uid) userByUid.set(uid, u);
      if (u.email) userByEmail.set(String(u.email).trim().toLowerCase(), u);
    });

    const validPayments = (paymentsData || []).filter(pay => {
      if (!pay) return false;
      const st = String(pay.status || 'success').trim().toLowerCase();
      if (rejectedStatuses.has(st)) return false;
      const pid = String(pay.plan_id || '').trim().toLowerCase();
      if (!pid || pid === 'free') return false;
      const rzpPayId = String(pay.razorpay_payment_id || '').trim();
      const amt = Number(Number(pay.amount_paid || 0).toFixed(2));
      if (amt <= 0 && !rzpPayId.startsWith('coupon_')) return false;
      return true;
    });

    const userMap = new Map();
    let totalRevenueRupees = 0;
    let paidPayments = 0;
    let couponActivations = 0;

    validPayments.forEach(pay => {
      const emailLower = pay.user_email ? String(pay.user_email).trim().toLowerCase() : '';
      const matchedUser = (pay.firebase_uid && userByUid.get(pay.firebase_uid)) || (emailLower && userByEmail.get(emailLower)) || null;
      const uid = pay.firebase_uid || matchedUser?.uid || emailLower || `pay-${pay.id}`;
      const amt = Number(Number(pay.amount_paid || 0).toFixed(2));
      const rzpPayId = String(pay.razorpay_payment_id || '').trim();
      const isCoupon = rzpPayId.startsWith('coupon_');
      const txType = isCoupon ? 'coupon' : 'payment';
      const txDate = pay.created_at || new Date().toISOString();
      const statusUpper = String(pay.status || 'success').toUpperCase();
      const invNum = `SKM-${String(pay.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || Date.now().toString(36).toUpperCase()}`;
      const invoice = {
        invoiceNumber: invNum,
        planLabel: String(pay.plan_id || '').toUpperCase(),
        paymentMethod: isCoupon ? '100% Promo Coupon' : 'Razorpay Online',
        customerName: matchedUser?.full_name || pay.user_name || '',
        customerEmail: matchedUser?.email || pay.user_email || '',
        customerPhone: '',
        bankRef: ''
      };

      totalRevenueRupees += amt;
      if (amt > 0) paidPayments++;
      if (isCoupon) couponActivations++;

      const txObj = {
        id: `pay-${pay.id}`,
        payment_id: pay.id,
        plan_id: pay.plan_id,
        amount: amt,
        currency: 'INR',
        status: statusUpper,
        type: txType,
        date: txDate,
        razorpay_payment_id: rzpPayId || null,
        razorpay_order_id: pay.razorpay_order_id || null,
        phone: null,
        invoice
      };

      if (!userMap.has(uid)) {
        userMap.set(uid, {
          id: `user-${uid}`,
          uid,
          name: matchedUser?.full_name || matchedUser?.name || pay.user_name || 'Unknown User',
          email: matchedUser?.email || pay.user_email || 'N/A',
          phone: null,
          created: matchedUser?.created_at || null,
          lastSeen: matchedUser?.updated_at || null,
          active_plan_id: matchedUser?.plan_id || 'free',
          plan_id: pay.plan_id,
          plan_expiry: matchedUser?.plan_expiry || null,
          amount: amt,
          total_paid: amt,
          payment_count: 1,
          currency: 'INR',
          status: statusUpper,
          date: txDate,
          type: txType,
          payment_id: pay.id,
          razorpay_payment_id: rzpPayId || null,
          razorpay_order_id: pay.razorpay_order_id || null,
          invoice,
          transactions: [txObj]
        });
      } else {
        const entry = userMap.get(uid);
        entry.transactions.push(txObj);
        entry.total_paid = Number((entry.total_paid + amt).toFixed(2));
        entry.payment_count += 1;
        if (new Date(txDate) > new Date(entry.date)) {
          entry.plan_id = pay.plan_id;
          entry.amount = amt;
          entry.status = statusUpper;
          entry.date = txDate;
          entry.type = txType;
          entry.payment_id = pay.id;
          entry.razorpay_payment_id = rzpPayId || null;
          entry.razorpay_order_id = pay.razorpay_order_id || null;
          entry.invoice = invoice;
        } else if (entry.type === 'coupon' && txType === 'payment') {
          entry.type = 'payment';
        }
      }
    });

    // ONLY include active non-free granted plans (never show free/expired users with no payment!)
    let grantCount = 0;
    (usersData || []).forEach(u => {
      if (!u) return;
      const uid = u.uid || u.id;
      if (!uid || userMap.has(uid)) return;
      const pid = String(u.plan_id || 'free').trim().toLowerCase();
      if (!pid || pid === 'free') return;
      const expMs = u.plan_expiry ? new Date(u.plan_expiry).getTime() : null;
      const isGrantActive = !expMs || (!isNaN(expMs) && expMs > nowMs);
      if (!isGrantActive) return;

      grantCount++;
      userMap.set(uid, {
        id: `user-${uid}`,
        uid,
        name: u.full_name || u.name || 'Unknown User',
        email: u.email || 'N/A',
        phone: null,
        created: u.created_at || null,
        lastSeen: u.updated_at || null,
        active_plan_id: u.plan_id,
        plan_id: u.plan_id,
        plan_expiry: u.plan_expiry || null,
        amount: 0,
        total_paid: 0,
        payment_count: 0,
        currency: 'INR',
        status: 'ACTIVE',
        date: u.updated_at || u.created_at || u.plan_expiry || new Date().toISOString(),
        type: 'grant',
        payment_id: null,
        razorpay_payment_id: null,
        razorpay_order_id: null,
        invoice: null,
        transactions: []
      });
    });

    const rows = Array.from(userMap.values()).map(u => {
      u.transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
      return u;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));

    let activeSubscriptions = 0;
    let proActive = 0;
    let arenaActive = 0;
    let expiringSoon = 0;
    rows.forEach(r => {
      const st = _getSubActiveState(r);
      if (st.isActive) {
        activeSubscriptions++;
        if (st.planId.startsWith('pro')) proActive++;
        else if (st.planId.startsWith('coding_arena')) arenaActive++;
        if (st.isExpiringSoon) expiringSoon++;
      }
    });

    return {
      users: rows,
      summary: {
        totalRevenueRupees: Number(totalRevenueRupees.toFixed(2)),
        paidPayments,
        couponActivations,
        grantCount,
        activeSubscriptions,
        proActive,
        arenaActive,
        expiringSoon
      }
    };
  }

  window._apLoadSubscriptions = async function (force = false) {
    const list = document.getElementById('ap-subs-list');
    if (!list) return;
    if (_apSubsLoadInFlight && !force) return _apSubsLoadInFlight;

    if (force || allSubs.length === 0) {
      list.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Loading subscriptions…</p></div>`;
    }

    _apSubsLoadInFlight = (async () => {
      try {
        const apiUrl = _getPricingApiBase();
        const headers = await _getAdminAuthHeaders(false);
        if (!headers['Authorization']) {
          throw new Error('Admin authentication token unavailable. Please refresh or sign in again.');
        }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
        let data = null;
        try {
          const res = await fetch(`${apiUrl}/api/admin/subscriptions?_t=${Date.now()}`, {
            headers,
            cache: 'no-store',
            signal: ctrl ? ctrl.signal : undefined
          });
          const j = await res.json().catch(() => ({}));
          if (res.ok && j.success) data = j;
        } catch (_) {
        } finally {
          if (timer) clearTimeout(timer);
        }

        if (!data) {
          // Direct Cloudflare D1 fallback (strictly mirrors /api/admin/subscriptions — NO free users without payments!)
          const sb = await getSB();
          const [uRes, pRes] = await Promise.all([
            sb.from('users').select('uid,email,full_name,plan_id,plan_status,plan_expiry,created_at,updated_at').limit(1000),
            sb.from('payment_logs').select('*').order('created_at', { ascending: false }).limit(1000)
          ]);
          if (uRes.error) throw new Error(uRes.error.message || 'Failed to load users from D1');
          if (pRes.error) throw new Error(pRes.error.message || 'Failed to load payment logs from D1');
          const built = _buildSubsFromD1(uRes.data || [], pRes.data || []);
          allSubs = built.users;
          subSummaryCache = built.summary;
        } else {
          allSubs = Array.isArray(data.users) ? data.users : [];
          subSummaryCache = data.summary || null;
        }
        _renderSubKpis(subSummaryCache, allSubs);
        window._apFilterSubs();
      } catch (e) {
        const msg = e?.name === 'AbortError'
          ? 'Request timed out (backend may still be waking up). Click Refresh to retry.'
          : (e.message || 'Failed to load subscriptions.');
        list.innerHTML = `<div class="ap-err">⚠️ ${escapeHtml(msg)} <button type="button" class="ap-sub-btn-sec" style="margin-left:0.6rem;" onclick="window._apLoadSubscriptions(true)">↻ Retry</button></div>`;
      } finally {
        _apSubsLoadInFlight = null;
      }
    })();

    return _apSubsLoadInFlight;
  };

  window._apCopySubUid = function (uid, btn) {
    if (!uid || !navigator.clipboard) return;
    navigator.clipboard.writeText(uid).then(() => {
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = prev; }, 1200);
      }
    }).catch(() => { });
  };

  window._apRenderSubs = function (rows) {
    const list = document.getElementById('ap-subs-list');
    if (!list) return;
    if (!rows || rows.length === 0) {
      list.innerHTML = `<div class="ap-empty">No matching subscriptions or payments found</div>`;
      return;
    }

    let html = `
        <div class="ap-sub-table-wrap" style="overflow-x:auto; margin-top: 0.75rem; border-radius: 12px; border: 1px solid rgba(255,255,255,0.08); background: #040406;">
            <table class="ap-sub-table" style="width:100%; border-collapse:collapse; text-align:left; font-size:0.82rem; color: #e4e4e7;">
                <thead>
                    <tr style="border-bottom:1px solid rgba(255,255,255,0.08); background: #09090c; color:#71717a; font-weight:700; text-transform:uppercase; font-size:0.72rem; letter-spacing:0.04em;">
                        <th style="padding:0.85rem 1rem;">User Details</th>
                        <th style="padding:0.85rem 1rem;">Plan Status</th>
                        <th style="padding:0.85rem 1rem;">Payment &amp; Gateway</th>
                        <th style="padding:0.85rem 1rem;">Date &amp; Time</th>
                        <th style="padding:0.85rem 1rem; text-align:right;">Controls</th>
                    </tr>
                </thead>
                <tbody>
        `;

    html += rows.map((r) => {
      const st = _getSubActiveState(r);
      const txs = Array.isArray(r.transactions) ? r.transactions : [];
      const txCount = r.payment_count ?? txs.length;
      const totalPaid = Number(r.total_paid ?? r.amount ?? 0);
      const isExpanded = _apExpandedSubUids.has(r.uid);

      const statusBadge = st.isExpiringSoon
        ? `<span class="ap-tag" style="background:rgba(245,158,11,0.16);color:#fbbf24;border:1px solid rgba(245,158,11,0.35);font-size:0.65rem;padding:2px 6px;border-radius:4px;font-weight:700;">EXPIRING (${st.daysLeft}d)</span>`
        : (st.isActive
          ? `<span class="ap-tag" style="background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3);font-size:0.65rem;padding:2px 6px;border-radius:4px;font-weight:700;">ACTIVE${st.daysLeft !== null ? ` · ${st.daysLeft}d` : ''}</span>`
          : `<span class="ap-tag" style="background:rgba(255,255,255,0.05);color:rgba(255,255,255,0.45);border:1px solid rgba(255,255,255,0.12);font-size:0.65rem;padding:2px 6px;border-radius:4px;font-weight:700;">INACTIVE</span>`);

      const planDisplay = `<strong style="color:#a78bfa; font-weight:700;">${escapeHtml(String(r.active_plan_id || 'free').toUpperCase())}</strong> ${statusBadge}`;
      const expiryDisplay = r.plan_expiry && st.isActive
        ? `<div style="font-size:0.71rem;color:rgba(255,255,255,0.48);margin-top:0.25rem;">Valid until ${escapeHtml(new Date(r.plan_expiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))}</div>`
        : (r.plan_expiry && !st.isActive && r.active_plan_id !== 'free'
          ? `<div style="font-size:0.71rem;color:rgba(248,113,113,0.75);margin-top:0.25rem;">Expired ${escapeHtml(new Date(r.plan_expiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))}</div>`
          : '');

      let transactionText = `<span style="color:rgba(255,255,255,0.5);font-size:0.76rem;">🎁 Active Admin Grant</span>`;
      if (txCount > 0) {
        const latestMethod = r.invoice?.paymentMethod || (r.type === 'coupon' ? '100% Promo Coupon' : 'Razorpay Online');
        const totalLabel = totalPaid > 0
          ? `<span style="color:#34d399;font-weight:800;font-size:0.92rem;">₹${escapeHtml(String(totalPaid))}</span>`
          : `<span style="color:#93c5fd;font-weight:700;font-size:0.86rem;">₹0</span>`;
        const txnCountBadge = `<span style="background:rgba(139,92,246,.16);color:#ddd6fe;border:1px solid rgba(139,92,246,.3);padding:1px 6px;border-radius:999px;font-size:0.68rem;font-weight:700;">${txCount} txn${txCount === 1 ? '' : 's'}</span>`;
        transactionText = `
          <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">${totalLabel} ${txnCountBadge}</div>
          <div style="font-size:0.7rem;color:rgba(255,255,255,0.55);margin-top:3px;">Latest: ${escapeHtml(latestMethod)}${r.invoice?.invoiceNumber ? ` · <span style="font-family:monospace;color:#c4b5fd;">${escapeHtml(r.invoice.invoiceNumber)}</span>` : ''}</div>
        `;
      }

      const safeUid = escapeHtml(r.uid || '');
      const hasReceipt = txCount > 0 && (r.invoice || r.razorpay_payment_id);

      const txHistoryHtml = txs.length > 0
        ? `
          <div class="ap-sub-tx-wrap">
            <table class="ap-sub-tx-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Plan Tier</th>
                  <th>Amount</th>
                  <th>Payment Mode &amp; UTR</th>
                  <th>Invoice / IDs</th>
                  <th style="text-align:right;">Receipt</th>
                </tr>
              </thead>
              <tbody>
                ${txs.map((t, txIdx) => {
          const inv = t.invoice || {};
          const tMethod = inv.paymentMethod || (t.type === 'coupon' ? '100% Promo Coupon' : 'Razorpay Online');
          return `
                    <tr>
                      <td style="white-space:nowrap;">${escapeHtml(new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))} <span style="opacity:.6;">${escapeHtml(new Date(t.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }))}</span></td>
                      <td><strong>${escapeHtml(inv.planLabel || String(t.plan_id || '').toUpperCase())}</strong></td>
                      <td><strong style="color:${Number(t.amount) > 0 ? '#34d399' : '#93c5fd'};">₹${escapeHtml(String(t.amount ?? 0))}</strong></td>
                      <td>
                        <div>${escapeHtml(tMethod)}</div>
                        ${inv.bankRef ? `<div style="font-family:monospace;font-size:0.68rem;color:rgba(255,255,255,0.55);">UTR: ${escapeHtml(inv.bankRef)}</div>` : ''}
                      </td>
                      <td style="font-family:monospace;font-size:0.7rem;">
                        ${inv.invoiceNumber ? `<div style="color:#c4b5fd;">${escapeHtml(inv.invoiceNumber)}</div>` : ''}
                        <div style="opacity:.65;">${escapeHtml(t.razorpay_payment_id || t.razorpay_order_id || '—')}</div>
                      </td>
                      <td style="text-align:right;">
                        <button type="button" class="ap-sub-act pri" onclick="window._apViewAdminReceipt('${safeUid}', ${txIdx})">📄 Receipt</button>
                      </td>
                    </tr>
                  `;
        }).join('')}
              </tbody>
            </table>
          </div>
        `
        : `<div style="font-size:0.76rem;color:rgba(255,255,255,0.5);padding:0.4rem 0.2rem;">Active subscription granted directly by Admin (no payment charge recorded).</div>`;

      return `
                <tr class="ap-sub-main-row ${isExpanded ? 'has-open-details' : ''}" id="ap-sub-main-${safeUid}" style="border-bottom:1px solid rgba(255,255,255,0.06); background:#060608; transition: background 0.18s;" onmouseover="this.style.background='#0d0d12'" onmouseout="this.style.background='#060608'">
                    <td style="padding:0.85rem 1rem;">
                        <div class="ap-title" id="ap-name-${safeUid}" style="font-size:0.92rem;font-weight:700;color:#fff;margin-bottom:0.2rem">${escapeHtml(r.name || 'Unknown User')}</div>
                        <div style="font-size:0.74rem;color:rgba(255,255,255,0.55);display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">
                            <span id="ap-email-${safeUid}">📧 ${escapeHtml(r.email || 'N/A')}</span>
                            ${r.phone ? `<span style="color:#6ee7b7;">📱 ${escapeHtml(r.phone)}</span>` : ''}
                        </div>
                        <div style="font-family:monospace;font-size:0.68rem;color:rgba(255,255,255,0.4);margin-top:3px;">
                            ${safeUid.slice(0, 18)}${safeUid.length > 18 ? '…' : ''}
                            <button type="button" class="ap-sub-copy" onclick="window._apCopySubUid('${safeUid}', this)">Copy UID</button>
                        </div>
                    </td>
                    <td data-label="Plan Status" style="padding:0.85rem 1rem;">
                        <div>${planDisplay}</div>
                        ${expiryDisplay}
                        ${(Array.isArray(r.queued_plans) && r.queued_plans.length) ? r.queued_plans.map(q => {
        const qLabel = q.tier === 'pro' ? 'PRO' : 'ARENA';
        const qStart = q.startsAt ? new Date(q.startsAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '';
        const qEnd = q.endsAt ? new Date(q.endsAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        return `<div style="margin-top:5px;display:inline-flex;align-items:center;gap:4px;font-size:0.66rem;font-weight:700;color:#60a5fa;background:rgba(96,165,250,0.12);border:1px solid rgba(96,165,250,0.3);padding:2px 7px;border-radius:6px;white-space:nowrap;">◷ QUEUED · ${qLabel} · ${Number(q.durationDays || 0)}d${qEnd ? ` (${escapeHtml(qStart)} → ${escapeHtml(qEnd)})` : ''}</div>`;
      }).join('') : ''}
                    </td>
                    <td data-label="Payment &amp; Gateway" style="padding:0.85rem 1rem;">
                        ${transactionText}
                    </td>
                    <td data-label="Latest Activity" style="padding:0.85rem 1rem; color:rgba(255,255,255,0.6); font-size:0.76rem; white-space:nowrap;">
                        ${escapeHtml(new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))} <span style="opacity:0.65;">${escapeHtml(new Date(r.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }))}</span>
                    </td>
                    <td style="padding:0.85rem 1rem; text-align:right;">
                        <div class="ap-sub-act-row">
                          <button type="button" class="ap-sub-act" onclick="window._apToggleSubDetails('${safeUid}')">
                            <span id="ap-sub-chev-${safeUid}" class="ap-sub-chevron ${isExpanded ? 'open' : ''}">▾</span> Details
                          </button>
                          ${hasReceipt ? `<button type="button" class="ap-sub-act pri" onclick="window._apViewAdminReceipt('${safeUid}', 0)">📄 Receipt</button>` : ''}
                          ${st.isActive ? `
                            <button type="button" class="ap-sub-act ok" onclick="window._apQuickExtendSub('${safeUid}','${escapeHtml(st.planId)}',30)">+30d</button>
                            <button type="button" class="ap-sub-act" onclick="window._apOpenSubModal('${safeUid}','extend','${escapeHtml(st.planId)}')">⚙ Manage</button>
                            <button type="button" class="ap-sub-act no" onclick="window._apUpdateSub('${safeUid}','cancel')">Cancel</button>
                          ` : `
                            <button type="button" class="ap-sub-act ok" onclick="window._apOpenSubModal('${safeUid}','grant','pro')">+ Grant Plan</button>
                          `}
                        </div>
                    </td>
                </tr>
                <tr id="ap-sub-exp-${safeUid}" class="ap-sub-details-row ${isExpanded ? 'open' : ''}">
                  <td colspan="5" style="padding:0;">
                    <div class="ap-sub-exp-box">
                      <div class="ap-sub-profile-grid">
                        <div class="ap-sub-kv"><span>Full User &amp; UID</span><strong>${escapeHtml(r.name || 'Unknown')} (${safeUid})</strong></div>
                        <div class="ap-sub-kv"><span>Email &amp; Mobile</span><strong>${escapeHtml(r.email || 'N/A')} ${r.phone ? `· ${escapeHtml(r.phone)}` : ''}</strong></div>
                        <div class="ap-sub-kv"><span>Total Verified Spend</span><strong style="color:#34d399;">₹${escapeHtml(String(totalPaid))} (${txCount} txn${txCount === 1 ? '' : 's'})</strong></div>
                        <div class="ap-sub-kv"><span>Account / Last Sign-In</span><strong>${r.lastSeen ? escapeHtml(new Date(r.lastSeen).toLocaleDateString('en-IN')) : '—'} ${r.created ? `(Joined ${escapeHtml(new Date(r.created).toLocaleDateString('en-IN'))})` : ''}</strong></div>
                      </div>
                      ${txHistoryHtml}
                    </div>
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
              document.querySelectorAll(`[id="ap-name-${CSS.escape(r.uid)}"]`).forEach(el => { el.textContent = name; });
            }
            if (email) {
              r.email = email;
              document.querySelectorAll(`[id="ap-email-${CSS.escape(r.uid)}"]`).forEach(el => { el.textContent = `📧 ${email}`; });
            }
          }
        } catch (err) {
          console.warn("Client-side fallback profile load failed for:", r.uid, err);
        }
      }
    });
  };

  window._apOpenSubModal = function (uid = '', defaultAction = 'grant', defaultPlan = 'pro') {
    const modal = document.getElementById('ap-sub-manage-modal');
    if (!modal) return;
    const targetInp = document.getElementById('ap-sub-m-target');
    const actionSel = document.getElementById('ap-sub-m-action');
    const planSel = document.getElementById('ap-sub-m-plan');
    const daysInp = document.getElementById('ap-sub-m-days');
    const fb = document.getElementById('ap-sub-m-fb');
    const title = document.getElementById('ap-sub-modal-title');
    if (fb) fb.textContent = '';

    const normalizedPlan = String(defaultPlan || '').startsWith('coding_arena') ? 'coding_arena' : 'pro';
    if (targetInp) targetInp.value = uid || '';
    if (actionSel) actionSel.value = defaultAction || 'grant';
    if (planSel) planSel.value = normalizedPlan;
    if (daysInp) daysInp.value = 30;
    if (title) title.textContent = uid ? 'Manage User Subscription' : 'Grant / Update Subscription';
    window._apOnSubModalActionChange();
    modal.classList.add('open');
  };

  window._apCloseSubModal = function () {
    document.getElementById('ap-sub-manage-modal')?.classList.remove('open');
  };

  window._apOnSubModalActionChange = function () {
    const action = document.getElementById('ap-sub-m-action')?.value || 'grant';
    const planWrap = document.getElementById('ap-sub-m-plan-wrap');
    const daysWrap = document.getElementById('ap-sub-m-days-wrap');
    const dateWrap = document.getElementById('ap-sub-m-date-wrap');
    if (planWrap) planWrap.style.display = action === 'cancel' ? 'none' : 'block';
    if (daysWrap) daysWrap.style.display = (action === 'grant' || action === 'extend') ? 'block' : 'none';
    if (dateWrap) dateWrap.style.display = action === 'set_expiry' ? 'block' : 'none';
  };

  window._apSubmitSubModal = async function () {
    const target = (document.getElementById('ap-sub-m-target')?.value || '').trim();
    const action = document.getElementById('ap-sub-m-action')?.value || 'grant';
    const planId = document.getElementById('ap-sub-m-plan')?.value || 'pro';
    const days = parseInt(document.getElementById('ap-sub-m-days')?.value || '30', 10);
    const dateVal = document.getElementById('ap-sub-m-date')?.value || '';
    const fb = document.getElementById('ap-sub-m-fb');
    const btn = document.getElementById('ap-sub-m-submit');

    const showErr = (m) => { if (fb) { fb.style.color = '#f87171'; fb.textContent = m; } };
    if (!target) return showErr('Please enter a user Email or Firebase UID.');

    const payload = { action };
    if (target.includes('@')) payload.targetEmail = target;
    else payload.targetUid = target;

    if (action === 'grant' || action === 'extend') {
      if (!Number.isFinite(days) || days < 1 || days > 3650) return showErr('Enter duration between 1 and 3650 days.');
      payload.planId = planId;
      payload.durationDays = days;
    } else if (action === 'set_expiry') {
      if (!dateVal) return showErr('Pick a valid expiry date and time.');
      payload.planId = planId;
      payload.expiryIso = new Date(dateVal).toISOString();
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    if (fb) { fb.style.color = '#93c5fd'; fb.textContent = 'Updating subscription in database…'; }
    const res = await _executeSubUpdate(payload, { silent: true });
    if (btn) { btn.disabled = false; btn.textContent = 'Apply Changes'; }

    if (res.success) {
      window._apCloseSubModal();
      window._apLoadSubscriptions(true);
    } else {
      showErr(res.error || 'Update failed.');
    }
  };

  window._apQuickExtendSub = async function (uid, planId, days) {
    const normalizedPlan = String(planId || '').startsWith('coding_arena') ? 'coding_arena' : 'pro';
    if (!confirm(`Extend ${normalizedPlan.toUpperCase()} by +${days} days for UID ${uid}?`)) return;
    await _executeSubUpdate({ targetUid: uid, action: 'extend', planId: normalizedPlan, durationDays: days });
  };

  window._apViewAdminReceipt = async function (uid, txIndex = 0) {
    const userRow = allSubs.find(r => r.uid === uid || r.id === uid);
    const modal = document.getElementById('ap-sub-receipt-modal');
    const body = document.getElementById('ap-sub-r-body');
    const title = document.getElementById('ap-sub-r-title');
    if (!userRow || !modal || !body) return;

    const tx = (Array.isArray(userRow.transactions) && userRow.transactions[txIndex]) || userRow;
    const inv = tx.invoice || userRow.invoice || {};
    let phone = tx.phone || userRow.phone || inv.customerPhone || '—';
    let method = inv.paymentMethod || (tx.type === 'coupon' ? '100% Promo Coupon' : 'Razorpay Online');
    let bankRef = inv.bankRef || '—';

    if (title) title.textContent = `Receipt · ${inv.invoiceNumber || tx.id || userRow.uid}`;
    const renderBody = () => {
      body.innerHTML = `
        <div class="ap-sub-kv-grid">
          <div class="ap-sub-kv"><span>Customer</span><strong>${escapeHtml(userRow.name || 'Unknown')} (${escapeHtml(userRow.email || 'N/A')})</strong></div>
          <div class="ap-sub-kv"><span>Mobile Number</span><strong style="color:#6ee7b7;">${escapeHtml(phone)}</strong></div>
          <div class="ap-sub-kv"><span>Invoice Number</span><strong style="font-family:monospace;color:#c4b5fd;">${escapeHtml(inv.invoiceNumber || '—')}</strong></div>
          <div class="ap-sub-kv"><span>Payment Mode</span><strong>${escapeHtml(method)}</strong></div>
          <div class="ap-sub-kv"><span>Payment ID</span><strong style="font-family:monospace;">${escapeHtml(tx.razorpay_payment_id || inv.paymentId || '—')}</strong></div>
          <div class="ap-sub-kv"><span>Order Reference</span><strong style="font-family:monospace;">${escapeHtml(tx.razorpay_order_id || inv.orderId || '—')}</strong></div>
          <div class="ap-sub-kv"><span>UTR / Bank Ref</span><strong style="font-family:monospace;">${escapeHtml(bankRef)}</strong></div>
          <div class="ap-sub-kv"><span>Paid / Discount / Base</span><strong style="color:#34d399;">₹${escapeHtml(String(inv.amountPaidRupees ?? tx.amount ?? 0))} (Disc: ₹${escapeHtml(String(inv.discountRupees ?? 0))} / Base: ₹${escapeHtml(String(inv.baseAmountRupees ?? tx.amount ?? 0))})</strong></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;color:rgba(255,255,255,0.55);padding-top:0.2rem;">
          <span>Issued: ${escapeHtml(new Date(tx.date || userRow.date).toLocaleString('en-IN'))}</span>
          <span>Status: <strong style="color:#34d399;">${escapeHtml(String(tx.status || inv.status || 'SUCCESS').toUpperCase())}</strong></span>
        </div>
      `;
    };
    renderBody();
    modal.classList.add('open');

    // On-demand gateway enrichment if older pay_* row wasn't in initial batch
    const payId = String(tx.razorpay_payment_id || inv.paymentId || '').trim();
    if (/^pay_[A-Za-z0-9]{6,40}$/.test(payId) && (phone === '—' || bankRef === '—')) {
      try {
        const headers = await _getAdminAuthHeaders(false);
        const res = await fetch(`${_getPricingApiBase()}/api/admin/payment-details/${encodeURIComponent(payId)}`, { headers });
        const d = await res.json().catch(() => ({}));
        if (d.success && d.details) {
          if (d.details.contact) { phone = d.details.contact; tx.phone = phone; if (!userRow.phone) userRow.phone = phone; }
          if (d.details.methodLabel) method = d.details.methodLabel;
          if (d.details.bankRef) bankRef = d.details.bankRef;
          renderBody();
        }
      } catch (_) { }
    }
  };

  window._apCloseReceiptModal = function () {
    document.getElementById('ap-sub-receipt-modal')?.classList.remove('open');
  };

  window._apExportSubsCsv = function () {
    const rows = _getFilteredSubs();
    if (!rows.length) {
      alert('No subscription records to export.');
      return;
    }
    const safeCell = (v) => {
      let s = String(v ?? '').replace(/\r?\n/g, ' ');
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = ['UID', 'Name', 'Email', 'Mobile', 'Active Plan', 'Expiry', 'Paid Plan', 'Amount INR', 'Type', 'Method', 'Invoice No', 'Payment ID', 'Order ID', 'UTR/Ref', 'Date'];
    const lines = [headers.join(',')];
    rows.forEach(r => {
      const txs = Array.isArray(r.transactions) && r.transactions.length ? r.transactions : [r];
      txs.forEach(t => {
        lines.push([
          r.uid, r.name, r.email, t.phone || r.phone || '',
          r.active_plan_id, r.plan_expiry || '',
          t.plan_id || r.plan_id, t.amount ?? 0, t.type || r.type,
          t.invoice?.paymentMethod || '', t.invoice?.invoiceNumber || '',
          t.razorpay_payment_id || '', t.razorpay_order_id || '',
          t.invoice?.bankRef || '', t.date || r.date || ''
        ].map(safeCell).join(','));
      });
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SKiL-MATRiX-Subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  window._apUpdateSub = async function (uid, action) {
    if (action === 'cancel') {
      if (!confirm(`Cancel active plan and revert ${uid} to FREE tier?`)) return;
      await _executeSubUpdate({ targetUid: uid, action: 'cancel' });
    } else {
      window._apOpenSubModal(uid, action || 'grant', 'pro');
    }
  };

  async function _executeSubUpdate(payload, opts = {}) {
    try {
      const apiUrl = _getPricingApiBase();
      const headers = await _getAdminAuthHeaders(true);
      let data = null;
      let lastErr = '';
      try {
        const res = await fetch(`${apiUrl}/api/admin/update-subscription`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
        const j = await res.json().catch(() => ({}));
        if (res.ok && j.success) data = j;
        else lastErr = j.error || `Request failed (${res.status})`;
      } catch (e) {
        lastErr = e.message;
      }

      if (!data && (payload?.targetUid || payload?.targetEmail)) {
        // Direct Cloudflare D1 fallback (supports UID & Email, all actions)
        const sb = await getSB();
        let resolvedUid = payload.targetUid || null;
        if (!resolvedUid && payload.targetEmail) {
          const { data: uLookup } = await sb.from('users').select('uid').ilike('email', payload.targetEmail.trim()).limit(1);
          if (Array.isArray(uLookup) && uLookup[0]?.uid) resolvedUid = uLookup[0].uid;
        }
        if (!resolvedUid) {
          lastErr = `No registered user found matching "${payload.targetEmail || payload.targetUid}"`;
        } else {
          const action = payload.action;
          const nowIso = new Date().toISOString();
          const normPlan = String(payload.planId || 'pro').trim().toLowerCase().startsWith('coding_arena') ? 'coding_arena' : 'pro';
          const days = Number(payload.durationDays || 30);
          let updateObj;
          if (action === 'cancel') {
            updateObj = { plan_id: 'free', plan_status: 'cancelled', plan_expiry: null, updated_at: nowIso };
          } else if (action === 'set_expiry' && payload.expiryIso) {
            updateObj = { plan_id: normPlan, plan_status: 'active', plan_expiry: new Date(payload.expiryIso).toISOString(), updated_at: nowIso };
          } else if (action === 'extend') {
            const { data: curRow } = await sb.from('users').select('plan_id,plan_expiry').eq('uid', resolvedUid).maybeSingle();
            const baseMs = (curRow?.plan_expiry && new Date(curRow.plan_expiry).getTime() > Date.now())
              ? new Date(curRow.plan_expiry).getTime()
              : Date.now();
            updateObj = {
              plan_id: payload.planId ? normPlan : ((curRow?.plan_id && curRow.plan_id !== 'free') ? curRow.plan_id : normPlan),
              plan_status: 'active',
              plan_expiry: new Date(baseMs + days * 86400000).toISOString(),
              updated_at: nowIso
            };
          } else {
            updateObj = { plan_id: normPlan, plan_status: 'active', plan_expiry: new Date(Date.now() + days * 86400000).toISOString(), updated_at: nowIso };
          }
          const { error } = await sb.from('users').update(updateObj).eq('uid', resolvedUid);
          if (!error) {
            data = { success: true, message: action === 'cancel' ? 'Subscription cancelled in D1.' : 'Subscription updated in D1.' };
          } else {
            lastErr = error.message || lastErr;
          }
        }
      }

      if (data && data.success) {
        if (!opts.silent) {
          if (window.showToast) window.showToast('✅ ' + (data.message || 'Updated'));
          else alert('✅ Success: ' + data.message);
          window._apLoadSubscriptions(true);
        }
        return data;
      } else {
        const errMsg = lastErr || 'Failed to update subscription';
        if (!opts.silent) alert('❌ Failed: ' + errMsg);
        return { success: false, error: errMsg };
      }
    } catch (e) {
      if (!opts.silent) alert('Error: ' + e.message);
      return { success: false, error: e.message };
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
    const students = document.getElementById('admin-stat-students')?.value?.trim() || '';
    const views = document.getElementById('admin-stat-views')?.value?.trim() || '';
    const resources = document.getElementById('admin-stat-resources')?.value?.trim() || '';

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
        downloads: '',
        resources: resources
      });

      if (error) throw error;

      // Update local cache + visible Dashboard DOM + cross-tab sync so all tabs show changes instantly
      if (!window.globalAnalyticsData) window.globalAnalyticsData = {};
      window.globalAnalyticsData.adminTotalStudents = students || 0;
      window.globalAnalyticsData.adminTotalViews = views || 0;
      window.globalAnalyticsData.adminTotalResources = resources || 0;
      const elStudents = document.getElementById('display-students');
      const elViews = document.getElementById('total-views-count');
      const elResources = document.getElementById('total-resources-count');
      const fmt = (v) => (typeof window.formatNumber === 'function') ? window.formatNumber(v) : (v || 0);
      if (elStudents) elStudents.innerText = fmt(students || 0);
      if (elViews) elViews.innerText = fmt(views || 0);
      if (elResources) elResources.innerText = fmt(resources || 0);
      try {
        const payload = { students, views, resources, ts: Date.now() };
        localStorage.setItem('skm_dash_stats_sync', JSON.stringify(payload));
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('skm_stats_sync');
          ch.postMessage(payload);
          ch.close();
        }
        window.dispatchEvent(new CustomEvent('dashboard-stats-updated', { detail: payload }));
      } catch (_) { }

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
        const resourcesEl = document.getElementById('admin-stat-resources');

        if (studentsEl && data.students) studentsEl.value = data.students;
        if (viewsEl && data.views) viewsEl.value = data.views;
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

  // ── SUPER ADMIN: CODING ARENA LEADERBOARD MANAGER ─────────────────────────
  const _ARENA_ADMIN_API = 'https://skilmatrix-coding-arena.skilmatrix3.workers.dev';
  window._apArenaState = window._apArenaState || { view: 'monthly', search: '', data: null };

  async function _getArenaAdminHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    try {
      const fbUser = window.firebaseServices?.auth?.currentUser || window.auth?.currentUser;
      if (fbUser && typeof fbUser.getIdToken === 'function') {
        const tok = await fbUser.getIdToken();
        if (tok) headers['Authorization'] = `Bearer ${tok}`;
      }
    } catch (_) { }
    return headers;
  }

  function _escArena(str) {
    return String(str || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _getArenaSelectedPeriod() {
    const mSel = document.getElementById('ap-arena-month-sel');
    const ySel = document.getElementById('ap-arena-year-sel');
    if (mSel && ySel && mSel.value && ySel.value) {
      return `${ySel.value}-${mSel.value}`;
    }
    return '';
  }

  function _setArenaSelectedPeriod(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return;
    const [yy, mm] = monthKey.split('-');
    const mSel = document.getElementById('ap-arena-month-sel');
    const ySel = document.getElementById('ap-arena-year-sel');
    if (ySel) {
      if (!Array.from(ySel.options).some(o => o.value === yy)) {
        const opt = document.createElement('option');
        opt.value = yy;
        opt.textContent = yy;
        ySel.appendChild(opt);
      }
      ySel.value = yy;
    }
    if (mSel) mSel.value = mm;
  }

  window._apArenaOnPeriodChange = function () {
    const period = _getArenaSelectedPeriod();
    if (period) window._apLoadArenaAdmin(period);
  };

  window._apArenaShiftMonth = function (delta) {
    const cur = _getArenaSelectedPeriod() || window._apArenaState?.data?.monthKey || '2027-01';
    const [yy, mm] = cur.split('-').map(Number);
    const dt = new Date(Date.UTC(yy, (mm - 1) + Number(delta || 0), 1));
    const nextKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    _setArenaSelectedPeriod(nextKey);
    window._apLoadArenaAdmin(nextKey);
  };

  window._apLoadArenaAdmin = async function (monthOverride) {
    const bodyEl = document.getElementById('ap-arena-body');
    if (!bodyEl) return;
    if (!window._apIsSuperAdmin) {
      bodyEl.innerHTML = `<div class="ap-err">⛔ Access Denied: Only Super Admins can manage Coding Arena leaderboard.</div>`;
      return;
    }
    bodyEl.innerHTML = `<div class="ap-loader"><div class="ap-spin"></div><p>Fetching live D1 leaderboard stats…</p></div>`;
    try {
      const monthParam = monthOverride || (window._apArenaState?.data ? _getArenaSelectedPeriod() : '');
      const qs = monthParam ? `?month=${encodeURIComponent(monthParam)}` : '';
      const res = await fetch(`${_ARENA_ADMIN_API}/api/arena/admin/overview${qs}`, {
        headers: await _getArenaAdminHeaders()
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      window._apArenaState.data = json;
      if (json.monthKey) _setArenaSelectedPeriod(json.monthKey);
      window._apRenderArenaAdmin();
    } catch (e) {
      bodyEl.innerHTML = `<div class="ap-err">⚠️ Failed to load Coding Arena overview: ${_escArena(e.message)}</div>`;
    }
  };

  window._apArenaSetView = function (view) {
    window._apArenaState.view = view;
    window._apRenderArenaAdmin();
  };

  window._apArenaFilter = function (q) {
    window._apArenaState.search = String(q || '').trim().toLowerCase();
    window._apRenderArenaAdmin();
  };

  window._apArenaAction = async function (action, userId, scope, label) {
    if (!window._apIsSuperAdmin) return;
    const data = window._apArenaState.data;
    const monthKey = data?.monthKey || '';
    const payload = { action, userId, monthKey, scope };

    if (action === 'adjust_xp') {
      const raw = prompt(`Set new ${scope === 'monthly' ? 'MONTHLY' : 'GLOBAL'} XP for "${label}":`, '0');
      if (raw === null) return;
      const num = Math.max(0, Math.round(Number(raw)));
      if (!Number.isFinite(num)) { alert('Enter a valid non-negative number.'); return; }
      payload.xp = num;
    } else if (action === 'reset_monthly_xp') {
      if (!confirm(`Reset ${monthKey} monthly XP & solved list for "${label}" to 0?`)) return;
    } else if (action === 'delete_monthly') {
      if (!confirm(`Remove "${label}" from ${monthKey} monthly leaderboard?`)) return;
    } else if (action === 'delete_global') {
      if (!confirm(`PERMANENTLY remove "${label}" from Global & Monthly leaderboards?`)) return;
    }

    try {
      const res = await fetch(`${_ARENA_ADMIN_API}/api/arena/admin/manage-entry`, {
        method: 'POST',
        headers: await _getArenaAdminHeaders(),
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);
      window._apLoadArenaAdmin(monthKey);
    } catch (e) {
      alert('Action failed: ' + e.message);
    }
  };

  window._apArenaFinalize = async function (dryRun) {
    if (!window._apIsSuperAdmin) return;
    const data = window._apArenaState.data;
    const targetMonth = data?.prevMonthKey || '';
    if (!targetMonth) { alert('No previous month available.'); return; }
    if (!dryRun && !confirm(`Finalize ${targetMonth} and grant 1 Month Free Pro + certificates to Top 3 coders?`)) return;
    try {
      const res = await fetch(`${_ARENA_ADMIN_API}/api/arena/admin/finalize-month`, {
        method: 'POST',
        headers: await _getArenaAdminHeaders(),
        body: JSON.stringify({ monthKey: targetMonth, dryRun: Boolean(dryRun) })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);
      const summary = (json.winners || []).map(w => `#${w.rank} ${w.name} (${w.monthly_xp} XP) — ${w.status}`).join('\n') || 'No eligible winners found.';
      alert(`${dryRun ? 'Preview' : 'Finalized'} for ${targetMonth}:\n\n${summary}`);
      if (!dryRun) window._apLoadArenaAdmin(data?.monthKey);
    } catch (e) {
      alert('Finalize error: ' + e.message);
    }
  };

  window._apRenderArenaAdmin = function () {
    const bodyEl = document.getElementById('ap-arena-body');
    const st = window._apArenaState;
    if (!bodyEl || !st.data) return;
    const { stats, monthKey, prevMonthKey, monthlyLeaderboard, globalLeaderboard, pastWinners } = st.data;
    const view = st.view || 'monthly';
    const q = st.search || '';
    const rows = (view === 'global' ? globalLeaderboard : monthlyLeaderboard) || [];
    const filtered = q ? rows.filter(r =>
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.email || '').toLowerCase().includes(q) ||
      String(r.college || '').toLowerCase().includes(q) ||
      String(r.user_id || '').toLowerCase().includes(q)
    ) : rows;

    const btnStyle = (active) => active
      ? 'background:rgba(245,158,11,0.18);border:1px solid rgba(245,158,11,0.5);color:#fbbf24;'
      : 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);color:#94a3b8;';

    let contentHtml = '';
    if (view === 'winners') {
      contentHtml = `<div style="overflow-x:auto;">
        <table class="ap-table">
          <thead><tr><th>Month</th><th>Rank</th><th>Name</th><th>Email</th><th style="text-align:right;">XP</th><th>Granted</th></tr></thead>
          <tbody>
            ${(pastWinners || []).length ? pastWinners.map(w => `
              <tr>
                <td style="font-weight:700;color:#fbbf24;">${_escArena(w.month_key)}</td>
                <td>#${w.rank}</td>
                <td style="font-weight:600;color:#fff;">${_escArena(w.name)}</td>
                <td style="color:#94a3b8;font-size:0.78rem;">${_escArena(w.email || '—')}</td>
                <td style="text-align:right;font-weight:800;color:#34d399;">${Number(w.monthly_xp || 0).toLocaleString()} XP</td>
                <td style="color:#71717a;font-size:0.76rem;">${_escArena(w.granted_at || '—')}</td>
              </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;color:#71717a;padding:1.5rem;">No past winners recorded yet.</td></tr>`}
          </tbody>
        </table>
      </div>`;
    } else {
      contentHtml = `<div style="overflow-x:auto;">
        <table class="ap-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Coder</th>
              <th>Email</th>
              <th>College</th>
              <th>Solved</th>
              <th>Streak</th>
              <th style="text-align:right;">${view === 'monthly' ? 'Month XP' : 'Global XP'}</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map((u, idx) => {
        let solvedCnt = 0;
        try {
          const parsed = JSON.parse(u.solved_ids || '[]');
          if (Array.isArray(parsed)) solvedCnt = new Set(parsed).size;
        } catch (_) { }
        const safeLabel = _escArena(u.name || u.user_id).replace(/'/g, '&#39;');
        const uidEsc = _escArena(u.user_id).replace(/'/g, '&#39;');
        return `<tr>
                <td style="font-weight:700;color:#94a3b8;">#${idx + 1}</td>
                <td style="font-weight:700;color:#fff;">${_escArena(u.name || 'Scholar')}</td>
                <td style="color:#94a3b8;font-size:0.76rem;">${_escArena(u.email || '(missing)')}</td>
                <td style="color:#a1a1aa;font-size:0.76rem;">${_escArena(u.college || '—')}</td>
                <td style="color:#34d399;font-weight:700;">${solvedCnt}</td>
                <td style="color:#fb923c;">🔥 ${Number(u.streak || 0)}d</td>
                <td style="text-align:right;font-weight:800;color:#fbbf24;">${Number(u.xp || 0).toLocaleString()} XP</td>
                <td style="text-align:right;white-space:nowrap;">
                  <button onclick="window._apArenaAction('adjust_xp','${uidEsc}','${view}','${safeLabel}')" style="background:rgba(96,165,250,0.14);border:1px solid rgba(96,165,250,0.35);color:#60a5fa;padding:3px 8px;border-radius:6px;font-size:0.7rem;cursor:pointer;margin-right:4px;">Edit XP</button>
                  ${view === 'monthly'
            ? `<button onclick="window._apArenaAction('reset_monthly_xp','${uidEsc}','monthly','${safeLabel}')" style="background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.35);color:#fbbf24;padding:3px 8px;border-radius:6px;font-size:0.7rem;cursor:pointer;margin-right:4px;">Reset</button>
                       <button onclick="window._apArenaAction('delete_monthly','${uidEsc}','monthly','${safeLabel}')" style="background:rgba(248,113,113,0.14);border:1px solid rgba(248,113,113,0.35);color:#f87171;padding:3px 8px;border-radius:6px;font-size:0.7rem;cursor:pointer;">Remove</button>`
            : `<button onclick="window._apArenaAction('delete_global','${uidEsc}','global','${safeLabel}')" style="background:rgba(248,113,113,0.14);border:1px solid rgba(248,113,113,0.35);color:#f87171;padding:3px 8px;border-radius:6px;font-size:0.7rem;cursor:pointer;">Delete</button>`}
                </td>
              </tr>`;
      }).join('') : `<tr><td colspan="8" style="text-align:center;color:#71717a;padding:1.5rem;">No coders match your filter.</td></tr>`}
          </tbody>
        </table>
      </div>`;
    }

    bodyEl.innerHTML = `
      <div class="ap-stats" style="margin-bottom:1rem;">
        <div class="ap-stat c1"><div class="ap-stat-ico">👥</div><div class="ap-stat-n">${stats.totalGlobalCoders}</div><div class="ap-stat-lbl">Total Coders (All-Time)</div></div>
        <div class="ap-stat c2"><div class="ap-stat-ico">📅</div><div class="ap-stat-n">${stats.totalMonthlyCoders}</div><div class="ap-stat-lbl">In ${_escArena(monthKey)} Month</div></div>
        <div class="ap-stat c3"><div class="ap-stat-ico">🔥</div><div class="ap-stat-n">${stats.activeMonthlyCoders}</div><div class="ap-stat-lbl">Active (XP &gt; 0)</div></div>
        <div class="ap-stat c4"><div class="ap-stat-ico">⚡</div><div class="ap-stat-n">${stats.totalSubmissions}</div><div class="ap-stat-lbl">Total Submissions</div></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;margin-bottom:0.9rem;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button onclick="window._apArenaSetView('monthly')" style="${btnStyle(view === 'monthly')}padding:6px 12px;border-radius:8px;font-size:0.78rem;font-weight:700;cursor:pointer;">Monthly (${monthlyLeaderboard.length})</button>
          <button onclick="window._apArenaSetView('global')" style="${btnStyle(view === 'global')}padding:6px 12px;border-radius:8px;font-size:0.78rem;font-weight:700;cursor:pointer;">Global (${globalLeaderboard.length})</button>
          <button onclick="window._apArenaSetView('winners')" style="${btnStyle(view === 'winners')}padding:6px 12px;border-radius:8px;font-size:0.78rem;font-weight:700;cursor:pointer;">Past Winners (${pastWinners.length})</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input type="text" value="${_escArena(q)}" placeholder="Search name, email, college…" oninput="window._apArenaFilter(this.value)" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#fff;padding:7px 12px;border-radius:8px;font-size:0.78rem;min-width:240px;" />
        </div>
      </div>

      ${contentHtml}
    `;
  };

})();
