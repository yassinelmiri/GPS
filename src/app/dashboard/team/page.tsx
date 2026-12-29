"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Users, UserPlus, Save, LoaderCircle, LockKeyhole } from "lucide-react";

const modules = [
  ["dashboard","Tableau de bord"],["vehicles","Véhicules"],["map","Carte GPS"],["gps_devices","Appareils GPS"],
  ["trips","Trajets"],["drivers","Conducteurs"],["alerts","Alertes"],["maintenance","Maintenance"],
  ["geofences","Zones GPS"],["reports","Rapports"],["team","Équipe"],["invoices","Factures"],["appearance","Personnalisation"],
] as const;
type Permission = { module_key: string; can_view: boolean; can_manage: boolean };
type Member = { user_id: string; role: string; created_at: string; profiles: { full_name: string | null; phone: string | null } | null };
type MemberData = { members: Member[]; permissions: (Permission & {user_id:string})[]; actorRole:string; actorUserId:string; manageableModules:string[]; canManageTeam:boolean };
const emptyPermissions = (): Permission[] => modules.map(([module_key]) => ({module_key,can_view:true,can_manage:false}));

export default function TeamPage() {
  const [data,setData] = useState<MemberData>({members:[],permissions:[],actorRole:"",actorUserId:"",manageableModules:modules.map(m=>m[0]),canManageTeam:false});
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [email,setEmail] = useState("");
  const [fullName,setFullName] = useState("");
  const [password,setPassword] = useState("");
  const [role,setRole] = useState("company_admin");
  const [permissions,setPermissions] = useState<Permission[]>(emptyPermissions());
  const [selected,setSelected] = useState("");
  const load = useCallback(async()=>{setLoading(true);try{const r=await fetch("/api/team",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error);setData(d);setRole(d.actorRole==="super_admin"?"company_admin":"fleet_manager");if(!selected&&d.members?.length)setSelected(d.members.find((m:Member)=>m.user_id!==d.actorUserId)?.user_id??"");}catch(e){setError(e instanceof Error?e.message:"Erreur de chargement.");}finally{setLoading(false);}},[selected]);
  useEffect(()=>{void load();},[load]);
  const selectedMember = data.members.find(m=>m.user_id===selected);
  const selectedPermissions = useMemo(()=>modules.filter(([module_key])=>data.manageableModules.includes(module_key)).map(([module_key])=>data.permissions.find(p=>p.user_id===selected&&p.module_key===module_key)??{module_key,can_view:false,can_manage:false}),[data.permissions,data.manageableModules,selected]);
  async function createMember(e:React.FormEvent){e.preventDefault();setSaving(true);setError("");setMessage("");try{const r=await fetch("/api/team",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,full_name:fullName,password,role,permissions:permissions.filter(p=>data.manageableModules.includes(p.module_key))})});const d=await r.json();if(!r.ok)throw new Error(d.error);setMessage("Compte créé avec succès pour "+email+".");setEmail("");setFullName("");setPassword("");await load();}catch(e){setError(e instanceof Error?e.message:"Erreur.");}finally{setSaving(false);}}
  async function savePermissions(){if(!selected)return;setSaving(true);setError("");setMessage("");try{const r=await fetch("/api/team",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({user_id:selected,permissions:selectedPermissions})});const d=await r.json();if(!r.ok)throw new Error(d.error);setMessage("Autorisations mises à jour.");await load();}catch(e){setError(e instanceof Error?e.message:"Erreur.");}finally{setSaving(false);}}
  function togglePermission(key:string,field:"can_view"|"can_manage",value:boolean){setPermissions(old=>old.map(p=>p.module_key===key?{...p,[field]:value,...(field==="can_view"&&!value?{can_manage:false}:{})}:p));}
  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="max-w-6xl mx-auto">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="mt-5 mb-6"><p className="text-xs font-bold tracking-widest text-blue-600">ORGANISATION & SÉCURITÉ</p><h1 className="text-3xl font-extrabold mt-1">Gestion des accès</h1><p className="text-slate-500 mt-1">Le propriétaire crée les comptes administrateurs et définit leurs modules. Chaque administrateur crée ses agents et leur attribue uniquement les accès qui lui ont été délégués. Les agents voient la personnalisation appliquée par leur administrateur.</p></div>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    {message&&<p className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{message}</p>}
    <div className="grid lg:grid-cols-[.85fr_1.15fr] gap-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4"><UserPlus className="text-blue-600"/><h2 className="font-extrabold text-lg">{data.actorRole==="super_admin"?"Créer un compte administrateur":"Créer un compte agent"}</h2></div>
        {data.canManageTeam&&<form onSubmit={createMember} className="space-y-3">
          <label className="block text-sm font-semibold">Nom complet<input required minLength={2} value={fullName} onChange={e=>setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="Nom et prénom"/></label>
          <label className="block text-sm font-semibold">Adresse e-mail<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="agent@entreprise.com"/></label>
          <label className="block text-sm font-semibold">Mot de passe<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="8 caractères minimum"/><span className="mt-1 block text-xs text-slate-400">Le mot de passe est défini par vous et stocké de manière sécurisée par Supabase Auth.</span></label>
          <label className="block text-sm font-semibold">Type de compte<select value={role} onChange={e=>setRole(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal" disabled={data.actorRole==="super_admin"}>{data.actorRole==="super_admin"?<option value="company_admin">Administrateur</option>:<><option value="fleet_manager">Agent · Gestionnaire flotte</option><option value="dispatcher">Agent · Régulateur</option><option value="driver">Agent · Conducteur</option></>}</select><span className="mt-1 block text-xs text-slate-400">{data.actorRole==="super_admin"?"Le propriétaire crée les administrateurs.":"Vous créez uniquement les agents rattachés à votre compte."}</span></label>
          <div className="border-t border-slate-100 pt-3"><h3 className="font-bold text-sm mb-1">Droits initiaux par module</h3><p className="text-xs text-slate-500 mb-3">Consulter = accès lecture. Gérer = créer, modifier et administrer.</p>
            <div className="space-y-2 max-h-72 overflow-auto pr-1">{modules.filter(([key])=>data.manageableModules.includes(key)).map(([key,label])=><div key={key} className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><div className="flex gap-3 text-xs"><label className="flex items-center gap-1"><input type="checkbox" checked={permissions.find(p=>p.module_key===key)?.can_view??false} onChange={e=>togglePermission(key,"can_view",e.target.checked)}/> Voir</label><label className="flex items-center gap-1"><input type="checkbox" checked={permissions.find(p=>p.module_key===key)?.can_manage??false} onChange={e=>togglePermission(key,"can_manage",e.target.checked)} disabled={!permissions.find(p=>p.module_key===key)?.can_view}/> Gérer</label></div></div>)}</div>
          </div>
          <button disabled={saving} className="w-full rounded-xl bg-blue-600 text-white font-bold p-3 disabled:opacity-50">{saving?<LoaderCircle className="animate-spin inline mr-2" size={16}/>:<UserPlus className="inline mr-2" size={16}/>}Créer le compte</button>
        </form>}
      </section>
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4"><Users className="text-blue-600"/><h2 className="font-extrabold text-lg">{data.actorRole==="super_admin"?"Administrateurs":"Mes agents"}</h2></div>
        {loading?<p className="p-8 text-center text-slate-500"><LoaderCircle className="animate-spin inline mr-2"/>Chargement…</p>:<div className="space-y-2">{data.members.map(member=><button key={member.user_id} onClick={()=>setSelected(member.user_id)} className={"w-full text-left p-3 rounded-xl border "+(selected===member.user_id?"border-blue-300 bg-blue-50":"border-slate-100 hover:bg-slate-50")}><span className="font-bold block">{member.profiles?.full_name||"Utilisateur"}</span><span className="text-xs text-slate-500">{member.role==="super_admin"?"Propriétaire":member.role==="company_admin"?"Administrateur":member.role==="fleet_manager"?"Agent · Gestionnaire flotte":member.role==="dispatcher"?"Agent · Régulateur":"Agent · Conducteur"}</span></button>)}</div>}
        {selectedMember&&selectedMember.role!=="super_admin"&&<div className="mt-5 border-t border-slate-100 pt-4"><div className="flex justify-between items-center mb-3"><div><h3 className="font-bold">Droits d'accès</h3><p className="text-xs text-slate-500">{selectedMember.profiles?.full_name||selectedMember.role}</p></div><ShieldCheck className="text-blue-600"/></div>
          <div className="space-y-2">{selectedPermissions.map(p=><div key={p.module_key} className="flex justify-between items-center gap-2 text-sm py-1"><span>{modules.find(m=>m[0]===p.module_key)?.[1]??p.module_key}</span><div className="flex gap-3 text-xs"><label className="flex items-center gap-1"><input type="checkbox" checked={p.can_view} onChange={e=>setData(old=>({...old,permissions:[...old.permissions.filter(x=>!(x.user_id===selected&&x.module_key===p.module_key)),{...p,user_id:selected,can_view:e.target.checked,can_manage:e.target.checked&&p.can_manage}]}))}/> Voir</label><label className="flex items-center gap-1"><input type="checkbox" checked={p.can_manage} disabled={!p.can_view} onChange={e=>setData(old=>({...old,permissions:[...old.permissions.filter(x=>!(x.user_id===selected&&x.module_key===p.module_key)),{...p,user_id:selected,can_manage:e.target.checked}]}))}/> Gérer</label></div></div>)}</div>
          {data.canManageTeam&&<button onClick={savePermissions} disabled={saving} className="mt-4 w-full rounded-xl bg-slate-900 text-white font-bold p-3 disabled:opacity-50"><Save className="inline mr-2" size={16}/>Enregistrer les droits</button>}
        </div>}
        {selectedMember?.role==="super_admin"&&<p className="mt-4 text-xs text-slate-500 flex gap-2"><LockKeyhole size={15}/> Les droits du propriétaire ne peuvent pas être modifiés.</p>}
      </section>
    </div>
  </div></main>;
}
