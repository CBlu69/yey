import { supabase } from './supabase.js'
import { getCurrentUser } from './auth.js'
import { USERS_DATABASE } from './config.js'
import { changePush, pushState } from './notifications.js'

export function initSettings() {
    const user=getCurrentUser(), dialog=document.getElementById('account-settings')
    if (!user || !dialog) return
    const form=dialog.querySelector('#change-password'), reset=dialog.querySelector('#reset-password'), result=dialog.querySelector('[role=status]')
    const push=dialog.querySelector('#toggle-push')
    const show = text => {result.textContent=text}
    document.getElementById('account-btn').onclick=async()=>{
        show('');dialog.showModal()
        const state=await pushState();push.textContent=state?'خاموش‌کردن اعلان پس‌زمینه':'فعال‌کردن اعلان پس‌زمینه'
    }
    dialog.querySelector('[data-close]').onclick=()=>dialog.close()
    dialog.addEventListener('close',()=>{form.reset();reset.reset();show('')})
    push.onclick=async()=>{
        push.disabled=true
        try { const active=await changePush();push.textContent=active?'خاموش‌کردن اعلان پس‌زمینه':'فعال‌کردن اعلان پس‌زمینه';show(active?'اعلان پس‌زمینه فعال شد.':'اعلان پس‌زمینه غیرفعال شد.') }
        catch(e){show(e.message || 'تنظیم اعلان انجام نشد.')}
        finally {push.disabled=false}
    }
    form.onsubmit=async event=>{
        event.preventDefault(); const f=form.elements, button=form.querySelector('button')
        if(f.password.value!==f.confirm.value){show('دو رمز جدید یکسان نیستن.');return}
        button.disabled=true; show('در حال بررسی…')
        try {
            // Reauthenticate the current user before changing their own password.
            const {data:current}=await supabase.auth.getUser()
            if(!current.user?.email) throw new Error('ورود دوباره لازم است.')
            const {error:bad}=await supabase.auth.signInWithPassword({email:current.user.email,password:f.current.value})
            if(bad){show('رمز فعلی تأیید نشد.');return}
            const {error}=await supabase.auth.updateUser({password:f.password.value})
            if(error)throw error
            form.reset();show('رمز جدید ثبت شد.')
        }catch {show('تغییر رمز انجام نشد. دوباره تلاش کن.')}
        finally {button.disabled=false}
    }
    if (user.role==='admin') {
        reset.hidden=false
        Object.values(USERS_DATABASE).filter(p=>p.id!==user.id).forEach(p=>reset.elements.target.add(new Option(p.name,p.id)))
        reset.onsubmit=async event=>{
            event.preventDefault();const button=reset.querySelector('button');const name=reset.elements.target.selectedOptions[0]?.textContent
            if(!await window.showConfirm(`رمز حساب «${name}» عوض بشه؟`))return
            button.disabled=true;show('در حال بررسی…')
            try {
                const {error}=await supabase.functions.invoke('yey-reset-password',{body:{target:reset.elements.target.value,password:reset.elements.password.value, current:reset.elements.current.value}})
                if(error)throw error
                reset.reset();show('رمز حساب عوض شد. رمز جدید رو فقط به خود عضو بده.')
            }catch{show('بازنشانی انجام نشد. رمز فعلی ادمین و اتصال رو بررسی کن.')}
            finally{button.disabled=false}
        }
    }
}
