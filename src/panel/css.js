/* ============================================================================
 * Panel stylesheet — premium RTL design system
 * ========================================================================== */
import { CSS as TOKENS } from '../theme.js';

export const CSS = TOKENS + `
/* ============================== Layout ================================== */
.app{display:grid;grid-template-columns:274px minmax(0,1fr);min-height:100vh;background:
  radial-gradient(1200px 600px at 85% -10%, color-mix(in srgb, var(--brand) 9%, transparent), transparent 60%),
  radial-gradient(900px 500px at 0% 100%, color-mix(in srgb, var(--gold) 7%, transparent), transparent 55%),
  var(--bg)}
.sidebar{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:6px;
  background:linear-gradient(180deg,#0b2b1f 0%,#0a241b 50%,#071a13 100%);
  color:#e9f5ee;padding:18px 14px 14px;border-inline-start:1px solid rgba(255,255,255,.05);z-index:30}
.sidebar::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(400px 220px at 90% 0%, rgba(52,211,153,.16), transparent 70%)}
html[data-theme="light"] .sidebar{background:linear-gradient(180deg,#0c2f22,#0a2519 55%,#071a13)}
.brand{display:flex;align-items:center;gap:11px;padding:8px 8px 14px;position:relative;z-index:1}
.brand-mark{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font-size:22px;
  background:linear-gradient(135deg,#34d399,#059669);box-shadow:0 6px 18px -6px rgba(52,211,153,.7), inset 0 1px 0 rgba(255,255,255,.35);flex:none}
.brand-text b{display:block;font-size:15px;letter-spacing:.2px}
.brand-text span{display:block;font-size:11px;color:#8fbfa9;margin-top:-2px}
.nav-scroll{flex:1;overflow-y:auto;padding-inline:2px;position:relative;z-index:1;scrollbar-width:thin;scrollbar-color:#1e4a38 transparent}
.nav-scroll::-webkit-scrollbar-thumb{background:#1d4a37;border-color:transparent}
.nav-group{margin:10px 0 4px;padding:0 10px;font-size:10.5px;font-weight:700;letter-spacing:.6px;color:#6fa38c}
.nav-item{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:11px;color:#cfe8dc;cursor:pointer;
  font-size:13.5px;font-weight:600;transition:background .18s,color .18s,transform .18s;position:relative;border:1px solid transparent}
.nav-item:hover{background:rgba(255,255,255,.06);color:#fff}
.nav-item.active{background:linear-gradient(90deg,rgba(52,211,153,.18),rgba(52,211,153,.05));color:#fff;
  border-color:rgba(52,211,153,.28)}
.nav-item.active::before{content:"";position:absolute;inset-inline-start:-14px;top:20%;height:60%;width:3px;border-radius:9px;background:#34d399}
.nav-item .ico{opacity:.85}
.nav-item.active .ico{opacity:1;color:#34d399}
.nav-badge{margin-inline-start:auto;background:#f59e0b;color:#1c1203;border-radius:999px;font-size:10.5px;font-weight:800;padding:1px 7px;line-height:1.7}
.nav-badge.red{background:#f87171;color:#2b0606}
.sidebar-foot{position:relative;z-index:1;margin-top:6px;padding-top:10px;border-top:1px solid rgba(255,255,255,.08)}
.conn-card{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.05);
  border:1px solid rgba(255,255,255,.07);cursor:pointer;transition:.2s}
.conn-card:hover{background:rgba(255,255,255,.09)}
.conn-card b{font-size:12px;display:block;color:#e9f5ee}
.conn-card small{font-size:10.5px;color:#8fbfa9;display:block;line-height:1.5}
.dot{width:9px;height:9px;border-radius:99px;background:#64748b;flex:none;position:relative}
.dot.live{background:#34d399;box-shadow:0 0 0 4px rgba(52,211,153,.18)}
.dot.live::after{content:"";position:absolute;inset:-4px;border-radius:99px;border:1px solid rgba(52,211,153,.5);animation:ping 2s infinite}
.dot.err{background:#f87171;box-shadow:0 0 0 4px rgba(248,113,113,.15)}
@keyframes ping{0%{transform:scale(.7);opacity:.8}80%,100%{transform:scale(1.9);opacity:0}}

.main{min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:20;height:var(--header-h);display:flex;align-items:center;gap:12px;padding:0 22px;
  background:color-mix(in srgb, var(--bg) 78%, transparent);backdrop-filter:saturate(1.5) blur(14px);-webkit-backdrop-filter:blur(14px);
  border-bottom:1px solid var(--line)}
.page-title{font-size:16px;font-weight:800;display:flex;align-items:center;gap:9px;white-space:nowrap}
.page-title .crumb{color:var(--text-3);font-size:12px;font-weight:600}
.topbar-spacer{flex:1}
.topbar-actions{display:flex;align-items:center;gap:8px}
.content{padding:22px;max-width:1320px;width:100%;margin:0 auto;flex:1;animation:fadeUp .35s var(--ease)}
@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.page-head h1{font-size:23px;margin:0;letter-spacing:-.2px}
.page-head p{color:var(--text-2);margin:5px 0 0;font-size:13px}
.page-head .actions{display:flex;gap:8px;flex-wrap:wrap}
.grid{display:grid;gap:16px}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.g-hero{grid-template-columns:1.55fr .95fr}
.split{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(280px,.9fr);gap:16px}
.stack{display:flex;flex-direction:column;gap:16px}
.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.between{justify-content:space-between}
.wrap{flex-wrap:wrap}
.muted{color:var(--text-2)}
.faint{color:var(--text-3)}
.small{font-size:12.5px}
.tiny{font-size:11px}
.center{text-align:center}
.grow{flex:1;min-width:0}
@media (max-width:1180px){.g4{grid-template-columns:repeat(2,1fr)}.g-hero,.split{grid-template-columns:1fr}}
@media (max-width:980px){
  .app{grid-template-columns:1fr}
  .sidebar{position:fixed;inset-inline-start:0;top:0;bottom:0;width:min(300px,86vw);transform:translateX(102%);transition:transform .3s var(--ease);box-shadow:-20px 0 60px rgba(0,0,0,.4)}
  html[dir="rtl"] .sidebar{transform:translateX(102%)}
  .sidebar.open{transform:none!important}
  .scrim{position:fixed;inset:0;background:rgba(3,10,7,.55);backdrop-filter:blur(2px);z-index:29;animation:fade .2s}
  @keyframes fade{from{opacity:0}to{opacity:1}}
  .g3,.g2{grid-template-columns:1fr}
  .content{padding:14px}
  .topbar{padding:0 14px}
  .hide-sm{display:none!important}
}
@media (max-width:560px){.g4{grid-template-columns:1fr 1fr}.page-head h1{font-size:19px}}

/* =============================== Cards ================================== */
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px;
  box-shadow:var(--shadow-1);transition:box-shadow .25s,border-color .25s,transform .25s}
.card.hover:hover{box-shadow:var(--shadow-2);border-color:var(--line-2);transform:translateY(-2px)}
.card.tight{padding:13px}
.card.flush{padding:0;overflow:hidden}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:13px}
.card-head h3{margin:0;font-size:14.5px;display:flex;align-items:center;gap:8px}
.card-head .ico{color:var(--brand)}
.card-sub{color:var(--text-3);font-size:12px;margin:-8px 0 12px}
.hero{position:relative;overflow:hidden;border-radius:var(--radius-lg);padding:24px;color:#fff;
  background:linear-gradient(135deg,#065f46 0%,#047857 45%,#0f766e 100%);
  box-shadow:0 18px 40px -18px rgba(6,95,70,.65);border:1px solid rgba(255,255,255,.12)}
.hero::before{content:"";position:absolute;inset:-40% -20% auto auto;width:420px;height:420px;border-radius:50%;
  background:radial-gradient(circle,rgba(255,255,255,.20),transparent 65%);pointer-events:none}
.hero::after{content:"";position:absolute;inset:auto auto -60% -10%;width:320px;height:320px;border-radius:50%;
  background:radial-gradient(circle,rgba(250,204,21,.25),transparent 62%);pointer-events:none}
.hero h2{margin:0 0 6px;font-size:22px;letter-spacing:-.2px}
.hero p{margin:0;color:rgba(255,255,255,.82);font-size:13px;max-width:46ch}
.hero .hero-row{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap;position:relative;z-index:1}
.hero .stat-inline{display:flex;gap:22px;margin-top:18px;flex-wrap:wrap;position:relative;z-index:1}
.hero .stat-inline b{display:block;font-size:21px;line-height:1.3}
.hero .stat-inline span{font-size:11px;color:rgba(255,255,255,.72)}
.section-title{display:flex;align-items:center;gap:9px;font-size:14px;font-weight:800;margin:4px 0 12px}
.section-title .line{flex:1;height:1px;background:var(--line)}

/* =============================== Buttons ================================ */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:38px;padding:0 15px;border-radius:11px;
  font-size:13px;font-weight:700;cursor:pointer;border:1px solid transparent;background:var(--surface-3);color:var(--text);
  transition:transform .15s,box-shadow .2s,background .2s,opacity .2s;white-space:nowrap;user-select:none;position:relative;overflow:hidden}
.btn:hover{transform:translateY(-1px)}
.btn:active{transform:translateY(0) scale(.99)}
.btn:disabled{opacity:.5;cursor:not-allowed;transform:none!important}
.btn .ico{width:17px;height:17px}
.btn-primary{background:linear-gradient(135deg,#16a34a,#059669);color:#fff;box-shadow:0 8px 20px -10px rgba(22,163,74,.85),inset 0 1px 0 rgba(255,255,255,.22)}
.btn-primary:hover{box-shadow:0 12px 26px -10px rgba(22,163,74,.95)}
.btn-dark{background:linear-gradient(135deg,#123c2c,#0b2b1f);color:#eaf7f0}
.btn-gold{background:linear-gradient(135deg,#f3c96b,#d9a02e);color:#3a2703;box-shadow:0 8px 18px -10px rgba(217,160,46,.8)}
.btn-danger{background:var(--danger-soft);color:var(--danger);border-color:color-mix(in srgb,var(--danger) 22%,transparent)}
.btn-danger:hover{background:color-mix(in srgb,var(--danger) 16%,transparent)}
.btn-ghost{background:transparent;border-color:var(--line);color:var(--text-2)}
.btn-ghost:hover{background:var(--surface-3);color:var(--text)}
.btn-soft{background:var(--brand-soft);color:var(--brand-2);border-color:color-mix(in srgb,var(--brand) 18%,transparent)}
html[data-theme="dark"] .btn-soft{color:var(--brand)}
.btn-white{background:#fff;color:#0b2b1f}
.btn-sm{height:31px;padding:0 11px;font-size:12px;border-radius:9px}
.btn-xs{height:26px;padding:0 8px;font-size:11px;border-radius:8px;gap:5px}
.btn-lg{height:46px;padding:0 22px;font-size:14px;border-radius:13px}
.btn-icon{width:38px;padding:0;flex:none}
.btn-icon.btn-sm{width:31px}.btn-icon.btn-xs{width:26px}
.btn-block{width:100%}
.link-btn{background:none;border:0;color:var(--brand);font-weight:700;font-size:12.5px;cursor:pointer;padding:2px 4px;border-radius:6px}
.link-btn:hover{background:var(--brand-soft)}
.fab{position:fixed;inset-inline-start:20px;bottom:20px;z-index:25;box-shadow:var(--shadow-3)}

/* ================================ Pills ================================= */
.pill{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:700;
  background:var(--surface-3);color:var(--text-2);white-space:nowrap;border:1px solid transparent}
.pill .dot{width:7px;height:7px;box-shadow:none}
.pill.ok{background:var(--ok-soft);color:var(--ok)}
.pill.warn{background:var(--warn-soft);color:var(--warn)}
.pill.danger{background:var(--danger-soft);color:var(--danger)}
.pill.info{background:var(--info-soft);color:var(--info)}
.pill.bale{background:var(--bale-soft);color:var(--bale)}
.pill.gold{background:var(--gold-soft);color:var(--gold)}
.pill.brand{background:var(--brand-soft);color:var(--brand-2)}
html[data-theme="dark"] .pill.brand{color:var(--brand)}
.pill.outline{background:transparent;border-color:var(--line-2)}
.pill.sm{height:20px;font-size:10px;padding:0 7px}

/* =============================== Fields ================================= */
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:13px}
.field > label{font-size:12.5px;font-weight:700;color:var(--text-2);display:flex;align-items:center;gap:6px}
.field .hint{font-size:11.5px;color:var(--text-3);line-height:1.6}
.field .err{font-size:11.5px;color:var(--danger);font-weight:600}
.input,.select,.textarea{width:100%;height:40px;padding:0 12px;border-radius:11px;border:1.5px solid var(--line);
  background:var(--surface-2);color:var(--text);font-size:13.5px;transition:border-color .2s,box-shadow .2s,background .2s;outline:none}
.textarea{height:auto;min-height:96px;padding:10px 12px;line-height:1.9;resize:vertical}
.input:focus,.select:focus,.textarea:focus{border-color:var(--brand);box-shadow:0 0 0 3.5px color-mix(in srgb,var(--brand) 16%,transparent);background:var(--surface)}
.input::placeholder,.textarea::placeholder{color:var(--text-3)}
.input.invalid,.textarea.invalid{border-color:var(--danger);box-shadow:0 0 0 3px var(--danger-soft)}
.input.ltr,.textarea.ltr,.mono-input{direction:ltr;text-align:left;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px}
.select{appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%237b8a80' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:left 10px center;background-size:16px;padding-left:32px}
html[dir="rtl"] .input.ltr{text-align:left}
.input-group{display:flex;gap:8px}
.input-group .input{flex:1}
.input-wrap{position:relative}
.input-wrap .ico-abs{position:absolute;inset-inline-end:12px;top:50%;transform:translateY(-50%);color:var(--text-3);cursor:pointer}
.input-wrap .input{padding-inline-end:38px}
.search{position:relative;min-width:200px}
.search .ico{position:absolute;inset-inline-start:11px;top:50%;transform:translateY(-50%);color:var(--text-3);width:16px;height:16px}
.search .input{padding-inline-start:36px;height:37px;background:var(--surface)}
.check{display:flex;align-items:flex-start;gap:9px;padding:11px 12px;border:1.5px solid var(--line);border-radius:12px;cursor:pointer;transition:.2s;background:var(--surface-2)}
.check:hover{border-color:var(--line-2)}
.check.on{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 7%,var(--surface))}
.check input{margin-top:3px;accent-color:var(--brand);width:16px;height:16px}
.check b{display:block;font-size:12.5px}
.check small{display:block;font-size:11px;color:var(--text-3);margin-top:2px;line-height:1.5}
.switch{position:relative;width:42px;height:24px;border-radius:999px;background:var(--line-2);cursor:pointer;transition:.25s;flex:none;border:0;padding:0}
.switch::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .25s var(--ease);box-shadow:0 1px 3px rgba(0,0,0,.3)}
.switch.on{background:var(--brand)}
.switch.on::after{transform:translateX(-18px)}
html[dir="ltr"] .switch.on::after{transform:translateX(18px)}
.switch-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 2px;border-bottom:1px dashed var(--line)}
.switch-row:last-child{border-bottom:0}
.switch-row b{display:block;font-size:13px}
.switch-row small{display:block;color:var(--text-3);font-size:11.5px;margin-top:2px;max-width:52ch;line-height:1.55}
.range{width:100%;accent-color:var(--brand)}
.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
.form-grid .full{grid-column:1/-1}
@media (max-width:640px){.form-grid{grid-template-columns:1fr}}

/* =============================== Tables ================================= */
.table-wrap{overflow:auto;border-radius:var(--radius);border:1px solid var(--line);background:var(--surface)}
table.tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:12.8px;min-width:600px}
.tbl th{position:sticky;top:0;background:var(--surface-2);text-align:right;padding:10px 13px;font-size:11px;font-weight:800;
  color:var(--text-3);letter-spacing:.3px;border-bottom:1px solid var(--line);white-space:nowrap;z-index:1}
.tbl td{padding:10px 13px;border-bottom:1px solid var(--line);vertical-align:middle}
.tbl tr:last-child td{border-bottom:0}
.tbl tbody tr{transition:background .15s}
.tbl tbody tr:hover{background:var(--surface-2)}
.tbl .actions-cell{display:flex;gap:4px;justify-content:flex-end;opacity:.55;transition:opacity .2s}
.tbl tr:hover .actions-cell{opacity:1}
.tbl .cell-main{display:flex;align-items:center;gap:9px;min-width:0}
.tbl .cell-main b{font-size:12.8px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
.tbl .cell-main small{font-size:10.5px;color:var(--text-3);display:block}
@media (max-width:700px){.tbl th:nth-child(n+4),.tbl td:nth-child(n+4){display:none}}

/* =============================== Avatars ================================ */
.avatar{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-size:12.5px;font-weight:800;flex:none;
  color:#fff;letter-spacing:.2px;position:relative;overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.avatar.sm{width:28px;height:28px;border-radius:9px;font-size:10.5px}
.avatar.lg{width:52px;height:52px;border-radius:15px;font-size:17px}
.avatar.xl{width:76px;height:76px;border-radius:20px;font-size:24px}
.avatar .status{position:absolute;inset-inline-end:-1px;bottom:-1px;width:11px;height:11px;border-radius:99px;border:2px solid var(--surface)}
.avatar-0{background:linear-gradient(135deg,#059669,#065f46)}
.avatar-1{background:linear-gradient(135deg,#0891b2,#155e75)}
.avatar-2{background:linear-gradient(135deg,#d97706,#92400e)}
.avatar-3{background:linear-gradient(135deg,#7c3aed,#4c1d95)}
.avatar-4{background:linear-gradient(135deg,#db2777,#831843)}
.avatar-5{background:linear-gradient(135deg,#2563eb,#1e3a8a)}
.avatar-6{background:linear-gradient(135deg,#65a30d,#365314)}
.avatar-7{background:linear-gradient(135deg,#dc2626,#7f1d1d)}

/* ================================ Stats ================================= */
.stat{display:flex;flex-direction:column;gap:2px;position:relative;overflow:hidden}
.stat .stat-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.stat .stat-ico{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--brand-soft);color:var(--brand-2);flex:none}
html[data-theme="dark"] .stat .stat-ico{color:var(--brand)}
.stat .stat-ico.gold{background:var(--gold-soft);color:var(--gold)}
.stat .stat-ico.info{background:var(--info-soft);color:var(--info)}
.stat .stat-ico.warn{background:var(--warn-soft);color:var(--warn)}
.stat .stat-ico.danger{background:var(--danger-soft);color:var(--danger)}
.stat .val{font-size:26px;font-weight:900;letter-spacing:-.5px;line-height:1.25;font-variant-numeric:tabular-nums}
.stat .lbl{font-size:11.5px;color:var(--text-3);font-weight:600}
.stat .delta{font-size:10.5px;font-weight:700;display:inline-flex;align-items:center;gap:3px;margin-top:4px}
.stat .delta.up{color:var(--ok)}.stat .delta.down{color:var(--danger)}
.spark{width:100%;height:34px;margin-top:8px;opacity:.9}
.spark path.line{fill:none;stroke:var(--brand);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.spark path.fill{fill:color-mix(in srgb,var(--brand) 16%,transparent);stroke:none}

/* ================================ Tabs ================================== */
.tabs{display:inline-flex;gap:3px;background:var(--surface-3);padding:4px;border-radius:12px;border:1px solid var(--line);max-width:100%;overflow:auto}
.tab{height:32px;padding:0 13px;border:0;border-radius:9px;background:transparent;color:var(--text-2);font-size:12.5px;font-weight:700;cursor:pointer;transition:.2s;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.tab:hover{color:var(--text)}
.tab.active{background:var(--surface);color:var(--brand-2);box-shadow:var(--shadow-1)}
html[data-theme="dark"] .tab.active{color:var(--brand)}

/* =============================== Modal ================================== */
.modal-root{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:18px}
.modal-backdrop{position:absolute;inset:0;background:rgba(4,12,8,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:fade .22s}
.modal{position:relative;width:min(560px,100%);max-height:92vh;overflow:auto;background:var(--surface);border:1px solid var(--line);
  border-radius:22px;box-shadow:var(--shadow-3);animation:pop .28s var(--ease)}
.modal.wide{width:min(860px,100%)}
.modal.xwide{width:min(1100px,100%)}
.modal.narrow{width:min(420px,100%)}
@keyframes pop{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}
.modal-head{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--surface);z-index:2;border-radius:22px 22px 0 0}
.modal-head h3{margin:0;font-size:15px;flex:1}
.modal-body{padding:18px 20px}
.modal-foot{display:flex;justify-content:flex-end;gap:8px;padding:14px 20px;border-top:1px solid var(--line);position:sticky;bottom:0;background:var(--surface)}
.close-x{width:32px;height:32px;border-radius:9px;border:0;background:var(--surface-3);cursor:pointer;display:grid;place-items:center;color:var(--text-2)}
.close-x:hover{background:var(--line)}

/* =============================== Toasts ================================= */
.toasts{position:fixed;inset-inline-start:18px;bottom:18px;z-index:200;display:flex;flex-direction:column;gap:8px;max-width:min(400px,90vw)}
.toast{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border-radius:13px;background:var(--surface);border:1px solid var(--line);
  box-shadow:var(--shadow-2);animation:slideIn .3s var(--ease);font-size:12.5px;line-height:1.65}
.toast.out{animation:slideOut .25s forwards}
.toast .t-ico{width:22px;height:22px;border-radius:7px;display:grid;place-items:center;flex:none;font-size:12px}
.toast.success .t-ico{background:var(--ok-soft);color:var(--ok)}
.toast.error .t-ico{background:var(--danger-soft);color:var(--danger)}
.toast.info .t-ico{background:var(--info-soft);color:var(--info)}
.toast.warn .t-ico{background:var(--warn-soft);color:var(--warn)}
.toast b{display:block;font-size:12.5px;margin-bottom:1px}
.toast .t-body{min-width:0}
.toast .t-x{margin-inline-start:auto;background:none;border:0;color:var(--text-3);cursor:pointer;padding:2px}
@keyframes slideIn{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:none}}
@keyframes slideOut{to{opacity:0;transform:translateX(-16px)}}

/* ============================== Empty / misc ============================ */
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:38px 18px;text-align:center;
  border:1.5px dashed var(--line-2);border-radius:var(--radius);background:var(--surface-2)}
.empty .e-ico{font-size:36px;filter:grayscale(.2);margin-bottom:2px;opacity:.9}
.empty b{font-size:13.5px}
.empty p{color:var(--text-3);font-size:12px;max-width:36ch;margin:0}
.divider{height:1px;background:var(--line);margin:14px 0}
.kbd{font-family:ui-monospace,monospace;font-size:11px;background:var(--surface-3);border:1px solid var(--line-2);border-bottom-width:2px;border-radius:6px;padding:1px 6px;direction:ltr;display:inline-block}
.code{background:#07231a;color:#b8f5d6;border-radius:12px;padding:13px 15px;font-family:ui-monospace,Menlo,Consolas,monospace;
  font-size:11.5px;line-height:1.85;direction:ltr;text-align:left;overflow:auto;border:1px solid #0d3a2a;position:relative;white-space:pre-wrap;word-break:break-all}
.code .tok{color:#fde68a}.code .cm{color:#5c8f79}
.copy-btn{position:absolute;top:8px;right:8px;height:26px;padding:0 9px;font-size:10.5px;border-radius:7px;border:1px solid #1c5540;
  background:#0b3a2a;color:#a7e9c9;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.copy-btn:hover{background:#135139}
.copy-btn.done{background:#14532d;color:#86efac}
html[dir="rtl"] .code{direction:ltr}
.kv{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;font-size:12.5px}
.kv dt{color:var(--text-3);font-weight:600}
.kv dd{margin:0;font-weight:600;word-break:break-word}
.tag-list{display:flex;gap:6px;flex-wrap:wrap}
.progress{height:7px;border-radius:99px;background:var(--surface-3);overflow:hidden}
.progress > i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#16a34a,#34d399);transition:width .6s var(--ease)}
.progress.gold > i{background:linear-gradient(90deg,#d9a02e,#f3c96b)}
.progress.blue > i{background:linear-gradient(90deg,#2563eb,#60a5fa)}
.list-reset{list-style:none;margin:0;padding:0}
.timeline{position:relative;padding-inline-start:20px}
.timeline::before{content:"";position:absolute;inset-inline-start:5px;top:4px;bottom:4px;width:2px;background:var(--line-2);border-radius:2px}
.timeline li{position:relative;padding-bottom:14px;font-size:12.5px}
.timeline li::before{content:"";position:absolute;inset-inline-start:-19px;top:6px;width:9px;height:9px;border-radius:99px;background:var(--surface);border:2px solid var(--brand)}
.timeline li:last-child{padding-bottom:0}
.timeline li .t-time{display:block;font-size:10.5px;color:var(--text-3);margin-top:1px}

/* ============================= Chat styling ============================= */
.chat{display:flex;flex-direction:column;gap:9px;padding:14px;overflow:auto;background:
  radial-gradient(circle at 20% 10%, color-mix(in srgb,var(--brand) 5%,transparent), transparent 40%), var(--surface-2)}
.bubble{max-width:78%;padding:8px 11px;border-radius:14px;font-size:12.5px;line-height:1.8;position:relative;white-space:pre-wrap;word-break:break-word;
  box-shadow:var(--shadow-1);animation:pop .2s var(--ease)}
.bubble.them{background:var(--surface);border:1px solid var(--line);border-end-start-radius:4px;align-self:flex-start}
.bubble.us{background:linear-gradient(135deg,#16a34a,#059669);color:#fff;border-end-end-radius:4px;align-self:flex-end}
.bubble .meta{font-size:9.5px;opacity:.65;margin-top:3px;display:flex;gap:6px;justify-content:flex-end}
.bubble.system{align-self:center;background:var(--warn-soft);color:var(--warn);font-size:11px;border-radius:9px;padding:4px 10px;box-shadow:none}
.chat-input{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line);background:var(--surface)}
.chat-input .input{height:38px}
.chat-box{display:flex;flex-direction:column;height:min(560px,68vh);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;background:var(--surface)}
.typing{display:inline-flex;gap:3px;align-items:center;padding:8px 12px}
.typing i{width:5px;height:5px;border-radius:99px;background:var(--text-3);animation:blink 1.2s infinite}
.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-2px)}}

/* ============================ Auth / gate =============================== */
.gate{min-height:100vh;display:grid;grid-template-columns:1.05fr .95fr;background:var(--bg)}
@media (max-width:900px){.gate{grid-template-columns:1fr}.gate-art{display:none}}
.gate-art{position:relative;overflow:hidden;background:linear-gradient(150deg,#052e21 0%,#064e3b 45%,#065f46 70%,#0f766e 100%);color:#fff;
  display:flex;flex-direction:column;justify-content:space-between;padding:44px}
.gate-art::before{content:"";position:absolute;width:620px;height:620px;border-radius:50%;top:-25%;right:-20%;
  background:radial-gradient(circle at 30% 30%,rgba(52,211,153,.35),transparent 60%);filter:blur(10px)}
.gate-art::after{content:"";position:absolute;width:480px;height:480px;border-radius:50%;bottom:-20%;left:-15%;
  background:radial-gradient(circle at 60% 40%,rgba(250,204,21,.22),transparent 62%)}
.gate-art .ga-brand{display:flex;align-items:center;gap:12px;position:relative;z-index:1}
.gate-art .ga-copy{position:relative;z-index:1;max-width:420px}
.gate-art .ga-copy h2{font-size:32px;line-height:1.35;margin:0 0 12px;letter-spacing:-.5px}
.gate-art .ga-copy p{color:rgba(255,255,255,.75);font-size:14px;line-height:2}
.gate-art .ga-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:20px}
.gate-art .ga-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:99px;background:rgba(255,255,255,.1);
  border:1px solid rgba(255,255,255,.16);font-size:11.5px;font-weight:600;backdrop-filter:blur(4px)}
.gate-art .ga-foot{position:relative;z-index:1;display:flex;align-items:center;gap:10px;font-size:11.5px;color:rgba(255,255,255,.6)}
.gate-form-wrap{display:flex;align-items:center;justify-content:center;padding:28px}
.gate-card{width:min(430px,100%)}
.gate-card .logo{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;font-size:27px;
  background:linear-gradient(135deg,#34d399,#059669);box-shadow:0 14px 30px -14px rgba(5,150,105,.8);margin-bottom:18px}
.gate-card h1{font-size:23px;margin:0 0 6px;letter-spacing:-.3px}
.gate-card > p{color:var(--text-2);font-size:13px;margin:0 0 22px;line-height:1.9}
.gate-card .card{padding:22px;box-shadow:var(--shadow-2)}
.steps{display:flex;gap:5px;margin-bottom:16px}
.steps i{height:3px;flex:1;border-radius:9px;background:var(--line-2)}
.steps i.on{background:var(--brand)}
.gate-switch{display:flex;justify-content:center;gap:4px;margin-top:16px;font-size:12px;color:var(--text-3)}
.secure-note{display:flex;gap:8px;align-items:flex-start;font-size:11px;color:var(--text-3);line-height:1.7;margin-top:14px;
  background:var(--surface-2);border:1px dashed var(--line-2);border-radius:11px;padding:9px 11px}
.secure-note .ico{flex:none;color:var(--warn);margin-top:2px}

/* ============================ Misc widgets ============================== */
.hero-clock{display:flex;align-items:center;gap:8px;font-size:11.5px;color:rgba(255,255,255,.75)}
.big-emoji{font-size:30px;line-height:1}
.toggle-group{display:inline-flex;background:var(--surface-3);border-radius:10px;padding:3px;border:1px solid var(--line)}
.toggle-group button{border:0;background:transparent;padding:4px 10px;border-radius:8px;font-size:11.5px;font-weight:700;color:var(--text-2);cursor:pointer}
.toggle-group button.on{background:var(--surface);color:var(--brand-2);box-shadow:var(--shadow-1)}
html[data-theme="dark"] .toggle-group button.on{color:var(--brand)}
.scroll-x{overflow-x:auto;display:flex;gap:10px;padding-bottom:4px}
.chip-card{min-width:150px;border:1.5px solid var(--line);border-radius:14px;padding:12px 13px;background:var(--surface);transition:.2s;cursor:pointer}
.chip-card:hover{border-color:var(--brand);transform:translateY(-2px);box-shadow:var(--shadow-2)}
.chip-card.active{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 6%,var(--surface))}
.chip-card b{display:block;font-size:12.5px}
.chip-card small{display:block;font-size:10.5px;color:var(--text-3);margin-top:2px;line-height:1.5}
.mini-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.mini-cal .d{aspect-ratio:1;display:grid;place-items:center;border-radius:7px;font-size:10.5px;color:var(--text-2);background:var(--surface-2);font-weight:600}
.mini-cal .d.head{background:none;color:var(--text-3);font-size:9.5px}
.mini-cal .d.ev{background:var(--brand-soft);color:var(--brand-2);font-weight:800}
html[data-theme="dark"] .mini-cal .d.ev{color:var(--brand)}
.mini-cal .d.today{outline:2px solid var(--brand);outline-offset:-2px}
.medal{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--gold-soft);font-size:15px}
.rank-row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px dashed var(--line)}
.rank-row:last-child{border-bottom:0}
.rank-no{width:22px;text-align:center;font-weight:900;font-size:12px;color:var(--text-3);flex:none}
.rank-row:nth-child(1) .rank-no{color:var(--gold)}
.swatch{width:34px;height:34px;border-radius:10px;border:2px solid var(--line);cursor:pointer;padding:0}
.swatch.on{outline:2px solid var(--brand);outline-offset:2px}
.log-line{display:flex;gap:9px;padding:5px 0;border-bottom:1px dashed var(--line);font-size:11.5px;align-items:flex-start;font-family:ui-monospace,monospace;direction:ltr;text-align:left}
.log-line:last-child{border-bottom:0}
.log-line .lvl{flex:none;width:58px;font-weight:800;font-size:10px;text-transform:uppercase;letter-spacing:.3px}
.log-line .lvl.info{color:var(--info)}.log-line .lvl.success{color:var(--ok)}.log-line .lvl.warn{color:var(--warn)}.log-line .lvl.error{color:var(--danger)}
.log-line .src{flex:none;width:64px;color:var(--text-3);font-size:10px}
.log-line .msg{flex:1;min-width:0;word-break:break-word;color:var(--text-2)}
.log-line .t{flex:none;color:var(--text-3);font-size:10px}
.perm-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
@media (max-width:640px){.perm-grid{grid-template-columns:1fr}}
.install-step{display:flex;gap:12px;padding:14px 0;border-bottom:1px dashed var(--line)}
.install-step:last-child{border-bottom:0}
.install-num{width:28px;height:28px;border-radius:9px;background:var(--brand-soft);color:var(--brand-2);display:grid;place-items:center;font-weight:900;font-size:12px;flex:none}
html[data-theme="dark"] .install-num{color:var(--brand)}
.install-step b{display:block;font-size:13px;margin-bottom:2px}
.install-step p{margin:0 0 6px;font-size:12px;color:var(--text-2);line-height:1.8}
.status-ring{width:112px;height:112px;position:relative;display:grid;place-items:center}
.status-ring svg{position:absolute;inset:0;transform:rotate(-90deg)}
.status-ring .inner{text-align:center}
.status-ring .inner b{display:block;font-size:19px;line-height:1.2}
.status-ring .inner span{font-size:9.5px;color:var(--text-3)}
.toggle-list .switch-row{padding:10px 0}
.stat-mini{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--text-2)}
.stat-mini b{font-size:13px;color:var(--text)}
.quick-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.quick{border:1.5px solid var(--line);border-radius:13px;padding:12px;cursor:pointer;background:var(--surface-2);transition:.2s;text-align:start}
.quick:hover{border-color:var(--brand);background:var(--surface);transform:translateY(-1px);box-shadow:var(--shadow-1)}
.quick b{display:flex;align-items:center;gap:7px;font-size:12.5px;margin-bottom:2px}
.quick small{font-size:10.5px;color:var(--text-3);line-height:1.5;display:block}
.btn-stack{display:flex;flex-direction:column;gap:2px;align-items:flex-start}
.hero-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:9px}
.hero-list li{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);font-size:12px}
.hero-list li b{font-weight:800}
.hero-list .when{margin-inline-start:auto;font-size:10.5px;color:rgba(255,255,255,.7);white-space:nowrap}
.drawer-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.qr{width:150px;height:150px;background:#fff;border-radius:12px;padding:8px;border:1px solid var(--line)}
.sticky-actions{position:sticky;bottom:-1px;background:color-mix(in srgb,var(--surface) 92%,transparent);backdrop-filter:blur(8px);
  display:flex;justify-content:flex-end;gap:8px;padding:12px 0;border-top:1px solid var(--line);margin-top:8px;z-index:5}
.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:13px}
.toolbar .grow{flex:1;min-width:160px}
.stat-strip{display:flex;gap:0;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;background:var(--surface)}
.stat-strip > div{flex:1;padding:12px 14px;border-inline-start:1px solid var(--line);min-width:0}
.stat-strip > div:first-child{border-inline-start:0}
.stat-strip b{display:block;font-size:18px;font-weight:900;letter-spacing:-.3px}
.stat-strip span{display:block;font-size:10.5px;color:var(--text-3)}
@media (max-width:640px){.stat-strip{flex-wrap:wrap}.stat-strip > div{flex:1 1 45%;border-top:1px solid var(--line)}.stat-strip > div:nth-child(-n+2){border-top:0}}
.banner{display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:13px;font-size:12px;line-height:1.7;border:1px solid transparent}
.banner .ico{flex:none}
.banner.info{background:var(--info-soft);color:var(--info);border-color:color-mix(in srgb,var(--info) 20%,transparent)}
.banner.warn{background:var(--warn-soft);color:var(--warn);border-color:color-mix(in srgb,var(--warn) 22%,transparent)}
.banner.danger{background:var(--danger-soft);color:var(--danger);border-color:color-mix(in srgb,var(--danger) 20%,transparent)}
.banner.ok{background:var(--ok-soft);color:var(--ok);border-color:color-mix(in srgb,var(--ok) 20%,transparent)}
.banner b{font-weight:800}
.banner .btn{margin-inline-start:auto;flex:none}
.two-col-form{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
@media(max-width:680px){.two-col-form{grid-template-columns:1fr}}
.tip{position:relative;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;
  background:var(--surface-3);color:var(--text-3);font-size:10px;font-weight:800;cursor:help}
.tip:hover::after{content:attr(data-tip);position:absolute;bottom:130%;inset-inline-start:50%;transform:translateX(50%);
  background:var(--text);color:var(--bg);padding:6px 9px;border-radius:8px;font-size:10.5px;white-space:nowrap;z-index:10;box-shadow:var(--shadow-2);font-weight:600}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);border:0}
.fade-in{animation:fadeUp .3s var(--ease)}
.hr-text{display:flex;align-items:center;gap:10px;color:var(--text-3);font-size:11px;margin:14px 0}
.hr-text::before,.hr-text::after{content:"";flex:1;height:1px;background:var(--line)}
.checkbox-line{display:flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer}
.checkbox-line input{accent-color:var(--brand);width:15px;height:15px}
.nowrap{white-space:nowrap}
.ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.clamp3{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.mt0{margin-top:0}.mb0{margin-bottom:0}.mt8{margin-top:8px}.mt12{margin-top:12px}.mt16{margin-top:16px}.mb8{margin-bottom:8px}.mb12{margin-bottom:12px}
.gap4{gap:4px}.gap8{gap:8px}.gap12{gap:12px}
.w100{width:100%}
.text-brand{color:var(--brand)}
.text-danger{color:var(--danger)}
.text-gold{color:var(--gold)}
.bg-soft{background:var(--surface-2)}
.rounded{border-radius:12px}
.p10{padding:10px}.p12{padding:12px}.p14{padding:14px}
.fs12{font-size:12px}.fs13{font-size:13px}.fw8{font-weight:800}
@media (prefers-reduced-motion:reduce){*{animation-duration:.001ms!important;transition-duration:.001ms!important}}

/* ======================= v1.1 additions ================================= */
.nav-item:focus-visible,.btn:focus-visible,.input:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.hero .pill.ok{background:rgba(255,255,255,.16);color:#eafff3;border:1px solid rgba(255,255,255,.25)}
.hero .pill.warn{background:rgba(255,255,255,.12);color:#fff3cd;border:1px solid rgba(255,255,255,.22)}
.sidebar .nav-item{transition:background .16s,color .16s,padding .16s}
.sidebar .nav-item:hover{padding-inline-start:15px}
.card-head h3 .ico{stroke-width:2}
.stat .val{background:linear-gradient(180deg,var(--text),color-mix(in srgb,var(--text) 70%,var(--brand)));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
html[data-theme="dark"] .stat .val{background:linear-gradient(180deg,#fff,#a7f3d0);-webkit-background-clip:text;background-clip:text}
.hero h2{font-weight:900}
.quick b .ico{color:var(--brand)}
.tbl .avatar.sm{box-shadow:0 2px 6px -2px rgba(0,0,0,.25)}
.empty{border-style:dashed;background:repeating-linear-gradient(135deg,transparent,transparent 8px,color-mix(in srgb,var(--surface-3) 55%,transparent) 8px,color-mix(in srgb,var(--surface-3) 55%,transparent) 16px),var(--surface-2)}
.gate-card .card{position:relative;overflow:hidden}
.gate-card .card::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:linear-gradient(90deg,#16a34a,#34d399,#facc15)}
.gate-item{display:flex;gap:10px;align-items:flex-start;padding:10px 0}
.gate-item b{font-size:12.5px;display:block}
.gate-item p{margin:2px 0 0;font-size:11.5px;color:var(--text-3);line-height:1.8}
#glance-status .dot.live{animation:ping 2s infinite}
.modal-foot .btn{min-width:96px}
@media print{.sidebar,.topbar,.fab,.toasts{display:none!important}.app{grid-template-columns:1fr}.content{padding:0}}


/* ============================ Family tree ============================== */
.tree-canvas{position:relative;display:flex;flex-direction:column;gap:6px;padding:8px 0 4px}
.tree-branch{position:relative;padding:12px 16px 12px 12px}
.tree-branch::before{content:"";position:absolute;inset-inline-start:6px;top:0;bottom:0;width:2px;border-radius:2px;
  background:linear-gradient(180deg,transparent,var(--line-2) 18%,var(--line-2) 82%,transparent)}
.tree-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:13px}
.tree-head .tree-emoji{font-size:17px}
.tree-nodes{display:flex;gap:10px;flex-wrap:wrap}
.tree-node{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:86px;padding:10px 8px;border-radius:14px;
  background:var(--surface-2);border:1px solid var(--line);transition:.22s;position:relative}
.tree-node:hover{transform:translateY(-2px);box-shadow:var(--shadow-2);border-color:var(--brand)}
.tree-name{font-size:11.5px;font-weight:800;max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tree-role{font-size:10px;color:var(--text-3)}

/* --- server connection view --- */
.deploy-opt{background:var(--surface-2);border:1px solid var(--border);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:6px}
.deploy-num{font-size:18px;font-weight:800;color:#34d399}
.tabs-inline{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
@media (max-width:820px){.tabs-inline{grid-template-columns:1fr}}
.step-list{display:flex;flex-direction:column;gap:12px}
.step{display:flex;gap:12px;align-items:flex-start}
.step-n{flex:0 0 26px;height:26px;border-radius:9px;display:grid;place-items:center;background:var(--surface-3);color:#6ee7b7;font-weight:700;font-size:12px}
.step p{margin:3px 0 0}
.card-soft{background:var(--surface-2);border:1px solid var(--border);border-radius:16px;padding:16px}
.maxh{max-height:340px;overflow:auto}
`;

