import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://dsfnezrqxkboqnulkhyf.supabase.co","eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRzZm5lenJxeGtib3FudWxraHlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzU3MjQsImV4cCI6MjExNDExMTcyNH0.hoP0p4vVujrFpRRAl9HgPK4iWwF0Dt_KfbalgrkrvSU",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
window.bankMidyaSupabase=supabase;
const gate=document.getElementById("entryGate");
if(gate){
 const form=document.getElementById("entryForm"),card=document.getElementById("visitorCard"),password=document.getElementById("visitorPassword"),error=document.getElementById("gateError"),submit=document.getElementById("entrySubmit");
 const fail=msg=>{error.textContent=msg;error.style.display="block";submit.disabled=false;submit.textContent="ورود به حساب";};
 async function enter(session){
  const {data:profile,error:profileError}=await supabase.from("member_profiles").select("id,card_number,full_name,role,status,expires_at").eq("id",session.user.id).single();
  if(profileError||!profile){await supabase.auth.signOut();throw new Error("برای این کارت هنوز حساب عضویت فعال ثبت نشده است. با مدیریت بانک میدیا تماس بگیر.");}
  if(profile.status!=="active"){await supabase.auth.signOut();throw new Error("این حساب در حال حاضر غیرفعال است.");}
  if(profile.expires_at && new Date(profile.expires_at+"T23:59:59")<new Date()){await supabase.auth.signOut();throw new Error("اعتبار کارت عضویت شما به پایان رسیده است.");}
  await supabase.rpc("record_member_activity",{p_kind:"visit"});
  window.bankMidyaShowVisitor?.({name:profile.full_name,full_name:profile.full_name,card_number:profile.card_number});
 }
 window.bankMidyaRememberSearch=async function(query){
  if(!String(query||"").trim())return;
  const {data:{session}}=await supabase.auth.getSession();
  if(session)await supabase.rpc("record_member_activity",{p_kind:"search"});
 };
 document.addEventListener("keydown",e=>{
  if(e.key==="Enter"&&["d","D","b","codeQuery","partQuery","vehicleQuery"].includes(e.target?.id))window.bankMidyaRememberSearch(e.target.value||"");
 },true);
 document.getElementById("visitorExit")?.addEventListener("click",async()=>{
  await supabase.auth.signOut();window.bankMidyaHideVisitor?.();card.value="";password.value="";
 });
 form.addEventListener("submit",async e=>{
  e.preventDefault();error.style.display="none";submit.disabled=true;submit.textContent="در حال ورود…";
  const number=card.value.trim().toUpperCase(),pass=password.value;
  if(!/^[A-Z0-9-]{4,24}$/.test(number)){fail("شماره کارت عضویت را درست وارد کن.");return;}
  const {data,error:loginError}=await supabase.auth.signInWithPassword({email:number.toLowerCase()+"@members.bankmidya.invalid",password:pass});
  if(loginError||!data.session){fail("کد کارت یا رمز اختصاصی اشتباه است.");return;}
  try{await enter(data.session);}catch(err){fail(err.message||"ورود انجام نشد.");}
 });
 const {data:{session}}=await supabase.auth.getSession();
 if(session){try{await enter(session);}catch(_){window.bankMidyaHideVisitor?.();}}
}
