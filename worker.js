const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS }); }
function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  return { "access-control-allow-origin": origin || "null", "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS", "access-control-allow-headers": "Content-Type, Authorization", "vary": "Origin" };
}
function reply(data, status, request) { const response = json(data, status); const headers = new Headers(response.headers); for (const [k,v] of Object.entries(corsHeaders(request))) headers.set(k,v); return new Response(response.body,{status,headers}); }
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:corsHeaders(request)});
    if (url.pathname === "/api/health") return reply({ service:"folio-epub-reader", status:"ok", storage:env.DB ? "d1-configured" : "d1-unconfigured" },200,request);
    if (url.pathname.startsWith("/api/")) {
      if (!env.DB) return reply({ error:"database_not_configured", message:"Le stockage Cloudflare D1 n'est pas configuré." },503,request);
      return reply({ error:"not_implemented", message:"Cette route API sera activée dans une étape dédiée. La lecture locale reste disponible." },501,request);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Folio assets not configured",{status:404});
  }
};
