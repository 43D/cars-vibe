/**
 * Catálogo automotivo — aplicação estática, sem dependências.
 * Coloque index.html, index.js e catalogo_carros.json no mesmo diretório.
 * GitHub Pages: use <script type="module" src="./index.js"></script>.
 *
 * Votos são locais, por UID. A importação mescla registros por UID + modelo,
 * usando os timestamps. O UID do navegador nunca é substituído na importação.
 */
const DATA_URL = new URL("./catalogo_carros.json", import.meta.url);
const VOTE_MANIFEST_URL = new URL("./data/data.json", import.meta.url);
const SYNC_CONCURRENCY = 4;
const SYNC_TIMEOUT_MS = 20000;
const STORAGE = {
  uid: "catalogo_carros.uid.v1",
  cartinhas: "catalogo_carros.cartinhas.auto.v1.",
  votes: "catalogo_carros.votes.v1"
};
const VOTE_FORMAT = "catalogo-carros-votes";
const VERSION = 1;
const CATEGORIES = [
  { key: "original", label: "Original" },
  { key: "films", label: "Filmes" },
  { key: "bodykits", label: "Bodykits" },
  { key: "otherModifications", label: "Projetos" }
];
const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map(x => [x.key, x.label]));
const DECISIONS = new Set(["approved", "rejected", "cleared"]);
const DECISION_LABEL = { approved: "Aprovado", rejected: "Reprovado", cleared: "Pendente" };
const DATE_MIN = "1970-01-01T00:00:00.000Z";
const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const PRELOAD_CONCURRENCY = 5;
const PRELOAD_TIMEOUT_MS = 15000;
const PRELOAD_REUSE_MS = 5 * 60 * 1000;
const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
const number = new Intl.NumberFormat("pt-BR");
let app = document.querySelector("#catalog-app");
if (!app) {
  app = document.createElement("main");
  app.id = "catalog-app";
  document.body.append(app);
}
app.classList.add("catalog-app");

const style = document.createElement("style");
style.id = "catalog-app-style";
style.textContent = `
  :root {
    color-scheme:dark;
    --bg:#11171d; --surface:#1a232c; --surface2:#222e39; --border:#35424f;
    --text:#f3f5f7; --sub:#a9b8c5; --muted:#8194a6; --accent:#61d9d1;
    --accent-dark:#153e40; --green:#73e2a6; --green-bg:#123a2b;
    --red:#ff9698; --red-bg:#471f29; --amber:#f5cb7d; --amber-bg:#473821;
    --radius:12px;
  }
  *,*::before,*::after{box-sizing:border-box}
  [hidden]{display:none!important}
  body{margin:0;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  button,input,select{font:inherit}
  button,input,select,a{-webkit-tap-highlight-color:transparent}
  button{cursor:pointer}
  button:disabled{opacity:.45;cursor:not-allowed}
  button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,[tabindex]:focus-visible{
    outline:2px solid var(--accent);outline-offset:3px
  }
  a{color:var(--accent);text-decoration:none}
  a:hover{text-decoration:underline}
  h1,h2,h3,p{margin:0}
  .catalog-app{min-height:100vh}
  .shell{max-width:1480px;margin:0 auto;padding:0 28px}
  .app-header{background:#151d25;border-bottom:1px solid var(--border)}
  .topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:16px;padding-bottom:16px;flex-wrap:wrap}
  .identity-title{display:flex;align-items:center;gap:11px;min-width:220px}
  .mark{height:39px;width:39px;border-radius:11px;display:grid;place-items:center;background:var(--accent);color:#102327;font-weight:900;font-size:19px;flex:none;letter-spacing:-1px}
  .identity-title h1{font-size:20px;line-height:1.15;letter-spacing:-.45px;font-weight:750}
  .identity-title p{color:var(--sub);font-size:12px;margin-top:4px}
  .header-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
  .button{border:1px solid var(--border);background:var(--surface);color:var(--text);padding:8px 12px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:600;line-height:1.3;min-height:36px}
  .button:hover:not(:disabled){background:var(--surface2);border-color:#596c7c}
  .button.primary{background:var(--accent);border-color:var(--accent);color:#10282a}
  .button.primary:hover:not(:disabled){background:#9be7df;color:#10282a}
  .button.subtle{background:transparent}
  .button.icon{padding:8px 11px;min-width:38px;font-size:19px;line-height:1}
  .button.small{padding:6px 9px;min-height:31px;font-size:12px}
  .profile-button{max-width:200px}
  .profile-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .profile-dot{width:8px;height:8px;flex:none;border-radius:50%;background:var(--accent)}
  .status-strip{border-top:1px solid #293540;display:flex;align-items:center;gap:20px;padding-top:10px;padding-bottom:10px;flex-wrap:wrap;color:var(--sub);font-size:13px}
  .status-strip strong{color:var(--text);font-variant-numeric:tabular-nums}
  .status-strip .green,.green{color:var(--green)}
  .status-strip .red,.red{color:var(--red)}
  .status-strip .spacer{flex:1}
  .status-strip .storage-note{font-size:12px;color:var(--muted)}
  .sync-status{font-size:12px;color:var(--muted);max-width:100%;overflow-wrap:anywhere}
  .sync-status[data-state=success]{color:var(--green)}
  .sync-status[data-state=warning],.sync-status[data-state=error]{color:var(--amber)}
  .sync-button.busy svg{animation:sync-spin 1s linear infinite}
  @keyframes sync-spin{to{transform:rotate(360deg)}}
  .screen-nav{border-top:1px solid #293540;display:flex;gap:7px;align-items:center;padding-top:8px;padding-bottom:8px;overflow-x:auto;scrollbar-width:thin}
  .screen-tab{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;border:1px solid transparent;background:transparent;color:var(--sub);padding:8px 12px;border-radius:7px;font-weight:700;font-size:13px}
  .screen-tab:hover{background:var(--surface2);color:var(--text)}
  .screen-tab[aria-current=page]{background:var(--surface2);border-color:#526575;color:var(--text)}
  .screen-tab.approved[aria-current=page]{background:var(--green-bg);border-color:#479b71;color:var(--green)}
  .screen-tab.rejected[aria-current=page]{background:var(--red-bg);border-color:#bc6c74;color:var(--red)}
  .screen-count{font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
  .results-heading{align-items:center}
  .results-heading-icon{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:10px;border:1px solid}
  .results-heading-icon.approved{color:var(--green);background:var(--green-bg);border-color:#479b71}
  .results-heading-icon.rejected{color:var(--red);background:var(--red-bg);border-color:#bc6c74}
  .results-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
  .results-filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:11px;border:1px solid var(--border);border-radius:9px;background:#151e26;margin-bottom:11px}
  .results-filters .search{flex:1;min-width:200px}
  .result-filter{display:flex;flex-direction:column;gap:4px;min-width:155px}
  .result-filter>span{font-size:11px;color:var(--sub);font-weight:600}
  .result-filter select{width:100%;max-width:260px}
  .result-caption{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--sub);font-size:12px;margin:0 0 11px}
  .result-caption .visible-count{margin-left:auto;white-space:nowrap}
  .result-scope-row{display:flex;align-items:center;gap:8px;flex:1}
  .result-scope-row .search{min-width:160px}
  .results-actions .button{white-space:nowrap}
  @media(max-width:650px){
    .screen-nav{gap:4px;padding-top:6px;padding-bottom:6px}
    .screen-tab{padding:7px 8px;font-size:12px}
    .results-heading{align-items:stretch}
    .results-actions{width:100%}
    .results-actions>.button{flex:1;font-size:11px;padding:7px}
    .results-filters{gap:8px;padding:8px}
    .result-filter{flex:1 1 42%;min-width:120px}
    .result-filter select{max-width:none}
    .results-filters .search{flex:1 1 100%}
    .result-caption{gap:7px}
    .results-heading-icon{width:38px;height:38px}
  }
  .progress-meter{height:5px;display:flex;overflow:hidden;background:#34424e;border-radius:5px;min-width:70px}
  .progress-meter .yes{background:var(--green)}
  .progress-meter .no{background:var(--red)}
  .global-progress{width:120px}
  .storage-warning{padding:10px 14px;border:1px solid #8d6834;background:#382c1c;color:#fce2ad;border-radius:8px;margin:15px 0;line-height:1.4}
  .content{padding-top:24px;padding-bottom:48px}
  .page-top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:17px;flex-wrap:wrap}
  .page-top h2{font-size:27px;letter-spacing:-.6px;font-weight:750}
  .page-top p{color:var(--sub);margin-top:4px;font-size:13px}
  .search{display:flex;align-items:center;gap:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);padding:0 11px;min-height:39px;min-width:220px}
  .search svg{color:var(--muted);flex:none}
  .search input{border:0;background:none;color:var(--text);width:100%;min-width:0;padding:8px 0;outline:none}
  .search input::placeholder{color:var(--muted)}
  .search:focus-within{border-color:var(--accent)}
  .search input:focus-visible{outline:none}
  .search input::-webkit-search-cancel-button{cursor:pointer}
  .brand-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:10px}
  .brand-card{display:flex;flex-direction:column;gap:12px;width:100%;text-align:left;background:var(--surface);border:1px solid var(--border);padding:13px;border-radius:var(--radius);color:var(--text);min-height:111px}
  .brand-card:hover{border-color:var(--accent);background:#202d36;transform:translateY(-1px);transition:transform .15s,border-color .15s}
  .brand-card .brand-main{display:flex;align-items:center;gap:11px;min-width:0}
  .brand-icon{width:38px;height:38px;display:grid;place-items:center;background:#2e3b47;border:1px solid #475866;color:#dbebf4;border-radius:9px;flex:none;font-weight:800;font-size:14px;letter-spacing:-.5px}
  .brand-icon.big{height:48px;width:48px;font-size:18px;border-color:#4b6673}
  .brand-card .brand-text{flex:1;min-width:0}
  .brand-card .brand-name{font-weight:700;font-size:15px;line-height:1.25;overflow-wrap:anywhere}
  .brand-card .brand-count{color:var(--sub);font-size:12px;margin-top:4px}
  .brand-arrow{color:var(--muted);font-size:20px;line-height:1}
  .brand-progress-line{display:flex;align-items:center;gap:10px}
  .brand-progress-line .progress-meter{flex:1}
  .brand-progress-line span{font-size:11px;color:var(--sub);white-space:nowrap;font-variant-numeric:tabular-nums}
  .brand-navwrap{position:sticky;top:0;z-index:9;background:var(--bg);border-bottom:1px solid var(--border);margin:-24px 0 18px;padding:13px 0 12px}
  .brand-nav{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
  .brand-select{background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px 12px;max-width:100%;min-width:180px;min-height:36px}
  .brand-position{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
  .brand-nav .nav-fill{flex:1}
  .brand-heading{display:flex;gap:12px;align-items:center}
  .brand-heading h2{font-size:27px;line-height:1.1}
  .brand-heading p{margin-top:6px}
  .model-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap}
  .segments{display:flex;align-items:center;gap:4px;background:#141c24;border:1px solid var(--border);border-radius:9px;padding:3px;flex-wrap:wrap}
  .segments button{background:transparent;border:0;color:var(--sub);padding:7px 11px;border-radius:6px;font-weight:600;white-space:nowrap;font-size:12px}
  .segments button[aria-pressed=true]{background:var(--surface2);color:var(--text);box-shadow:0 0 0 1px #40525e}
  .segments button:hover{color:var(--text);background:#273542}
  .segments button .filter-count{color:var(--muted);margin-left:5px;font-size:11px}
  .visible-count{color:var(--muted);font-size:12px;margin-left:auto}
  .model-list{display:flex;flex-direction:column;gap:6px}
  .model-card{border:1px solid var(--border);border-radius:10px;background:var(--surface);overflow:hidden}
  .model-card.open{border-color:#537b84}
  .model-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto) auto;align-items:center;gap:12px;min-height:70px;padding:9px 11px}
  .model-title-button{flex:1;min-width:0;padding:3px 4px;text-align:left;background:none;color:var(--text);border:0;display:flex;align-items:center;gap:10px}
  .model-title-button:hover .model-name{color:var(--accent)}
  .expand-chevron{position:relative;display:block;width:24px;height:24px;flex:none;color:var(--muted);border:1px solid var(--border);border-radius:6px}
  .expand-chevron::before,.expand-chevron::after{content:"";position:absolute;inset:0;margin:auto;background:currentColor;border-radius:1px}
  .expand-chevron::before{width:11px;height:2px}
  .expand-chevron::after{width:2px;height:11px}
  .model-card.open .expand-chevron{color:var(--accent);border-color:#4f9697;background:var(--accent-dark)}
  .model-card.open .expand-chevron::after{display:none}
  .model-title-button:hover .expand-chevron{color:var(--accent);border-color:var(--accent)}
  .model-title-group{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
  .model-name{font-size:15px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
  .model-year{color:var(--sub);font-size:12px;overflow-wrap:anywhere}
  .row-meta{display:flex;align-items:center;gap:6px;justify-content:flex-end;flex-wrap:wrap}
  .tag{display:inline-flex;align-items:center;gap:4px;border:1px solid #40515f;border-radius:5px;padding:3px 6px;color:var(--sub);font-size:11px;white-space:nowrap;font-weight:550}
  .tag.review{color:var(--amber);border-color:#66532f;background:#362e20}
  .tag.none{color:var(--muted)}
  .vote-area{display:flex;flex:none;align-items:center;gap:10px;border-left:1px solid #41515d;padding-left:12px}
  .vote-box{display:flex;gap:6px;flex:none;align-items:center}
  .vote-button{border:1px solid;min-height:36px;padding:7px 10px;display:inline-flex;align-items:center;justify-content:center;gap:5px;font-weight:700;border-radius:7px;font-size:12px;transition:background .13s,border-color .13s,color .13s}
  .vote-button.approve{background:#17372b;color:#91edba;border-color:#57b984}
  .vote-button.reject{background:#3c242b;color:#ffb2b4;border-color:#df8189}
  .vote-button.approve:hover{background:#214f3a;border-color:#99efb9;color:#bbf8d0}
  .vote-button.reject:hover{background:#592d38;border-color:#ffafb4;color:#ffd0d2}
  .vote-button.approve[aria-pressed=true]{background:#55d891;border-color:#55d891;color:#09291b;box-shadow:0 0 0 1px #0d5836 inset}
  .vote-button.reject[aria-pressed=true]{background:#f18189;border-color:#f18189;color:#361118;box-shadow:0 0 0 1px #8d2635 inset}
  .vote-button[aria-pressed=true]:hover{filter:brightness(1.12)}
  .vote-button svg{flex:none}
  .vote-button:active{transform:translateY(1px)}
  .sort-select{background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px 10px;min-height:39px;font-size:12px;max-width:100%}
  .preload-status{color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums;margin-top:4px}
  .preload-status strong{color:var(--sub);font-weight:650}
  .vote-tally{display:flex;gap:7px;color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;justify-content:flex-end;min-width:50px}
  .vote-tally span{font-weight:650}
  .model-detail{border-top:1px solid var(--border);padding:14px;background:#161e26;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(260px,.9fr);gap:16px}
  .cartinhas{grid-column:1/-1;min-width:0;border-top:1px solid var(--border);padding-top:10px}
  .cartinhas-toggle{width:100%;padding:10px 12px;font-size:14px;gap:9px}
  .cartinhas-toggle svg{color:var(--accent)}
  .cartinhas-toggle::after{content:"";width:8px;height:8px;border:solid currentColor;border-width:0 2px 2px 0;margin:-4px 4px 0 auto;transform:rotate(45deg)}
  .cartinhas-toggle[aria-expanded=true]::after{transform:rotate(225deg);margin-top:4px}
  .cartinhas-toggle[aria-expanded=true]{background:var(--accent-dark);border-color:#4f9697;color:var(--accent)}
  .cartinhas-list{display:flex;gap:18px;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding:8px;padding:20px 8px 14px;scrollbar-width:thin;scrollbar-color:#537b84 transparent}
  .cartinha{flex:0 0 225px;height:350px;position:relative;isolation:isolate;overflow:hidden;scroll-snap-align:center;background:linear-gradient(160deg,#edf1f4,#9daebc);border-radius:14px;box-shadow:0 5px 12px #0005;--rim:#c2d1db}
  .cartinha:first-child{margin-left:auto}
  .cartinha:last-child{margin-right:auto}
  .cartinha:nth-child(2){--rim:#65ece3}
  .cartinha:nth-child(3){--rim:#ffce7e}
  .cartinha::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 2px var(--rim),inset 0 0 0 4px #07101733,inset 0 -15px 35px #040b1433;pointer-events:none}
  .cartinha img{display:block;position:absolute;max-width:none;pointer-events:none}
  .cartinha::before{content:"";position:absolute;inset:-18px;background-image:var(--photo);background-position:inherit;background-size:cover;filter:blur(16px) brightness(.86)}
  .cartinha-photo{left:50%;top:50%;height:auto;mask-image:linear-gradient(transparent,#000 15%,#000 85%,transparent)}
  .cartinha:focus-visible,.cartinha:hover{outline:2px solid var(--rim);outline-offset:3px}
  .cartinhas-status{width:100%;text-align:center;color:var(--sub);padding:12px;align-self:center}
  .cartinhas-status button{margin-left:8px}
  .gallery{min-width:0}
  .gallery-tabs{padding:0 0 8px;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
  .gallery-tabs button{border:1px solid var(--border);background:var(--surface);color:var(--sub);padding:6px 8px;border-radius:7px;font-size:12px;white-space:nowrap}
  .gallery-tabs button[aria-pressed=true]{background:var(--accent-dark);border-color:#4f9697;color:var(--accent)}
  .gallery-tabs button:hover:not(:disabled){border-color:var(--accent)}
  .gallery-tabs button[data-filter=review][aria-pressed=true]{background:var(--amber-bg);color:var(--amber);border-color:#987244}
  .gal-count{color:var(--muted);font-size:11px;margin-left:4px}
  .image-frame{position:relative;background:linear-gradient(135deg,#edf0f2,#bcc6cf);border:1px solid #4f606b;border-radius:9px;height:265px;display:grid;place-items:center;overflow:hidden}
  .image-frame img{height:100%;width:100%;object-fit:contain;display:block;min-width:0;min-height:0}
  .image-frame img[hidden]{display:none}
  .image-frame .placeholder{color:#43525d;text-align:center;font-weight:650;padding:30px;max-width:320px}
  .image-frame .placeholder span{font-size:12px;font-weight:400;display:block;margin-top:6px}
  .image-badges{position:absolute;top:8px;left:9px;display:flex;gap:5px;pointer-events:none;flex-wrap:wrap}
  .image-badge{background:#15212ae8;border:1px solid #ffffff4f;color:#f3f5f7;padding:4px 7px;font-size:11px;border-radius:5px;backdrop-filter:blur(6px)}
  .image-badge.review{background:#49391f;color:#ffe4ab;border-color:#8c7246}
  .gallery-arrow{position:absolute;top:50%;transform:translateY(-50%);border:1px solid #ffffff50;background:#15212ac7;color:white;border-radius:50%;width:36px;height:36px;font-size:24px;display:grid;place-items:center;backdrop-filter:blur(6px)}
  .gallery-arrow:hover{background:#15212a}
  .gallery-arrow.prev{left:8px}
  .gallery-arrow.next{right:8px}
  .gallery-arrow:disabled{opacity:.2}
  .gallery-footer{display:flex;align-items:center;gap:9px;padding:9px 0 4px}
  .image-caption{min-width:0;flex:1}
  .image-caption strong{display:block;line-height:1.35;font-size:13px;overflow-wrap:anywhere}
  .image-caption small{display:block;color:var(--sub);font-size:11px;margin-top:2px;overflow-wrap:anywhere}
  .gallery-index{color:var(--sub);font-size:12px;font-variant-numeric:tabular-nums;background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:5px 7px;white-space:nowrap}
  .gallery-links{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;line-height:1.4}
  .gallery-thumbs{display:flex;gap:5px;overflow-x:auto;padding:7px 1px 2px;scrollbar-width:thin}
  .slide-button{flex:0 0 auto;min-width:28px;min-height:27px;border-radius:5px;border:1px solid var(--border);background:var(--surface);color:var(--sub);font-size:11px;font-weight:600}
  .slide-button[aria-current=true]{color:var(--accent);border-color:var(--accent);background:var(--accent-dark)}
  .detail-side{min-width:0;display:flex;flex-direction:column;gap:12px}
  .detail-section{border:1px solid var(--border);background:var(--surface);border-radius:9px;padding:12px}
  .detail-section h3{font-size:13px;font-weight:750;margin-bottom:9px}
  .detail-facts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;margin:0;font-size:12px}
  .detail-facts dt{color:var(--sub)}
  .detail-facts dd{margin:0;overflow-wrap:anywhere;text-align:right}
  .vote-detail-line{display:flex;justify-content:space-between;gap:8px;margin:7px 0;color:var(--sub);font-size:12px}
  .voter-list{color:var(--sub);font-size:12px;max-height:135px;overflow:auto;overflow-wrap:anywhere}
  details.voters-by-model summary{cursor:pointer;color:var(--sub);font-size:12px}
  details.voters-by-model p{margin-top:5px}
  .references{display:flex;flex-direction:column;gap:12px}
  .reference-group h3{font-size:12px;color:var(--sub);margin:0 0 5px;display:flex;justify-content:space-between}
  .reference-group>.none-text{font-size:12px;color:var(--muted)}
  .reference-list{display:flex;flex-direction:column;gap:4px}
  .reference-button{display:flex;align-items:center;justify-content:space-between;gap:9px;text-align:left;background:#1a2630;border:1px solid #354651;border-radius:6px;color:var(--text);padding:7px 8px;font-size:12px;width:100%}
  .reference-button:hover{border-color:var(--accent)}
  .reference-button .reference-name{font-weight:550;overflow-wrap:anywhere}
  .reference-button .reference-count{font-size:10px;color:var(--sub);flex:none;max-width:84px;text-align:right;line-height:1.3}
  .ref-related{color:var(--amber);font-size:11px;font-weight:400}
  .empty{border:1px dashed var(--border);border-radius:10px;padding:32px 16px;text-align:center;color:var(--sub)}
  .empty strong{color:var(--text);display:block;margin-bottom:6px}
  .app-footer{color:var(--muted);font-size:12px;padding-top:18px;padding-bottom:28px;border-top:1px solid var(--border)}
  .dialog{padding:0;background:var(--surface);color:var(--text);border:1px solid #57697a;border-radius:14px;max-width:min(96vw,540px);width:100%;box-shadow:0 24px 80px #0009}
  .dialog.report-dialog{max-width:min(96vw,800px)}
  .dialog::backdrop{background:#050a0fb8;backdrop-filter:blur(3px)}
  .dialog-head{padding:20px 22px 14px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:flex-start;gap:14px}
  .dialog-head h2{font-size:21px;letter-spacing:-.35px}
  .dialog-head p{font-size:13px;color:var(--sub);margin-top:5px}
  .dialog-content{padding:17px 22px;max-height:65vh;overflow-y:auto}
  .dialog-content label{font-weight:650;display:block;margin-bottom:7px}
  .dialog-content .cartinhas-pref{display:flex;align-items:center;gap:10px;margin:16px 0 0;padding-top:15px;border-top:1px solid var(--border);cursor:pointer}
  .cartinhas-pref input{accent-color:var(--accent);width:18px;height:18px;flex:none;margin:0;cursor:pointer}
  .dialog-content input[type=text]{background:#141d26;border:1px solid #4b5d6c;padding:10px 12px;color:var(--text);border-radius:8px;width:100%;min-height:40px}
  .dialog-actions{padding:13px 22px 20px;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}
  .dialog-actions .dialog-fill{flex:1}
  .identity-caption{font-size:12px;color:var(--sub);margin-top:12px;line-height:1.5}
  .uid-display{font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere;color:var(--muted);margin-top:8px;display:block}
  .report-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}
  .report-stat{border:1px solid var(--border);border-radius:8px;background:#17222b;padding:12px}
  .report-stat small{font-size:12px;color:var(--sub)}
  .report-stat strong{display:block;font-size:23px;margin-top:4px;font-variant-numeric:tabular-nums}
  .table-wrap{overflow:auto;border:1px solid var(--border);border-radius:8px}
  .report-table{border-collapse:collapse;width:100%;min-width:470px}
  .report-table th,.report-table td{padding:9px 12px;border-bottom:1px solid var(--border);font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
  .report-table tr:last-child td{border-bottom:0}
  .report-table th{background:#263541;color:var(--sub);font-weight:650;white-space:nowrap}
  .report-table td:first-child,.report-table th:first-child{text-align:left}
  .report-table td:first-child{max-width:205px;overflow-wrap:anywhere}
  .report-table td small{display:block;color:var(--muted);font-size:10px;font-family:ui-monospace,monospace;word-break:break-all}
  .toast-root{position:fixed;bottom:16px;right:16px;left:auto;z-index:1000;display:flex;flex-direction:column;gap:6px;max-width:min(420px,calc(100% - 32px))}
  .toast{background:#283d49;color:var(--text);border:1px solid #557b8b;border-radius:9px;padding:11px 13px;box-shadow:0 7px 20px #0005;font-size:13px;overflow-wrap:anywhere}
  .toast.error{background:#42232c;border-color:#91606b}
  .load-state{padding:32px;color:var(--sub);text-align:center}
  @media(max-width:900px){
    .shell{padding-left:18px;padding-right:18px}
    .model-detail{grid-template-columns:minmax(0,1fr) minmax(230px,.85fr)}
    .row-meta .tag:nth-child(n+3){display:none}
    .vote-button .decision-text{display:none}
    .vote-button{min-width:36px}
  }
  @media(max-width:650px){
    .shell{padding-left:12px;padding-right:12px}
    .topbar{gap:12px;padding-top:12px;padding-bottom:12px}
    .identity-title{min-width:0}
    .identity-title h1{font-size:18px}
    .header-actions{width:100%;gap:5px}
    .header-actions>.button{font-size:11px;padding:7px 8px;min-height:33px;flex:1;white-space:nowrap}
    .profile-button{max-width:none}
    .status-strip{gap:12px;font-size:11px}
    .status-strip .storage-note,.global-progress{display:none}
    .status-strip .spacer{display:none}
    .content{padding-top:17px}
    .page-top{align-items:stretch;gap:10px}
    .page-top h2,.brand-heading h2{font-size:22px}
    .page-top .search{width:100%}
    .brand-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    .brand-card{min-height:100px;gap:10px;padding:10px}
    .brand-card .brand-main{gap:8px}
    .brand-icon{width:31px;height:31px;font-size:12px;border-radius:7px}
    .brand-card .brand-name{font-size:12px}
    .brand-card .brand-count{font-size:11px}
    .brand-arrow{display:none}
    .brand-progress-line{gap:5px}
    .brand-progress-line span{font-size:10px}
    .brand-navwrap{margin:-17px 0 12px;padding:9px 0 9px}
    .brand-nav{gap:5px}
    .brand-nav .button{font-size:11px;padding:7px 8px;min-height:33px}
    .brand-nav .button.icon{font-size:17px;min-width:32px}
    .brand-select{min-width:0;flex:1;font-size:12px;padding:7px 5px;min-height:33px}
    .brand-nav .nav-fill,.brand-position{display:none}
    .model-tools{gap:7px}
    .model-tools .search{width:100%;min-width:0}
    .segments{width:100%;justify-content:space-between}
    .segments button{font-size:11px;padding:6px 7px}
    .segments button .filter-count{margin-left:3px;font-size:10px}
    .model-row{grid-template-columns:minmax(0,1fr) auto;gap:5px 8px;padding:8px}
    .model-title-button{grid-column:1;grid-row:1;gap:6px;padding-left:0}
    .sort-select{flex:1;min-width:135px}
    .model-title-group{gap:3px}
    .model-name{font-size:14px}
    .model-year{font-size:11px}
    .model-title-button .expand-chevron{width:21px;height:21px}
    .row-meta{grid-column:1;grid-row:2;justify-content:flex-start;padding-left:27px;gap:4px;min-width:0;flex-wrap:wrap}
    .row-meta .tag:nth-child(n+3){display:inline-flex}
    .tag{font-size:10px;padding:2px 4px}
    .vote-area{grid-column:2;grid-row:1 / span 2;align-self:stretch;flex-direction:column;justify-content:center;gap:5px;padding-left:8px}
    .vote-button{min-height:34px;padding:6px 9px;min-width:34px}
    .vote-tally{justify-content:center;min-width:0}
    .model-detail{grid-template-columns:minmax(0,1fr);padding:9px;gap:10px}
    .cartinhas-list{gap:12px}
    .image-frame{height:210px}
    .gallery-tabs{gap:4px}
    .gallery-tabs button{font-size:11px;padding:5px 6px}
    .detail-side{gap:8px}
    .dialog-head{padding:15px 15px 12px}
    .dialog-content{padding:14px 15px}
    .dialog-actions{padding:12px 15px 15px}
    .toast-root{bottom:10px;right:10px;left:10px;max-width:unset}
  }
  @media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
`;
document.head.append(style);

// DOM helpers: catalogue and imported data are always inserted as text, never HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "on") Object.entries(value).forEach(([event, fn]) => node.addEventListener(event, fn));
    else if (key === "dataset") Object.entries(value).forEach(([k, v]) => node.dataset[k] = String(v));
    else if (key === "style") Object.assign(node.style, value);
    else if (key === "checked" || key === "disabled" || key === "hidden") node[key] = Boolean(value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
function btn(text, action, extra = {}) {
  return el("button", { type: "button", class: "button", ...extra, on: { click: action } }, text);
}
function svgIcon(name, size = 16) {
  const paths = {
    search: ["M21 21l-4.4-4.4", "M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"],
    check: ["M5 12l4 4L19 6"],
    x: ["M6 6l12 12M18 6 6 18"],
    download: ["M12 3v12m-5-5 5 5 5-5", "M4 16v4h16v-4"],
    upload: ["M12 17V5m-5 5 5-5 5 5", "M4 16v4h16v-4"],
    chart: ["M4 20h16M6 17V9m6 8V4m6 13v-6"],
    user: ["M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"],
    cards: ["M8 8a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z","M5 17 2 5a2 2 0 0 1 1.5-2.4L13 1","m14.5 11 2.5 3-2.5 3-2.5-3z"],
    refresh: ["M20 7v5h-5M4 17v-5h5", "M6.2 8a7 7 0 0 1 11.5-2.5L20 12M4 12l2.3 6.5A7 7 0 0 0 17.8 16"]
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: "0 0 24 24", fill:"none", stroke:"currentColor", "stroke-width":2, "stroke-linecap":"round", "stroke-linejoin":"round", "aria-hidden":"true" })) svg.setAttribute(k, v);
  for (const d of paths[name] ?? []) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d); svg.append(path);
  }
  return svg;
}
const normalize = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const now = () => new Date().toISOString();
const fmt = n => number.format(n);
const validUid = uid => typeof uid === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(uid);
const asArray = x => Array.isArray(x) ? x : [];
function safeURL(value) {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}
function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = bytes[6] & 15 | 64; bytes[8] = bytes[8] & 63 | 128;
  const s = [...bytes].map(n => n.toString(16).padStart(2, "0")).join("");
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join("-");
}
let storageOK = true;
let storageMessage = "";
function storageGet(key) {
  try { return localStorage.getItem(key); }
  catch {
    storageOK = false;
    storageMessage = "O armazenamento local está bloqueado. Exporte seus votos antes de fechar a página.";
    return null;
  }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); return true; }
  catch {
    storageOK = false;
    storageMessage = "Não foi possível salvar neste navegador. Os votos permanecem nesta sessão; exporte-os antes de sair.";
    return false;
  }
}
// Generate an installation identity at first access, independently of the name or imported votes.
let activeUid = storageGet(STORAGE.uid);
if (!validUid(activeUid)) {
  activeUid = uuid();
  storageSet(STORAGE.uid, activeUid);
}
const cartinhasKey = STORAGE.cartinhas + activeUid;
let autoCartinhas = storageGet(cartinhasKey) === "true";

function applyCartinhasPreference(enabled) {
  if (autoCartinhas === enabled) return;
  autoCartinhas = enabled;
  for (const node of modelNodes.values()) node.setCartinhasOpen?.(enabled);
}

let catalogue = null;
let carById = new Map();
let brandMap = new Map();
let brands = [];
let voters = new Map(); // uid -> {uid, name, nameUpdatedAt, votes: Map(carId -> record)}
let aggregate = new Map(); // carId -> { approved, rejected, approvedBy, rejectedBy }
let summaries = new Map();
// Only versions successfully fetched from the manifest are eligible to skip a later sync.
// Persist this metadata inside the same localStorage snapshot as the votes.
let syncedVersions = new Map();
let lastExportVersionUid = 0;
let syncButton = null, syncStatus = null, syncInFlight = null;
let syncState = {state:"idle",message:"Sincronização ainda não consultada",detail:""};
let view = { screen: "catalog", brand: null, openCars: new Set(), galleries: new Map(), brandSearch: "", modelSearch: "", resultScope: "mine", filter: "all", sort: "family" };
let pendingVote = null;
let profileDialog = null;
let reportDialog = null;
let page = null, headerStats = null, headerProfile = null, screenNav = null, toastRoot = null, warning = null;
let brandNodes = new Map(), modelNodes = new Map();
let storageReady = false;

function emptyVoter(uid) {
  return { uid, name: "", nameUpdatedAt: DATE_MIN, votes: new Map() };
}
function currentVoter() {
  if (!voters.has(activeUid)) voters.set(activeUid, emptyVoter(activeUid));
  return voters.get(activeUid);
}
function decisionFor(carId) {
  const d = currentVoter().votes.get(carId)?.decision;
  return d === "approved" || d === "rejected" ? d : "cleared";
}
function dateValue(value) {
  if (typeof value !== "string" || value.length > 40) return null;
  const t = Date.parse(value);
  if (!Number.isFinite(t) || t < 0) return null;
  return new Date(t).toISOString();
}
function cleanName(name) {
  return typeof name === "string" ? name.trim().slice(0, 100) : "";
}
const tieRank = { approved: 1, rejected: 2, cleared: 3 };
function isNewer(a, b) {
  if (!b) return true;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  return tieRank[a.decision] > tieRank[b.decision];
}
function serializeVoter(v) {
  return {
    uid: v.uid, name: v.name, nameUpdatedAt: v.nameUpdatedAt,
    votes: [...v.votes.values()].sort((a,b) => collator.compare(a.carId,b.carId))
  };
}
function validVersionUid(v) {
  // Unix time in milliseconds, monotonic per exporting UID.
  return typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<8640000000000000;
}
function makePayload(scope, selected) {
  return {
    format: VOTE_FORMAT,
    schemaVersion: VERSION,
    scope,
    exportedAt: now(),
    exportedBy: activeUid,
    catalog: { id: "catalogo-carros", carCount: carById.size, schemaVersion: catalogue?.schemaVersion ?? null },
    voters: selected.map(serializeVoter),
    ...(scope==="local"?{syncedVersions:Object.fromEntries(syncedVersions),lastExportVersionUid}: {})
  };
}
function parsePayload(payload, { strict = true } = {}) {
  if (!payload || payload.format !== VOTE_FORMAT || payload.schemaVersion !== VERSION || !Array.isArray(payload.voters)) {
    throw new Error("Formato incompatível: utilize um JSON exportado por este catálogo.");
  }
  if (payload.voters.length > 10000) throw new Error("O arquivo contém identidades demais.");
  const incoming = []; let unknown = 0, invalid = 0;
  for (const raw of payload.voters) {
    if (!raw || !validUid(raw.uid) || !Array.isArray(raw.votes)) {
      if (strict) throw new Error("O arquivo possui uma identidade inválida.");
      invalid++; continue;
    }
    const name = cleanName(raw.name);
    if (!name && strict) throw new Error("Há uma pessoa sem identificação no arquivo.");
    const item = emptyVoter(raw.uid);
    item.name = name; item.nameUpdatedAt = dateValue(raw.nameUpdatedAt) ?? DATE_MIN;
    for (const rec of raw.votes) {
      if (!rec || typeof rec.carId !== "string" || !DECISIONS.has(rec.decision) || !dateValue(rec.updatedAt)) {
        invalid++; continue;
      }
      if (!carById.has(rec.carId)) { unknown++; continue; }
      const clean = { carId: rec.carId, decision: rec.decision, updatedAt: dateValue(rec.updatedAt) };
      if (isNewer(clean, item.votes.get(clean.carId))) item.votes.set(clean.carId, clean);
    }
    incoming.push(item);
  }
  return { incoming, unknown, invalid };
}
function mergeVoters(incoming) {
  let newPeople = 0, changedVotes = 0, changedNames = 0;
  for (const item of incoming) {
    let dst = voters.get(item.uid);
    if (!dst) { dst = emptyVoter(item.uid); voters.set(item.uid, dst); if (item.name) newPeople++; }
    if (item.name && (!dst.name || item.nameUpdatedAt > dst.nameUpdatedAt ||
        (item.nameUpdatedAt === dst.nameUpdatedAt && item.name > dst.name))) {
      dst.name = item.name; dst.nameUpdatedAt = item.nameUpdatedAt; changedNames++;
    }
    for (const rec of item.votes.values()) {
      if (isNewer(rec, dst.votes.get(rec.carId))) {
        dst.votes.set(rec.carId, rec); changedVotes++;
      }
    }
  }
  return { newPeople, changedVotes, changedNames };
}
function mergeLocalSyncMeta(payload) {
  if(payload?.scope!=="local")return;
  const stored=payload.syncedVersions;
  if(stored&&typeof stored==="object"&&!Array.isArray(stored)){
    for(const [id,v] of Object.entries(stored)){
      if(validUid(id)&&validVersionUid(v)&&voters.has(id)&&voters.get(id).name){
        syncedVersions.set(id,Math.max(v,syncedVersions.get(id)||0));
      }
    }
  }
  if(payload.exportedBy===activeUid&&validVersionUid(payload.lastExportVersionUid))
    lastExportVersionUid=Math.max(lastExportVersionUid,payload.lastExportVersionUid);
}
function readDisk() {
  const serialized = storageGet(STORAGE.votes);
  if (!serialized) return true;
  try {
    const payload=JSON.parse(serialized);
    mergeVoters(parsePayload(payload, { strict: false }).incoming);
    mergeLocalSyncMeta(payload);
    return true;
  }
  catch (err) {
    storageMessage = "Os dados locais anteriores não puderam ser lidos. O arquivo anterior foi preservado; exporte a sessão atual antes de limpar o armazenamento.";
    storageOK = false;
    return false;
  }
}
function persist() {
  if (!storageReady) return false;
  if (!readDisk()) { updateWarning(); return false; } // do not overwrite corrupt existing data
  const ok = storageSet(STORAGE.votes, JSON.stringify(makePayload("local", [...voters.values()])));
  if (ok && storageSet(STORAGE.uid, activeUid)) {
    storageOK = true;
    storageMessage = "";
  }
  updateWarning();
  return ok && storageOK;
}
function recompute() {
  aggregate = new Map(); summaries = new Map();
  for (const v of voters.values()) {
    const stats = { approved: 0, rejected: 0, pending: 0 };
    for (const rec of v.votes.values()) {
      if (rec.decision === "cleared" || !carById.has(rec.carId)) continue;
      const entry = aggregate.get(rec.carId) ?? { approved: 0, rejected: 0, approvedBy: [], rejectedBy: [] };
      entry[rec.decision]++;
      entry[rec.decision + "By"].push({ uid: v.uid, name: v.name || "Sem identificação" });
      aggregate.set(rec.carId, entry); stats[rec.decision]++;
    }
    stats.pending = carById.size - stats.approved - stats.rejected;
    summaries.set(v.uid, stats);
  }
}
function userStats(cars) {
  let approved = 0, rejected = 0;
  for (const c of cars) {
    const d = decisionFor(c.id);
    if (d === "approved") approved++;
    else if (d === "rejected") rejected++;
  }
  return { approved, rejected, pending: cars.length - approved - rejected };
}
function totals(carId) {
  return aggregate.get(carId) ?? { approved: 0, rejected: 0, approvedBy: [], rejectedBy: [] };
}
function identifiedPeople() {
  return [...voters.values()].filter(v => v.name);
}
function toast(msg, type = "") {
  if (!toastRoot) return;
  const node = el("div", { class: "toast " + type, role: type === "error" ? "alert" : "status" }, msg);
  toastRoot.append(node);
  setTimeout(() => node.remove(), 5200);
}
function updateWarning() {
  if (!warning) return;
  warning.hidden = storageOK;
  warning.textContent = storageOK ? "" : storageMessage;
}
function vote(carId, target) {
  if (!carById.has(carId)) return;
  if (!currentVoter().name) {
    pendingVote = { carId, target };
    openProfile(false);
    return;
  }
  readDisk();
  const decision = decisionFor(carId) === target ? "cleared" : target;
  const previous = currentVoter().votes.get(carId)?.updatedAt;
  const timestamp = new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString();
  currentVoter().votes.set(carId, { carId, decision, updatedAt: timestamp });
  const saved = persist();
  recompute(); refreshUI({ modelChanged: carId });
  if (!saved) toast("Voto registrado nesta sessão. Exporte os votos para não perdê-los.", "error");
}
function downloadPayload(scope) {
  readDisk();
  recompute();
  const current = currentVoter();
  if (scope === "individual" && !current.name) { openProfile(false); toast("Identifique-se antes de exportar seus votos."); return; }
  const selected = scope === "individual" ? [current] : identifiedPeople();
  if (!selected.length) { toast("Ainda não há pessoas identificadas para exportar.", "error"); return; }
  const versionUid=Math.max(Date.now(),lastExportVersionUid+1,(syncedVersions.get(activeUid)||0)+1);
  if(!validVersionUid(versionUid)){toast("Não foi possível gerar a versão do arquivo.","error");return;}
  lastExportVersionUid=versionUid;
  // An export gets a new version, even when no vote has changed.
  const payload={...makePayload(scope,selected),uid:activeUid,versionUid};
  if(scope==="individual")payload.manifestEntry={uid:activeUid,versionUid,file:activeUid+".json"};
  const stamp = now().slice(0,10);
  const name = scope === "individual" ? activeUid+".json" : `votos-consolidados-${stamp}.json`;
  const saved=persist(); // Save the export clock without changing any vote timestamps.
  const URLObject = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2) + "\n"], {type: "application/json;charset=utf-8"}));
  const a = el("a", { href: URLObject, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(URLObject), 1000);
  toast((scope==="individual"?"Seus votos exportados · versão "+versionUid+".":"Arquivo consolidado preparado para download.")+
    (!saved?" A versão não pôde ser salva neste navegador. Exporte com atenção.":""),saved?"":"error");
}
async function importFiles(files) {
  const imported = [];
  const errors = []; let unknown = 0, invalid = 0, read = 0;
  for (const file of files) {
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error("Arquivo excede 25 MB.");
      const payload=JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
      const parsed=parsePayload(payload);
      // Manual imports intentionally bypass manifest/version checks and never
      // mark a manifest file as synced. Only vote-level timestamps decide merges.
      if(payload.exportedBy===activeUid&&validVersionUid(payload.versionUid))
        lastExportVersionUid=Math.max(lastExportVersionUid,payload.versionUid);
      imported.push(...parsed.incoming);
      unknown += parsed.unknown; invalid += parsed.invalid; read++;
    } catch (err) { errors.push(`${file.name}: ${err.message}`); }
  }
  if (read) {
    readDisk();
    const result = mergeVoters(imported);
    const saved = persist();
    recompute(); refreshUI({ force: true });
    const unique = new Set(imported.map(v => v.uid)).size;
    toast(`${fmt(read)} arquivo(s) importado(s) • ${fmt(unique)} identidade(s) • ${fmt(result.newPeople)} nova(s) • ${fmt(result.changedVotes)} registro(s) atualizado(s).${unknown || invalid ? " " + fmt(unknown + invalid) + " registros desconhecidos ou inválidos ignorados." : ""}${saved ? "" : " Atenção: armazenamento indisponível."}`, saved ? "" : "error");
  }
  for (const error of errors.slice(0, 4)) toast(error, "error");
}
function chooseImport() {
  const input = el("input", { type: "file", accept: ".json,application/json", multiple: true, hidden: true });
  document.body.append(input);
  input.addEventListener("change", () => { void importFiles([...input.files]); input.remove(); }, { once: true });
  input.addEventListener("cancel", () => input.remove(), { once: true });
  input.click();
}

// Repository vote synchronization. Files are strictly limited to data/<UID>.json;
// no remote origin, traversal or arbitrary manifest URL is accepted.
function updateSyncIndicator(){
  if(syncStatus){
    syncStatus.textContent=syncState.message;
    syncStatus.dataset.state=syncState.state;
    syncStatus.title=syncState.detail||syncState.message;
  }
  if(syncButton){
    const busy=syncState.state==="loading";
    syncButton.disabled=busy;
    if(busy)syncButton.classList.add("busy");else syncButton.classList.remove("busy");
    syncButton.setAttribute("aria-busy",String(busy));
    syncButton.replaceChildren(svgIcon("refresh"),busy?"Atualizando…":"Atualizar");
  }
}
function setSyncState(state,message,detail=""){
  syncState={state,message,detail};
  updateSyncIndicator();
}
async function fetchSyncJSON(url,extraQuery={}){
  const target=new URL(url);
  // Prevent a stale browser/CDN response from being accepted as the latest file.
  target.searchParams.set("_sync",String(Date.now()));
  for(const [key,value] of Object.entries(extraQuery))target.searchParams.set(key,String(value));
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),SYNC_TIMEOUT_MS);
  try{
    const res=await fetch(target,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
    if(!res.ok){
      const err=new Error("HTTP "+res.status);
      err.status=res.status;
      throw err;
    }
    const length=Number(res.headers?.get("content-length")||0);
    if(length>MAX_IMPORT_BYTES)throw new Error("Arquivo excede 25 MB.");
    const raw=await res.text();
    if(raw.length>MAX_IMPORT_BYTES||new TextEncoder().encode(raw).length>MAX_IMPORT_BYTES)throw new Error("Arquivo excede 25 MB.");
    try{return JSON.parse(raw.replace(/^\uFEFF/,""));}
    catch{throw new Error("JSON inválido.");}
  }catch(err){
    if(err?.name==="AbortError")throw new Error("Tempo de resposta excedido.");
    throw err;
  }finally{clearTimeout(timeout);}
}
function parseVoteManifest(data){
  if(!data||data.schemaVersion!==1||!Array.isArray(data.users))throw new Error("data.json precisa de schemaVersion: 1 e uma lista users.");
  if(data.users.length>10000)throw new Error("O manifesto excede 10.000 participantes.");
  const entries=new Map(),errors=[];
  for(const [index,raw] of data.users.entries()){
    if(!raw||!validUid(raw.uid)||!validVersionUid(raw.versionUid)||
      (raw.file!==undefined&&raw.file!==raw.uid+".json")){
      errors.push("Entrada "+(index+1)+" do manifesto: UID, versionUid ou nome do arquivo inválido.");
      continue;
    }
    const entry={uid:raw.uid,versionUid:raw.versionUid,file:raw.uid+".json"};
    const previous=entries.get(entry.uid);
    if(!previous||entry.versionUid>previous.versionUid)entries.set(entry.uid,entry);
  }
  return {entries:[...entries.values()],errors};
}
function validateRemoteVoteFile(payload,entry){
  // Compare both manifest and payload so a stale CDN response or wrong user
  // can't mark a newer version as successfully downloaded.
  if(!payload||payload.scope!=="individual"||payload.uid!==entry.uid||
    payload.exportedBy!==entry.uid||payload.versionUid!==entry.versionUid||
    !Array.isArray(payload.voters)||payload.voters.length!==1||payload.voters[0]?.uid!==entry.uid)
    throw new Error("UID ou versão não corresponde ao manifesto. Publique o JSON individual e o data.json juntos.");
  const parsed=parsePayload(payload);
  if(parsed.invalid||parsed.unknown)
    throw new Error("O arquivo contém "+(parsed.invalid+parsed.unknown)+" voto(s) inválido(s) ou de modelos desconhecidos.");
  return parsed.incoming;
}
async function runRemoteVoteSync(manual){
  setSyncState("loading","Consultando data/data.json…");
  let manifest;
  try{
    manifest=parseVoteManifest(await fetchSyncJSON(VOTE_MANIFEST_URL));
  }catch(err){
    const detail=err.status===404?"data/data.json não encontrado. Adicione a pasta data ao GitHub Pages.":("Não foi possível consultar data/data.json: "+(err.message||String(err)));
    setSyncState("error","Sincronização indisponível",detail);
    if(manual)toast(detail,"error");
    return {ok:false,error:detail,updated:0,skipped:0,failures:1};
  }
  // Pull latest local votes and successful versions, including other tabs.
  readDisk();
  // The active UID is never downloaded or merged by automatic synchronization,
  // even if its published version is newer. Manual import remains available.
  const eligible=manifest.entries.filter(entry=>entry.uid!==activeUid);
  const ownSkipped=manifest.entries.length-eligible.length;
  const pending=eligible.filter(entry=>(syncedVersions.get(entry.uid)||0)<entry.versionUid);
  let skipped=eligible.length-pending.length,updated=0,changedVotes=0,completed=0,next=0;
  const errors=[...manifest.errors];
  function progressSync(){
    setSyncState("loading","Sincronizando votos: "+fmt(completed)+"/"+fmt(pending.length));
  }
  async function worker(){
    while(next<pending.length){
      const entry=pending[next++];
      try{
        const payload=await fetchSyncJSON(new URL(entry.file,VOTE_MANIFEST_URL),{v:entry.versionUid});
        const incoming=validateRemoteVoteFile(payload,entry);
        // Another tab might have imported this or a later version meanwhile.
        if((syncedVersions.get(entry.uid)||0)>=entry.versionUid){skipped++;continue;}
        const changes=mergeVoters(incoming);
        changedVotes+=changes.changedVotes;
        syncedVersions.set(entry.uid,entry.versionUid);
        updated++;
      }catch(err){errors.push(entry.file+": "+(err.message||String(err)));}
      finally{completed++;progressSync();}
    }
  }
  if(pending.length){
    progressSync();
    await Promise.all(Array.from({length:Math.min(SYNC_CONCURRENCY,pending.length)},()=>worker()));
  }
  // Versions and merged votes are committed together. If saving fails, the
  // next browser session will retry; a failed remote file never advances a UID.
  const saved=!updated||persist();
  recompute();refreshUI({force:true});
  const failures=errors.length;
  let message;
  if(!manifest.entries.length&&!failures)message="Sincronizado · nenhum voto publicado";
  else message="Sincronizado · "+fmt(updated)+" novo(s)/atualizado(s)"+(skipped?" · "+fmt(skipped)+" em dia":"")+(ownSkipped?" · seu UID protegido":"");
  if(failures||!saved){message=message.replace(/^Sincronizado/,"Sincronização parcial");message+=(failures?" · "+fmt(failures)+" falha(s)":"")+(!saved?" · não salvo":"");}
  const detail=errors.length?errors.slice(0,10).join("\n"):"Última consulta: "+new Date().toLocaleString("pt-BR")+" · "+fmt(changedVotes)+" voto(s) atualizado(s).";
  setSyncState(failures||!saved?"warning":"success",message,detail);
  if(manual){
    toast(message+(failures?". "+errors.slice(0,2).join(" | "):""),failures||!saved?"error":"");
  }
  return {ok:!failures&&saved,updated,skipped,ownSkipped,failures,changedVotes,errors};
}
function syncRemoteVotes({manual=false}={}){
  if(syncInFlight)return syncInFlight;
  syncInFlight=runRemoteVoteSync(manual).catch(err=>{
    const detail="Não foi possível sincronizar: "+(err.message||String(err));
    setSyncState("error","Sincronização indisponível",detail);
    if(manual)toast(detail,"error");
    return {ok:false,updated:0,skipped:0,failures:1,error:detail};
  }).finally(()=>{syncInFlight=null;});
  return syncInFlight;
}

function createDialog(title, description, extraClass = "") {
  const dialog = el("dialog", { class: "dialog " + extraClass });
  const head = el("div", { class: "dialog-head" },
    el("div", {}, el("h2", {}, title), el("p", {}, description)),
    btn(svgIcon("x"), () => dialog.close(), { class: "button small subtle", "aria-label": "Fechar" })
  );
  const content = el("div", { class: "dialog-content" });
  const footer = el("div", { class: "dialog-actions" });
  dialog.append(head, content, footer);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  return { dialog, content, footer };
}
function openProfile(firstVisit = false, edit = false) {
  if (profileDialog?.open) return;
  const initial = currentVoter();
  const { dialog, content, footer } = createDialog(
    initial.name ? "Seu perfil" : "Identifique-se para votar",
    initial.name ? "Seu UID permanece o mesmo, mesmo se você editar seu nome." : "Informe um nome para que seus votos possam ser atribuídos a você ao importar os arquivos."
  );
  profileDialog = dialog;
  const form = el("form", { id: "catalog-profile-form" });
  const label = el("label", { for: "catalog-profile-name" }, "Nome ou apelido");
  const input = el("input", { id: "catalog-profile-name", type: "text", maxlength: 100, autocomplete: "nickname", required: true, placeholder: "Ex.: Allan" });
  input.value = initial.name;
  const auto = el("input", { id: "catalog-auto-cartinhas", type: "checkbox", checked: autoCartinhas });
  form.append(label, input, el("p", { class: "identity-caption" }, "A identificação fica neste navegador. Seu UID será incluído nos arquivos exportados."),
    el("span", { class: "uid-display" }, "UID: " + activeUid),
    el("label", { class: "cartinhas-pref" }, auto, "Abrir Cartinhas automaticamente ao ver um modelo"));
  content.append(form);
  function savePreference() {
    if (auto.checked === autoCartinhas) return true;
    applyCartinhasPreference(auto.checked);
    return storageSet(cartinhasKey, String(auto.checked));
  }
  const cancel = btn(initial.name ? "Cancelar" : "Explorar sem votar", () => {
    if (!initial.name && !savePreference()) updateWarning();
    pendingVote = null;
    dialog.close();
  }, { class: "button subtle" });
  const save = el("button", { class: "button primary", type: "submit", form: form.id }, initial.name ? "Salvar perfil" : "Começar a votar");
  footer.append(cancel, save);
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = cleanName(input.value);
    if (!name) { input.setCustomValidity("Informe seu nome ou apelido."); input.reportValidity(); return; }
    input.setCustomValidity("");
    readDisk();
    const person = currentVoter();
    if (person.name !== name) {
      person.name = name;
      person.nameUpdatedAt = new Date(Math.max(Date.now(), Date.parse(person.nameUpdatedAt) + 1)).toISOString();
    }
    const preferenceSaved = savePreference();
    const saved = persist() && preferenceSaved;
    recompute(); dialog.close(); refreshUI({ force: true });
    toast(saved ? "Perfil salvo." : "Algumas alterações só valem nesta sessão.", saved ? "" : "error");
    const continuation = pendingVote; pendingVote = null;
    if (continuation) vote(continuation.carId, continuation.target);
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
  dialog.addEventListener("close", () => { if (profileDialog === dialog) profileDialog = null; if (!currentVoter().name) pendingVote = null; });
  dialog.showModal();
  requestAnimationFrame(() => input.focus());
}
function renderReport() {
  if (!reportDialog?.dialog.open) return;
  const { content } = reportDialog;
  content.replaceChildren();
  const people = identifiedPeople().sort((a,b) => a.uid === activeUid ? -1 : b.uid === activeUid ? 1 : collator.compare(a.name,b.name));
  let y = 0, n = 0;
  for (const v of people) { const s = summaries.get(v.uid); y += s?.approved || 0; n += s?.rejected || 0; }
  const stat = (name, value, className = "") => el("div", { class: "report-stat" }, el("small", {}, name), el("strong", { class: className }, fmt(value)));
  content.append(el("div", { class: "report-stats" }, stat("Pessoas", people.length), stat("Aprovações", y, "green"), stat("Reprovações", n, "red")));
  if (!people.length) {
    content.append(el("div", { class: "empty" }, el("strong", {}, "Nenhum votante identificado"), "Identifique-se ou importe o arquivo de outra pessoa."));
    return;
  }
  const table = el("table", { class: "report-table" });
  table.append(el("thead", {}, el("tr", {}, ...["Votante", "Aprovados", "Reprovados", "Pendentes", "Votos"].map(h => el("th", { scope: "col" }, h)))));
  const body = el("tbody");
  for (const v of people) {
    const s = summaries.get(v.uid) ?? { approved: 0, rejected: 0, pending: carById.size };
    body.append(el("tr", {},
      el("td", {}, el("strong", {}, v.name + (v.uid === activeUid ? " (você)" : "")), el("small", { title: v.uid }, v.uid)),
      el("td", { class: "green" }, fmt(s.approved)), el("td", { class: "red" }, fmt(s.rejected)),
      el("td", {}, fmt(s.pending)), el("td", {}, fmt(s.approved + s.rejected))
    ));
  }
  table.append(body);
  content.append(el("div", { class: "table-wrap" }, table),
    el("p", { class: "identity-caption" }, "A soma considera cada voto de uma pessoa por modelo. Importar o mesmo UID novamente atualiza os registros mais recentes, sem duplicar votos."));
}
function openReport() {
  if (reportDialog?.dialog.open) return;
  const d = createDialog("Votos por pessoa", "Totais consolidados neste navegador. A identidade de quem importa permanece inalterada.", "report-dialog");
  reportDialog = d;
  d.footer.append(btn([svgIcon("upload"), "Importar JSON"], chooseImport), btn([svgIcon("download"), "Exportar consolidados"], () => downloadPayload("consolidated"), { class: "button primary" }));
  d.dialog.addEventListener("close", () => { if (reportDialog === d) reportDialog = null; });
  d.dialog.showModal(); renderReport();
}

function makeSearch(placeholder, value, onInput, label) {
  const input = el("input", { type: "search", placeholder, "aria-label": label || placeholder, autocomplete: "off" });
  input.value = value;
  input.addEventListener("input", () => onInput(input.value));
  return el("label", { class: "search" }, svgIcon("search"), input);
}
function progress(total, yes, no, className = "") {
  const m = el("div", { class: "progress-meter " + className, role: "img", "aria-label": `${yes} aprovados, ${no} reprovados de ${total}` });
  m.append(el("span", { class: "yes", style: {width: (total ? 100*yes/total : 0) + "%"} }),
           el("span", { class: "no", style: {width: (total ? 100*no/total : 0) + "%"} }));
  return m;
}
function brandInitials(brand) {
  const words = brand.replace(/\s*\([^)]*\)/g,"").trim().split(/[\s-]+/);
  if (words.length >= 2) return words.slice(0,2).map(s=>s[0]).join("").toUpperCase();
  return words[0].slice(0,3).toUpperCase();
}
function refreshHeader() {
  const person = currentVoter();
  headerProfile.replaceChildren(el("span", { class: "profile-dot" }), el("span", {class:"profile-name"}, person.name || "Identificar-se"));
  const s = summaries.get(activeUid) ?? { approved:0, rejected:0, pending:carById.size };
  headerStats.replaceChildren(
    el("span", {}, el("strong", {}, fmt(s.approved + s.rejected)), " / ", fmt(carById.size), " votados"),
    el("span", {}, el("strong", { class: "green" }, fmt(s.approved)), " aprovados"),
    el("span", {}, el("strong", { class: "red" }, fmt(s.rejected)), " reprovados"),
    progress(carById.size,s.approved,s.rejected,"global-progress"),
    el("span", { class: "spacer" }),
    el("span", {}, el("strong", {}, fmt(identifiedPeople().length)), " votante(s)"),
    el("span", { class: "storage-note" }, storageOK ? "Armazenamento local" : "Somente sessão"),
    syncStatus || (syncStatus=el("span",{class:"sync-status",role:"status","aria-live":"polite"}))
  );
  updateSyncIndicator();
  updateWarning();
  refreshScreenNav();
}
function refreshScreenNav() {
  if (!screenNav) return;
  let s = summaries.get(activeUid) || { approved:0, rejected:0 };
  if(view.screen!=="catalog"&&view.resultScope!=="mine"){s={approved:0,rejected:0};for(const car of catalogue.cars){const d=scopeDecision(car.id);if(d!=="cleared")s[d]++;}}
  const entries = [
    ["catalog","Catálogo",null,null],
    ["approved","Aprovados",svgIcon("check",16),s.approved],
    ["rejected","Reprovados",svgIcon("x",16),s.rejected]
  ];
  screenNav.replaceChildren(...entries.map(([screen,label,icon,count])=>el("button",{
    class:"screen-tab "+screen,type:"button","aria-current":view.screen===screen?"page":"false",
    on:{click:()=>{if(screen===view.screen&&screen!=="catalog")return;screen==="catalog"?navigate(null):navigateResults(screen,view.screen==="catalog"?null:view.brand);}}
  },icon,label,count===null?null:el("span",{class:"screen-count"},fmt(count)))));
}
function buildShell() {
  const heading = el("div", { class: "identity-title" },
    el("div", { class: "mark", "aria-hidden":"true" }, "CA"),
    el("div", {}, el("h1", {}, "Catálogo automotivo"), el("p", {}, `${fmt(brands.length)} marcas · ${fmt(carById.size)} modelos`))
  );
  headerProfile = btn("", () => openProfile(false,true), { class: "button profile-button", title: "Editar perfil e preferências" });
  syncButton=btn([svgIcon("refresh"),"Atualizar"],()=>void syncRemoteVotes({manual:true}),{class:"button sync-button",title:"Buscar versões novas em data/data.json"});
  const actions = el("div", { class: "header-actions" },
    headerProfile,
    btn([svgIcon("chart"), "Relatório"], openReport),
    btn([svgIcon("upload"), "Importar"], chooseImport),
    syncButton,
    btn([svgIcon("download"), "Meus votos"], () => downloadPayload("individual"), { class: "button primary", title: "Exportar meus votos em JSON" })
  );
  headerStats = el("div", { class: "shell status-strip", "aria-label": "Resumo dos votos" });
  warning = el("div", { class: "storage-warning", hidden:true, role:"alert" });
  screenNav = el("nav",{class:"shell screen-nav","aria-label":"Telas do catálogo"});
  const header = el("header", { class: "app-header" }, el("div", { class: "shell topbar" }, heading,actions), headerStats,screenNav);
  page = el("div", { class: "content" });
  toastRoot = el("div", { class: "toast-root", "aria-live": "polite" });
  app.replaceChildren(header, el("div", { class: "shell" }, warning, page,
    el("footer", { class: "app-footer" }, "Votação local · Atualize para buscar novos votos publicados em data/data.json. As imagens são referências externas e podem estar indisponíveis.")), toastRoot);
  refreshHeader();
}

// Repeated modelo= parameters and older links remain compatible.
const SCREEN_TO_HASH = { approved:"aprovados", rejected:"reprovados" };
function routeHash(brand, carIds = [], screen = "catalog") {
  if (!brand && screen==="catalog") return "";
  const params = new URLSearchParams();
  if (screen!=="catalog") params.set("tela",SCREEN_TO_HASH[screen]);
  if (brand) params.set("marca",brand);
  for (const id of (typeof carIds === "string" ? [carIds] : carIds || [])) {
    if (id) params.append("modelo", id);
  }
  return "#" + params.toString();
}
function navigate(brand, carIds = [], { replace = false, screen = "catalog" } = {}) {
  const url = location.pathname + location.search + routeHash(brand, carIds,screen);
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  handleRoute();
}
function navigateResults(screen, brand=null) {
  if (screen!=="approved"&&screen!=="rejected") return;
  navigate(brand,[],{screen});
}
function toggleModel(id) {
  const opened = new Set(view.openCars);
  if (opened.has(id)) opened.delete(id);
  else opened.add(id);
  navigate(view.brand, opened, { replace:true,screen:view.screen });
}
function handleRoute() {
  if (!catalogue) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const screen = params.get("tela")==="aprovados"?"approved":params.get("tela")==="reprovados"?"rejected":"catalog";
  const b = params.get("marca");
  const brand = b && brandMap.has(b) ? b : null;
  const opened = new Set((brand || screen!=="catalog") ? params.getAll("modelo").filter(id => carById.has(id)&&(!brand||carById.get(id).brand===brand)) : []);
  const screenChanged = view.screen!==screen, brandChanged = view.brand!==brand;
  if (screenChanged || brandChanged) {
    const carryResultsSearch=view.screen!=="catalog"&&screen!=="catalog";
    stopBrandPreload();
    view.screen=screen;
    view.brand=brand;
    view.openCars=opened;
    view.galleries=new Map();
    if (!carryResultsSearch) view.modelSearch="";
    view.filter="all";
    renderPage();
    refreshScreenNav();
    if (brand&&screen==="catalog") startBrandPreload(brand);
    window.scrollTo({top:0,behavior:"auto"});
  } else {
    const changed=opened.size!==view.openCars.size||[...opened].some(id=>!view.openCars.has(id));
    view.openCars=opened;
    if (!page.hasChildNodes()) renderPage();
    else if ((brand||screen!=="catalog")&&changed) syncOpenDetails();
  }
}
window.addEventListener("popstate", handleRoute);
window.addEventListener("hashchange", handleRoute);
function goBrand(delta) {
  if (!brands.length) return;
  const i = brands.indexOf(view.brand);
  if (i < 0) return;
  const next = i + delta;
  if (next >= 0 && next < brands.length) navigate(brands[next]);
}

function updateBrandNode(brand, node) {
  const cars = brandMap.get(brand);
  const s = userStats(cars);
  node.count.textContent = `${fmt(cars.length)} modelos`;
  node.progress.replaceChildren(progress(cars.length,s.approved,s.rejected),el("span", {}, `${fmt(s.approved+s.rejected)}/${fmt(cars.length)}`));
  node.card.setAttribute("aria-label", `${brand}, ${cars.length} modelos, ${s.approved+s.rejected} votados`);
}
function renderBrands() {
  const grid = el("div", { class: "brand-grid" });
  const resultLabel = el("p", {}, `Selecione uma das ${fmt(brands.length)} marcas para ver seus modelos.`);
  function fill() {
    brandNodes = new Map(); grid.replaceChildren();
    const query = normalize(view.brandSearch);
    const found = brands.filter(b => normalize(b).includes(query));
    if (query) resultLabel.textContent = `${fmt(found.length)} de ${fmt(brands.length)} marcas.`;
    else resultLabel.textContent = `Selecione uma das ${fmt(brands.length)} marcas para ver seus modelos.`;
    for (const brand of found) {
      const count = el("div", {class:"brand-count"});
      const progressLine = el("div", { class:"brand-progress-line" });
      const node = el("button", { class:"brand-card", type:"button", on:{click:()=>navigate(brand)} },
        el("div",{class:"brand-main"},
          el("div",{class:"brand-icon","aria-hidden":"true"},brandInitials(brand)),
          el("div",{class:"brand-text"}, el("div",{class:"brand-name"},brand),count),
          el("span",{class:"brand-arrow","aria-hidden":"true"},"›")
        ),progressLine
      );
      const n = {card:node,count,progress:progressLine};
      brandNodes.set(brand,n); updateBrandNode(brand,n); grid.append(node);
    }
    if (!found.length) grid.append(el("div", {class:"empty"}, el("strong",{},"Nenhuma marca encontrada"),"Tente outro nome."));
  }
  const search = makeSearch("Buscar marca…", view.brandSearch, value => { view.brandSearch = value; fill(); });
  page.replaceChildren(el("div",{class:"page-top"},el("div",{},el("h2",{},"Marcas"),resultLabel),search),grid);
  fill();
}

function imageCount(c) { return asArray(c.images).length; }
function specialCounts(c) {
  return { films:asArray(c.films).length, bodykits:asArray(c.bodykits).length, otherModifications:asArray(c.otherModifications).length };
}
function candidateCount(c) {
  return asArray(c.imageCandidates).length + CATEGORIES.slice(1).reduce((sum,cat)=>sum + asArray(c[cat.key]).reduce((n,r)=>n+asArray(r.imageCandidates).length,0),0);
}
// The default order keeps generations, trims and related performance series contiguous.
const FAMILY_ALIASES = {
  "Audi": [
    [/^(?:sport )?quattro\b/, "quattro"],
    [/^(?:a|s|rs)\s*([1-8])\b/, m => "a" + m[1]],
    [/^(?:rs\s*)?q\s*([1-8])\b/, m => "q" + m[1]],
    [/^(?:rs )?e-tron gt\b/, "e-tron gt"]
  ],
  "BMW": [
    [/^(?:serie\s*([1-8])|m([1-8]))\b/, m => "serie " + (m[1] || m[2])],
    [/^([1-8])\d{2}\s*(?:csi|ci|i|d)\b/, m => "serie " + m[1]]
  ],
  "Toyota": [
    [/^(?:gr )?supra\b/, "supra"],
    [/^(?:grmn |gr )?yaris\b/, "yaris"],
    [/^(?:gr )?corolla\b|^ae86\b/, "corolla"],
    [/^celica\b/, "celica"], [/^mr[ -]?(?:2|s)\b/, "mr2"],
    [/^(?:gt|gr)86\b/, "86"], [/^land cruiser\b/, "land cruiser"]
  ],
  "Nissan": [
    [/^skyline\b|^gt-r\b/, "skyline gt-r"],
    [/^(?:datsun )?(?:24[0]z|26[0]z|28[0]z|280zx|300zx|350z|370z|z)(?:\b|$)/, "z"],
    [/^silvia\b|^(?:180|200|240)sx\b/, "silvia"]
  ],
  "Subaru": [[/^(?:impreza|wrx)\b/, "impreza wrx"]],
  "Mercedes-Benz": [
    [/^classe\s+([a-z])\b/, m => "classe " + m[1]],
    [/^(?:\d{3} sl|sl r\d+|slr)\b/, "sl"]
  ],
  "Mercedes-AMG": [
    [/^([acegs])\s+\d{2}\b/, m => "classe " + m[1]],
    [/^(?:amg gt|gt 63)\b/, "amg gt"], [/^clk\b/, "clk"]
  ],
  "Ferrari": [
    [/^(?:f430|430)\b/, "430"], [/^(?:f512|512)\b/, "512"],
    [/^f12(?:berlinetta|tdf)\b/, "f12"], [/^sf90\b/, "sf90"]
  ],
  "Alfa Romeo": [[/^(?:1750 gtv|2000 gtv|gtv)\b/, "gtv"]],
  "Ford": [[/^mustang\b/, "mustang"], [/^f[- ]?150\b/, "f-150"], [/^sierra\b/, "sierra"]],
  "Honda": [[/^nsx(?:-|\b)/, "nsx"], [/^s2000\b/, "s2000"], [/^cr-x\b/, "cr-x"]],
  "Volkswagen": [[/^(?:new beetle|fusca|beetle)\b/, "beetle"], [/^golf\b/, "golf"]],
  "Hyundai": [[/^ioniq\s+([56])\b/, m => "ioniq " + m[1]]]
};
function modelFamily(car) {
  const name = normalize(car.model);
  for (const [pattern,key] of FAMILY_ALIASES[car.brand] || []) {
    const match = name.match(pattern);
    if (match) return typeof key === "function" ? key(match) : key;
  }
  // Exact first model token prevents merging short names such as Gol and Golf.
  const compound = name.match(/^(?:classe|serie|land cruiser|model|continental|range rover|grand|type|city|concept)\s+[\w-]+/);
  return compound?.[0] || name.match(/^[\w]+(?:[-'][\w]+)*/)?.[0] || name;
}
function modelFirstYear(car) {
  return Number(String(car.productionYears || "").match(/\b(?:18|19|20)\d{2}\b/)?.[0]) || 9999;
}
function compareModels(a,b) {
  return collator.compare(modelFamily(a),modelFamily(b))
    || modelFirstYear(a)-modelFirstYear(b)
    || collator.compare(a.model,b.model)
    || collator.compare(a.id,b.id);
}
function scopeDecision(carId,scope=view.resultScope) {
  if (scope==="majority") {
    const t=totals(carId);
    return t.approved>t.rejected?"approved":t.rejected>t.approved?"rejected":"cleared";
  }
  if (scope.startsWith("voter:")) {
    const vote=voters.get(scope.slice(6))?.votes.get(carId)?.decision;
    return vote==="approved"||vote==="rejected"?vote:"cleared";
  }
  return decisionFor(carId);
}
function scopeLabel(scope=view.resultScope) {
  if(scope==="majority") return "Consolidado (maioria)";
  if(scope.startsWith("voter:")) return voters.get(scope.slice(6))?.name || "Votante";
  return currentVoter().name ? "Meus votos · "+currentVoter().name : "Meus votos";
}
function getModelFilter(screen=view.screen) {
  const q=normalize(view.modelSearch);
  const terms=q.split(/\s+/).filter(Boolean);
  const resultMode=screen!=="catalog";
  const source=view.brand?brandMap.get(view.brand):catalogue.cars;
  const result=source.filter(car=>{
    const d=resultMode?scopeDecision(car.id):decisionFor(car.id);
    const wanted=resultMode?screen:view.filter;
    if(wanted!=="all"&&d!==wanted)return false;
    if(!terms.length)return true;
    const text=normalize([car.brand,car.model,car.productionYears,...CATEGORIES.slice(1).flatMap(c=>asArray(car[c.key]).map(r=>r.name))].join(" "));
    return terms.every(t=>text.includes(t));
  });
  if(view.sort==="family")result.sort((a,b)=>collator.compare(a.brand,b.brand)||compareModels(a,b));
  else if(view.sort==="alphabetical")result.sort((a,b)=>collator.compare(a.model,b.model)||collator.compare(a.brand,b.brand));
  return result;
}
function renderPage() {
  modelNodes.clear();brandNodes.clear();
  if(view.screen!=="catalog")renderResults();
  else if(!view.brand)renderBrands();else renderBrand();
}
let countEl=null,segmentWrap=null,modelsContainer=null,brandSubtitle=null,preloadStatus=null;
let resultSubtitle=null,resultScopeSelect=null,resultCaption=null,resultExportButton=null,resultBothButton=null;
function resultFilter(label,control){
  return el("label",{class:"result-filter"},el("span",{},label),control);
}
function updateResultControls(){
  if(view.screen==="catalog"||!resultScopeSelect)return;
  const people=identifiedPeople().filter(v=>v.uid!==activeUid).sort((a,b)=>collator.compare(a.name,b.name)||collator.compare(a.uid,b.uid));
  const options=[["mine","Meus votos"],["majority","Consolidado (maioria)"],...people.map(v=>["voter:"+v.uid,v.name+" · "+v.uid.slice(0,8)])];
  if(!options.some(([value])=>value===view.resultScope))view.resultScope="mine";
  resultScopeSelect.replaceChildren(...options.map(([value,label])=>el("option",{value},label)));
  resultScopeSelect.value=view.resultScope;
  const data=view.brand?brandMap.get(view.brand):catalogue.cars;
  const yes=data.filter(c=>scopeDecision(c.id)==="approved").length;
  const no=data.filter(c=>scopeDecision(c.id)==="rejected").length;
  const n=view.screen==="approved"?yes:no;
  resultSubtitle.textContent=fmt(n)+" "+(view.screen==="approved"?"aprovado(s)":"reprovado(s)")+" · "+scopeLabel();
  resultCaption.textContent=view.resultScope==="majority"?"Maioria dos votos registrados; empates e modelos sem voto ficam de fora. Os botões alteram apenas seus votos.":view.resultScope==="mine"?"Os botões alteram seus votos.":"Os botões alteram apenas seus votos, não os da pessoa selecionada.";
}
function updateResultExportButtons(){
  if(view.screen==="catalog")return;
  if(resultExportButton)resultExportButton.disabled=!getModelFilter().length;
  if(resultBothButton)resultBothButton.disabled=!getModelFilter("approved").length&&!getModelFilter("rejected").length;
}
function renderResults(){
  const screen=view.screen,label=screen==="approved"?"Aprovados":"Reprovados";
  resultSubtitle=el("p");
  const icon=el("span",{class:"results-heading-icon "+screen,"aria-hidden":"true"},svgIcon(screen==="approved"?"check":"x",24));
  resultExportButton=btn([svgIcon("download",15),"Exportar tela (Excel)"],()=>exportResultWorkbook(false),{class:"button primary"});
  resultBothButton=btn([svgIcon("download",15),"Exportar ambas"],()=>exportResultWorkbook(true),{class:"button"});
  const heading=el("div",{class:"page-top results-heading"},el("div",{class:"brand-heading"},icon,el("div",{},el("h2",{},label),resultSubtitle)),
    el("div",{class:"results-actions"},resultExportButton,resultBothButton));
  const brandSelect=el("select",{class:"brand-select","aria-label":"Filtrar por marca",on:{change:e=>navigateResults(screen,e.target.value||null)}},
    el("option",{value:""},"Todas as marcas"),brands.map(b=>el("option",{value:b},b)));
  brandSelect.value=view.brand||"";
  resultScopeSelect=el("select",{class:"brand-select","aria-label":"Votos de",on:{change:e=>{view.resultScope=e.target.value;updateResultControls();refreshScreenNav();renderModelList();}}});
  const sort=el("select",{class:"sort-select","aria-label":"Ordenação de modelos",on:{change:e=>{view.sort=e.target.value;renderModelList();}}},
    el("option",{value:"family"},"Modelos semelhantes"),el("option",{value:"alphabetical"},"Ordem alfabética"),el("option",{value:"original"},"Ordem original"));
  sort.value=view.sort;
  const search=makeSearch("Buscar marca, modelo, ano ou projeto…",view.modelSearch,value=>{view.modelSearch=value;renderModelList();},"Buscar modelos");
  const filters=el("div",{class:"results-filters"},resultFilter("Marca",brandSelect),resultFilter("Votos de",resultScopeSelect),resultFilter("Ordenação",sort),search);
  resultCaption=el("span");
  countEl=el("span",{class:"visible-count"});
  const caption=el("div",{class:"result-caption"},resultCaption,countEl);
  modelsContainer=el("div",{class:"model-list"});
  page.replaceChildren(heading,filters,caption,modelsContainer);
  updateResultControls();renderModelList();
}
function renderBrand() {
  const brand = view.brand;
  const allCars = brandMap.get(brand);
  const pos = brands.indexOf(brand);
  const select = el("select", { class:"brand-select", "aria-label":"Selecionar marca", on:{ change:e=>navigate(e.target.value) } },
    brands.map(b=>el("option",{value:b},`${b} (${fmt(brandMap.get(b).length)})`))
  );
  select.value = brand;
  const previous = btn("‹",()=>goBrand(-1),{class:"button icon",disabled:pos===0,"aria-label":"Marca anterior",title:pos>0?brands[pos-1]:"Marca anterior"});
  const next = btn("›",()=>goBrand(1),{class:"button icon",disabled:pos===brands.length-1,"aria-label":"Próxima marca",title:pos<brands.length-1?brands[pos+1]:"Próxima marca"});
  const nav = el("div",{class:"brand-navwrap"},el("nav",{class:"brand-nav","aria-label":"Navegação entre marcas"},
      btn("‹ Todas as marcas",()=>navigate(null),{class:"button subtle"}), previous,select,next,
      el("span",{class:"brand-position"},`${pos+1} de ${brands.length}`),el("span",{class:"nav-fill"})));
  brandSubtitle = el("p");
  preloadStatus = el("div",{class:"preload-status"});
  const title = el("div",{class:"page-top"},el("div",{class:"brand-heading"},
    el("div",{class:"brand-icon big","aria-hidden":"true"},brandInitials(brand)),
    el("div",{},el("h2",{},brand),brandSubtitle,preloadStatus)));
  const filter = makeSearch("Buscar modelo, ano ou projeto…",view.modelSearch,value=>{
    view.modelSearch = value;
    renderModelList();
  },"Buscar modelos da marca");
  segmentWrap = el("div",{class:"segments","aria-label":"Filtrar meus votos"});
  countEl = el("span",{class:"visible-count"});
  const sortSelect = el("select",{class:"sort-select","aria-label":"Ordenação de modelos",on:{change:e=>{view.sort=e.target.value;renderModelList();}}},
    el("option",{value:"family"},"Modelos semelhantes"),
    el("option",{value:"alphabetical"},"Ordem alfabética"),
    el("option",{value:"original"},"Ordem original"));
  sortSelect.value = view.sort;
  const tools = el("div",{class:"model-tools"},filter,sortSelect,segmentWrap,countEl);
  modelsContainer = el("div",{class:"model-list"});
  page.replaceChildren(nav,title,tools,modelsContainer);
  updateBrandControls(); renderModelList();
}
function updateBrandControls() {
  if (!view.brand || !segmentWrap) return;
  const cars = brandMap.get(view.brand);
  const s = userStats(cars);
  brandSubtitle.textContent = `${fmt(cars.length)} modelos · ${fmt(s.approved+s.rejected)} votados por você`;
  const options = [
    ["all","Todos",cars.length],
    ["cleared","Pendentes",s.pending],
    ["approved","Aprovados",s.approved],
    ["rejected","Reprovados",s.rejected]
  ];
  segmentWrap.replaceChildren(...options.map(([value,label,count]) => el("button",{
    type:"button", "aria-pressed":String(view.filter===value),on:{click:()=>{view.filter=value;updateBrandControls();renderModelList();}}
  },label,el("span",{class:"filter-count"},fmt(count)))));
}
function makeModelNode(car) {
  const id = car.id, refs = specialCounts(car);
  const chevron = el("span",{class:"expand-chevron","aria-hidden":"true"});
  const titleButton = el("button",{class:"model-title-button",type:"button","aria-expanded":"false",
    on:{click:()=>toggleModel(id)}},
    chevron,el("span",{class:"model-title-group"},el("span",{class:"model-name"},car.model),el("span",{class:"model-year"},(view.screen!=="catalog"?car.brand+" · ":"")+(car.productionYears || "Período não informado"))));
  const meta = el("div",{class:"row-meta"});
  const totalPhotos = imageCount(car);
  if (totalPhotos) meta.append(el("span",{class:"tag"},`${totalPhotos} foto${totalPhotos!==1?"s":""} orig.`));
  else meta.append(el("span",{class:"tag none"},"Sem foto"));
  if (refs.films) meta.append(el("span",{class:"tag"},`${refs.films} filme${refs.films!==1?"s":""}`));
  if (refs.bodykits) meta.append(el("span",{class:"tag"},`${refs.bodykits} kit${refs.bodykits!==1?"s":""}`));
  if (refs.otherModifications) meta.append(el("span",{class:"tag"},`${refs.otherModifications} proj.`));
  if (!totalPhotos && candidateCount(car)) meta.append(el("span",{class:"tag review"},"Revisão"));
  const yes = btn([svgIcon("check",14),el("span",{class:"decision-text"},"Aprovar")],()=>vote(id,"approved"),
    {class:"vote-button approve","aria-label":`Aprovar ${car.model}`,"aria-pressed":"false",title:"Aprovar; clique novamente para remover"});
  const no = btn([svgIcon("x",14),el("span",{class:"decision-text"},"Reprovar")],()=>vote(id,"rejected"),
    {class:"vote-button reject","aria-label":`Reprovar ${car.model}`,"aria-pressed":"false",title:"Reprovar; clique novamente para remover"});
  const tally = el("div",{class:"vote-tally",title:"Total de todos os votantes importados, incluindo você"});
  const row = el("div",{class:"model-row"}, titleButton,meta,el("div",{class:"vote-area"},el("div",{class:"vote-box"},yes,no),tally));
  const card = el("article",{class:"model-card",dataset:{carId:id}},row);
  const node = {card,chevron,titleButton,yes,no,tally,detail:null,detailVote:null,car};
  updateModelNode(node); return node;
}
function updateModelNode(node) {
  const d = decisionFor(node.car.id), s = totals(node.car.id);
  node.yes.setAttribute("aria-pressed",String(d==="approved"));
  node.no.setAttribute("aria-pressed",String(d==="rejected"));
  node.tally.replaceChildren(el("span",{class:"green"},`✓ ${fmt(s.approved)}`),el("span",{class:"red"},`✕ ${fmt(s.rejected)}`));
  if (node.detailVote) fillModelVotes(node.detailVote,node.car);
}
function renderModelList() {
  if (!modelsContainer) return;
  const filtered = getModelFilter();
  const fragment = document.createDocumentFragment();
  for (const car of filtered) {
    let node = modelNodes.get(car.id);
    if (!node) { node = makeModelNode(car); modelNodes.set(car.id,node); }
    else updateModelNode(node);
    fragment.append(node.card);
  }
  modelsContainer.replaceChildren(fragment);
  countEl.textContent = `${fmt(filtered.length)} exibido(s)`;
  if (!filtered.length) {
    const label=view.screen==="approved"?"Nenhum modelo aprovado":view.screen==="rejected"?"Nenhum modelo reprovado":"Nenhum modelo encontrado";
    modelsContainer.append(el("div",{class:"empty"},el("strong",{},label),view.screen!=="catalog"?"Vote no catálogo, importe outros votos ou ajuste os filtros.":"Altere a busca ou o filtro de votação."));
  }
  syncOpenDetails();
  if(view.screen!=="catalog")updateResultExportButtons();
}
function syncOpenDetails() {
  for (const [id,node] of modelNodes) {
    const opened = view.openCars.has(id);
    if (opened && !node.detail) {
      node.card.classList.add("open");
      node.titleButton.setAttribute("aria-expanded","true");
      node.detail = buildDetail(node);
      node.card.append(node.detail);
    } else if (!opened && node.detail) {
      node.detail.remove();
      node.detail = null;
      node.detailVote = null;
      node.setCartinhasOpen = null;
      node.card.classList.remove("open");
      node.titleButton.setAttribute("aria-expanded","false");
    }
  }
}
function refreshUI({ modelChanged = null, force = false } = {}) {
  if (!page) return;
  refreshHeader();
  if(view.screen!=="catalog"){
    updateResultControls();
    renderModelList();
  }
  else if (!view.brand) for (const [brand,node] of brandNodes) updateBrandNode(brand,node);
  else {
    updateBrandControls();
    if (force || (modelChanged && view.filter !== "all")) renderModelList();
    else if (modelChanged && modelNodes.has(modelChanged)) updateModelNode(modelNodes.get(modelChanged));
    else for (const node of modelNodes.values()) updateModelNode(node);
  }
  renderReport();
}

function collectSlides(car) {
  const normal = [], review = [], missing = [];
  const add = (entry, category, name, refId, relationship) => {
    const normalImages = asArray(entry.images).filter(x=>safeURL(x?.url));
    const candidates = asArray(entry.imageCandidates).filter(x=>safeURL(x?.url));
    normalImages.forEach((img,i)=>normal.push({ category,name,refId,image:img,review:false,relationship,index:i }));
    candidates.forEach((img,i)=>review.push({ category,name,refId,image:img,review:true,relationship,index:i }));
    if (!normalImages.length) missing.push({category,name,refId,image:null,review:false,relationship,hasCandidates:!!candidates.length,index:0});
  };
  add(car,"original",car.brand+" "+car.model,car.id,null);
  for (const c of CATEGORIES.slice(1)) for (const ref of asArray(car[c.key])) {
    add(ref,c.key,ref.name || "Referência",ref.id,ref.relationship);
  }
  // The brand preloader also consumes this list; review candidates come last.
  return {normal,review,missing};
}
// Limit the number of speculative downloads, and cancel the old queue when switching brands.
let preloadJob = null;
const preloadedRecently = new Map();
function preloadURLs(cars) {
  const primary = [], remaining = [], review = [];
  for (const car of cars) {
    const slides = collectSlides(car);
    if (slides.normal.length) {
      primary.push(safeURL(slides.normal[0].image.url));
      remaining.push(...slides.normal.slice(1).map(s=>safeURL(s.image.url)));
    } else if (slides.review.length) {
      primary.push(safeURL(slides.review[0].image.url));
    }
    review.push(...slides.review.map(s=>safeURL(s.image.url)));
  }
  return [...new Set([...primary,...remaining,...review].filter(Boolean))];
}
function stopBrandPreload() {
  const job = preloadJob;
  preloadJob = null;
  if (!job) return;
  for (const [img,timer] of job.active) {
    clearTimeout(timer);
    img.onload = img.onerror = null;
    img.removeAttribute("src");
  }
  job.active.clear();
}
function startBrandPreload(brand) {
  stopBrandPreload();
  const urls = preloadURLs([...brandMap.get(brand)].sort(compareModels));
  const job = { urls, index:0, done:0, failed:0, active:new Map() };
  preloadJob = job;
  function status() {
    if (preloadJob !== job || !preloadStatus) return;
    const total=urls.length;
    if (!total) preloadStatus.textContent = "Sem imagens para pré-carregar";
    else preloadStatus.textContent = `${job.done===total?"Pré-carregamento concluído":"Pré-carregando fotos"}: ${fmt(job.done)}/${fmt(total)}${job.failed?" · "+fmt(job.failed)+" com falha":""}`;
  }
  function pump() {
    if (preloadJob !== job) return;
    while (job.active.size < PRELOAD_CONCURRENCY && job.index < urls.length) {
      const url=urls[job.index++];
      const cached=preloadedRecently.get(url);
      if (cached && Date.now()-cached < PRELOAD_REUSE_MS) { job.done++; continue; }
      const img=new Image();
      img.referrerPolicy="no-referrer";
      img.decoding="async";
      img.fetchPriority="low";
      const finish=ok=>{
        if (!job.active.has(img)) return;
        clearTimeout(job.active.get(img));
        job.active.delete(img);
        img.onload=img.onerror=null;
        if (preloadJob!==job) return;
        job.done++;
        if (ok) preloadedRecently.set(url,Date.now());
        else { job.failed++; img.removeAttribute("src"); }
        status();
        pump();
      };
      job.active.set(img,setTimeout(()=>finish(false),PRELOAD_TIMEOUT_MS));
      img.onload=()=>finish(true);
      img.onerror=()=>finish(false);
      img.src=url;
    }
    status();
  }
  pump();
}
function buildGallery(car) {
  const slides = collectSlides(car);
  const root = el("section",{class:"gallery","aria-label":`Fotos de ${car.model}`,tabindex:"0"});
  const tabs = el("div",{class:"gallery-tabs","aria-label":"Categorias de imagem"});
  const frame = el("div",{class:"image-frame"});
  const cap = el("div",{class:"image-caption"});
  const count = el("div",{class:"gallery-index"});
  const footer = el("div",{class:"gallery-footer"},cap,count);
  const links = el("div",{class:"gallery-links"});
  const thumbs = el("div",{class:"gallery-thumbs","aria-label":"Selecionar imagem"});
  const state = view.galleries.get(car.id) || {filter:"all",index:0};
  view.galleries.set(car.id,state);
  let visible = [];
  function slidesFor(filter) {
    if (filter==="review") return slides.review;
    if (filter==="all") {
      if (slides.normal.length) return slides.normal;
      if (slides.review.length) return slides.review;
      return slides.missing.length?slides.missing:[{category:"original",name:car.model,image:null}];
    }
    return [
      ...slides.normal.filter(x=>x.category===filter),
      ...slides.missing.filter(x=>x.category===filter)
    ];
  }
  function tabCount(filter) {
    const list = filter==="all"?slides.normal:filter==="review"?slides.review:slides.normal.filter(x=>x.category===filter);
    return list.length;
  }
  function renderTabs() {
    tabs.replaceChildren(...[
      ["all","Todas"],
      ...CATEGORIES.map(c=>[c.key,c.label]),
      ["review","Revisão"]
    ].map(([filter,label])=>{
      const n=tabCount(filter);
      const disabled=filter==="review"?slides.review.length===0:filter==="all"?false:
        !slides.normal.some(x=>x.category===filter)&&!slides.missing.some(x=>x.category===filter);
      return el("button",{type:"button",dataset:{filter},"aria-pressed":String(state.filter===filter),disabled,
        on:{click:()=>setFilter(filter)}},label,el("span",{class:"gal-count"},fmt(n)));
    }));
  }
  function updateThumbs() {
    thumbs.replaceChildren();
    if (visible.length<=1) return;
    for (let i=0;i<visible.length;i++) {
      const slide=visible[i];
      thumbs.append(el("button",{type:"button",class:"slide-button","aria-current":String(i===state.index),
        "aria-label":`Imagem ${i+1}: ${slide.name}`,title:slide.name,on:{click:()=>setIndex(i)}},i+1));
    }
    const current=thumbs.children[state.index];
    if (current) {
      const left=current.offsetLeft-thumbs.offsetLeft;
      if (left<thumbs.scrollLeft||left+current.offsetWidth>thumbs.scrollLeft+thumbs.clientWidth) thumbs.scrollLeft=Math.max(0,left-60);
    }
  }
  function draw() {
    visible = slidesFor(state.filter);
    if (!visible.length) visible=[{category:state.filter,name:car.model,image:null}];
    state.index=Math.max(0,Math.min(state.index,visible.length-1));
    const slide=visible[state.index];
    frame.replaceChildren();
    const placeholder=el("div",{class:"placeholder"});
    const badge=el("div",{class:"image-badges"},el("span",{class:"image-badge"},CATEGORY_LABELS[slide.category]||"Imagem"));
    if (slide.review) badge.append(el("span",{class:"image-badge review"},"Em revisão"));
    if (slide.image?.format) badge.append(el("span",{class:"image-badge"},String(slide.image.format).toUpperCase()));
    if (slide.relationship==="related") badge.append(el("span",{class:"image-badge review"},"Versão relacionada"));
    if (slide.image && safeURL(slide.image.url)) {
      placeholder.textContent="Carregando imagem…";
      const img=el("img",{alt:slide.name,decoding:"async",referrerpolicy:"no-referrer",loading:"eager"});
      img.hidden=true;
      img.addEventListener("load",()=>{img.hidden=false;placeholder.hidden=true;},{once:true});
      img.addEventListener("error",()=>{
        img.hidden=true;placeholder.hidden=false;
        placeholder.replaceChildren("Imagem externa indisponível",el("span",{},"O servidor pode ter removido a imagem ou bloqueado o acesso. Use o link abaixo ou avance."));
      },{once:true});
      frame.append(placeholder,img,badge);
      img.src=safeURL(slide.image.url);
    } else {
      placeholder.replaceChildren("Sem imagem identificada",el("span",{},slide.hasCandidates?"Há uma imagem candidata na aba Revisão.":"Esta referência continua disponível para votação e consulta."));
      frame.append(placeholder,badge);
    }
    const aPrev=btn("‹",()=>step(-1),{class:"gallery-arrow prev","aria-label":"Imagem anterior",disabled:visible.length<=1});
    const aNext=btn("›",()=>step(1),{class:"gallery-arrow next","aria-label":"Próxima imagem",disabled:visible.length<=1});
    frame.append(aPrev,aNext);
    count.textContent=`${state.index+1} / ${visible.length}`;
    const note=slide.image?.imageType==="render_or_illustration"?"Renderização/ilustração":slide.image?(slide.review?"Correspondência a revisar":"Correspondência provável"):"Sem imagem";
    cap.replaceChildren(el("strong",{},slide.name||car.model),el("small",{},note));
    links.replaceChildren();
    if (slide.image && safeURL(slide.image.url)) links.append(el("a",{href:safeURL(slide.image.url),target:"_blank",rel:"noopener noreferrer"},"Abrir imagem ↗"));
    if (slide.image && safeURL(slide.image.sourcePage)) links.append(el("a",{href:safeURL(slide.image.sourcePage),target:"_blank",rel:"noopener noreferrer"},"Página de origem ↗"));
    if (!slide.image && slide.hasCandidates) links.append(btn("Ver candidatas",()=>selectReference(slide.refId,true),{class:"button small subtle"}));
    renderTabs();updateThumbs();
  }
  function setIndex(index) { state.index=index;draw(); }
  function step(delta) { if (visible.length>1) setIndex((state.index+delta+visible.length)%visible.length); }
  function setFilter(filter) { state.filter=filter;state.index=0;draw(); }
  function selectReference(refId, preferReview = false) {
    const s=slides.normal.find(x=>x.refId===refId) || slides.missing.find(x=>x.refId===refId);
    const r=slides.review.find(x=>x.refId===refId);
    if ((preferReview||!s?.image)&&r) state.filter="review";
    else state.filter=s?.category || r?.category || "all";
    const list=slidesFor(state.filter);
    state.index=Math.max(0,list.findIndex(x=>x.refId===refId));
    draw();
  }
  root.addEventListener("keydown",e=>{
    if (e.key==="ArrowLeft"||e.key==="ArrowRight") { e.preventDefault();step(e.key==="ArrowLeft"?-1:1); }
  });
  let startX = null, startY = null;
  frame.addEventListener("touchstart",e=>{startX=e.changedTouches[0].clientX;startY=e.changedTouches[0].clientY;},{passive:true});
  frame.addEventListener("touchend",e=>{
    if(startX===null)return;
    const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;
    if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1);
    startX=null;startY=null;
  },{passive:true});
  root.append(tabs,frame,footer,links,thumbs);
  draw();
  return {root,selectReference};
}
function fillModelVotes(target, car) {
  const t=totals(car.id),d=decisionFor(car.id);
  target.replaceChildren(el("h3",{},"Votação deste modelo"),
    el("div",{class:"vote-detail-line"},el("span",{},"Meu voto"),el("strong",{class:d==="approved"?"green":d==="rejected"?"red":""},DECISION_LABEL[d])),
    el("div",{class:"vote-detail-line"},el("span",{},"Total consolidado"),el("strong",{},el("span",{class:"green"},`${fmt(t.approved)} ✓`),"  ·  ",el("span",{class:"red"},`${fmt(t.rejected)} ✕`))));
  if(t.approved||t.rejected){
    const details=el("details",{class:"voters-by-model"},el("summary",{},"Ver quem votou"));
    const people=items=>items.map(v=>v.name+(v.uid===activeUid?" (você)":"")).join(", ")||"—";
    details.append(el("div",{class:"voter-list"},
      el("p",{},el("strong",{class:"green"},"Aprovaram: "),people(t.approvedBy)),
      el("p",{},el("strong",{class:"red"},"Reprovaram: "),people(t.rejectedBy))));
    target.append(details);
  }
}
// O zoom é relativo à largura da carta. O ponto (x, y), em % da foto,
// fica no centro. A camada de fundo estende as cores das fotos horizontais.
function cartinhaLink(car, entry, position) {
  const limit = (value, min, max, fallback) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const zoom = limit(entry.zoom, 1, 5, 1);
  const edge = 50 / zoom;
  const x = limit(entry.x, edge, 100 - edge, 50);
  const y = limit(entry.y, 0, 100, 50);
  const label = `${car.brand} ${car.model} · Cartinha ${position}`;
  const link = el("a", {class:"cartinha", href:entry.url, target:"_blank", rel:"noopener noreferrer",
    style:{backgroundPosition:`${x}% ${y}%`},
    "aria-label":`Abrir foto de ${label} em nova aba`},
    el("img", {src:entry.url, referrerpolicy:"no-referrer", decoding:"async", class:"cartinha-photo", alt:label, style:{
      width:`${zoom * 100}%`, transform:`translate(-${x}%, -${y}%)`
    }}));
  link.style.setProperty("--photo", `url(${JSON.stringify(entry.url)})`);
  return link;
}

// Em modelos sem uma foto confiável no catálogo original, consulta apenas
// o artigo indicado no JSON. Não aceita arquivos de outros servidores.
async function articlePhoto({article, fileContains}) {
  const params = new URLSearchParams({
    origin:"*", action:"query", format:"json", formatversion:"2", redirects:"1", titles:article
  });
  if (fileContains) {
    params.set("generator","images");
    params.set("gimlimit","50");
    params.set("prop","imageinfo");
    params.set("iiprop","url");
    params.set("iiurlwidth","960");
  } else {
    params.set("prop","pageimages");
    params.set("pithumbsize","960");
  }
  try {
    const response = await fetch("https://en.wikipedia.org/w/api.php?" + params, {
      referrerPolicy:"no-referrer", signal:AbortSignal.timeout(4500)
    });
    if (!response.ok) return null;
    const pages = asArray((await response.json()).query?.pages);
    const compact = s => normalize(s).replace(/[^a-z0-9]/g,"");
    const photo = fileContains ? pages.find(p => {
      const name = normalize(p.title);
      return /\.jpe?g$/.test(name) && compact(name).includes(compact(fileContains))
        && !/interior|engine|logo|badge|rear|back|heck|dashboard|wheel|replica|diagram/.test(name);
    })?.imageinfo?.[0]?.thumburl : pages[0]?.thumbnail?.source;
    if (safeURL(photo) && ["https://upload.wikimedia.org", "https://thumb.wikimedia.org"].includes(new URL(photo).origin)) {
      return loadCartinha({url:photo, category:"original", x:50, y:50, zoom:1});
    }
  } catch { /* Sem conexão ou sem foto. Usar o link direto do catálogo. */ }
  return null;
}

function loadCartinha(entry) {
  return new Promise(resolve => {
    const photo = new Image();
    const timer = setTimeout(() => finish(null), PRELOAD_TIMEOUT_MS);
    function finish(result) {
      clearTimeout(timer);
      photo.onload = photo.onerror = null;
      resolve(result);
    }
    photo.referrerPolicy = "no-referrer";
    photo.onload = () => finish(photo.naturalWidth > 1 && photo.naturalHeight > 1 ? entry : null);
    photo.onerror = () => finish(null);
    photo.src = entry.url;
  });
}

function buildCartinhas(node) {
  const {car} = node;
  const list = el("div", {class:"cartinhas-list", id:"cartinhas-" + car.id, hidden:true, "aria-live":"polite"});
  const toggle = btn([svgIcon("cards", 19), "Cartinhas"], () => setOpen(list.hidden), {
    class:"button cartinhas-toggle", "aria-expanded":"false", "aria-controls":list.id
  });

  // Só consulta fotos ao abrir. Uma URL repetida precisa de um único teste.
  async function populate() {
    list.replaceChildren(el("p", {class:"cartinhas-status"}, "Carregando cartinhas…"));
    const tested = new Map();
    async function available(entries) {
      const photos = [];
      for (const item of asArray(entries)) {
        const url = safeURL(item?.url);
        if (!url || item.imageType === "render_or_illustration") continue;
        const source = item.wikipedia ? JSON.stringify([url, item.wikipedia]) : url;
        if (!tested.has(source)) {
          const load = () => loadCartinha({...item, url});
          tested.set(source, item.wikipedia
            ? articlePhoto(item.wikipedia).then(photo => photo || load())
            : load());
        }
        // Uma mesma foto pode ter recortes diferentes em duas posições.
        photos.push(tested.get(source).then(photo => photo?.url === url ? {...item, url} : photo));
        if (photos.length === 3) break;
      }
      return (await Promise.all(photos)).filter(Boolean);
    }
    let cards = await available(car.cartinhas);
    // Também aceita o catálogo anterior e recupera uma foto original se o servidor falhar.
    if (!cards.length || (cards[0].category && cards[0].category !== "original")) {
      const originals = await available(car.images);
      cards = cards.length ? [...originals.slice(0,1), ...cards] : originals;
    }
    if (!cards.length) {
      list.replaceChildren(el("div", {class:"cartinhas-status"}, "Fotos indisponíveis.",
        btn("Tentar novamente", populate, {class:"button small"})));
      return;
    }
    while (cards.length < 3) cards.push(cards[cards.length - 1]);
    list.replaceChildren(...cards.map((entry, index) => cartinhaLink(car, entry, index + 1)));
  }

  function setOpen(open) {
    list.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open && !list.hasChildNodes()) void populate();
  }
  node.setCartinhasOpen = setOpen;
  setOpen(autoCartinhas);
  return el("section", {class:"cartinhas", "aria-label":`Cartinhas de ${car.model}`}, toggle, list);
}

function buildDetail(node) {
  const car=node.car;
  const gallery=buildGallery(car);
  const facts=el("section",{class:"detail-section"},
    el("h3",{},"Dados do modelo"),
    el("dl",{class:"detail-facts"},
      el("dt",{},"Marca"),el("dd",{},car.brand),
      el("dt",{},"Modelo"),el("dd",{},car.model),
      el("dt",{},"Fabricação"),el("dd",{},car.productionYears||"Não informado"),
      el("dt",{},"ID"),el("dd",{},car.id)
    ));
  const voteDetails=el("section",{class:"detail-section"});
  node.detailVote=voteDetails;fillModelVotes(voteDetails,car);
  const refs=el("section",{class:"detail-section references"});
  for (const c of CATEGORIES.slice(1)) {
    const arr=asArray(car[c.key]);
    const group=el("section",{class:"reference-group"},el("h3",{},c.label,el("span",{},fmt(arr.length))));
    if(!arr.length)group.append(el("p",{class:"none-text"},"Não identificado no catálogo"));
    else {
      const list=el("div",{class:"reference-list"});
      for (const ref of arr) {
        const confirmed=asArray(ref.images).length,review=asArray(ref.imageCandidates).length;
        const label=confirmed?`${confirmed} foto${confirmed===1?"":"s"}`:review?`${review} em revisão`:"Sem foto";
        list.append(el("button",{type:"button",class:"reference-button",on:{click:()=>gallery.selectReference(ref.id)}},
          el("span",{class:"reference-name"},ref.name,ref.relationship==="related"?el("span",{class:"ref-related"}," · versão relacionada"):null),
          el("span",{class:"reference-count"},label)));
      }
      group.append(list);
    }
    refs.append(group);
  }
  const side=el("div",{class:"detail-side"},facts,voteDetails,refs);
  const detail=el("div",{class:"model-detail"},gallery.root,side,buildCartinhas(node));
  return detail;
}

// Spreadsheet export: self-contained XLSX (Office Open XML, uncompressed ZIP).
// Inline strings keep model names, URLs and imported names as literal values,
// including text beginning with "="; no formula execution and no CDN dependency.
const XLSX_COLUMNS = [
  ["Marca",24],["Modelo",36],["Ano(s) de fabricação",24],["Resultado",17],
  ["Escopo da votação",34],["Votos aprovados",18],["Votos reprovados",18],
  ["Aprovado por",38],["Reprovado por",38],["Filmes icônicos",46],
  ["Bodykits / preparadoras",46],["Outras modificações visuais",48],
  ["Imagem principal (URL)",46],["ID do modelo",38]
];
function resultSpreadsheetRows(screen){
  const scope=scopeLabel();
  return getModelFilter(screen).map(car=>{
    const t=totals(car.id);
    const names=list=>list.map(v=>v.name).sort(collator.compare).join("; ");
    const references=key=>asArray(car[key]).map(r=>r.name||"").filter(Boolean).join("; ");
    const url=asArray(car.images).map(x=>safeURL(x?.url)).find(Boolean)||"";
    return [car.brand,car.model,car.productionYears||"",DECISION_LABEL[screen],scope,
      t.approved,t.rejected,names(t.approvedBy),names(t.rejectedBy),
      references("films"),references("bodykits"),references("otherModifications"),url,car.id];
  });
}
function xmlText(value){
  // Restrict text to characters allowed in XML 1.0, and keep literal user data.
  return String(value??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function xlsxColumn(index){
  let out="";
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;
  return out;
}
const XML_HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_SHEET="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
function xlsxSheet(rows){
  const data=[XLSX_COLUMNS.map(x=>x[0]),...rows];
  const end=xlsxColumn(XLSX_COLUMNS.length-1)+data.length;
  const line=(row,r)=>'<row r="'+(r+1)+'"'+(r===0?' ht="25" customHeight="1"':'')+'>'+
    row.map((value,c)=>{
      const addr=xlsxColumn(c)+(r+1),style=r===0?1:0;
      if(typeof value==="number"&&Number.isFinite(value))return '<c r="'+addr+'" s="'+style+'"><v>'+value+'</v></c>';
      return '<c r="'+addr+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xmlText(value)+'</t></is></c>';
    }).join("")+'</row>';
  return XML_HEAD+'<worksheet xmlns="'+NS_SHEET+'"><dimension ref="A1:'+end+'"/>'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="17"/><cols>'+XLSX_COLUMNS.map((c,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+c[1]+'" customWidth="1"/>').join("")+'</cols>'+
    '<sheetData>'+data.map(line).join("")+'</sheetData><autoFilter ref="A1:'+end+'"/></worksheet>';
}
function xlsxStyles(){
  return XML_HEAD+'<styleSheet xmlns="'+NS_SHEET+'">'+
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF17232D"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts>'+
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B3542"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
function xlsxParts(sheets){
  const relbase="http://schemas.openxmlformats.org/package/2006/relationships";
  const parts=[
    ["[Content_Types].xml",XML_HEAD+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>'],
    ["_rels/.rels",XML_HEAD+'<Relationships xmlns="'+relbase+'"><Relationship Id="rId1" Type="'+NS_REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml",XML_HEAD+'<workbook xmlns="'+NS_SHEET+'" xmlns:r="'+NS_REL+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+sheets.map((sheet,i)=>'<sheet name="'+xmlText(sheet.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>'],
    ["xl/_rels/workbook.xml.rels",XML_HEAD+'<Relationships xmlns="'+relbase+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+NS_REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+NS_REL+'/styles" Target="styles.xml"/></Relationships>'],
    ["xl/styles.xml",xlsxStyles()]
  ];
  sheets.forEach((sheet,i)=>parts.push(["xl/worksheets/sheet"+(i+1)+".xml",xlsxSheet(sheet.rows)]));
  return parts;
}
function crc32(bytes){
  let crc=0xffffffff;
  for(const b of bytes){
    crc^=b;
    for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function zipStore(parts){
  const enc=new TextEncoder(),local=[],central=[];
  let offset=0,centralLength=0;
  for(const [path,text] of parts){
    const name=enc.encode(path),bytes=enc.encode(text),crc=crc32(bytes);
    const lh=new Uint8Array(30+name.length),a=new DataView(lh.buffer);
    a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x0800,true);
    a.setUint16(12,33,true);a.setUint32(14,crc,true);a.setUint32(18,bytes.length,true);a.setUint32(22,bytes.length,true);a.setUint16(26,name.length,true);
    lh.set(name,30);
    const ch=new Uint8Array(46+name.length),b=new DataView(ch.buffer);
    b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);b.setUint16(6,20,true);b.setUint16(8,0x0800,true);
    b.setUint16(14,33,true);b.setUint32(16,crc,true);b.setUint32(20,bytes.length,true);b.setUint32(24,bytes.length,true);b.setUint16(28,name.length,true);b.setUint32(42,offset,true);
    ch.set(name,46);
    local.push(lh,bytes);central.push(ch);offset+=lh.length+bytes.length;centralLength+=ch.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,parts.length,true);e.setUint16(10,parts.length,true);
  e.setUint32(12,centralLength,true);e.setUint32(16,offset,true);
  return new Blob([...local,...central,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
function makeResultWorkbook(both=false){
  const screens=both?["approved","rejected"]:[view.screen];
  return zipStore(xlsxParts(screens.map(screen=>({name:screen==="approved"?"Aprovados":"Reprovados",rows:resultSpreadsheetRows(screen)}))));
}
function exportResultWorkbook(both=false){
  if(view.screen==="catalog")return;
  readDisk();recompute();refreshUI({force:true});
  const screens=both?["approved","rejected"]:[view.screen];
  const n=screens.reduce((sum,screen)=>sum+getModelFilter(screen).length,0);
  if(!n){toast("Nenhum modelo corresponde aos filtros.","error");return;}
  const blob=makeResultWorkbook(both);
  const slug=normalize(scopeLabel()).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,65)||"votos";
  const brand=view.brand?"-"+normalize(view.brand).replace(/[^a-z0-9]+/g,"-"):"";
  const name="cars-vibe-"+(both?"resultados":SCREEN_TO_HASH[view.screen])+"-"+slug+brand+"-"+now().slice(0,10)+".xlsx";
  const objectURL=URL.createObjectURL(blob);
  const a=el("a",{href:objectURL,download:name});
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(objectURL),3000);
  toast("Planilha preparada: "+fmt(n)+" modelo(s).");
}

function validateCatalogue(data) {
  if (!data || !Array.isArray(data.cars)) throw new Error("O JSON não possui a lista 'cars'.");
  const ids = new Set();
  for (const c of data.cars) {
    if (!c || typeof c.id!=="string"||!c.id||typeof c.brand!=="string"||!c.brand||typeof c.model!=="string"||!c.model) throw new Error("Há um modelo inválido no catálogo.");
    if(ids.has(c.id)) throw new Error("Há um ID de modelo duplicado: "+c.id);
    ids.add(c.id);
  }
  if(!ids.size)throw new Error("O catálogo está vazio.");
  return data;
}
async function init() {
  app.replaceChildren(el("div",{class:"load-state"},"Carregando catálogo…"));
  try {
    const response=await fetch(DATA_URL,{credentials:"same-origin"});
    if(!response.ok)throw new Error(`Não foi possível ler o JSON (HTTP ${response.status}).`);
    catalogue=validateCatalogue(await response.json());
    for(const car of catalogue.cars){
      carById.set(car.id,car);
      if(!brandMap.has(car.brand))brandMap.set(car.brand,[]);
      brandMap.get(car.brand).push(car);
    }
    brands=[...brandMap.keys()].sort(collator.compare);
    readDisk();
    currentVoter();storageReady=true;recompute();
    buildShell();handleRoute();
    if(!currentVoter().name)openProfile(true);
    void syncRemoteVotes();
    window.addEventListener("storage",event=>{
      if (event.key === cartinhasKey) {
        applyCartinhasPreference(event.newValue === "true");
        return;
      }
      if(event.key!==STORAGE.votes||!event.newValue)return;
      try {
        const payload=JSON.parse(event.newValue);
        const result=mergeVoters(parsePayload(payload,{strict:false}).incoming);
        mergeLocalSyncMeta(payload);
        if(result.changedVotes||result.changedNames||result.newPeople){recompute();refreshUI({force:true});}
      }catch{}
    });
  } catch(err) {
    app.replaceChildren(el("div",{class:"shell content"},
      el("div",{class:"empty"},el("strong",{},"Não foi possível carregar o catálogo"),
        el("p",{},err.message),
        el("p",{style:{margin:"8px 0 14px"}},"Verifique se catalogo_carros.json está no mesmo diretório de index.js e se a página é servida por HTTP/HTTPS (como GitHub Pages)."),
        btn("Tentar novamente",()=>location.reload(),{class:"button primary"})
      )));
    console.error("Falha ao iniciar catálogo:",err);
  }
}
void init();
