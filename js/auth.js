import { supabase } from './supabase.js'
import { USERS_DATABASE } from './config.js'

let currentUser = null

async function getProfile() {
    const { data, error } = await supabase.rpc('yey_profile').maybeSingle()
    if (error) throw error
    const configured = data && Object.values(USERS_DATABASE).find(profile => profile.id === data.id)
    if (!configured) return null
    return { ...configured, name: data.name, role: data.role }
}

function openApp(profile) {
    currentUser = profile
    document.getElementById('auth-screen')?.classList.remove('active')
    document.getElementById('main-screen')?.classList.add('active')
    return currentUser
}

export async function initAuth() {
    for (const key of ['currentUser', 'onlineUsers', 'yey-admin-code']) localStorage.removeItem(key)
    const form = document.getElementById('auth-form')
    const email = document.getElementById('email-input')
    const password = document.getElementById('password-input')
    const button = document.getElementById('type-login-btn')
    const message = document.getElementById('login-message')
    const show = text => { message.textContent = text; message.className = 'login-message error'; message.style.display = text ? 'block' : 'none' }
    try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (data.session) {
            const profile = await getProfile()
            if (profile) return openApp(profile)
            await supabase.auth.signOut({ scope: 'local' })
            show('این حساب در فهرست اعضای Yey نیست.')
        }
    } catch (error) {
        console.warn('Yey session check failed:', error?.code || error?.name)
        show('بررسی ورود انجام نشد. دوباره تلاش کن.')
    }

    return new Promise(resolve => {
        form.addEventListener('submit', async event => {
            event.preventDefault()
            if (button.disabled) return
            show('')
            button.disabled = true
            button.textContent = 'در حال ورود…'
            try {
                const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim().toLowerCase(), password: password.value })
                if (error) {
                    const messages = {
                        invalid_credentials: 'ایمیل یا رمز درست نیست یا حساب هنوز فعال نشده.',
                        email_not_confirmed: 'اول ایمیل حساب رو تأیید کن.',
                        over_request_rate_limit: 'تعداد تلاش‌ها زیاد بوده؛ کمی صبر کن و دوباره وارد شو.'
                    }
                    show(messages[error.code] || 'ورود انجام نشد. اینترنت رو بررسی کن و دوباره تلاش کن.')
                    return
                }
                const profile = await getProfile()
                if (!profile) {
                    await supabase.auth.signOut({ scope: 'local' })
                    show('این حساب در فهرست اعضای Yey نیست.')
                    return
                }
                password.value = ''
                resolve(openApp(profile))
            } catch (error) {
                console.warn('Yey sign-in failed:', error?.code || error?.name)
                show('ارتباط با سرور برقرار نشد. دوباره تلاش کن.')
            } finally {
                button.disabled = false
                button.textContent = 'ورود'
            }
        })
    })
}

export function getCurrentUser() { return currentUser }
export function isAdmin() { return currentUser?.role === 'admin' }

export async function logout() {
    try { await (await import('./notifications.js')).disablePush() } catch {}
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) { window.showToast('خروج کامل نشد. دوباره تلاش کن.', 'error'); return }
    currentUser = null
    location.reload()
}
