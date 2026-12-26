// NeoStream · Cloudflare Worker con archivos estaticos (carpeta public/)
//
// Solo se ejecuta para:  /v/serie/<id>, /v/pelicula/<id>  y  /  (ver "run_worker_first" en wrangler.jsonc)
//   - /v/...  -> pagina del titulo compartido con vista previa (og:title, og:image)
//   - /       -> index.html con el dominio real en las etiquetas de vista previa
// Todo lo demas (imagenes, .well-known) lo sirve Cloudflare directo desde public/.
//
// Variables opcionales (en wrangler.jsonc > vars, o Settings > Variables):
//   TELEGRAM_URL  APP_PACKAGE  FIREBASE_DB_URL

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

async function desdeFirebase(tipo, key, base) {
  if (!base) return null;
  const nodo = tipo === "serie" ? "series" : "peliculas";
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(`${base.replace(/\/$/, "")}/${nodo}/${encodeURIComponent(key)}.json`, { signal: ctl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function vista(url, env) {
  const PACKAGE = env.APP_PACKAGE || "com.neostream.wr4";
  const m = url.pathname.match(/^\/v\/(serie|pelicula)\/([^/]+)\/?$/);
  if (!m) return Response.redirect(url.origin + "/", 302);

  const tipo = m[1];
  let key;
  try { key = decodeURIComponent(m[2]); } catch (e) { return Response.redirect(url.origin + "/", 302); }

  // Datos que vienen en el propio enlace
  let titulo = (url.searchParams.get("t") || "").slice(0, 120);
  let poster = "";
  const p = url.searchParams.get("p");
  const pu = url.searchParams.get("pu");
  if (p && /^\/[\w.\-]+$/.test(p)) poster = "https://image.tmdb.org/t/p/w780" + p;
  else if (pu && /^https:\/\//.test(pu)) poster = pu.slice(0, 400);
  let descripcion = "";
  let anio = "";

  // Si hay base de datos configurada, completa lo que falte
  if (!titulo || !poster) {
    const d = await desdeFirebase(tipo, key, env.FIREBASE_DB_URL);
    if (d) {
      titulo = titulo || d.titulo || "";
      poster = poster || d.poster_url || "";
      descripcion = d.descripcion || "";
      anio = d["año"] || "";
    }
  }

  const etiqueta = tipo === "serie" ? "Serie" : "Película";
  if (!titulo) titulo = etiqueta + " en NeoStream";
  const selfUrl = url.origin + url.pathname + url.search;
  const desc = (descripcion ? descripcion.slice(0, 180) : `Mira esta ${etiqueta.toLowerCase()} en NeoStream.`);
  const intentUrl =
    `intent://v/${tipo}/${encodeURIComponent(key)}#Intent;scheme=neostream;package=${PACKAGE};end`;

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · NeoStream</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="NeoStream">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(selfUrl)}">
${poster ? `<meta property="og:image" content="${esc(poster)}">\n<meta name="twitter:image" content="${esc(poster)}">` : ""}
<meta name="twitter:card" content="${poster ? "summary_large_image" : "summary"}">
<meta name="theme-color" content="#000000">
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;min-height:100%}
  body{background:#000;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
       min-height:100vh;display:flex;flex-direction:column;position:relative;overflow-x:hidden}
  .fondo{position:fixed;inset:0;background:#000 center/cover no-repeat;filter:blur(38px) brightness(.45) saturate(1.2);
         transform:scale(1.25);z-index:0}
  .fondo.sin{background:radial-gradient(circle at 50% 0,#2a0a0e,#000 70%);filter:none;transform:none}
  main{position:relative;z-index:1;width:100%;max-width:440px;margin:0 auto;padding:36px 22px 96px;text-align:center;
       display:flex;flex-direction:column;align-items:center;flex:1;justify-content:center}
  .marca{font-weight:800;letter-spacing:3px;font-size:13px;color:#e50914;margin-bottom:22px}
  .poster{width:min(62vw,250px);aspect-ratio:2/3;border-radius:16px;background:#1c1c1e center/cover no-repeat;
          box-shadow:0 18px 50px rgba(0,0,0,.65);margin-bottom:22px}
  .tipo{display:inline-block;font-size:12px;color:#d0d0d0;background:rgba(255,255,255,.14);padding:4px 11px;border-radius:99px;margin-bottom:10px}
  h1{font-size:26px;line-height:1.2;margin:0 0 8px}
  .desc{color:#b5b5b5;font-size:14px;line-height:1.45;margin:0 0 26px;max-width:36ch}
  .btn{display:block;width:100%;border:0;border-radius:14px;padding:16px 18px;font-size:16px;font-weight:700;
       text-decoration:none;cursor:pointer;font-family:inherit}
  .btn + .btn{margin-top:12px}
  .abrir{background:#fff;color:#000}
  .bajar{background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.18)}
  .nota{margin:16px 0 0;font-size:12.5px;color:#9a9a9a;line-height:1.45}
  .aviso{display:none;margin-top:14px;background:rgba(229,9,20,.16);border:1px solid rgba(229,9,20,.5);
         padding:11px 13px;border-radius:12px;font-size:13px;color:#ffd7d9}
  .aviso.ver{display:block}
  .pc{display:none;color:#b5b5b5;font-size:14px;line-height:1.5}
  body.noandroid .botones{display:none}
  body.noandroid .pc{display:block}
</style>
</head>
<body>
  <div class="fondo${poster ? "" : " sin"}" ${poster ? `style="background-image:url('${esc(poster)}')"` : ""}></div>
  <main>
    <div class="marca">NEOSTREAM</div>
    ${poster ? `<div class="poster" style="background-image:url('${esc(poster)}')"></div>` : ""}
    <span class="tipo">${etiqueta}${anio ? " · " + esc(anio) : ""}</span>
    <h1>${esc(titulo)}</h1>
    <p class="desc">${esc(descripcion ? descripcion.slice(0, 140) : "Te compartieron este título. Ábrelo en la app para verlo.")}</p>

    <div class="botones" style="width:100%">
      <a class="btn abrir" id="abrir" href="${esc(intentUrl)}">Abrir en NeoStream</a>
      <a class="btn bajar" id="bajar" href="/descargar">Descargar la app</a>
      <div class="aviso" id="aviso">¿No se abrió? Instala NeoStream con el botón de abajo. Al terminar, inicia sesión o regístrate y este título se abrirá solo.</div>
      <p class="nota">¿Ya tienes la app? Toca <b>Abrir en NeoStream</b>. Si es tu primera vez, instálala, regístrate y verás este título automáticamente.</p>
    </div>
    <p class="pc">NeoStream está disponible para Android. Abre este enlace desde tu teléfono.</p>
  </main>

<script>
(function () {
  var esAndroid = /Android/i.test(navigator.userAgent);
  if (!esAndroid) document.body.classList.add("noandroid");

  function copiar(texto) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto); return; }
    } catch (e) {}
    try {
      var t = document.createElement("textarea");
      t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select(); document.execCommand("copy"); document.body.removeChild(t);
    } catch (e) {}
  }

  // Si la app no se abre en ~1.6 s, muestra la ayuda para instalar
  document.getElementById("abrir").addEventListener("click", function () {
    setTimeout(function () {
      if (!document.hidden) document.getElementById("aviso").classList.add("ver");
    }, 1600);
  });

  // Al descargar, el enlace se copia: la app lo recoge en el primer arranque y abre este titulo tras el registro
  document.getElementById("bajar").addEventListener("click", function () {
    copiar(location.href);
  });
})();
</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }
  });
}

async function descargar(env) {
  const link = env.CONFIG && (await env.CONFIG.get("apk"));
  return new Response(null, { status: 302, headers: {
    Location: link || env.TELEGRAM_URL || "https://t.me/neostream_app",
    "Cache-Control": "no-store" } });
}

async function admin(request, env) {
  let msg = "";
  if (request.method === "POST") {
    const f = await request.formData();
    if (!env.ADMIN_PASSWORD || !env.CONFIG) msg = "Falta ADMIN_PASSWORD o el KV CONFIG";
    else if (f.get("clave") !== env.ADMIN_PASSWORD) msg = "Contraseña incorrecta";
    else {
      try {
        const u = new URL(String(f.get("link")).trim());
        if (u.protocol !== "https:") throw 0;
        if (/(^|\.)dropbox\.com$/.test(u.hostname)) u.searchParams.set("dl", "1");
        await env.CONFIG.put("apk", u.href);
        msg = "Guardado (puede tardar 1 minuto en aplicarse)";
      } catch (e) { msg = "Enlace no válido (debe empezar con https://)"; }
    }
  }
  const actual = (env.CONFIG && (await env.CONFIG.get("apk"))) || "ninguno (usa Telegram)";
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Admin</title>
<style>body{background:#000;color:#fff;font-family:system-ui;max-width:420px;margin:auto;padding:24px}
input,button{box-sizing:border-box;width:100%;padding:14px;margin:6px 0;border-radius:10px;border:0;font-size:16px}
button{background:#e50914;color:#fff}p{word-break:break-all;color:#aaa}</style>
<h2>Enlace de descarga</h2><p>Actual: ${esc(actual)}</p>
<form method="post"><input name="link" type="url" placeholder="Enlace de Dropbox" required>
<input name="clave" type="password" placeholder="Contraseña" required><button>Guardar</button></form>
<p>${esc(msg)}</p></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/descargar") return descargar(env);
    if (url.pathname === "/admin") return admin(request, env);
    if (url.pathname === "/robots.txt")
      return new Response(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${url.origin}/sitemap.xml\n`);
    if (url.pathname === "/sitemap.xml")
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url.origin}/</loc></url></urlset>`,
        { headers: { "Content-Type": "application/xml" } });

    // /v/serie/ID  y  /v/pelicula/ID  -> pagina de cada titulo compartido
    if (url.pathname.startsWith("/v/")) return vista(url, env);

    // pagina principal: pone el dominio real en las etiquetas de vista previa
    if (env.ASSETS && (url.pathname === "/" || url.pathname === "/index.html")) {
      const r = await env.ASSETS.fetch(new Request(url.origin + "/", request));
      if (!r.ok) return r;
      const html = (await r.text()).split("%ORIGIN%").join(url.origin);
      return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
    }

    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("No encontrado", { status: 404 });
  }
};
