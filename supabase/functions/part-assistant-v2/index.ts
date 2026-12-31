// BANK MIDYA — catalog-first search + database-proxied DuckDuckGo fallback
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const hits = new Map<string, number[]>();
const normalize = (s: string) => s.normalize("NFKC")
  .replace(/[\u200c\u200e\u200f\u061c]/g, "")
  .replace(/[۰-۹]/g, c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
  .replace(/[٠-٩]/g, c => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
  .replace(/[‐‑‒–—−]/g, "-")
  .replace(/[._/\\-]+/g, " ").replace(/\s+/g, " ").trim();
const compact = (s: string) => normalize(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
function getPublicKey() {
  const legacy = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    return keys.default || Object.values(keys)[0] || "";
  } catch { return ""; }
}
function getServerKey() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const secret = keys.default || Object.values(keys)[0] || "";
    if (typeof secret === "string" && secret) return secret;
  } catch {}
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
async function searchCatalog(raw: string, mode: string, partType: string | null = null, dimensions: any = null) {
  const base = Deno.env.get("SUPABASE_URL");
  const key = getPublicKey();
  if (!base || !key) return [];
  const nums = mode === "dimension" ? (dimensions ? [dimensions.inner,dimensions.outer,dimensions.width] : (normalize(raw).match(/\d+(?:\.\d+)?/g) || []).slice(0,3).map(Number)) : [];
  const payload = {
    p_mode: mode,
    p_query: mode === "code" ? raw : normalize(raw),
    p_inner: nums.length > 0 && nums[0] !== null && nums[0] !== undefined ? nums[0] : null,
    p_outer: nums.length > 1 && nums[1] !== null && nums[1] !== undefined ? nums[1] : null,
    p_width: nums.length > 2 && nums[2] !== null && nums[2] !== undefined ? nums[2] : null,
    p_part_type: partType
  };
  const res = await fetch(base + "/rest/v1/rpc/search_parts_catalog", {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("catalog search RPC " + res.status + ": " + (await res.text()).slice(0,300));
  return await res.json();
}
async function searchCatalogPending(raw: string, mode: string, partType: string | null = null, dimensions: any = null) {
  const base = Deno.env.get("SUPABASE_URL");
  const key = getPublicKey();
  if (!base || !key) return [];
  const nums = mode === "dimension" ? (dimensions ? [dimensions.inner,dimensions.outer,dimensions.width] : (normalize(raw).match(/\\d+(?:\\.\\d+)?/g) || []).slice(0,3).map(Number)) : [];
  const payload = {
    p_mode: mode, p_query: raw,
    p_inner: nums.length > 0 && nums[0] !== null && nums[0] !== undefined ? nums[0] : null,
    p_outer: nums.length > 1 && nums[1] !== null && nums[1] !== undefined ? nums[1] : null,
    p_width: nums.length > 2 && nums[2] !== null && nums[2] !== undefined ? nums[2] : null,
    p_part_type: partType
  };
  const res = await fetch(base + "/rest/v1/rpc/search_parts_catalog_pending", {
    method: "POST",
    headers: { apikey:key, Authorization:"Bearer "+key, "Content-Type":"application/json", Accept:"application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("pending catalog RPC " + res.status + ": " + (await res.text()).slice(0,300));
  return await res.json();
}
function buildQueries(raw: string, mode: string) {
  const clean = normalize(raw);
  if (mode === "code") {
    const c = clean.replace(/\s+/g, "");
    const spaced = clean.replace(/([a-z]+)(\d)/ig, "$1 $2").replace(/(\d)([a-z]+)/ig, "$1 $2");
    return [...new Set([raw, c + ' bearing oil seal manufacturer part number', spaced + ' bearing seal dimensions catalog'])].slice(0,3);
  }
  if (mode === "dimension") return ['"' + raw + '" bearing dimensions', raw + ' bearing oil seal size part number', raw + ' manufacturer catalogue'];
  const english = clean
    .replace(/چرخ جلو/g, "front wheel").replace(/چرخ عقب/g, "rear wheel")
    .replace(/بلبرینگ/g, "bearing").replace(/رولبرینگ/g, "roller bearing")
    .replace(/کف ?گرد/g, "thrust bearing").replace(/کاسه[‌ ]?نمد/g, "oil seal")
    .replace(/فرمان/g, "steering").replace(/پلوس/g, "drive shaft")
    .replace(/گیربکس/g, "gearbox").replace(/میل[‌ ]?لنگ/g, "crankshaft")
    .replace(/دینام/g, "alternator").replace(/ماکسیما/g, "Nissan Maxima")
    .replace(/۲۰۶|206/g, "Peugeot 206").replace(/پراید/g, "Pride")
    .replace(/تیبا/g, "Tiba").replace(/۴۰۵|405/g, "Peugeot 405")
    .replace(/پارس/g, "Peugeot Pars").replace(/ال ?۹۰|l90/ig, "Renault Logan L90");
  return ['"' + raw + '" "' + english + '" (bearing OR oil seal) part number', '"' + english + '" automotive bearing oil seal dimensions catalog', '"' + raw + '" automotive part number bearing seal'];
}
function json(body: unknown, status=200) {
  return new Response(JSON.stringify(body), {status,headers:{...corsHeaders,"Content-Type":"application/json"}});
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:corsHeaders});
  if (req.method !== "POST") return json({error:"Method not allowed"},405);
  const ip=req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
  const now=Date.now(), recent=(hits.get(ip)||[]).filter(t=>now-t<60_000);
  if(recent.length>=12)return json({error:"تعداد جستجوها زیاد است؛ یک دقیقه دیگر دوباره تلاش کن."},429);
  recent.push(now);hits.set(ip,recent);
  try {
    const body=await req.json();
    const raw=String(body?.query??"").trim().slice(0,120);
    const mode=["code","part","dimension"].includes(body?.mode)?body.mode:"code";
    if(raw.length<2)return json({error:"عبارت جستجو کوتاه است."},400);
    try {
      const requestedType = typeof body?.part_type === "string" && body.part_type.trim() ? body.part_type.trim() : null;
      const rows=await searchCatalog(raw,mode,requestedType,body?.dimensions);
      const pendingRows=await searchCatalogPending(raw,mode,requestedType,body?.dimensions);
      if (body?.catalog_only === true) {
        return json({found:rows.length>0 || pendingRows.length>0, status:rows.length ? "catalog_match" : (pendingRows.length ? "pending_match" : "no_match"), verified:rows.length>0, matches:rows, pending_matches:pendingRows, part_type:requestedType || "همه قطعات", explanation:rows.length ? "نتایج تأییدشده از بانک میدیا بازیابی شدند." : (pendingRows.length ? "اطلاعات ثبت‌شده اما هنوز تأییدنشده پیدا شد؛ آن را با نمونه یا کاتالوگ تطبیق بده." : "در بانک رکوردی مطابق پیدا نشد.")});
      }
      if(rows.length) {
        const first=rows[0];
        const sources=[...new Map(rows.filter((r:any)=>r.source_url).map((r:any)=>[r.source_url,{title:r.source_name||"کاتالوگ",url:r.source_url}])).values()];
        return json({
          found:true,part_name:first.part_name,part_type:first.part_type,part_code:first.part_code||raw,
          brand:first.brand||"",dimensions:first.dimensions_text||[first.inner_diameter,first.outer_diameter,first.width].filter(v=>v!==null).join(" × "),
          applications:[...new Set(rows.map((r:any)=>[r.vehicle,r.application].filter(Boolean).join(" · ")).filter(Boolean))],
          confidence:"رکوردهای دارای وضعیت تأیید در بانک میدیا",
          explanation:"تطبیق از پایگاه اطلاعاتی بانک میدیا انجام شد. تعداد رکوردهای منطبق: "+rows.length+"\n\n"+rows.map((r:any)=>[r.part_name,r.part_code,r.dimensions_text,r.vehicle,r.source_name].filter(Boolean).join(" | ")).join("\n"),
          sources,status:"catalog_match",verified:true,matches:rows
        });
      }
      if(pendingRows.length) {
        return json({found:false,part_name:pendingRows[0].part_name,part_type:pendingRows[0].part_type,part_code:pendingRows[0].part_code||raw,brand:pendingRows[0].brand||"",dimensions:pendingRows[0].dimensions_text||[pendingRows[0].inner_diameter,pendingRows[0].outer_diameter,pendingRows[0].width].filter(v=>v!==null).join(" × "),applications:[...new Set(pendingRows.map((r:any)=>[r.vehicle,r.application].filter(Boolean).join(" · ")).filter(Boolean))],confidence:"اطلاعات ثبت‌شده؛ هنوز تأیید نشده",explanation:"این مورد در بانک میدیا ثبت شده، اما هنوز منبع مستقل یا اندازه‌گیری کامل برای تأیید آن ثبت نشده است.",sources:[],status:"pending_match",verified:false,matches:[],pending_matches:pendingRows});
      }
    } catch (e) { console.error("catalog lookup failed",e); }
    const queries=buildQueries(raw,mode);
    const base=Deno.env.get("SUPABASE_URL");
    const key=getServerKey();
    if(!base||!key)throw new Error("Supabase server credentials unavailable");
    const rpcHeaders:Record<string,string>={apikey:key,"Content-Type":"application/json",Accept:"application/json"};
    // Legacy service-role JWTs also work as Bearer tokens; new sb_secret keys belong only in apikey.
    if(key.startsWith("eyJ"))rpcHeaders.Authorization="Bearer "+key;
    const responses=await Promise.allSettled(queries.map(async q=>{
      const upstream=await fetch(base+"/rest/v1/rpc/search_web_ddg",{
        method:"POST",
        headers:rpcHeaders,
        body:JSON.stringify({p_query_encoded:encodeURIComponent(q)}),
        signal:AbortSignal.timeout(20_000)
      });
      if(!upstream.ok)throw new Error("web search RPC "+upstream.status+": "+(await upstream.text()).slice(0,250));
      const results=await upstream.json();
      return {query:q,results:Array.isArray(results)?results:[]};
    }));
    const good=responses.filter((r):r is PromiseFulfilledResult<{query:string;results:any[]}>=>r.status==="fulfilled"&&r.value.results.length>0).map(r=>r.value);
    const unique=[...new Map(good.flatMap(r=>r.results).map((r:any)=>[r.url,r])).values()].slice(0,12);
    if(!unique.length){
      const failures=responses.filter(r=>r.status==="rejected").length;
      return json({
        found:false,part_name:"نتیجه قطعی پیدا نشد",part_type:"نامشخص",
        part_code:mode==="code"?raw:"",brand:"",dimensions:mode==="dimension"?raw:"",
        applications:[],confidence:"بدون تطبیق — نیازمند بررسی",
        explanation:failures===responses.length
          ?"بانک مرکزی تطبیقی نداشت و سرویس جستجوی وب نیز موقتاً در دسترس نبود."
          :"در بانک تأییدشده و نتایج وب، مورد قابل اتکایی برای این عبارت پیدا نشد.",
        sources:[],status:"web_search",verified:false,searches_run:good.length,upstream_failures:failures
      });
    }
    const combined=unique.map((r:any)=>"## "+r.title+"\\n"+(r.snippet||"خلاصه‌ای از صفحه در دسترس نیست.")).join("\\n\\n");
    const sources=unique.map((r:any)=>({title:r.title,url:r.url}));
    return json({
      found:false,part_name:"نتایج وب برای بررسی",part_type:"نامشخص",
      part_code:mode==="code"?raw:"",brand:"",dimensions:mode==="dimension"?raw:"",
      applications:[],confidence:"نامشخص — نیازمند بررسی منبع",
      explanation:"در بانک تأییدشده رکوردی پیدا نشد. نتایج زیر از جستجوی وب گرفته شده‌اند و تشخیص قطعی یا معادل فنی محسوب نمی‌شوند.\\n\\n"+combined.slice(0,18000),
      sources,status:"web_search",verified:false,searches_run:good.length
    });
   } catch(e) { console.error("part-assistant error",e);return json({error:"در جستجوی اینترنتی خطایی رخ داد."},500); }
});