// BANK MIDYA public AI endpoint configuration.
// Fill these two values only after deploying the Supabase Edge Function.
// The anon/publishable key is designed for browser use; NEVER put a service_role key here.
window.BANK_MIDYA_AI = {
  endpoint: "https://dsfnezrqxkboqnulkhyf.supabase.co/functions/v1/part-assistant-v2",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRzZm5lenJxeGtib3FudWxraHlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzU3MjQsImV4cCI6MjExNDExMTcyNH0.hoP0p4vVujrFpRRAl9HgPK4iWwF0Dt_KfbalgrkrvSU"
};


// Automatic catalog-first fallback: local search first, then the Supabase Edge Function with a DuckDuckGo database proxy.
(function installBankMidyaSearchBridge(){
  document.addEventListener("click", function(event){
    const button = event.target && event.target.closest ? event.target.closest("#codeSearch,#partSearch,#search") : null;
    if(!button) return;
    window.setTimeout(async function(){
      try {
        if(button.id === "codeSearch"){
          const input=document.getElementById("codeQuery");
          const empty=document.getElementById("results")?.querySelector(".empty");
          if(input && input.value.trim().length>=2 && empty && empty.textContent.includes("موردی در اطلاعات فعلی بانک پیدا نشد")){
            await openPartsWebSearch("code");
          }
        } else if(button.id === "partSearch"){
          const input=document.getElementById("partQuery");
          const empty=document.getElementById("results")?.querySelector(".empty");
          if(input && input.value.trim().length>=2 && empty && empty.textContent.includes("موردی در اطلاعات فعلی بانک پیدا نشد")){
            await openPartsWebSearch("part");
          }
        } else if(button.id === "search"){
          const result=document.getElementById("dimensionResults");
          const empty=result?.querySelector(".empty");
          if(empty && empty.textContent.includes("در این گروه با این ابعاد")){
            const vals=["d","D","b"].map(id=>(document.getElementById(id)?.value||"").trim()).filter(Boolean);
            if(!vals.length) return;
            const raw=vals.join(" × ")+" mm bearing / roller bearing / oil seal";
            const panel=document.getElementById("webResultsPanel");
            const status=document.getElementById("webResultsStatus");
            const list=document.getElementById("webResultList");
            panel?.classList.add("open");
            document.getElementById("webResultsQuery").textContent="جستجوی تکمیلی ابعاد: "+raw;
            status.textContent="در بانک محلی تطبیق پیدا نشد؛ در حال جستجوی منابع اینترنتی…";
            list.innerHTML="";
            try {
              await requestPartsAI("dimension",raw);
              panel?.scrollIntoView({behavior:"smooth",block:"start"});
            } catch(error) {
              status.textContent="جستجوی اینترنتی ابعاد انجام نشد: "+(error?.message||"خطای اتصال");
            }
          }
        }
      } catch(error) {
        console.warn("Bank Midya search fallback:",error);
      }
    },80);
  },true);
})();
