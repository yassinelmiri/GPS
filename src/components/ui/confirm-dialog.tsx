"use client";
import Modal from "@/components/ui/modal";
import { AlertTriangle, LoaderCircle } from "lucide-react";
type Props={open:boolean;title:string;description:string;busy?:boolean;onCancel:()=>void;onConfirm:()=>void};
export default function ConfirmDialog({open,title,description,busy=false,onCancel,onConfirm}:Props){
 return <Modal open={open} title={title} description={description} onClose={onCancel} size="md">
  <div className="flex items-start gap-3"><span className="rounded-xl bg-red-500/10 p-3 text-red-500"><AlertTriangle size={22}/></span><p className="flex-1 text-sm text-slate-600">{description}</p></div>
  <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={onCancel} disabled={busy} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Annuler</button><button type="button" onClick={onConfirm} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={16}/>:null}Supprimer définitivement</button></div>
 </Modal>;
}