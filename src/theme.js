/* ============================================================================
 * Design tokens — CSS variables (light & dark) and a base layer
 * ========================================================================== */

export const CSS = `
:root{
  --font: "Vazirmatn", "Vazir", "IRANSans", "Segoe UI", Tahoma, sans-serif;
  --radius: 16px; --radius-sm: 10px; --radius-lg: 24px;
  --header-h: 64px;
  --shadow-1: 0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.10);
  --shadow-2: 0 8px 24px -6px rgba(16,24,40,.18), 0 2px 6px rgba(16,24,40,.08);
  --shadow-3: 0 24px 60px -12px rgba(16,24,40,.30);
  --ease: cubic-bezier(.22,.61,.36,1);
}
html[data-theme="light"], :root{
  --bg: #f6f7f4;
  --bg-2: #ecefe8;
  --surface: #ffffff;
  --surface-2: #f9faf8;
  --surface-3: #f1f4ef;
  --text: #16241b;
  --text-2: #4b5b51;
  --text-3: #7b8a80;
  --line: #e3e8df;
  --line-2: #d3dbcd;
  --brand: #15803d;
  --brand-2: #166534;
  --brand-soft: #dcfce7;
  --brand-ink: #ffffff;
  --gold: #b7791f;
  --gold-soft: #fdf4dc;
  --danger: #c0262d;
  --danger-soft: #fee2e2;
  --warn: #b45309;
  --warn-soft: #fef3c7;
  --ok: #15803d;
  --ok-soft: #dcfce7;
  --info: #1d4ed8;
  --info-soft: #dbeafe;
  --bale: #0e7490;
  --bale-soft: #cffafe;
  --glass: rgba(255,255,255,.82);
}
html[data-theme="dark"]{
  --bg: #0d1210;
  --bg-2: #111815;
  --surface: #151d19;
  --surface-2: #19231e;
  --surface-3: #1e2a24;
  --text: #e8f0ea;
  --text-2: #a9b8ae;
  --text-3: #7b8c82;
  --line: #24312a;
  --line-2: #2f3f36;
  --brand: #34d399;
  --brand-2: #6ee7b7;
  --brand-soft: #0c2a1f;
  --brand-ink: #04231a;
  --gold: #f2c14e;
  --gold-soft: #2b220c;
  --danger: #f87171;
  --danger-soft: #350f12;
  --warn: #fbbf24;
  --warn-soft: #2b2109;
  --ok: #4ade80;
  --ok-soft: #0c2a1f;
  --info: #93c5fd;
  --info-soft: #0f1d38;
  --bale: #67e8f9;
  --bale-soft: #0b2b33;
  --glass: rgba(21,29,25,.82);
  --shadow-1: 0 1px 2px rgba(0,0,0,.4);
  --shadow-2: 0 8px 24px -6px rgba(0,0,0,.55);
  --shadow-3: 0 24px 60px -12px rgba(0,0,0,.7);
}
*{box-sizing:border-box}
html{font-family:var(--font);background:var(--bg);color:var(--text);-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);line-height:1.75;font-size:15px}
h1,h2,h3,h4,h5{line-height:1.4;margin:0 0 .6rem;font-weight:800}
p{margin:0 0 .75rem}
a{color:var(--brand);text-decoration:none}
a:hover{text-decoration:underline}
button,input,select,textarea{font:inherit;color:inherit}
::selection{background:var(--brand);color:var(--brand-ink)}
::-webkit-scrollbar{width:11px;height:11px}
::-webkit-scrollbar-thumb{background:var(--line-2);border-radius:99px;border:3px solid var(--bg)}
::-webkit-scrollbar-thumb:hover{background:var(--text-3)}
::-webkit-scrollbar-track{background:transparent}
[hidden]{display:none!important}
.nums{font-variant-numeric:tabular-nums}
.mono{font-family:ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace;direction:ltr;text-align:left}
`;
