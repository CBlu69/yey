// js/memories.js
import { supabase, mediaRef, mediaUrl } from './supabase.js'
import { getCurrentUser } from './auth.js'

let realtimeSetup = false
const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export function initMemories(user) {
    const memoriesGrid = document.getElementById('memories-grid')
    const uploadInput = document.getElementById('memory-upload')
    const uploadBtn = document.getElementById('upload-memory-btn')
    
    if (!memoriesGrid) return
    
    loadMemories()
    setupRealtime()
    setupTodayMemoryToast()
    
    uploadBtn?.addEventListener('click', () => uploadInput?.click())
    
    uploadInput?.addEventListener('change', async (e) => {
        const files = e.target.files
        if (!files || files.length === 0) return
        
        const currentUser = getCurrentUser()
        if (!currentUser) return
        
        for (const file of files) {
            if (!file.type.startsWith('image/')) continue
            
            const caption = await window.showPrompt('📝 توضیح (اختیاری)', '')
            
            try {
                // آپلود مستقیم به Storage (نه دیتابیس — رفع کندی)
                const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg')
                const path = `${currentUser.id}/${crypto.randomUUID()}.${ext.replace(/[^a-z0-9]/g, '') || 'jpg'}`
                const { error } = await supabase.storage.from('memories').upload(path, file)
                if (error) {
                    window.showToast('آپلود عکس انجام نشد.', 'error', 5000)
                    continue
                }
                const { error: saveError } = await supabase.from('memories').insert([{
                    image_url: mediaRef('memories', path),
                    caption: caption || '',
                    user_id: String(currentUser.id),
                    user_name: String(currentUser.name),
                    created_at: new Date().toISOString()
                }])
                if (saveError) { await supabase.storage.from('memories').remove([path]); throw saveError }
                window.showToast('عکس آپلود شد 📸', 'success')
            } catch (err) {
                window.showToast('خطا در آپلود عکس', 'error')
            }
        }
        uploadInput.value = ''
        loadMemories()
    })
    
    window.deleteMemory = async (id) => {
        const ok = await window.showConfirm('حذف بشه؟', 'حذف')
        if (!ok) return
        const { data, error } = await supabase.from('memories').delete().eq('id', id).select('image_url').maybeSingle()
        if (error || !data) { window.showToast('حذف عکس انجام نشد.', 'error'); return }
        if (data.image_url.startsWith('memories/')) await supabase.storage.from('memories').remove([data.image_url.slice('memories/'.length)])
        loadMemories()
    }
    
    window.viewMemory = function(url, name, caption, date) {
        const old = document.getElementById('fullscreen-memory')
        if (old) old.remove()
        
        const overlay = document.createElement('div')
        overlay.id = 'fullscreen-memory'
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:#000;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;'
        
        overlay.innerHTML = `
            <div style="position:absolute;top:15px;right:15px;z-index:10;">
                <button id="btn-close" style="width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,0.2);color:#fff;font-size:20px;cursor:pointer;">✕</button>
            </div>
            <img src="${url}" style="max-width:95%;max-height:80%;object-fit:contain;">
            <div style="margin-top:15px;color:#fff;text-align:center;font-family:inherit;">
                ${caption ? `<p style="font-size:16px;margin:0;">📝 ${escapeHtml(caption)}</p>` : ''}
                <p style="font-size:13px;opacity:0.7;margin:5px 0 0;">👤 ${escapeHtml(name || 'ناشناس')} · ${date}</p>
            </div>
        `
        
        document.body.appendChild(overlay)
        
        document.getElementById('btn-close').onclick = function() { overlay.remove() }
        
        overlay.addEventListener('click', function(e) { if (e.target === overlay) overlay.remove() })
        
        function escHandler(e) { if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler) } }
        document.addEventListener('keydown', escHandler)
    }
    
    function setupRealtime() {
        if (realtimeSetup) return
        realtimeSetup = true
        supabase.channel('memories-updates')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'memories' }, () => loadMemories())
            .subscribe()
    }
    
    async function loadMemories() {
        const { data: rows, error } = await supabase.from('memories').select('*').order('created_at', { ascending: false }).limit(50)
        if (error) { memoriesGrid.textContent = 'دریافت خاطره‌ها ممکن نیست.'; return }
        const data = (await Promise.all((rows || []).map(async mem => ({ ...mem, url: await mediaUrl(mem.image_url, 'memories') })))).filter(mem => mem.url)
        
        memoriesGrid.innerHTML = ''
        
        if (!data || data.length === 0) {
            memoriesGrid.innerHTML = '<div class="empty-memories"><span class="empty-icon">📸</span><h3>هنوز خاطره‌ای ثبت نشده</h3><p>اولین عکس رو آپلود کن!</p></div>'
            return
        }
        
        const currentUser = getCurrentUser()

        // ===== «خاطره‌ی امروز» — عکس پارسال همین روز =====
        const todayMemories = data.filter(m => isSameMonthDay(m.created_at, new Date()) && !isToday(m.created_at))
        if (todayMemories.length > 0) {
            const mem = todayMemories[0]
            const date = new Date(mem.created_at).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' })
            const card = document.createElement('div')
            card.className = 'today-memory-card'
            card.innerHTML = `
                <div class="today-memory-badge">⏳ خاطره‌ی امروز — ${new Date().toLocaleDateString('fa-IR', { month: 'long', day: 'numeric' })}</div>
                <img src="${escapeHtml(mem.url)}" alt="خاطره امروز">
                <div class="today-memory-overlay">
                    <div class="today-memory-info">
                        <span class="today-memory-user">${escapeHtml(mem.user_name)} · ${date}</span>
                        ${mem.caption ? `<p class="today-memory-caption">${escapeHtml(mem.caption)}</p>` : ''}
                    </div>
                    <button type="button" class="memory-view-btn">🔍</button>
                </div>`
            card.addEventListener('click', () => {
                window.viewMemory(mem.url, mem.user_name, mem.caption || '', date)
            })
            memoriesGrid.appendChild(card)
        }
        
        data.forEach(mem => {
            const date = new Date(mem.created_at).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' })
            const isOwner = mem.user_id === String(currentUser?.id)
            
            const card = document.createElement('div')
            card.className = 'memory-card'
            card.innerHTML = `
                <img src="${escapeHtml(mem.url)}" alt="خاطره">
                <div class="memory-card-overlay">
                    <div class="memory-card-top">${isOwner ? '<button class="memory-delete-btn" onclick="event.stopPropagation();window.deleteMemory('+mem.id+')">🗑️</button>' : ''}</div>
                    <div class="memory-card-bottom">
                        <span class="memory-card-user">${escapeHtml(mem.user_name)}</span>
                        <button type="button" class="memory-view-btn">🔍</button>
                        <span class="memory-card-date">${date}</span>
                    </div>
                </div>
            `
            card.querySelector('.memory-view-btn').onclick = () => window.viewMemory(mem.url, mem.user_name, mem.caption || '', date)
            memoriesGrid.appendChild(card)
        })
    }

    function isSameMonthDay(dateStr, now) {
        const d = new Date(dateStr)
        if (isNaN(d.getTime())) return false
        return d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    }

    function isToday(dateStr) {
        const d = new Date(dateStr)
        const now = new Date()
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    }

    // یک‌بار در روز، یادآوری خاطره امروز
    function setupTodayMemoryToast() {
        const key = 'yey-today-memory-' + new Date().toLocaleDateString('fa-IR')
        if (localStorage.getItem(key)) return
        setTimeout(async () => {
            const { data } = await supabase.from('memories').select('*').limit(100)
            const found = (data || []).find(m => isSameMonthDay(m.created_at, new Date()) && !isToday(m.created_at))
            if (found) {
                window.showToast('⏳ خاطره‌ی امروز: عکسی از پارسال همین روز داریم!', 'info', 6000)
                localStorage.setItem(key, '1')
            }
        }, 5000)
    }
}