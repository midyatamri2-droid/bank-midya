import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://dsfnezrqxkboqnulkhyf.supabase.co","eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRzZm5lenJxeGtib3FudWxraHlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzU3MjQsImV4cCI6MjExNDExMTcyNH0.hoP0p4vVujrFpRRAl9HgPK4iWwF0Dt_KfbalgrkrvSU",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
window.bankMidyaSupabase=supabase;
const gate=document.getElementById("entryGate");
if(gate){
 const guestForm=document.getElementById("guestForm"),guestName=document.getElementById("guestName"),memberTab=document.getElementById("memberTab"),guestTab=document.getElementById("guestTab"),memberForm=document.getElementById("entryForm"),nameInput=document.getElementById("visitorName"),password=document.getElementById("visitorPassword"),error=document.getElementById("gateError"),submit=document.getElementById("entrySubmit");
 const setMode=member=>{guestForm.hidden=member;memberForm.hidden=!member;guestTab.classList.toggle("active",!member);memberTab.classList.toggle("active",member);guestTab.setAttribute("aria-selected",String(!member));memberTab.setAttribute("aria-selected",String(member));error.style.display="none";};
 guestTab.addEventListener("click",()=>setMode(false));memberTab.addEventListener("click",()=>setMode(true));
 const fail=msg=>{error.textContent=msg;error.style.display="block";submit.disabled=false;submit.textContent="ورود به حساب";};
 const memberEmail=name=>{const encoded=btoa(unescape(encodeURIComponent(name.trim().normalize("NFC").split(" ").filter(Boolean).join(" "))));return "member-"+encoded.split("+").join("-").split("/").join("_").split("=").join("")+"@members.bankmidya.invalid";};
 async function enter(session){
  const {data:profile,error:profileError}=await supabase.from("member_profiles").select("id,card_number,full_name,role,status,expires_at").eq("id",session.user.id).single();
  if(profileError||!profile){await supabase.auth.signOut();throw new Error("برای این نام هنوز حسابی ثبت نشده است. با مدیریت بانک میدیا تماس بگیر.");}
  if(profile.status!=="active"){await supabase.auth.signOut();throw new Error("این حساب در حال حاضر غیرفعال است.");}
  if(profile.expires_at && new Date(profile.expires_at+"T23:59:59")<new Date()){await supabase.auth.signOut();throw new Error("اعتبار حساب شما به پایان رسیده است.");}
  await supabase.rpc("record_member_activity",{p_kind:"visit"});
  window.bankMidyaShowVisitor?.({name:profile.full_name,full_name:profile.full_name,card_number:profile.card_number,member:true});
 }
 window.bankMidyaRememberSearch=async function(query){if(!String(query||"").trim())return;const {data:{session}}=await supabase.auth.getSession();if(session)await supabase.rpc("record_member_activity",{p_kind:"search"});};
 document.addEventListener("keydown",e=>{if(e.key==="Enter"&&["d","D","b","codeQuery","partQuery","vehicleQuery"].includes(e.target?.id))window.bankMidyaRememberSearch(e.target.value||"");},true);
 document.getElementById("visitorExit")?.addEventListener("click",async()=>{await supabase.auth.signOut();window.bankMidyaHideVisitor?.();nameInput.value="";password.value="";guestName.value="";});
 guestForm.addEventListener("submit",e=>{e.preventDefault();const name=guestName.value.trim();if(name.length<2){guestName.setCustomValidity("نام باید حداقل دو حرف باشد.");guestName.reportValidity();return;}sessionStorage.setItem("bankMidyaGuestName",name);window.bankMidyaShowVisitor?.({name,full_name:name,member:false});});
 memberForm.addEventListener("submit",async e=>{e.preventDefault();error.style.display="none";submit.disabled=true;submit.textContent="در حال ورود…";const name=nameInput.value.trim().split(" ").filter(Boolean).join(" "),pass=password.value;if(name.length<2){fail("نام و نام خانوادگی را درست وارد کن.");return;}const {data,error:loginError}=await supabase.auth.signInWithPassword({email:memberEmail(name),password:pass});if(loginError||!data.session){fail("نام یا رمز اختصاصی اشتباه است.");return;}try{await enter(data.session);}catch(err){fail(err.message||"ورود انجام نشد.");}});
 const {data:{session}}=await supabase.auth.getSession();if(session){try{await enter(session);}catch(_){window.bankMidyaHideVisitor?.();}}else{const guest=sessionStorage.getItem("bankMidyaGuestName");if(guest)window.bankMidyaShowVisitor?.({name:guest,full_name:guest,member:false});}
}
