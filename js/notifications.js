import { supabase } from './supabase.js'
import { getCurrentUser } from './auth.js'

let channel=null
export function initNotifications(){
    const user=getCurrentUser();if(!user || channel)return
    channel=supabase.channel('my-notifications').on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications'},({new:n})=>{
        if(n.user_id!==user.id || document.hidden)return
        window.showToast?.(n.body || 'اعلان جدید در Yey',n.notif_type==='mention'?'warning':'info')
    }).subscribe()
}
export function notifyLocal(title,body){if(!document.hidden)window.showToast?.(body || title,'info')}
export function notificationGranted(){return 'Notification' in window && Notification.permission==='granted'}
async function invoke(body){
    const {data,error}=await supabase.functions.invoke('yey-web-push',{body})
    if(error)throw new Error('ارتباط با سرویس اعلان برقرار نشد.')
    return data
}
async function pushRegistration(){
    if(!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))return null
    const reg=await navigator.serviceWorker.getRegistration()
    return reg?.active && reg.pushManager?reg:null
}
export async function pushState(){
    try{return Boolean(await (await pushRegistration())?.pushManager.getSubscription())}catch{return false}
}
export async function disablePush(){
    const sub=await (await pushRegistration())?.pushManager.getSubscription()
    if(!sub)return
    try {await invoke({action:'remove',endpoint:sub.endpoint})}finally{await sub.unsubscribe()}
}
export async function changePush(){
    const reg=await pushRegistration()
    if(!reg)throw new Error('اعلان پس‌زمینه در این محیط در دسترس نیست. نسخهٔ وب رو با مرورگر سازگار باز کن.')
    const existing=await reg.pushManager.getSubscription()
    if(existing){await disablePush();return false}
    if(await Notification.requestPermission()!=='granted')throw new Error('مجوز اعلان داده نشد.')
    const {publicKey}=await invoke({action:'key'})
    const bytes=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(4*Math.ceil(publicKey.length/4),'=')),c=>c.charCodeAt(0))
    let sub
    try {sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});const json=sub.toJSON();await invoke({action:'add',endpoint:json.endpoint,keys:json.keys});return true}
    catch(e){await sub?.unsubscribe().catch(()=>{});throw new Error('ثبت اعلان انجام نشد. تنظیمات اعلان مرورگر رو بررسی کن.')}
}
