import { html, raw } from 'hono/html';
import { money, niceDate } from './lib.js';

export const CSS = `
:root{--wine:#641e30;--wine-dark:#421421;--wine-mid:#8e2d43;--red:#a52c43;--red-dark:#762039;--red-soft:#f8e6e8;--ink:#291821;--muted:#786a73;--line:#efdee1;--bg:#fff9f6;--card:rgba(255,255,255,.88);--green:#0f7b4f;--green-soft:#e7f6ee;--amber:#a16207;--blue:#1d4ed8;--blue-soft:#e8f0fe;--rose:#f8e6e8;--rose-2:#f3dadd;--cream:#fff9f6;--paper:#fffdfb;--shadow:0 8px 24px rgba(87,32,49,.075)}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:"DM Sans",Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:var(--cream);color:var(--ink);font-size:14px;line-height:1.45;-webkit-font-smoothing:antialiased;overflow-x:hidden}
a{color:inherit;text-decoration:none}
h1,h2,h3,h4{margin:0}
svg{flex:none}
.app{display:flex;min-height:100vh}
.sidebar{width:220px;flex:0 0 220px;background:linear-gradient(160deg,#4b1726 0%,#591b2c 58%,#421421 100%);color:#fff;display:flex;flex-direction:column;min-height:100vh;position:fixed;inset:0 auto 0 0;z-index:5;box-shadow:8px 0 24px rgba(54,17,30,.12);overflow-y:auto}
.brand{height:88px;display:flex;align-items:center;gap:13px;padding:0 21px;border-bottom:1px solid rgba(255,255,255,.1)}
.brand-mark{height:49px;width:49px;border-radius:14px;background:linear-gradient(135deg,#f05c68,#a51e3a);display:grid;place-items:center;font-size:20px;font-weight:800;box-shadow:0 5px 15px #240b1744;flex:none;color:#fff}.brand-copy{min-width:0}

.nav{padding:18px 10px 12px;flex:1;overflow:auto}
.nav-label,.nav .group{font-size:10px;font-weight:700;letter-spacing:.9px;color:#c99eaa;padding:10px 12px 8px;text-transform:uppercase}
.nav-item,.nav a{height:44px;padding:0 13px;display:flex;align-items:center;gap:12px;color:#f8eaf0;text-decoration:none;border-radius:13px;margin:2px 0;font-size:13px;transition:.2s}
.nav-item .ico,.nav a .ic,.nav a svg{width:18px;text-align:center;font-size:16px;color:#e7cbd3;display:grid;place-items:center}
.nav-item:hover,.nav a:hover{background:#ffffff14;color:#fff}
.nav-item.active,.nav a.on{background:linear-gradient(90deg,#b83b55,#85253c);box-shadow:0 6px 16px #260b173b;color:#fff;font-weight:700}
.nav-item.active .ico,.nav a.on .ic{color:#fff}
.admin,.sidefoot{padding:15px 17px 18px;border-top:1px solid #ffffff20;display:flex;align-items:center;gap:10px}
.avatar{width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#ef596a,#a51d39);display:grid;place-items:center;font-weight:700;color:#fff;font-size:12px;flex:none}
.sidefoot .avatar{width:36px;height:36px}
.admin strong,.sidefoot b{font-size:12px;display:block;color:#fff;font-weight:700}
.admin small,.sidefoot small{font-size:11px;color:#d7b9c2;text-transform:capitalize}
.logout{margin-left:auto;border:1px solid #ffffff22;background:#ffffff0c;color:#fff;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;cursor:pointer;flex:none}
.logout svg{width:16px;height:16px}
.main{margin-left:220px;width:calc(100% - 220px);min-width:0;display:flex;flex-direction:column}
.topbar{height:70px;background:#fffaf8ef;border-bottom:1px solid #f1e5e5;display:flex;align-items:center;justify-content:space-between;padding:0 28px;position:sticky;top:0;z-index:30;backdrop-filter:blur(12px)}
.breadcrumb{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:600;color:var(--muted)}
.breadcrumb svg,.breadcrumb .home svg{width:18px;height:18px}
.breadcrumb span{color:var(--muted)}
.top-actions,.topright{display:flex;align-items:center;gap:13px;flex-wrap:wrap}
.burger{display:none;width:38px;height:38px;border:1px solid var(--line);background:#fff;border-radius:9px;align-items:center;justify-content:center;cursor:pointer;color:var(--ink)}
.burger svg{width:20px;height:20px}
.backdrop{display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99}
.backdrop.open{display:block}
/* hide scrollbars */
*{scrollbar-width:none;-ms-overflow-style:none}
*::-webkit-scrollbar{display:none;width:0;height:0}
.topsearch{position:relative;display:flex;align-items:center}
.topsearch svg{position:absolute;left:11px;width:16px;height:16px;color:#94a3b8;pointer-events:none}
.topsearch input{width:300px;max-width:32vw;height:38px;border:1px solid var(--line);border-radius:9px;background:#f8f9fb;padding:0 12px 0 34px;font-size:13px;color:var(--ink);outline:none;transition:border-color .15s,background .15s}
.topsearch input::placeholder{color:#9aa3b2}
.topsearch input:focus{border-color:var(--red);background:#fff;box-shadow:0 0 0 3px rgba(165,44,67,.1)}
.iconbtn{width:38px;height:38px;border-radius:9px;border:1px solid var(--line);background:#fff;display:grid;place-items:center;color:#475569;cursor:pointer}
.iconbtn:hover{background:#f6f7f9;color:var(--ink)}
.iconbtn svg{width:18px;height:18px}
.userchip{display:flex;align-items:center;gap:6px;padding:3px 6px 3px 3px;border:1px solid var(--line);border-radius:999px;background:#fff}
.userchip .avatar{width:32px;height:32px;border-radius:50%;background:var(--red);color:#fff;display:grid;place-items:center;font-size:11.5px;font-weight:700}
.userchip .chev svg{width:15px;height:15px;color:#64748b}
.content{padding:23px 30px 45px;max-width:none;width:100%;margin:0}
.page-head,.pagehead{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:20px;flex-wrap:wrap}
.page-head h1,.pagehead .ptitle{font-family:"Playfair Display",serif;font-size:28px;line-height:1.15;color:var(--wine);margin:0 0 5px;letter-spacing:-.5px;font-weight:700}
.subtitle,.pagehead .psub{color:var(--muted);font-size:14px}
.grid{display:grid;gap:16px}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.g23{grid-template-columns:minmax(0,2fr) minmax(0,1fr)}
.g13{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
.stack{display:flex;flex-direction:column;gap:16px;min-width:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
.card .head{padding:16px 18px 0;display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.card .head h3{font-size:15px;font-weight:700;letter-spacing:-.1px}
.card .head .hint{font-size:12px;color:var(--muted);margin-top:3px}
.card .body{padding:16px 18px 18px;overflow-x:auto}
.card .body.tight{padding:6px 0 4px}
.stat{display:flex;gap:14px;align-items:flex-start;padding:18px}
.stat-ic{width:48px;height:48px;border-radius:12px;display:grid;place-items:center;flex:none;background:#f1f5f9;color:#334155}
.stat-ic svg{width:22px;height:22px}
.stat.red .stat-ic{background:var(--red-soft);color:var(--red)}
.stat.green .stat-ic{background:var(--green-soft);color:var(--green)}
.stat.blue .stat-ic{background:var(--blue-soft);color:var(--blue)}
.stat .label{font-size:12px;color:var(--muted);font-weight:500}
.stat .value{font-size:24px;font-weight:750;letter-spacing:-.6px;margin-top:4px;line-height:1.1}
.stat .hint{font-size:11.5px;color:var(--muted);margin-top:4px}
.stat.red .value{color:var(--red)}
.stat.green .value{color:var(--green)}
.stat.blue .value{color:var(--blue)}
.table{width:100%;border-collapse:collapse;font-size:13px}
.table th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.6px;color:#7b8798;padding:10px 14px;border-bottom:1px solid var(--line);background:#f8f9fb;white-space:nowrap;font-weight:700}
.table td{padding:11px 14px;border-bottom:1px solid #f0f2f5;vertical-align:middle}
.table tbody tr:last-child td{border-bottom:0}
.table tbody tr:hover{background:#fafbfc}
.table td.num,.table th.num{text-align:right;font-variant-numeric:tabular-nums}
.table tfoot td{padding:10px 14px;font-weight:700;border-top:2px solid var(--line);background:#fafbfd}
.mono{font-variant-numeric:tabular-nums}
.muted{color:var(--muted)}
.small{font-size:11.5px}
.strong{font-weight:700}
.badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:.3px;text-transform:uppercase}
.badge.ok{background:#dcfce7;color:#166534}
.badge.warn{background:#fef3c7;color:#92400e}
.badge.bad{background:#fee2e2;color:#991b1b}
.badge.info{background:#dbeafe;color:#1e40af}
.badge.mute{background:#eef2f7;color:#475569}
.btn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:#fff;color:var(--ink);padding:9px 14px;border-radius:9px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,box-shadow .15s}
.btn svg{width:15px;height:15px}
.btn:hover{background:#f8fafc}
.btn.primary{background:var(--red);border-color:var(--red);color:#fff;box-shadow:0 6px 16px rgba(165,44,67,.25)}
.btn.primary:hover{background:var(--red-dark)}
.btn.dark{background:var(--ink);border-color:var(--ink);color:#fff}
.btn.dark:hover{background:#1e293b}
.btn.outline-red{background:#fff;border-color:#f0dfe2;color:var(--red)}
.btn.outline-red:hover{background:var(--red-soft)}
.btn.sm{padding:5px 10px;font-size:11.5px}
.btn.link{background:none;border:0;color:var(--red);padding:0;font-size:12px;box-shadow:none}
.btn[disabled]{opacity:.5;cursor:not-allowed}
.rowline{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.datepill{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 12px;border:1px solid var(--line);background:#fff;border-radius:9px;font-size:12.5px;font-weight:600;color:var(--ink)}
.datepill svg{width:15px;height:15px;color:#64748b}
.datepick{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.datepick input[type="date"]{height:34px;width:108px;border:1px solid var(--line);border-radius:9px;padding:0 6px;font-size:12px;background:#fff;color:var(--ink)}
.datepick .btn,.datepick .btn.sm{height:34px;padding:0 10px;font-size:12px;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap}
.datepick .sep{font-size:12px;color:var(--muted);font-weight:600;line-height:36px}
.field{display:flex;flex-direction:column;gap:4px;font-size:12px;min-width:0}
.field>span{font-weight:600;color:#384356}
.field input,.field select,.field textarea{border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit;background:#fff;color:var(--ink);width:100%}
.field input:focus,.field select:focus,.field textarea:focus{outline:2px solid rgba(165,44,67,.18);border-color:var(--red)}
.field em{font-style:normal;color:var(--muted);font-size:10.5px}
.field input[readonly]{background:#f1f5f9;color:#475569}
.formgrid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
.formfoot{display:flex;justify-content:flex-end;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
table.items input,.table.items select{border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;font-size:12.5px;width:100%;font-family:inherit}
table.items td{padding:5px 6px}
.msg{padding:10px 14px;border-radius:9px;margin-bottom:14px;font-size:13px;font-weight:500}
.msg.ok{background:#dcfce7;color:#14532d;border:1px solid #bbf7d0}
.msg.err{background:#fee2e2;color:#7f1d1d;border:1px solid #f3dadd}
.sheet{background:#fff;border:1px solid var(--line);border-radius:14px;padding:28px;max-width:880px;margin:0 auto}
.sheet .shead{display:flex;justify-content:space-between;border-bottom:2px solid var(--ink);padding-bottom:14px;margin-bottom:16px}
.sheet h2{font-size:19px;letter-spacing:-.3px}
.sheet .brandline{font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:var(--red);font-weight:800}
.kv{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;font-size:12.5px;margin-bottom:16px}
.kv div{display:flex;justify-content:space-between;border-bottom:1px dotted #dbe3ec;padding:4px 0}
.kv span{color:var(--muted)}
.signrow{display:flex;justify-content:space-between;gap:30px;margin-top:40px;font-size:12px;color:var(--muted)}
.signrow div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center}
.tabs{display:flex;gap:4px;margin-bottom:16px;background:#fff;border:1px solid var(--line);padding:5px;border-radius:10px;overflow-x:auto}
.tabs a{padding:7px 12px;border-radius:7px;font-size:12.5px;font-weight:600;color:var(--muted);white-space:nowrap;transition:background .15s,color .15s}
.tabs a:hover{background:#f4f6f9;color:var(--ink)}
.tabs a.on{background:var(--red-soft);color:var(--red);font-weight:700}
.tabs a.on:hover{background:var(--red-soft);color:var(--red)}
.input{height:40px;border:1px solid var(--line);border-radius:10px;padding:0 12px;font-size:13px;font-family:inherit;background:#fff;color:var(--ink);min-width:0;outline:none}
.input:focus{border-color:#e5c3c9;box-shadow:0 0 0 3px rgba(165,44,67,.08)}
.input:focus{border-color:var(--red);box-shadow:0 0 0 3px rgba(165,44,67,.12)}
.filters{display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.filters .field{width:170px}
.filters .field input{height:38px}
/* Daily flow step bar */
.stepbar{display:flex;align-items:center;gap:4px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:7px 8px;margin-bottom:16px;overflow-x:auto}
.stepbar a{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;font-size:12.5px;font-weight:600;color:var(--muted);white-space:nowrap;transition:background .15s,color .15s}
.stepbar a:hover{background:#f4f6f9;color:var(--ink)}
.stepbar a i{width:21px;height:21px;border-radius:50%;background:#eef2f7;color:#64748b;font-style:normal;font-size:11px;font-weight:700;display:grid;place-items:center;flex:none}
.stepbar a.on{background:var(--red-soft);color:var(--red)}
.stepbar a.on i{background:var(--red);color:#fff}
.stepbar .sep{color:#cbd5e1;display:grid;place-items:center;flex:none}
.stepbar .sep svg{width:15px;height:15px}
/* Info note */
.note{display:flex;gap:10px;align-items:flex-start;background:#f8f9fb;border:1px solid var(--line);border-radius:10px;padding:11px 14px;font-size:12.5px;color:#475569;margin-bottom:16px;line-height:1.5}
.note svg{width:17px;height:17px;color:var(--red);margin-top:1px}
.note b{color:var(--ink);font-weight:650}
.nav a:focus-visible,.btn:focus-visible,.tabs a:focus-visible,.stepbar a:focus-visible,.wf-step:focus-visible,.userchip:focus-visible,.iconbtn:focus-visible{outline:3px solid rgba(165,44,67,.25);outline-offset:2px}
.nav a,.tabs a,.stepbar a,.btn,.wf-step,.input{transition:background .15s,color .15s,border-color .15s,box-shadow .15s}
.pill{font-size:11px;background:#eef2f7;border-radius:6px;padding:2px 7px;color:#475569;font-weight:600}
.progress{height:6px;background:#eef2f7;border-radius:4px;overflow:hidden}
.progress i{display:block;height:100%;background:var(--red)}
.empty{padding:26px;text-align:center;color:var(--muted);font-size:12.5px}
.help{font-size:12px;color:var(--muted);margin-top:8px}
/* Dashboard chart */
.chart{display:flex;gap:12px;padding:8px 2px 0}
.chart-scale{display:flex;flex-direction:column;justify-content:space-between;font-size:10.5px;color:#94a3b8;text-align:right;width:48px;padding-bottom:24px;font-variant-numeric:tabular-nums}
.chart-main{flex:1;min-width:0;position:relative}
.chart-grid{position:absolute;left:0;right:0;top:0;bottom:24px;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}
.chart-grid i{display:block;height:1px;background:#eef1f5}
.chart-bars{position:relative;display:flex;align-items:flex-end;gap:10px;height:196px;padding:0 4px}
.bar-col{flex:1;min-width:0;height:100%;padding-bottom:24px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative}
.bar-val{font-size:10.5px;color:#475569;margin-bottom:4px;font-variant-numeric:tabular-nums}
.bar{width:72%;max-width:46px;background:#e4e7ec;border-radius:6px 6px 0 0;min-height:3px}
.bar.today{background:var(--red)}
.bar-lbl{position:absolute;bottom:0;font-size:10.5px;color:#94a3b8;white-space:nowrap}
/* Van operations */
.vanops{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
.donut{width:148px;height:148px;border-radius:50%;display:grid;place-items:center;flex:none}
.donut-in{width:112px;height:112px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
.donut-in b{font-size:26px;font-weight:750;line-height:1.1}
.donut-in span{font-size:12px;color:var(--muted)}
.vlegend{flex:1;min-width:170px;display:flex;flex-direction:column;gap:10px}
.vrow{display:flex;align-items:center;gap:8px;font-size:13px;color:#475569}
.vrow b{margin-left:auto;color:var(--ink);font-weight:700;font-size:14px}
.dot{width:9px;height:9px;border-radius:50%;flex:none}
.dot.green{background:#16a34a}.dot.gray{background:#cbd5e1}.dot.red{background:#ef4444}
.vnote{display:flex;gap:16px;align-items:center;margin-top:14px;font-size:11.5px;color:var(--muted);flex-wrap:wrap}
.vnote .sq{width:9px;height:9px;border-radius:2px;display:inline-block;margin-right:5px}
.vnote .sq.green{background:#16a34a}.vnote .sq.gray{background:#cbd5e1}
/* Product catalog */
.picon{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;flex:none;background:var(--red-soft);color:var(--red)}
.picon svg{width:18px;height:18px}
.picon.amber{background:#fef3c7;color:#b45309}
.picon.orange{background:#ffedd5;color:#c2410c}
.picon.blue{background:var(--blue-soft);color:var(--blue)}
.picon.green{background:var(--green-soft);color:var(--green)}
.prodcell{display:flex;align-items:center;gap:11px;min-width:0}
.prodcell b{display:block;font-weight:650;font-size:13px}
.badge.round{text-transform:none;letter-spacing:0;padding:4px 11px;font-size:11.5px}
.cathead{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:16px 18px 12px}
.cathead h3{font-size:16px;font-weight:700;margin-right:auto;white-space:nowrap}
.catbar{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.catbar .input{height:40px;border-radius:10px;border-color:var(--line)}
.catbar .btn,.catbar .btn.sm{height:40px;padding:0 16px;font-size:13px;border-radius:10px;border-color:var(--line);display:inline-flex;align-items:center;justify-content:center;color:var(--red)}
.catbar .btn:hover,.catbar .btn.sm:hover{background:var(--red-soft);border-color:#f0dfe2;color:var(--red)}
.rowline{align-items:center}
.rowline .btn,.rowline .btn.sm{height:40px;padding:0 16px;font-size:13px;display:inline-flex;align-items:center;justify-content:center}
.rowline .input{height:40px}
.catsearch{position:relative;display:flex;align-items:center}
.catsearch svg{position:absolute;left:11px;width:15px;height:15px;color:#94a3b8;pointer-events:none}
.catsearch .input{padding-left:34px;width:240px}
.catbar select.input{min-width:140px;padding-right:8px;cursor:pointer}
.catcount{font-size:12.5px;font-weight:650;color:#475569;white-space:nowrap;padding-left:6px}
.catfoot{padding:12px 18px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.iconbtn.sm{width:32px;height:32px;border-radius:8px;color:#64748b}
.iconbtn.sm:hover{border-color:#f0dfe2;color:var(--red);background:var(--red-soft)}
.iconbtn.sm svg{width:15px;height:15px}
/* Card footer */
.cardfoot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 18px;border-top:1px solid var(--line)}
.cardfoot .total{font-size:13.5px;color:#475569}
.cardfoot .total b{color:var(--ink);font-weight:700;font-size:15.5px;margin-left:4px}
/* Stock level */
.lvl{display:flex;align-items:center;gap:8px;justify-content:flex-end}
.lvl-track{width:74px;height:6px;border-radius:4px;background:#eef1f5;overflow:hidden}
.lvl-track i{display:block;height:100%;border-radius:4px}
.lvl-track i.ok{background:#22a05a}.lvl-track i.low{background:#dc2626}
/* Workflow */
.wf{display:flex;align-items:stretch;gap:8px;flex-wrap:wrap}
.wf-step{flex:1 1 150px;min-width:0;display:flex;align-items:center;gap:9px;border:1px solid var(--line);border-radius:11px;padding:10px 10px;background:#fff;transition:border-color .15s,box-shadow .15s,transform .1s}
.wf-step:hover{border-color:#f0dfe2;box-shadow:0 6px 16px rgba(165,44,67,.08);transform:translateY(-1px)}
.wf-ic{width:32px;height:32px;border-radius:9px;background:var(--red-soft);color:var(--red);display:grid;place-items:center;flex:none}
.wf-ic svg{width:18px;height:18px}
.wf-step b{display:block;font-size:11.5px;font-weight:650;color:var(--ink);white-space:normal}
.wf-step span{display:block;font-size:9.5px;color:var(--muted);margin-top:1px}
.wf-arrow{display:grid;place-items:center;color:#cbd5e1;flex:none}
.wf-arrow svg{width:16px;height:16px}
.searchres{display:flex;flex-direction:column;gap:6px}
.searchres a{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:#fff;font-size:13px}
.searchres a:hover{border-color:#f0dfe2;background:#fffafa}
.searchres small{color:var(--muted);font-size:11.5px}
@media (max-width:1100px){.g4{grid-template-columns:repeat(2,minmax(0,1fr))}.g3{grid-template-columns:repeat(2,minmax(0,1fr))}.g23,.g13{grid-template-columns:1fr}}
@media (max-width:900px){
 .app{flex-direction:column}
 .main{margin-left:0;width:100%;max-width:100%}
 .burger{display:inline-grid}
 .sidebar{position:fixed;top:0;left:0;height:100vh;width:260px;transform:translateX(-100%);transition:transform .25s;z-index:100;border-right:1px solid var(--line);overflow-y:auto}
 .sidebar.open{transform:translateX(0)}
 .brand{padding:12px 14px}
 .nav{flex-direction:column;overflow-x:visible;gap:2px;padding:6px 10px 10px}
 .nav .group,.nav-label{display:block}
 .nav a{white-space:normal;margin-bottom:2px}
 .nav a.on{box-shadow:none}
 .sidefoot{display:none}
 .topbar{height:auto;min-height:56px;padding:8px 12px;gap:8px;flex-wrap:wrap}
 .top-actions{flex:1 1 100%;width:100%;justify-content:space-between;flex-wrap:nowrap}
 .search{flex:1 1 auto;width:auto;min-width:0;height:40px}
 .topsearch input{width:180px}
 .content{padding:16px 14px 50px}
 .g2,.g3,.g4{grid-template-columns:1fr}
 .card .body{overflow-x:auto}
 .pagehead .ptitle{font-size:21px}
 .wf{flex-direction:column;flex-wrap:nowrap}
 .wf-step{width:100%;flex:none}
 .wf-arrow{display:none}
 .wf-step b{white-space:normal}
}
@media (max-width:560px){.topsearch{display:none}.search{display:none}.wf-arrow{display:none}}
@media print{
 body{background:#fff;font-size:12px}
 .sidebar,.topbar,.no-print,.msg,.tabs,.stepbar{display:none!important}
 .main{margin:0}
 .content{padding:0;max-width:none}
 .sheet{border:0;padding:0;max-width:none;border-radius:0}
 .app{display:block}
}
/* Soft abstract background waves */
@media (prefers-reduced-motion: reduce){body::before,body::after{animation:none}}
@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}
/* Subtle transitions */
.btn,.iconbtn,.nav-item,.nav a,.tabs a,.tab,.stepbar a,.wf-step,.primary,.soft-btn,.view-all,.card,.panel{transition:background .18s,color .18s,border-color .18s,box-shadow .18s,transform .18s}
/* Attached inventory UI component classes */
.panel{background:rgba(255,255,255,.88);border:1px solid #f0e2e4;border-radius:21px;padding:22px;box-shadow:var(--shadow);margin-bottom:19px}
.panel-heading{display:flex;align-items:center;gap:14px;margin-bottom:20px}
.panel-icon{width:47px;height:47px;border-radius:50%;background:linear-gradient(135deg,#a83950,#762039);color:#fff;display:grid;place-items:center;font-size:21px;box-shadow:0 5px 13px #8d263c30;flex:none}
.panel-heading h2{font-size:20px;margin:0 0 3px;letter-spacing:-.4px;font-weight:700}
.panel-heading p{margin:0;color:var(--muted);font-size:13px}
.form-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:16px}
.field{min-width:0}
.field label{display:block;font-weight:600;color:#55434d;margin:0 0 7px;font-size:12px}
.control{height:43px;width:100%;border:1px solid #ead9dd;border-radius:12px;background:#fffdfd;padding:0 13px;color:#4d3e47;outline:none;box-shadow:inset 0 1px 2px #5b1d2b08;transition:border .2s,box-shadow .2s;font-family:inherit;font-size:13px}
.control:focus{border-color:#b65a6c;box-shadow:0 0 0 3px #b65a6c18}
.control::placeholder{color:#a9959d}
.lines{margin-top:20px}
.line-head,.line-row{display:grid;grid-template-columns:1.5fr .9fr .95fr .9fr 42px;gap:14px;align-items:end}
.line-head{padding:0 0 8px;color:#6b5862;font-size:12px;font-weight:700}
.line-row{margin-bottom:10px}
.line-total{height:43px;display:flex;align-items:center;justify-content:center;font-weight:600;color:#5d4a54}
.remove{height:38px;width:38px;border-radius:50%;border:1px solid #f0dfe2;background:#fff;color:#805363;font-size:17px;cursor:pointer}
.form-footer{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #f2e6e8;margin-top:18px;padding-top:17px;gap:10px}
.soft-btn{border:0;background:#fae8ea;color:var(--red);border-radius:14px;padding:13px 18px;font-weight:700;cursor:pointer}
.soft-btn:hover{background:#f4dadd}
.recent{padding:19px 16px 16px}
.recent-head{display:flex;align-items:center;justify-content:space-between;margin:0 2px 14px}
.recent-head .panel-heading{margin:0}
.view-all{border:0;background:#fae8ea;color:var(--red);border-radius:13px;padding:11px 16px;font-weight:700;cursor:pointer}
.table-wrap{border:1px solid #f0dfe2;border-radius:15px;overflow:hidden}
.empty-icon{font-size:29px;display:block;margin-bottom:5px;opacity:.65}
.placeholder-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.mini-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:19px}
.mini-card h3{margin:0 0 7px;font-size:15px}
.mini-card p{color:var(--muted);margin:0;font-size:12px}
.tab{height:42px;padding:0 19px;border:0;border-radius:13px;background:transparent;color:#63535e;font-weight:600;white-space:nowrap;transition:.2s;cursor:pointer}
.tab:hover{background:#fbf0f1;color:var(--red)}
.tab.active{background:#f9e7e9;color:var(--red);position:relative}
.tab.active:after{content:"";position:absolute;bottom:-6px;left:17px;right:17px;height:3px;background:var(--red);border-radius:4px}
.primary{border:0;border-radius:16px;padding:14px 22px;background:linear-gradient(135deg,#a9364d,#762039);color:#fff;font-weight:700;box-shadow:0 8px 18px #8d263c2b;cursor:pointer}
.primary:hover{transform:translateY(-2px);box-shadow:0 11px 22px #8d263c3b}
.search{width:310px;height:42px;border:1px solid #f0e2e4;border-radius:25px;background:#fffdfc;display:flex;align-items:center;gap:10px;padding:0 15px;color:#9a8990;box-shadow:0 3px 10px #5d1e2d0b}
.search input{border:0;outline:0;background:transparent;width:100%;font-size:12px;color:var(--ink)}
.search svg{width:16px;height:16px;color:#9a8990}
.round-btn{height:40px;width:40px;border:1px solid #f1e2e4;border-radius:50%;background:#fff;color:var(--red);font-size:17px;box-shadow:0 3px 10px #5d1e2d0b;display:grid;place-items:center;cursor:pointer}
.round-btn svg{width:20px;height:20px}
.profile{height:42px;border:1px solid #f1e2e4;border-radius:25px;background:#fff;padding:3px 9px 3px 4px;display:flex;align-items:center;gap:8px;color:var(--red)}
.profile .avatar{width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#ef596a,#a51d39);color:#fff;display:grid;place-items:center;font-size:12px;font-weight:700}
`;

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  products: '<path d="M21 8l-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  inventory: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
  customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  vans: '<path d="M1 3h14v13H1z"/><path d="M15 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
  issuance: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  pos: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 18v3"/>',
  spot: '<path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><circle cx="7" cy="7" r="1.2"/>',
  settlement: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
  recovery: '<path d="M3 2v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L3 8"/>',
  accounts: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8"/><path d="M8 10h2M14 10h2M8 14h2M14 14h2M8 18h2M14 18h2"/>',
  reports: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16V5"/>',
  admin: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.2"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  truck: '<path d="M1 3h14v13H1z"/><path d="M15 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><path d="M12 2v10"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  bottle: '<path d="M10 2h4v3l1.5 2.5A5 5 0 0 1 16 10v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-9a5 5 0 0 1 .5-2.5L10 5Z"/><path d="M8 11h8"/>',
};

export function iconSvg(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

const NAV = [
  ['Overview', [['/', 'Dashboard', 'home']]],
  ['Masters', [
    ['/products', 'Products & Rates', 'products'],
    ['/inventory', 'Inventory & Stock', 'inventory'],
    ['/customers', 'Customers & Area', 'customers'],
    ['/vans', 'Vans & Salesmen', 'vans'],
  ]],
  ['Distribution', [
    ['/issuance', 'Morning Issuance', 'issuance'],
    ['/pos', 'Counter Sales (POS)', 'pos'],
    ['/spot-sales', 'Spot Sales', 'spot'],
    ['/settlement', 'Van Settlement', 'settlement'],
  ]],
  ['Finance', [
    ['/recovery', 'Credit & Recovery', 'recovery'],
    ['/accounts', 'Accounts & Finance', 'accounts'],
    ['/reports', 'Reports', 'reports'],
  ]],
  ['Admin', [['/admin', 'Users & Security', 'admin']]],
];

const ALLOWED = {
  salesman: ['/', '/spot-sales', '/settlement', '/recovery'],
  accountant: ['/', '/products', '/inventory', '/customers', '/spot-sales', '/settlement', '/recovery', '/accounts', '/reports', '/vans'],
  manager: ['/', '/products', '/inventory', '/customers', '/vans', '/issuance', '/pos', '/spot-sales', '/settlement', '/recovery', '/reports'],
  admin: null,
};

export function canSee(role, path) {
  if (path === '/search' || path === '/alerts') return true;
  const allow = ALLOWED[role];
  if (allow === null) return true;
  if (!allow) return false;
  return allow.includes(path);
}

const FLOW = [
  ['/issuance', '1', 'Morning issuance'],
  ['/pos', '2', 'Counter sales'],
  ['/spot-sales', '3', 'Spot sales'],
  ['/settlement', '4', 'Van settlement'],
  ['/recovery', '5', 'Credit recovery'],
];

export function flowBar(active = '') {
  return html`<div class="stepbar no-print" aria-label="Daily workflow">${FLOW.map(([href, n, label], i) => html`${i ? html`<span class="sep">${raw(iconSvg('chevronRight'))}</span>` : ''}<a href="${href}" class="${href === active ? 'on' : ''}" ${href === active ? raw('aria-current="step"') : ''}><i>${n}</i>${label}</a>`)}</div>`;
}

export function navFor(role) {
  const out = [];
  for (const [group, items] of NAV) {
    const shown = items.filter(([href]) => canSee(role, href));
    if (shown.length) out.push([group, shown]);
  }
  return out;
}

function initials(name = '') {
  const p = String(name).trim().split(/\s+/).filter(Boolean);
  return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : (p[0] || 'U').slice(0, 2)).toUpperCase();
}

export function layout({ user, active, title, subtitle = '', actions = '', children, ok = '', err = '' }) {
  const nav = navFor(user.role)
    .map(([group, items]) => html`<div class="nav-label">${group}</div>${items.map(([href, label, ic]) => html`<a href="${href}" class="nav-item ${href === active ? 'active' : ''}"><span class="ico">${raw(iconSvg(ic))}</span><span>${label}</span></a>`)}`)
    .join('');
  const today = niceDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }));
  let crumb = title;
  for (const [, items] of navFor(user.role)) for (const [href, label] of items) if (href === active) crumb = label;
  const init = initials(user.name);
  return html`<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · Bilal Trader ERP</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@600;700;800&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/styles.css?v=28" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='22' fill='%23a52c43'/><text x='50' y='68' font-size='52' font-family='Arial' font-weight='bold' text-anchor='middle' fill='white'>C</text></svg>" />
</head>
<body>
<div class="app">
  <div class="backdrop" id="backdrop"></div>
  <aside class="sidebar" id="sidebar">
    <a class="brand" href="/"><div class="brand-mark">BT</div><div class="brand-copy"><div class="brand-name">Bilal Trader</div><div class="brand-sub">Distribution ERP</div></div></a>
    <nav class="nav">${raw(nav)}</nav>
    <div class="admin">
      <div class="avatar">${init}</div><div><strong>${user.name}</strong><small>${user.role}</small></div>
      <form method="post" action="/logout"><button class="logout" type="submit" title="Sign out" aria-label="Sign out">${raw(iconSvg('logout'))}</button></form>
    </div>
  </aside>
  <main class="main">
    <header class="topbar">
      <button class="burger" id="burger" aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
      <div class="breadcrumb"><span class="home">${raw(iconSvg('home'))}</span><span style="color:#b8a7ae">›</span><span>${crumb}</span></div>
      <div class="top-actions">
        <form class="search" method="get" action="/search" role="search"><span>${raw(iconSvg('search'))}</span><input name="q" type="search" placeholder="Search products, customers, vans..." aria-label="Search" /></form>
        <a class="round-btn no-print" href="/alerts" title="Alerts & pending tasks" aria-label="Alerts & pending tasks">${raw(iconSvg('bell'))}</a>
        <a class="profile" href="${user.role === 'admin' ? '/admin' : '/'}" title="${user.name} · ${user.role}"><span class="avatar">${init}</span><span>⌄</span></a>
      </div>
    </header>
    <section class="content">
      <div class="page-head">
        <div><h1 class="ptitle">${title}</h1>${subtitle ? html`<div class="psub">${subtitle}</div>` : ''}</div>
        <div class="rowline no-print">${raw(actions)}</div>
      </div>
      ${ok ? html`<div class="msg ok">${ok}</div>` : ''}
      ${err ? html`<div class="msg err">${err}</div>` : ''}
      ${children}
    </section>
  </main>
</div>
<script>
function addRow(tplId, bodyId, prefix){
  var tpl = document.getElementById(tplId);
  if(!tpl) return;
  var body = document.getElementById(bodyId);
  var n = body.querySelectorAll('tr').length;
  var frag = tpl.content.cloneNode(true);
  frag.querySelectorAll('[name]').forEach(function(el){ el.name = el.name.replaceAll('__i__', n); });
  body.appendChild(frag);
  if(typeof window.recalc === 'function') window.recalc();
}
function removeRow(btn){
  var tr = btn.closest('tr');
  var body = tr.parentElement;
  if(body.querySelectorAll('tr').length <= 1){ tr.querySelectorAll('input').forEach(function(i){ i.value = i.type==='number'?0:''; }); }
  else { tr.remove(); }
  if(typeof window.recalc === 'function') window.recalc();
}
function nval(id){ var el = document.getElementById(id); var v = el ? parseFloat(el.value) : 0; return isFinite(v) ? v : 0; }
function fmt(n){ return (Math.round(n*100)/100).toLocaleString('en-US',{maximumFractionDigits:2}); }
(function(){
  var burger = document.getElementById('burger');
  var sidebar = document.getElementById('sidebar');
  var backdrop = document.getElementById('backdrop');
  if(!burger) return;
  function open(){ sidebar.classList.add('open'); backdrop.classList.add('open'); }
  function close(){ sidebar.classList.remove('open'); backdrop.classList.remove('open'); }
  burger.addEventListener('click', function(){ sidebar.classList.contains('open') ? close() : open(); });
  backdrop.addEventListener('click', close);
  sidebar.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', close); });
})();
</script>
</body></html>`;
}

export const field = (label, name, opts = {}) => {
  const { type = 'text', value = '', required = false, step = null, placeholder = '', hint = '', min = null, readonly = false, max = null } = opts;
  return html`<label class="field"><span>${label}</span>
    <input type="${type}" id="${name}" name="${name}" value="${value ?? ''}"
      ${required ? raw('required') : ''}
      ${step !== null ? raw(`step="${step}"`) : ''}
      ${min !== null ? raw(`min="${min}"`) : ''}
      ${max !== null ? raw(`max="${max}"`) : ''}
      ${readonly ? raw('readonly') : ''}
      placeholder="${placeholder}" autocomplete="off" />
    ${hint ? html`<em>${hint}</em>` : ''}
  </label>`;
};

export const selectField = (label, name, options, opts = {}) => {
  const { selected = '', required = false, hint = '', blank = '' } = opts;
  return html`<label class="field"><span>${label}</span>
    <select name="${name}" ${required ? raw('required') : ''}>
      ${blank ? html`<option value="">${blank}</option>` : ''}
      ${options.map(([v, l]) => html`<option value="${v}" ${String(v) === String(selected) ? raw('selected') : ''}>${l}</option>`)}
    </select>
    ${hint ? html`<em>${hint}</em>` : ''}
  </label>`;
};

export const card = (title, body, opts = {}) => {
  const { actions = '', hint = '', tight = false, className = '' } = opts;
  return html`<section class="card ${className}">
    ${title ? html`<div class="head"><div><h3>${title}</h3>${hint ? html`<div class="hint">${hint}</div>` : ''}</div><div class="rowline no-print">${raw(actions)}</div></div>` : ''}
    <div class="body ${tight ? 'tight' : ''}">${body}</div>
  </section>`;
};

function statIcon(label = '', tone = '') {
  const l = label.toLowerCase();
  if (l.includes('sale')) return 'reports';
  if (l.includes('cash')) return 'cash';
  if (l.includes('profit') || l.includes('income')) return 'wallet';
  if (l.includes('outstanding') || l.includes('receivable') || l.includes('shortage')) return 'coins';
  if (l.includes('stock') || l.includes('van') || l.includes('carton') || l.includes('alert')) return 'box';
  if (l.includes('pending') || l.includes('draft') || l.includes('approval')) return 'receipt';
  if (l.includes('user')) return 'customers';
  if (l.includes('bank')) return 'wallet';
  if (tone === 'green') return 'cash';
  if (tone === 'red') return 'reports';
  return 'reports';
}

export const stat = (label, value, hint = '', tone = '') => html`<div class="card stat ${tone}">
  <div class="stat-ic">${raw(iconSvg(statIcon(label, tone)))}</div>
  <div><div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>
</div>`;

export const badge = (text, tone = 'mute') => html`<span class="badge ${tone}">${text}</span>`;

export const statusBadge = (status) =>
  status === 'posted' ? badge('Posted', 'ok') : status === 'void' ? badge('Void', 'bad') : badge('Draft', 'warn');

export const tableHead = (cols) => html`<tr>${cols.map((c) => {
  const [label, cls] = Array.isArray(c) ? c : [c, ''];
  return html`<th class="${cls}">${label}</th>`;
})}</tr>`;

export const moneyCell = (v, cls = '') => html`<td class="num mono ${cls}">${money(v)}</td>`;

export const emptyRow = (cols, text = 'No records found.') => html`<tr><td colspan="${cols}" class="empty">${text}</td></tr>`;
