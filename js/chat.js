// js/chat.js - نسخه نهایی کامل با Seen و همه امکانات
import { supabase, mediaRef, mediaUrl } from './supabase.js'
import { getCurrentUser, isAdmin } from './auth.js'
import { ALLOWED_USERS, USERS_DATABASE, currentUserName } from './config.js'
import { isOnline } from './presence.js'

const safeText = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

let currentChatType = 'group'
let currentGroupId = null
let currentReceiverId = null
let unreadCounts = {}
let replyingTo = null
let mediaRecorder = null
let audioChunks = []
let recordingTimer = null
let recordingSeconds = 0
let isRecording = false
let voiceSchemaChecked = false
let voiceHasChatContext = false
let typingChannel = null
let typingStopTimeout = null
let onlineUsers = {}
let presenceChannel = null

function getChatKey() {
    return currentChatType === 'group' ? `group-${currentGroupId}` : `private-${currentReceiverId}`
}

const REACTION_EMOJIS = ['👍', '👎', '❤️', '🔥', '🥰', '👏', '😁', '🤔', '🤯', '😱', '😢', '🎉', '🤩', '🙏', '👌', '💯', '🤣', '⚡', '🏆', '💔', '😡', '😎', '😂', '😍']

const profilesById = new Map(Object.values(USERS_DATABASE).map(profile => [profile.id, profile]))
const profileAvatar = msg => profilesById.get(msg.user_id)?.avatar || msg.user_avatar

function getAvatarHTML(avatar, size = 22) {
    if (!avatar) return '👤'
    if (/^assets\/avatars\/[a-z0-9_-]+\.png$/i.test(avatar)) {
        return `<img src="${avatar}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-left:4px;">`
    }
    return safeText(avatar)
}

function addLongPress(element, callback, duration = 500) {
    let timer, longPressTriggered = false
    element.addEventListener('touchstart', (e) => { longPressTriggered = false; timer = setTimeout(() => { longPressTriggered = true; callback(e) }, duration) })
    element.addEventListener('touchend', () => { clearTimeout(timer); if (longPressTriggered) setTimeout(() => { longPressTriggered = false }, 100) })
    element.addEventListener('touchmove', () => { clearTimeout(timer); longPressTriggered = false })
}

export function initChat(user) {
    const messagesWrapper = document.getElementById('chat-messages-wrapper')
    const messagesContainer = document.getElementById('chat-messages')
    const scrollBtn = document.getElementById('scroll-to-bottom')
    const chatForm = document.getElementById('chat-form')
    const messageInput = document.getElementById('message-input')
    const chatHeader = document.querySelector('.chat-header h2')

    if (!messagesContainer || !chatForm || !messageInput) return

    let editingMessageId = null
    let loadingDefaultGroup = false
    const readMarkedIds = new Set()

    const shell=document.querySelector('.chat-container'), older=document.getElementById('older-messages')
    const back=document.getElementById('conversations-back')
    const threads=new Map()
    let loadGeneration=0, previewGeneration=0, previewTimer
    let history=null
    const visibleThread=()=>shell.dataset.view==='thread' && document.getElementById('tab-chat').classList.contains('active')
    const nearBottom=()=>messagesWrapper.scrollHeight-messagesWrapper.scrollTop-messagesWrapper.clientHeight<140
    const has=(m)=>document.getElementById(`msg-${m.id}`)
    function rememberDraft() {
        if(!visibleThread() && shell.dataset.view!=='thread')return
        threads.set(getChatKey(),{value:messageInput.value,retry})
    }
    function showConversationList(){
        rememberDraft()
        shell.dataset.view='list';back.hidden=true;chatHeader.textContent='گفت‌وگوها'
        document.getElementById('search-btn').hidden=true
        ++loadGeneration; history=null
        schedulePreviews()
    }
    function showThread(){
        history=null
        shell.dataset.view='thread';back.hidden=false
        document.getElementById('search-btn').hidden=false
        const draft=threads.get(getChatKey())
        messageInput.value=draft?.value || ''; retry=draft?.retry || null
        if(editingMessageId){editingMessageId=null;messageInput.placeholder='پیامت رو بنویس...';chatForm.querySelector('button[type=submit]').innerHTML='<img src="assets/icons3d/send.svg" alt="ارسال" width="20" height="20">'}
        window.cancelReply?.()
    }
    function schedulePreviews(){clearTimeout(previewTimer);previewTimer=setTimeout(refreshPreviews,180)}
    async function refreshPreviews(){
        const generation=++previewGeneration
        const {data,error}=await supabase.rpc('yey_conversations')
        if(error || generation!==previewGeneration)return
        const rows=new Map((data||[]).map(row=>[row.chat_key,row]))
        const list=document.getElementById('chat-tabs');if(!list)return
        const buttons=[...list.querySelectorAll('button[data-conversation]')]
        for(const button of buttons){
            const item=rows.get(button.dataset.conversation)
            button.querySelector('small').textContent=item?.preview || 'هنوز پیامی نیست'
        }
        buttons.sort((a,b)=>(Date.parse(rows.get(b.dataset.conversation)?.last_at)||0)-(Date.parse(rows.get(a.dataset.conversation)?.last_at)||0))
        for(const button of buttons){const row=button.closest('.chat-tab-wrapper') || button; list.insertBefore(row,list.querySelector('.admin-tab'))}
    }
    older.onclick=()=>loadOlder(true)
    // ==================== آنلاین/آفلاین ====================
    function updateOnlineBadges() {
        // نقطه سبز روی تب‌های چت خصوصی
        document.querySelectorAll('.chat-tab[data-user]').forEach(tab => {
            const uid = tab.dataset.user
            let dot = tab.querySelector('.presence-dot')
            if (!dot) {
                dot = document.createElement('span')
                dot.className = 'presence-dot'
                tab.appendChild(dot)
            }
            const on = isOnline(uid)
            dot.classList.toggle('online', on)
            dot.classList.toggle('offline', !on)
            dot.title = on ? 'آنلاین' : 'آفلاین'
        })
        // وضعیت هدر چت خصوصی
        if (currentChatType === 'private' && currentReceiverId) {
            const st = document.querySelector('.chat-header .online-status')
            if (st) {
                const on = isOnline(currentReceiverId)
                st.className = `online-status ${on ? 'online' : 'offline'}`
                st.textContent = on ? '🟢' : '⚫'
                st.title = on ? 'آنلاین' : 'آفلاین'
            }
        }
    }

    window.addEventListener('presence-update', () => updateOnlineBadges())

    loadUnreadCounts()
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadUnreadCounts();schedulePreviews()}})
    window.addEventListener('online',loadUnreadCounts)
    window.showConversationList = showConversationList
    document.getElementById('conversations-back').onclick = showConversationList
    showConversationList()
    setupGroupSelector()
    setupVoiceRecorder()
    setupAttachButton()
    setupTypingIndicator()
    setupChatFileInput()
    setupPresence()
    setTimeout(() => updateOnlineBadges(), 1500)
    setInterval(() => updateOnlineBadges(), 5000)

    if (messagesWrapper && scrollBtn) {
        messagesWrapper.addEventListener('scroll', () => {
            const isNearBottom = messagesWrapper.scrollHeight - messagesWrapper.scrollTop - messagesWrapper.clientHeight < 100
            scrollBtn.classList.toggle('show', !isNearBottom)
            if(messagesWrapper.scrollTop < 36 && history?.allowScroll) loadOlder(true)
            if(isNearBottom && visibleThread() && !document.hidden && unreadCounts[getChatKey()])clearUnreadFromDB(getChatKey())
            if(messagesWrapper.scrollTop > 70) { if(history) history.allowScroll=true }
        })
    }

    // ==================== Real-time Messages ====================
    supabase.channel('chat-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
            const msg = payload.new
            const cu = getCurrentUser()
            if (!cu) return
            const shouldShow = (currentChatType === 'group' && msg.chat_type === 'group' && msg.group_id === currentGroupId) ||
                (currentChatType === 'private' && msg.chat_type === 'private' &&
                    ((msg.user_id === String(cu.id) && msg.receiver_id === currentReceiverId) ||
                        (msg.receiver_id === String(cu.id) && msg.user_id === currentReceiverId)))
            schedulePreviews()
            if (shouldShow && visibleThread()) {
                if (history?.busy) history.pending.set(String(msg.id),{...msg,kind:'text'})
                if (!has(msg)) { const follow=nearBottom();messagesContainer.querySelector('.chat-empty')?.remove();displayMessage(msg);if(follow)scrollToBottom() }
                if(msg.user_id!==cu.id && !document.hidden && nearBottom())clearUnreadFromDB(getChatKey())
            } else if (msg.user_id !== cu.id) {
                loadUnreadCounts()
            }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
            document.getElementById(`msg-${payload.old.id}`)?.remove()
            document.getElementById(`pinned-${payload.old.id}`)?.remove()
            schedulePreviews()
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
            schedulePreviews()
            const el = document.getElementById(`msg-${payload.new.id}`)
            if (el) {
                const contentEl = el.querySelector('.msg-content')
                if (contentEl) contentEl.textContent = payload.new.content
            }
        })
        .subscribe()

    // ==================== Real-time Read (Seen) ====================
    supabase.channel('read-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, (p) => {
            const seenEl = document.getElementById('seen-' + p.new.message_id)
            if (seenEl) seenEl.innerHTML = '<span style="font-size:10px;color:#4ade80;">✓✓</span>'
        })
        .subscribe()

    // ==================== Real-time Reactions ====================
    supabase.channel('reaction-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (payload) => {
            refreshReactions(payload.new.message_id)
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (payload) => {
            refreshReactions(payload.old.message_id)
        })
        .subscribe()

    // ==================== Real-time Pins ====================
    supabase.channel('pin-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pinned_messages' }, () => {
            loadPinnedMessage()
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'pinned_messages' }, (payload) => {
            document.getElementById(`pinned-${payload.old.message_id}`)?.remove()
        })
        .subscribe()

    // ==================== Real-time Voice ====================
    supabase.channel('voice-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'voice_messages' }, async (payload) => {
            await checkVoiceSchema()
            const v = payload.new
            schedulePreviews()
            if (visibleThread() && voiceChatMatches(v)) {
                if(history?.busy)history.pending.set(String(v.id),{...v,kind:'voice'})
                if (!has(v)) {const follow=nearBottom();messagesContainer.querySelector('.chat-empty')?.remove();displayVoiceMessage(v);if(follow)scrollToBottom()}
                if(v.user_id!==getCurrentUser()?.id && !document.hidden && nearBottom())clearUnreadFromDB(getChatKey())
            } else if(v.user_id!==getCurrentUser()?.id)loadUnreadCounts()
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'voice_messages' }, (payload) => {
            document.getElementById(`msg-${payload.old.id}`)?.remove()
        })
        .subscribe()

    // ==================== Real-time Polls ====================
    supabase.channel('poll-updates')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'polls' }, (payload) => {
            if (currentChatType === 'group' && payload.new.group_id === currentGroupId) {
                if (!document.getElementById(`poll-${payload.new.id}`)) {
                    displayPoll(payload.new)
                    scrollToBottom()
                }
            }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'polls' }, (payload) => {
            document.getElementById(`poll-${payload.old.id}`)?.remove()
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'poll_votes' }, (payload) => {
            refreshPoll(payload.new.poll_id)
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'poll_votes' }, (payload) => {
            refreshPoll(payload.old.poll_id)
        })
        .subscribe()

    // ==================== ارسال پیام ====================
    let sending = false, retry=null, retryWhenOnline=false
    window.addEventListener('online',()=>{
        if(retryWhenOnline && retry && visibleThread() && getChatKey()===retry.chatKey && messageInput.value.trim()===retry.content){
            retryWhenOnline=false;chatForm.requestSubmit()
        }
    })
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault()
        const draft = messageInput.value
        const content = draft.trim()
        if (!content || sending) return
        const cu = getCurrentUser()
        if (!cu) return
        if (!editingMessageId && !(currentChatType === 'group' ? currentGroupId : currentReceiverId)) {
            window.showToast('چت هنوز به سرور وصل نیست. اینترنت رو بررسی کن و دوباره تلاش کن.', 'error', 5000)
            if (currentChatType === 'group') loadGroupChat()
            return
        }

        const chatKey = getChatKey()
        const editingId = editingMessageId
        const reply = replyingTo
        const sendBtn = chatForm.querySelector('button[type="submit"]')
        sending = true
        if (sendBtn) sendBtn.disabled = true
        try {
            if (editingId) {
                const { error } = await supabase.from('messages').update({ content, edited: true }).eq('id', editingId)
                if (error) throw error
                if (editingMessageId === editingId) {
                    const existing = document.getElementById(`msg-${editingId}`)?.querySelector('.msg-content')
                    if (existing) existing.textContent = content
                    editingMessageId = null
                    messageInput.placeholder = 'پیامت رو بنویس...'
                    if (sendBtn) sendBtn.innerHTML = '<img src="assets/icons3d/send.svg" alt="ارسال" style="width:20px;height:20px;object-fit:contain;">'
                }
            } else {
                const msg = {
                    content,
                    user_id: String(cu.id),
                    user_name: cu.name,
                    user_avatar: cu.avatar || '👤',
                    user_color: cu.color || '#d4a017',
                    chat_type: currentChatType,
                    reply_to: reply
                }
                if (currentChatType === 'group') msg.group_id = currentGroupId
                else msg.receiver_id = currentReceiverId
                const existing = retry?.chatKey===chatKey && retry.content===content && JSON.stringify(retry.msg.reply_to)===JSON.stringify(msg.reply_to)
                const stored = threads.get(chatKey)?.retry
                const queued = existing ? retry : stored?.content===content && JSON.stringify(stored.msg.reply_to)===JSON.stringify(msg.reply_to) ? stored :
                    {chatKey,content,msg:{...msg,client_message_id:crypto.randomUUID()}}
                retry=queued; threads.set(chatKey,{value:draft,retry:queued})
                const out=await supabase.from('messages').upsert(queued.msg,{onConflict:'user_id,client_message_id',ignoreDuplicates:true}).select()
                if (out.error) throw out.error
                let data=out.data
                if(!data?.length){
                    const existing=await supabase.from('messages').select('*').eq('user_id',cu.id).eq('client_message_id',queued.msg.client_message_id).single()
                    if(existing.error)throw existing.error
                    data=[existing.data]
                }
                const oldDraft=threads.get(chatKey)
                if(oldDraft?.retry===queued)threads.set(chatKey,{value:oldDraft.value===draft?'':oldDraft.value,retry:null})
                if(retry===queued)retry=null
                schedulePreviews()
                // پاسخ HTTP هم پیام ثبت‌شده را نشان می‌دهد، حتی اگر Realtime قطع باشد.
                if (visibleThread() && getChatKey() === chatKey) {
                    for (const saved of data || []) {
                        if (!document.getElementById(`msg-${saved.id}`)) { messagesContainer.querySelector('.chat-empty')?.remove();displayMessage(saved) }
                    }
                    scrollToBottom()
                    if (replyingTo === reply) window.cancelReply()
                }
            }
            if (visibleThread() && getChatKey() === chatKey && messageInput.value === draft) messageInput.value = ''
        } catch (error) {
            console.error('Message send failed:', error)
            const code = error?.code && /^[a-zA-Z0-9_]{1,20}$/.test(error.code) ? ` (${error.code})` : ''
            retryWhenOnline=Boolean(!editingId && retry && !navigator.onLine)
            window.showToast(retryWhenOnline?'اینترنت قطعه؛ اگر همین گفت‌وگو باز بمونه بعد از وصل‌شدن دوباره تلاش می‌کنیم.':'پیام ارسال نشد؛ متن مونده و می‌تونی دوباره ارسال کنی.' + code,'error',5000)
        } finally {
            sending = false
            if (sendBtn) sendBtn.disabled = false
        }
    })

    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (replyingTo) window.cancelReply()
            if (editingMessageId) {
                editingMessageId = null
                messageInput.value = ''
                messageInput.placeholder = 'پیامت رو بنویس...'
                chatForm.querySelector('button[type="submit"]').innerHTML = '<img src="assets/icons3d/send.svg" alt="ارسال" style="width:20px;height:20px;object-fit:contain;">'
            }
        }
    })

    // ==================== اسکرول ====================
    function scrollToBottom() {
        if (messagesWrapper) messagesWrapper.scrollTop = messagesWrapper.scrollHeight
    }

    // ==================== Seen ====================
    async function markAsRead(msgId) {
        const cu = getCurrentUser()
        if (!cu || readMarkedIds.has(msgId)) return
        readMarkedIds.add(msgId)
        try {
            await supabase.from('message_reads').upsert({
                message_id: msgId,
                user_id: String(cu.id),
                user_name: cu.name,
                read_at: new Date().toISOString()
            }, { onConflict: 'message_id, user_id' })
        } catch (e) { }
    }

    async function checkIfRead(msgId) {
        const cu = getCurrentUser()
        if (!cu) return false
        const { data } = await supabase.from('message_reads').select('*').eq('message_id', msgId).neq('user_id', String(cu.id))
        return data && data.length > 0
    }

    // ==================== تایپینگ ایندیکیتور ====================
    function setupTypingIndicator() {
        const cu = getCurrentUser()
        if (!cu || typingChannel) return

        typingChannel = supabase.channel('typing-presence', {
            config: { presence: { key: String(cu.id) } }
        })

        typingChannel.on('presence', { event: 'sync' }, () => updateTypingIndicator())

        typingChannel.subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
                await typingChannel.track({ id: String(cu.id), name: cu.name, typing: false, chat: getChatKey() })
            }
        })

        messageInput.addEventListener('input', () => {
            const c = getCurrentUser()
            if (!c || !typingChannel) return
            clearTimeout(typingStopTimeout)
            typingChannel.track({ id: String(c.id), name: c.name, typing: true, chat: getChatKey() })
            typingStopTimeout = setTimeout(() => {
                typingChannel.track({ id: String(c.id), name: c.name, typing: false, chat: getChatKey() })
            }, 1500)
        })

        chatForm.addEventListener('submit', () => {
            const c = getCurrentUser()
            if (typingChannel && c) {
                clearTimeout(typingStopTimeout)
                typingChannel.track({ id: String(c.id), name: c.name, typing: false, chat: getChatKey() })
            }
        })
    }

    function updateTypingIndicator() {
        const el = document.getElementById('typing-indicator')
        if (!el) return
        const cu = getCurrentUser()
        if (!typingChannel) { el.style.display = 'none'; return }

        const state = typingChannel.presenceState() || {}
        const chatKey = getChatKey()
        const typers = []
        Object.values(state).forEach(entries => {
            (entries || []).forEach(p => {
                if (p && p.typing && p.chat === chatKey && p.id !== String(cu?.id)) typers.push(p.name)
            })
        })

        if (typers.length === 0) {
            el.style.display = 'none'
        } else {
            const label = typers.length === 1
                ? `${typers[0]} در حال نوشتن`
                : `${typers.slice(0, 2).join(' و ')} در حال نوشتن`
            const textEl = el.querySelector('.typing-text')
            if (textEl) textEl.textContent = label
            el.style.display = 'flex'
        }
    }

    // ==================== ریپلای ====================
    window.replyToMessage = (msgId, userName, content) => {
        replyingTo = { id: msgId, user_name: userName, content }
        const container = document.getElementById('reply-preview-container')
        if (!container) return
        container.innerHTML = `
            <div class="reply-preview">
                <div>
                    <div class="reply-user">↩ ${safeText(userName)}</div>
                    <div class="reply-content">${safeText((content || '').substring(0, 50))}</div>
                </div>
                <button class="cancel-reply" onclick="window.cancelReply()">✕</button>
            </div>`
        messageInput.focus()
    }

    window.cancelReply = () => {
        replyingTo = null
        const container = document.getElementById('reply-preview-container')
        if (container) container.innerHTML = ''
    }

    // ==================== پین ====================
    window.pinMessage = async (msgId) => {
        const cu = getCurrentUser()
        const { error } = await supabase.from('pinned_messages').upsert({
            message_id: msgId,
            pinned_by: cu.name
        })
        if (error) window.showToast('خطا در پین کردن', 'error')
        else {
            window.showToast('📌 پیام پین شد', 'success')
            loadPinnedMessage()
        }
    }

    window.unpinMessage = async (msgId) => {
        const { error } = await supabase.from('pinned_messages').delete().eq('message_id', msgId)
        if (!error) {
            document.querySelector(`#pinned-${msgId}`)?.remove()
            document.querySelector('.pinned-message')?.remove()
        }
    }

    async function loadPinnedMessage() {
        if (currentChatType !== 'group') return
        const { data } = await supabase.from('pinned_messages').select('*, messages(*)').order('pinned_at', { ascending: false }).limit(1)
        document.querySelector('.pinned-message')?.remove()
        if (!data || data.length === 0) return
        const pin = data[0]
        let msg = pin.messages
        if (!msg) { const { data: m } = await supabase.from('messages').select('*').eq('id', pin.message_id).maybeSingle(); msg = m }
        if (!msg || msg.group_id !== currentGroupId) return

        const pinDiv = document.createElement('div')
        pinDiv.className = 'pinned-message'
        pinDiv.id = `pinned-${msg.id}`
        pinDiv.innerHTML = `<span class="pin-icon"><img src="assets/icons3d/pin.svg" style="width:14px;height:14px;object-fit:contain;vertical-align:middle;"></span><span class="pin-content">${currentUserName(msg.user_name)}: ${safeText((msg.content || '').substring(0, 40))}</span><button class="pin-close" onclick="window.unpinMessage('${msg.id}')">✕</button>`
        messagesContainer.parentNode.insertBefore(pinDiv, messagesContainer)
    }

    // ==================== ری‌اکشن ====================
    window.toggleReactionPicker = (msgId, event) => {
        event?.stopPropagation?.()
        document.querySelector('.reaction-picker-overlay')?.remove()
        const overlay = document.createElement('div')
        overlay.className = 'reaction-picker-overlay'
        overlay.innerHTML = `<div class="reaction-picker" onclick="event.stopPropagation()"><div class="reaction-picker-header"><span>واکنش</span><button class="reaction-picker-close" onclick="this.closest('.reaction-picker-overlay')?.remove()">✕</button></div><div class="reaction-picker-grid">${REACTION_EMOJIS.map(r => `<span class="reaction-emoji" data-emoji="${r}">${r}</span>`).join('')}</div><button class="reaction-remove-all" onclick="window.removeAllMyReactions('${msgId}'); this.closest('.reaction-picker-overlay')?.remove();"><img src="assets/icons3d/delete.svg" style="width:14px;height:14px;object-fit:contain;vertical-align:middle;margin-left:4px;"> حذف واکنش‌های من</button></div>`
        document.body.appendChild(overlay)
        overlay.querySelectorAll('.reaction-emoji').forEach(el => { el.addEventListener('click', () => { window.addReaction(msgId, el.dataset.emoji); overlay.remove() }) })
        overlay.addEventListener('click', () => overlay.remove())
    }

    window.removeAllMyReactions = async (msgId) => { const cu = getCurrentUser(); if (!cu) return; await supabase.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', String(cu.id)); refreshReactions(msgId) }

    window.addReaction = async (msgId, reaction) => {
        const cu = getCurrentUser()
        const { data: existing } = await supabase.from('message_reactions').select('*').eq('message_id', msgId).eq('user_id', String(cu.id)).eq('reaction', reaction)
        if (existing && existing.length > 0) await supabase.from('message_reactions').delete().eq('id', existing[0].id)
        else await supabase.from('message_reactions').insert([{ message_id: msgId, user_id: String(cu.id), user_name: cu.name, reaction }])
        document.querySelector('.reaction-picker-overlay')?.remove(); refreshReactions(msgId)
    }

    window.removeReaction = async (msgId, reaction) => { const cu = getCurrentUser(); if (!cu) return; await supabase.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', String(cu.id)).eq('reaction', reaction); refreshReactions(msgId) }

    async function refreshReactions(msgId) {
        const msgEl = document.getElementById(`msg-${msgId}`); if (!msgEl) return
        let reactionsDiv = msgEl.querySelector('.message-reactions')
        if (!reactionsDiv) { reactionsDiv = document.createElement('div'); reactionsDiv.className = 'message-reactions'; msgEl.appendChild(reactionsDiv) }
        const { data } = await supabase.from('message_reactions').select('*').eq('message_id', msgId)
        if (!data || data.length === 0) { reactionsDiv.innerHTML = ''; return }
        const grouped = {}
        data.filter(r => REACTION_EMOJIS.includes(r.reaction)).forEach(r => { if (!grouped[r.reaction]) grouped[r.reaction] = { count: 0, users: [] }; grouped[r.reaction].count++; grouped[r.reaction].users.push(currentUserName(r.user_name)) })
        const cu = getCurrentUser(), currentUserId = String(cu?.id)
        reactionsDiv.innerHTML = Object.entries(grouped).map(([emoji, info]) => {
            const isActive = data.some(r => r.user_id === currentUserId && r.reaction === emoji)
            return `<span class="reaction-badge ${isActive ? 'active' : ''}" onclick="window.addReaction('${msgId}','${emoji}')" title="${safeText(info.users.join(', '))}">${emoji} ${info.count}${isActive ? `<span class="reaction-remove" onclick="event.stopPropagation(); window.removeReaction('${msgId}','${emoji}')" title="حذف واکنش">×</span>` : ''}</span>`
        }).join('')
    }

    // ==================== ویس ====================
    let recordingStream = null, recordingCanceled = false, recordingExt = 'webm', cancelArmed = false, recordStartX = 0, recordStartY = 0

    function formatTime(sec) { sec = Math.max(0, Math.floor(sec || 0)); return `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}` }

    async function checkVoiceSchema() { if (voiceSchemaChecked) return voiceHasChatContext; try { const { error } = await supabase.from('voice_messages').select('chat_type').limit(0); voiceHasChatContext = !error } catch (e) { voiceHasChatContext = false }; voiceSchemaChecked = true; return voiceHasChatContext }

    function voiceChatMatches(v) {
        const cu = getCurrentUser(); if (!cu) return false; if (!voiceHasChatContext) return currentChatType === 'group'
        if (currentChatType === 'group') return v.chat_type === 'group' && v.group_id === currentGroupId
        return v.chat_type === 'private' && ((String(v.user_id) === String(cu.id) && v.receiver_id === currentReceiverId) || (v.user_id === currentReceiverId && v.receiver_id === String(cu.id)))
    }

    function setupVoiceRecorder() {
        const voiceBtn = document.getElementById('voice-record-btn'); if (!voiceBtn) return
        voiceBtn.addEventListener('pointerdown', (e) => { recordStartX = e.clientX; recordStartY = e.clientY; startRecording(e) })
        document.addEventListener('pointermove', onRecordMove); document.addEventListener('pointerup', stopRecording)
        document.addEventListener('pointercancel', cancelRecording); document.addEventListener('touchend', stopRecording)
        document.getElementById('voice-cancel-btn')?.addEventListener('pointerdown', (e) => { e.preventDefault(); cancelRecording() })
    }

    function onRecordMove(e) { if (!isRecording) return; cancelArmed = (Math.abs(e.clientX - recordStartX) > 70 || Math.abs(e.clientY - recordStartY) > 70); const h = document.querySelector('.voice-rec-hint'); if (h) { h.textContent = cancelArmed ? 'برای لغو رها کن' : 'برای ارسال رها کن'; h.classList.toggle('cancel-armed', cancelArmed) }; const b = document.getElementById('voice-record-btn'); if (b) b.style.opacity = cancelArmed ? '0.4' : '1' }
    function resetRecordGesture() { cancelArmed = false; const h = document.querySelector('.voice-rec-hint'); if (h) { h.textContent = 'برای ارسال رها کن'; h.classList.remove('cancel-armed') }; const b = document.getElementById('voice-record-btn'); if (b) b.style.opacity = '' }

    async function startRecording(e) {
        e.preventDefault(); if (isRecording) return; resetRecordGesture()
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); if (isRecording) { stream.getTracks().forEach(t => t.stop()); return }; isRecording = true; recordingStream = stream; recordingCanceled = false; audioChunks = []; recordingSeconds = 0
            let mime = ''; if (typeof MediaRecorder.isTypeSupported === 'function') { if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus'; else if (MediaRecorder.isTypeSupported('audio/webm')) mime = 'audio/webm'; else if (MediaRecorder.isTypeSupported('audio/mp4')) mime = 'audio/mp4' }
            mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); recordingExt = mime.includes('mp4') ? 'm4a' : 'webm'
            mediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) audioChunks.push(ev.data) }; mediaRecorder.onerror = () => { window.showToast('خطا در ضبط ویس', 'error'); cancelRecording() }; mediaRecorder.onstop = handleVoiceStop; mediaRecorder.start()
            updateRecordingUI(true); recordingTimer = setInterval(() => { recordingSeconds++; const t = document.getElementById('voice-timer'); if (t) t.textContent = formatTime(recordingSeconds) }, 1000)
        } catch (err) { window.showToast('دسترسی به میکروفون داده نشد', 'error') }
    }

    function stopRecording() { if (!isRecording || !mediaRecorder) return; if (mediaRecorder.state === 'recording') { recordingCanceled = cancelArmed; isRecording = false; mediaRecorder.stop(); clearInterval(recordingTimer); if (recordingStream) { recordingStream.getTracks().forEach(t => t.stop()); recordingStream = null } }; resetRecordGesture() }
    function cancelRecording() { recordingCanceled = true; isRecording = false; if (mediaRecorder && mediaRecorder.state === 'recording') { mediaRecorder.stop(); clearInterval(recordingTimer) }; if (recordingStream) { recordingStream.getTracks().forEach(t => t.stop()); recordingStream = null }; audioChunks = []; resetRecordGesture(); updateRecordingUI(false) }

    async function handleVoiceStop() {
        const chunks = audioChunks.slice(), seconds = recordingSeconds; audioChunks = []; mediaRecorder = null; recordingSeconds = 0; updateRecordingUI(false)
        if (recordingCanceled) return; if (chunks.length === 0 || seconds < 1) { window.showToast('ویس خیلی کوتاه بود', 'error'); return }
        const audioBlob = new Blob(chunks, { type: mediaRecorder?.mimeType || 'audio/webm' }); if (audioBlob.size === 0) { window.showToast('صدا ضبط نشد', 'error'); return }
        window.showToast('در حال ارسال ویس...')
        try {
            const cu = getCurrentUser(); if (!cu) return; const fileName = `${cu.id}/${crypto.randomUUID()}.${recordingExt}`; const { error } = await supabase.storage.from('voice-messages').upload(fileName, audioBlob); if (error) { window.showToast('خطا در آپلود ویس', 'error'); return }
            const msg = { user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar, audio_url: mediaRef('voice-messages', fileName), duration: seconds }
            if (await checkVoiceSchema()) { msg.user_avatar = cu.avatar || '👤'; msg.chat_type = currentChatType; if (currentChatType === 'group') msg.group_id = currentGroupId; else msg.receiver_id = currentReceiverId }
            const { error: insErr } = await supabase.from('voice_messages').insert([msg]); if (insErr) { await supabase.storage.from('voice-messages').remove([fileName]); window.showToast('خطا در ارسال ویس', 'error') }
        } catch (err) { window.showToast('خطا در ارسال ویس', 'error') }
    }

    function updateRecordingUI(on) { const f = document.getElementById('chat-form'), b = document.getElementById('voice-recording-bar'), btn = document.getElementById('voice-record-btn'); if (f) f.style.display = on ? 'none' : 'flex'; if (b) b.style.display = on ? 'flex' : 'none'; if (btn) btn.classList.toggle('recording', on); const t = document.getElementById('voice-timer'); if (t) t.textContent = '0:00' }

    function voiceWaveBars(seed, count = 24) { seed = String(seed || ''); let h = 7; for (let i = 0; i < seed.length; i++)h = (h * 31 + seed.charCodeAt(i)) >>> 0; const bars = []; for (let i = 0; i < count; i++) { h = (h * 1103515245 + 12345) >>> 0; bars.push(`<div class="voice-wave-bar" style="height:${(22 + ((h % 100) / 100) * 78).toFixed(1)}%"></div>`) }; return bars.join('') }

    function displayVoiceMessage(msg, index) {
        const cu = getCurrentUser(), isSent = msg.user_id === String(cu.id); const div = document.createElement('div'); div.className = `message ${isSent ? 'sent' : 'received'}`; div.id = `msg-${msg.id}`; div.style.position = 'relative'; if (index !== undefined) div.style.animationDelay = Math.min(index, 40) * 40 + 'ms'; div.dataset.audioUrl = msg.audio_url || ''
        div.addEventListener('contextmenu', (e) => { e.preventDefault(); showVoiceMenu(msg.id, e) }); addLongPress(div, (e) => { e.preventDefault(); showVoiceMenu(msg.id, e) })
        const bars = voiceWaveBars(msg.id || msg.audio_url, 24), avatar = profileAvatar(msg)
        div.innerHTML = `<div class="sender">${getAvatarHTML(avatar)} ${safeText(currentUserName(msg.user_name) || 'ناشناس')}</div><div class="voice-message"><button class="voice-play-btn" data-voice-id="${msg.id}" onclick="window.playVoice(this,'${safeText(String(msg.audio_url || '').replace(/[^a-zA-Z0-9./_-]/g, ''))}')"><img src="assets/icons/play.png" style="width:16px;height:16px;object-fit:contain;"></button><div class="voice-player"><div class="voice-wave"><div class="voice-wave-bars">${bars}</div><div class="voice-wave-progress"><div class="voice-wave-bars">${bars}</div></div></div><div class="voice-player-footer"><span class="voice-duration">${formatTime(msg.duration)}</span><span class="voice-time-remaining" style="display:none;"></span></div></div></div>`
        messagesContainer.appendChild(div)
    }

    function showVoiceMenu(msgId, event) {
        event.stopPropagation(); document.querySelector('.message-menu')?.remove(); const msgEl = document.getElementById(`msg-${msgId}`); if (!msgEl) return; const isSent = msgEl.classList.contains('sent'), senderName = msgEl.querySelector('.sender')?.textContent?.trim() || ''
        const menu = document.createElement('div'); menu.className = 'message-menu'
        menu.innerHTML = `<div class="menu-item" data-action="reply"><img src="assets/icons3d/reply.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>پاسخ</span></div><div class="menu-item" data-action="react"><img src="assets/icons3d/reaction.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>ری‌اکشن</span></div>${isSent || isAdmin() ? `<div class="menu-item danger" data-action="delete"><img src="assets/icons3d/delete.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>حذف</span></div>` : ''}`
        positionContextMenu(menu, msgEl); setupMenuClose(menu)
        menu.querySelectorAll('.menu-item').forEach(item => { item.addEventListener('click', async (e) => { const action = item.dataset.action; menu.remove(); if (action === 'reply') window.replyToMessage(msgId, senderName, '🎤 پیام صوتی'); else if (action === 'react') window.toggleReactionPicker(msgId, e); else if (action === 'delete') window.deleteVoice(msgId, msgEl.dataset.audioUrl) }) })
    }

    window.deleteVoice = async (voiceId, audioUrl) => { const confirmed = await window.showConfirm('ویس حذف بشه؟', 'حذف ویس'); if (!confirmed) return; const el = document.getElementById(`msg-${voiceId}`); if (!audioUrl && el) audioUrl = el.dataset.audioUrl || ''; const { error } = await supabase.from('voice_messages').delete().eq('id', voiceId); if (audioUrl) { if (audioUrl.startsWith('voice-messages/')) await supabase.storage.from('voice-messages').remove([audioUrl.slice('voice-messages/'.length)]) }; if (!error) { document.getElementById(`msg-${voiceId}`)?.remove(); window.showToast('ویس حذف شد', 'success') } else { window.showToast('خطا در حذف ویس', 'error') } }

    let currentVoice = null
    window.playVoice = async (btn, ref) => { const wave = btn.closest('.voice-message')?.querySelector('.voice-wave'); if (currentVoice && currentVoice.btn === btn) { if (currentVoice.audio.paused) { currentVoice.audio.play(); setVoiceBtn(btn, true) } else { currentVoice.audio.pause(); setVoiceBtn(btn, false) }; return }; stopAllVoices(); const url = await mediaUrl(ref, 'voice-messages'); if (!url) { window.showToast('پخش ویس ممکن نشد', 'error'); return }; const audio = new Audio(url); currentVoice = { audio, btn, wave }; setVoiceBtn(btn, true); audio.addEventListener('timeupdate', () => { if (wave && audio.duration) { const pct = Math.min(100, (audio.currentTime / audio.duration) * 100); wave.classList.add('playing'); wave.style.setProperty('--vp', pct + '%') }; const rem = wave?.querySelector('.voice-time-remaining'); if (rem && audio.duration) { rem.style.display = ''; rem.textContent = formatTime(audio.duration - audio.currentTime) } }); audio.addEventListener('loadedmetadata', () => { const rem = wave?.querySelector('.voice-time-remaining'); if (rem && audio.duration) { rem.style.display = ''; rem.textContent = formatTime(audio.duration) } }); audio.addEventListener('ended', () => stopAllVoices()); audio.addEventListener('error', () => { window.showToast('پخش ویس ممکن نشد', 'error'); stopAllVoices() }); audio.play().catch(() => { window.showToast('پخش ویس ممکن نشد', 'error'); stopAllVoices() }) }
    function stopAllVoices() { if (currentVoice) { try { currentVoice.audio.pause() } catch (e) { } }; currentVoice = null; document.querySelectorAll('.voice-play-btn.playing').forEach(b => setVoiceBtn(b, false)); document.querySelectorAll('.voice-wave.playing').forEach(w => { w.classList.remove('playing'); w.style.setProperty('--vp', '0%') }); document.querySelectorAll('.voice-time-remaining').forEach(el => { el.style.display = 'none' }) }
    function setVoiceBtn(btn, playing) { btn.classList.toggle('playing', playing); btn.innerHTML = playing ? '<img src="assets/icons/pause.png" style="width:16px;height:16px;object-fit:contain;">' : '<img src="assets/icons/play.png" style="width:16px;height:16px;object-fit:contain;">' }

    // ==================== نظرسنجی ====================
    function setupPollButton() { document.getElementById('poll-btn')?.addEventListener('click', openPollCreator) }

    function openPollCreator() {
        const overlay = document.createElement('div'); overlay.className = 'modal-overlay'
        overlay.innerHTML = `<div class="custom-modal" style="max-width:450px;"><span class="modal-icon"><img src="assets/icons3d/poll.svg" style="width:40px;height:40px;object-fit:contain;"></span><div class="modal-title">نظرسنجی جدید</div><div class="modal-message"><input type="text" id="poll-question" class="prompt-input" placeholder="سوال..." style="margin-bottom:12px;"><div id="poll-options-container"><input type="text" class="poll-option-input prompt-input" placeholder="گزینه ۱" style="margin-bottom:8px;"><input type="text" class="poll-option-input prompt-input" placeholder="گزینه ۲" style="margin-bottom:8px;"></div><button class="modal-btn cancel" id="add-poll-option" style="width:100%;margin-bottom:12px;"><img src="assets/icons3d/add.svg" style="width:14px;height:14px;object-fit:contain;vertical-align:middle;margin-left:4px;"> افزودن گزینه</button></div><div class="modal-buttons"><button class="modal-btn primary" id="create-poll-btn"><img src="assets/icons3d/poll.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> ایجاد</button><button class="modal-btn cancel" onclick="this.closest('.modal-overlay').remove()">لغو</button></div></div>`
        document.body.appendChild(overlay)
        overlay.querySelector('#add-poll-option').addEventListener('click', () => { const c = overlay.querySelector('#poll-options-container'); const i = document.createElement('input'); i.type = 'text'; i.className = 'poll-option-input prompt-input'; i.placeholder = `گزینه ${c.children.length + 1}`; i.style.marginBottom = '8px'; c.appendChild(i) })
        overlay.querySelector('#create-poll-btn').addEventListener('click', async () => { if (currentChatType !== 'group' || !currentGroupId) { window.showToast('نظرسنجی فقط در گروه ساخته می‌شود', 'warning'); return }; const q = overlay.querySelector('#poll-question').value.trim(); if (!q) { window.showToast('سوال رو بنویس', 'warning'); return }; const opts = Array.from(overlay.querySelectorAll('.poll-option-input')).map(i => i.value.trim()).filter(o => o); if (opts.length < 2) { window.showToast('حداقل ۲ گزینه لازمه', 'warning'); return }; const cu = getCurrentUser(); const { error } = await supabase.from('polls').insert([{ question: q, options: opts, created_by: cu.name, group_id: currentGroupId }]); if (error) { window.showToast('نظرسنجی ذخیره نشد', 'error'); return }; overlay.remove(); loadPolls(); window.showToast('نظرسنجی ایجاد شد 📊', 'success') })
        overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove() })
    }

    // ==================== منوی افزودن ====================
    function setupAttachButton() { document.getElementById('attach-btn')?.addEventListener('click', openAttachMenu) }

    function openAttachMenu() {
        document.querySelector('.message-menu')?.remove(); const menu = document.createElement('div'); menu.className = 'message-menu attach-menu'
        menu.innerHTML = `<div class="menu-item" data-action="file"><img src="assets/icons3d/attach-file.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>عکس / فایل</span></div><div class="menu-item" data-action="poll"><img src="assets/icons3d/poll.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>نظرسنجی</span></div><div class="menu-item" data-action="location"><img src="assets/icons3d/location.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>اشتراک موقعیت</span></div><div class="menu-item" data-action="memory"><img src="assets/icons3d/memory.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>خاطره جدید</span></div>`
        const btn = document.getElementById('attach-btn'), rect = btn.getBoundingClientRect(); document.body.appendChild(menu); menu.style.position = 'fixed'; menu.style.bottom = (window.innerHeight - rect.top + 10) + 'px'; menu.style.right = Math.max(8, Math.min(rect.right - menu.offsetWidth, window.innerWidth - 8)) + 'px'; setupMenuClose(menu)
        menu.querySelectorAll('.menu-item').forEach(item => { item.addEventListener('click', () => { const action = item.dataset.action; menu.remove(); if (action === 'file') { const i = document.getElementById('chat-file-input'); if (i) i.click() } else if (action === 'poll') openPollCreator(); else if (action === 'location') window.openLocationPicker(); else if (action === 'memory') { document.querySelector('.nav-item[data-tab="memories"]')?.click() } }) })
    }

    // ==================== ارسال فایل ====================
    function setupChatFileInput() { const i = document.getElementById('chat-file-input'); if (!i) return; i.addEventListener('change', async () => { const files = Array.from(i.files || []); i.value = ''; if (files.length === 0) return; for (const f of files) await uploadAndSendAttachment(f) }) }

    async function uploadAndSendAttachment(file) { const cu = getCurrentUser(); if (!cu) return; const cols = await checkMsgSchema(); if (!cols.attachment) { window.showToast('⚠️ برای ارسال فایل، اسکریپت sql/setup-all.sql را اجرا کن', 'error', 5000); return }; const ext = (file.name.split('.').pop() || 'bin').toLowerCase(); const path = `${cu.id}/${crypto.randomUUID()}.${ext.replace(/[^a-z0-9]/g, '') || 'bin'}`; window.showToast(`در حال ارسال ${file.name}...`, 'info'); let { error } = await supabase.storage.from('chat-files').upload(path, file); if (error) { window.showToast('⚠️ باکت chat-files ساخته نشده', 'error', 5000); return }; const msg = { content: '', user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar || '👤', user_color: cu.color || '#d4a017', chat_type: currentChatType, attachment_url: mediaRef('chat-files', path), attachment_type: file.type || (isImageExt(ext) ? 'image/' + ext : 'application/octet-stream'), attachment_name: file.name, reply_to: replyingTo }; if (currentChatType === 'group') msg.group_id = currentGroupId; else msg.receiver_id = currentReceiverId; const { error: insErr } = await supabase.from('messages').insert([msg]); if (insErr) { window.showToast('خطا در ارسال فایل', 'error'); await supabase.storage.from('chat-files').remove([path]); return }; window.cancelReply(); window.showToast('فایل ارسال شد ✅', 'success') }
    function isImageExt(ext) { return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif', 'heic'].includes(ext.toLowerCase()) }

    let msgSchema = { checked: false, attachment: false, location: false }
    async function checkMsgSchema() { if (msgSchema.checked) return msgSchema; try { const a = await supabase.from('messages').select('attachment_url').limit(0); const l = await supabase.from('messages').select('location_lat').limit(0); msgSchema = { checked: true, attachment: !a.error, location: !l.error } } catch (e) { msgSchema = { checked: true, attachment: false, location: false } }; return msgSchema }

    // ==================== ارسال موقعیت ====================
    window.openLocationPicker = async function () {
        if (!('geolocation' in navigator)) { window.showToast('موقعیت روی این دستگاه نیست', 'error'); return }
        window.showToast('در حال گرفتن موقعیت...', 'info')
        try {
            const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000 }))
            const lat = pos.coords.latitude, lng = pos.coords.longitude
            const cols = await checkMsgSchema()
            if (!cols.location) { window.showToast('⚠️ ستون موقعیت ساخته نشده؛ sql/setup-all.sql را اجرا کن', 'error', 5000); return }
            const cu = getCurrentUser()
            if (!cu) return
            const msg = {
                content: '', user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar || '👤',
                user_color: cu.color || '#d4a017', chat_type: currentChatType,
                location_lat: lat, location_lng: lng, reply_to: replyingTo
            }
            if (currentChatType === 'group') msg.group_id = currentGroupId
            else msg.receiver_id = currentReceiverId
            const { error } = await supabase.from('messages').insert([msg])
            if (error) { window.showToast('خطا در ارسال موقعیت', 'error'); return }
            window.cancelReply()
            window.showToast('📍 موقعیت ارسال شد', 'success')
        } catch (err) {
            window.showToast('موقعیت در دسترس نیست', 'error')
        }
    }
    window.openChatLocation = function (lat, lng) { window.showMapView(lat, lng) }
    window.viewChatImage = function (url) { const old = document.getElementById('fullscreen-chat-image'); if (old) old.remove(); const overlay = document.createElement('div'); overlay.id = 'fullscreen-chat-image'; overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.96);z-index:99999;display:flex;align-items:center;justify-content:center;flex-direction:column;'; overlay.innerHTML = `<button style="position:absolute;top:16px;right:16px;width:42px;height:42px;border-radius:50%;border:none;background:rgba(255,255,255,0.15);color:#fff;font-size:18px;cursor:pointer;" onclick="this.closest('#fullscreen-chat-image').remove()">✕</button><img src="${url}" style="max-width:95%;max-height:92%;object-fit:contain;border-radius:8px;">`; document.body.appendChild(overlay); overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove() }) }

    // ==================== جستجو ====================
    window.openChatSearch = function () {
        const overlay = document.createElement('div')
        overlay.className = 'modal-overlay'
        overlay.innerHTML = `
            <div class="custom-modal" style="max-width:520px;">
                <span class="modal-icon"><img src="assets/icons3d/search.svg" style="width:36px;height:36px;object-fit:contain;"></span>
                <div class="modal-title">جستجو در پیام‌ها</div>
                <div class="modal-message">
                    <input type="search" id="chat-search-input" class="prompt-input" placeholder="دنبال چی می‌گردی؟..." autocomplete="off" style="width:100%;padding:12px 16px;background:var(--bg-tertiary);border:1px solid var(--border);border-radius:12px;color:var(--text-primary);font-size:14px;font-family:inherit;outline:none;text-align:center;">
                </div>
                <div id="chat-search-results" style="max-height:52vh;overflow-y:auto;text-align:right;margin-bottom:12px;"></div>
                <div class="modal-buttons">
                    <button class="modal-btn cancel" onclick="this.closest('.modal-overlay').remove()">بستن</button>
                </div>
            </div>`
        document.body.appendChild(overlay)

        const input = overlay.querySelector('#chat-search-input')
        const results = overlay.querySelector('#chat-search-results')
        input.focus()
        let timer = null
        input.addEventListener('input', () => {
            clearTimeout(timer)
            const q = input.value.trim()
            if (!q) { results.innerHTML = '<div style="color:var(--text-tertiary);padding:10px;text-align:center;">یه چیزی بنویس تا بگردم...</div>'; return }
            timer = setTimeout(() => runChatSearch(q, results, overlay), 350)
        })
        overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove() })
    }

    function escRegExp(str) { return (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

    async function runChatSearch(q, results, overlay) {
        results.innerHTML = '<div style="color:var(--text-tertiary);padding:10px;text-align:center;">در حال جستجو...</div>'
        try {
            let query = supabase
                .from('messages')
                .select('id, content, user_name, created_at, chat_type, group_id, user_id, receiver_id')
                .ilike('content', `%${q}%`)
                .order('created_at', { ascending: false })
                .limit(60)
            if (currentChatType === 'group') {
                query = query.eq('chat_type', 'group').eq('group_id', currentGroupId)
            } else {
                const cu = getCurrentUser()
                query = query.eq('chat_type', 'private').or(`and(user_id.eq.${String(cu.id)},receiver_id.eq.${currentReceiverId}),and(user_id.eq.${currentReceiverId},receiver_id.eq.${String(cu.id)})`)
            }
            const { data } = await query
            if (!data || data.length === 0) {
                results.innerHTML = '<div style="color:var(--text-tertiary);padding:10px;text-align:center;">چیزی پیدا نشد 🔍</div>'
                return
            }
            const re = new RegExp(escRegExp(q), 'gi')
            results.innerHTML = data.map(m => {
                const highlighted = escapeHtml(m.content || '').replace(re, match => `<mark style="background:#ffd166;color:#1a1a2e;border-radius:4px;padding:0 2px;">${match}</mark>`)
                const time = m.created_at ? new Date(m.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : ''
                return `<button class="chat-search-item" data-id="${m.id}" style="width:100%;display:block;text-align:right;background:var(--bg-tertiary);border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:8px;color:var(--text-primary);font-family:inherit;font-size:13px;cursor:pointer;">
                    <div style="font-weight:600;color:var(--accent);margin-bottom:4px;">${escapeHtml(currentUserName(m.user_name) || 'ناشناس')}</div>
                    <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${highlighted}</div>
                    <div style="font-size:11px;color:var(--text-tertiary);margin-top:4px;">${time}</div>
                </button>`
            }).join('')
            results.querySelectorAll('.chat-search-item').forEach(btn => {
                btn.addEventListener('click', () => {
                    overlay.remove()
                    const el = document.getElementById(`msg-${btn.dataset.id}`)
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        el.style.transition = 'background 0.6s ease'
                        el.style.background = 'rgba(255,209,102,0.3)'
                        setTimeout(() => { el.style.background = '' }, 1500)
                    } else {
                        window.showToast('این پیام اینجا لود نشده', 'warning')
                    }
                })
            })
        } catch (e) {
            results.innerHTML = '<div style="color:var(--red);padding:10px;text-align:center;">جستجو ممکن نشد (اتصال؟)</div>'
        }
    }

    function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str; return div.innerHTML }

    // ==================== نظرسنجی نمایش ====================
    async function displayPoll(poll) { const div = document.createElement('div'); div.className = 'message poll-container'; div.id = `poll-${poll.id}`; div.innerHTML = `<div class="poll-message" id="poll-content-${poll.id}"></div>`; messagesContainer.appendChild(div); await refreshPoll(poll.id) }

    async function refreshPoll(pollId) {
        const cd = document.getElementById(`poll-content-${pollId}`); if (!cd) return; const { data: poll } = await supabase.from('polls').select('*').eq('id', pollId).single(); if (!poll) return; const { data: votes } = await supabase.from('poll_votes').select('*').eq('poll_id', pollId); const opts = typeof poll.options === 'string' ? JSON.parse(poll.options) : poll.options; const total = votes?.length || 0; const cu = getCurrentUser(); const uv = votes?.find(v => v.user_id === String(cu.id)); const canDel = cu?.name === poll.created_by || isAdmin()
        cd.innerHTML = `<div class="poll-question">📊 ${safeText(poll.question)}</div><div class="poll-options">${opts.map((opt, i) => { const vc = votes?.filter(v => v.option_index === i).length || 0; const pct = total > 0 ? Math.round((vc / total) * 100) : 0; return `<div class="poll-option ${uv?.option_index === i ? 'voted' : ''}" onclick="window.votePoll('${pollId}',${i})"><div class="poll-option-bar" style="width:${pct}%"></div><span class="poll-option-text">${safeText(opt)}</span><span class="poll-option-votes">${vc} (${pct}%)</span></div>` }).join('')}</div><div class="poll-footer"><span>${total} رأی</span><span>توسط ${safeText(poll.created_by)}</span>${canDel ? `<button onclick="window.deletePoll('${pollId}')" style="background:none;border:none;color:var(--red);cursor:pointer;font-size:14px;padding:2px 8px;"><img src="assets/icons3d/delete.svg" style="width:14px;height:14px;object-fit:contain;"></button>` : ''}</div>`
    }

    window.votePoll = async (pollId, oi) => { const cu = getCurrentUser(); const { data: ex } = await supabase.from('poll_votes').select('*').eq('poll_id', pollId).eq('user_id', String(cu.id)); if (ex?.length > 0) await supabase.from('poll_votes').delete().eq('id', ex[0].id); await supabase.from('poll_votes').insert([{ poll_id: pollId, user_id: String(cu.id), option_index: oi }]) }
    window.deletePoll = async (pollId) => { if (!await window.showConfirm('نظرسنجی حذف بشه؟', 'حذف نظرسنجی')) return; await supabase.from('polls').delete().eq('id', pollId); window.showToast('نظرسنجی حذف شد', 'success') }

    async function loadPolls() { const { data: polls } = await supabase.from('polls').select('*').eq('group_id', currentGroupId).order('created_at', { ascending: true }); if (polls) polls.forEach(p => { if (!document.getElementById(`poll-${p.id}`)) displayPoll(p) }) }

    // ==================== منوی پیام ====================
    function positionContextMenu(menu, msgEl) { document.body.appendChild(menu); const r = msgEl.getBoundingClientRect(), mr = menu.getBoundingClientRect(); let top = r.top - mr.height - 8; if (top < 8) top = Math.min(r.bottom + 8, window.innerHeight - mr.height - 8); const left = Math.max(8, Math.min(r.left + r.width / 2 - mr.width / 2, window.innerWidth - mr.width - 8)); menu.style.position = 'fixed'; menu.style.top = top + 'px'; menu.style.left = left + 'px'; menu.style.margin = '0' }
    function setupMenuClose(menu) { setTimeout(() => { const close = (e) => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', close); document.removeEventListener('touchstart', close) } }; document.addEventListener('click', close); document.addEventListener('touchstart', close) }, 100) }

    window.copyMessage = async (text) => { if (!text) { window.showToast('چیزی برای کپی نیست', 'warning'); return }; try { await navigator.clipboard.writeText(text); window.showToast('کپی شد 📋', 'success') } catch (e) { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); window.showToast('کپی شد 📋', 'success') } catch (err) { window.showToast('کپی ممکن نشد', 'error') }; ta.remove() } }

    function showMessageMenu(msgId, event) {
        event.stopPropagation(); document.querySelector('.message-menu')?.remove(); const msgEl = document.getElementById(`msg-${msgId}`); if (!msgEl) return; const cu = getCurrentUser(), isSent = msgEl.classList.contains('sent'), senderName = msgEl.querySelector('.sender')?.textContent?.trim() || '', msgContent = msgEl.querySelector('.msg-content')?.textContent?.trim() || ''
        const menu = document.createElement('div'); menu.className = 'message-menu'
        menu.innerHTML = `<div class="menu-item" data-action="reply"><img src="assets/icons3d/reply.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>پاسخ</span></div><div class="menu-item" data-action="react"><img src="assets/icons3d/reaction.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>ری‌اکشن</span></div><div class="menu-item" data-action="copy"><img src="assets/icons3d/copy.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>کپی</span></div>${currentChatType === 'group' ? `<div class="menu-item" data-action="pin"><img src="assets/icons3d/pin.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>پین</span></div>` : ''}${isSent ? `<div class="menu-item" data-action="edit"><img src="assets/icons3d/edit.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>ویرایش</span></div>` : ''}${isSent || isAdmin() ? `<div class="menu-item danger" data-action="delete"><img src="assets/icons3d/delete.svg" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px;"> <span>حذف</span></div>` : ''}`
        positionContextMenu(menu, msgEl); setupMenuClose(menu)
        menu.querySelectorAll('.menu-item').forEach(item => { item.addEventListener('click', async (e) => { const action = item.dataset.action; menu.remove(); if (action === 'reply') window.replyToMessage(msgId, senderName, msgContent); else if (action === 'react') window.toggleReactionPicker(msgId, e); else if (action === 'copy') await window.copyMessage(msgContent); else if (action === 'pin') window.pinMessage(msgId); else if (action === 'edit') window.editMessage(msgId, msgContent); else if (action === 'delete') window.deleteMessage(msgId) }) })
    }

    // ==================== نمایش پیام با Seen ====================
    function displayMessage(msg, index) {
        const cu = getCurrentUser(), isSent = msg.user_id === String(cu.id)
        const div = document.createElement('div')
        div.className = `message ${isSent ? 'sent' : 'received'}`; div.id = `msg-${msg.id}`; div.style.position = 'relative'
        if (index !== undefined) div.style.animationDelay = Math.min(index, 40) * 40 + 'ms'

        div.addEventListener('contextmenu', (e) => { e.preventDefault(); showMessageMenu(msg.id, e) })
        addLongPress(div, (e) => { e.preventDefault(); showMessageMenu(msg.id, e) })
        div.addEventListener('dblclick', () => showMessageMenu(msg.id, new Event('click')))

        const time = msg.created_at ? new Date(msg.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : ''

        let seenHTML = ''
        if (currentChatType === 'private' && isSent) {
            checkIfRead(msg.id).then(read => { if (read) { const el = document.getElementById('seen-' + msg.id); if (el) el.innerHTML = '<span style="font-size:10px;color:#4ade80;">✓✓</span>' } })
            seenHTML = `<span id="seen-${msg.id}" style="font-size:10px;color:#9d9dab;margin-right:4px;">✓</span>`
        }

        let replyHTML = '', attachHTML = '', locationHTML = ''
        if (msg.reply_to && /^[a-zA-Z0-9_-]{1,128}$/.test(String(msg.reply_to.id))) replyHTML = `<div class="reply-reference" onclick="document.getElementById('msg-${msg.reply_to.id}')?.scrollIntoView({behavior:'smooth',block:'center'})"><div class="reply-ref-user">↩ ${safeText(currentUserName(msg.reply_to.user_name))}</div><div class="reply-ref-text">${safeText(String(msg.reply_to.content || '').substring(0, 40))}</div></div>`
        if (msg.attachment_url) attachHTML = '<div class="msg-attachment"></div>'
        if (msg.location_lat != null && msg.location_lng != null) locationHTML = `<div class="msg-location" onclick="window.openChatLocation(${msg.location_lat},${msg.location_lng})"><span class="msg-location-icon">📍</span><div class="msg-location-body"><div class="msg-location-title">موقعیت مکانی</div><div class="msg-location-coords">${Number(msg.location_lat).toFixed(5)}, ${Number(msg.location_lng).toFixed(5)}</div></div><span class="msg-location-open">🗺️</span></div>`

        div.innerHTML = `<div class="sender">${getAvatarHTML(profileAvatar(msg))} ${safeText(currentUserName(msg.user_name) || 'ناشناس')}</div>${replyHTML}${attachHTML}${locationHTML}<div class="msg-content"></div><div class="time">${time} ${seenHTML}${msg.edited ? ' <span class="edited-tag">ویرایش شده</span>' : ''}</div>`
        div.querySelector('.msg-content').textContent = msg.content || ''
        messagesContainer.appendChild(div)
        if (msg.attachment_url) renderAttachment(div.querySelector('.msg-attachment'), msg)


        if (currentChatType === 'private' && !isSent) markAsRead(msg.id)
        refreshReactions(msg.id)
    }

    async function renderAttachment(container, msg) {
        if (!container) return
        const name = msg.attachment_name || 'فایل'
        const url = await mediaUrl(msg.attachment_url, 'chat-files')
        if (!url) { container.textContent = 'فایل در دسترس نیست'; return }
        if (String(msg.attachment_type || '').startsWith('image/')) {
            const image = document.createElement('img')
            image.className = 'msg-image'
            image.alt = name
            image.src = url
            image.onclick = () => window.viewChatImage(url)
            container.appendChild(image)
        } else {
            const link = document.createElement('a')
            link.className = 'msg-file'
            link.target = '_blank'
            link.rel = 'noopener noreferrer'
            link.href = url
            link.textContent = `${fileEmoji(msg.attachment_type, name)} ${name} ⬇`
            container.appendChild(link)
        }
    }

    function fileEmoji(type, name) { const n = (name || '').toLowerCase(); if (n.includes('.pdf')) return '📄'; if (n.includes('.zip') || n.includes('.rar')) return '🗜️'; if (n.includes('.mp3') || n.includes('.wav') || n.includes('.m4a')) return '🎵'; if (n.includes('.mp4') || n.includes('.mkv') || n.includes('.mov')) return '🎬'; if (n.includes('.doc') || n.includes('.docx')) return '📝'; if (n.includes('.xls') || n.includes('.xlsx')) return '📊'; if (n.includes('.ppt') || n.includes('.pptx')) return '📽️'; if (String(type || '').includes('audio')) return '🎵'; if (String(type || '').includes('video')) return '🎬'; return '📁' }

    // ==================== حذف و ویرایش ====================
    window.deleteMessage = async (id) => { if (!await window.showConfirm('حذف پیام؟', 'حذف')) return; await supabase.from('messages').delete().eq('id', id) }
    window.editMessage = (id, content) => { editingMessageId = id; const input = document.getElementById('message-input'); if (input) { input.value = content; input.focus(); const btn = document.getElementById('chat-form')?.querySelector('button[type="submit"]'); if (btn) { btn.innerHTML = '<img src="assets/icons3d/edit.svg" style="width:16px;height:16px;object-fit:contain;">'; btn.style.background = '#ffa502' } } }

    // ==================== نوتیفیکیشن ====================
    async function loadUnreadCounts() { const cu = getCurrentUser(); if (!cu) return; const { data } = await supabase.from('unread_messages').select('*').eq('user_id', String(cu.id)); if (data) data.forEach(row => { unreadCounts[row.chat_key] = row.count }); updateUnreadBadges() }
    async function clearUnreadFromDB(chatKey) { const cu = getCurrentUser(); if (!cu) return; unreadCounts[chatKey] = 0; updateUnreadBadges(); await supabase.from('unread_messages').upsert({ user_id: String(cu.id), chat_key: chatKey, count: 0, updated_at: new Date().toISOString() }, { onConflict: 'user_id, chat_key' }) }
    function updateUnreadBadges(){
        document.querySelectorAll('.chat-tab[data-conversation]').forEach(tab=>{
            tab.querySelector('.conversation-badge')?.remove()
            const count=unreadCounts[tab.dataset.conversation]||0
            if(count){const badge=document.createElement('span');badge.className='conversation-badge';badge.textContent=count>99?'۹۹+':new Intl.NumberFormat('fa-IR').format(count);badge.setAttribute('aria-label',`${badge.textContent} خوانده‌نشده`);tab.append(badge)}
        })
    }

    // ==================== گروه و چت ====================
    async function loadGroupChat(groupId = null) {
        if (loadingDefaultGroup) return
        currentChatType = 'group'
        currentGroupId = groupId
        currentReceiverId = null
        if (!groupId) loadingDefaultGroup = true
        try {
            let group
            if (groupId) {
                const result = await supabase.from('chat_groups').select('*').eq('id', groupId).single()
                if (result.error) throw result.error
                group = result.data
            } else {
                const result = await supabase.from('chat_groups').select('*').order('created_at', { ascending: true }).limit(1)
                if (result.error) throw result.error
                group = result.data?.[0]
                if (!group) {
                    const cu = getCurrentUser()
                    const created = await supabase.from('chat_groups').insert([{ name: 'گروه اصلی', creator_id: cu?.id, creator_name: cu?.name }]).select()
                    if (created.error) throw created.error
                    group = created.data?.[0]
                }
            }
            if (!group) throw new Error('No chat group available')
            if (currentChatType !== 'group' || currentGroupId !== groupId) return
            currentGroupId = group.id
            if (chatHeader) chatHeader.textContent = `💬 ${group.name}`
            clearUnreadFromDB(`group-${group.id}`)
            loadMessages()
            loadPinnedMessage()
            setupGroupSelector()
        } catch (error) {
            console.error('Unable to load group:', error)
            if (currentChatType === 'group' && currentGroupId === groupId) {
                if (chatHeader) chatHeader.textContent = 'اتصال به چت برقرار نیست'
                window.showToast('ارتباط با سرور برقرار نشد. دوباره تلاش کن.', 'error', 5000)
            }
        } finally {
            if (!groupId) loadingDefaultGroup = false
        }
    }

    window.switchToPrivateChat=(id,name)=>{
        rememberDraft();currentChatType='private';currentReceiverId=id;currentGroupId=null;showThread()
        const info=USERS_DATABASE[name];chatHeader.innerHTML=`${getAvatarHTML(info?.avatar,24)} ${safeText(name)} <span class="online-status"></span>`
        updateOnlineBadges();clearUnreadFromDB(`private-${id}`);loadMessages()
    }
    window.switchToGroup=(id,name)=>{
        rememberDraft();currentChatType='group';currentGroupId=id;currentReceiverId=null;showThread()
        chatHeader.textContent=`💬 ${name}`;clearUnreadFromDB(`group-${id}`);loadMessages();loadPinnedMessage()
    }
    window.deleteGroup=async(id,name)=>{
        if(!isAdmin() || !await window.showConfirm(`گروه «${name}» حذف بشه؟`,'حذف گروه'))return
        const {data:first}=await supabase.from('chat_groups').select('id').order('created_at',{ascending:true}).limit(1)
        if(!first?.length || first[0].id===id){window.showToast('گروه اصلی حذف نمی‌شه.','warning');return}
        const {error}=await supabase.from('chat_groups').delete().eq('id',id)
        if(error){window.showToast('حذف گروه انجام نشد.','error');return}
        showConversationList();await window.refreshGroups()
    }
    function loadMessages(){
        const key=getChatKey()
        older.onclick=()=>loadOlder(true)
        history={key,generation:++loadGeneration,allowScroll:false,busy:false,pending:new Map(),streams:{messages:{},voice_messages:{}}}
        messagesContainer.textContent='در حال دریافت پیام‌ها…';older.hidden=true
        loadOlder(false)
    }
    async function readStream(table,state,stream){
        if(stream.done || (stream.buffer?.length||0)>=31)return
        const privateId=state.key.startsWith('private-')?state.key.slice(8):null
        const me=getCurrentUser().id
        let query=supabase.from(table).select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(31)
        if(privateId)query=query.eq('chat_type','private').or(`and(user_id.eq.${me},receiver_id.eq.${privateId}),and(user_id.eq.${privateId},receiver_id.eq.${me})`)
        else query=query.eq('chat_type','group').eq('group_id',state.key.slice(6))
        if(stream.cursor){const {created_at,id}=stream.cursor;query=query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`)}
        const {data,error}=await query;if(error)throw error
        const batch=data||[]
        stream.buffer=[...(stream.buffer||[]),...batch.map(m=>({...m,kind:table==='messages'?'text':'voice'}))]
        if(batch.length)stream.cursor=batch.at(-1)
        if(batch.length<31)stream.done=true
    }
    async function loadOlder(prepend){
        const state=history
        if(!state || state.busy || !visibleThread() || (prepend && older.hidden))return
        state.busy=true;older.disabled=true
        try {
            await Promise.all(Object.entries(state.streams).map(([table,stream])=>readStream(table,state,stream)))
            if(state.generation!==loadGeneration || !visibleThread())return
            const a=state.streams.messages.buffer||[],b=state.streams.voice_messages.buffer||[],batch=[]
            while(batch.length<30 && (a.length || b.length)){
                if(!b.length || (a.length && Date.parse(a[0].created_at)>=Date.parse(b[0].created_at)))batch.push(a.shift())
                else batch.push(b.shift())
            }
            const oldHeight=messagesWrapper.scrollHeight,oldTop=messagesWrapper.scrollTop,first=messagesContainer.firstChild
            if(!prepend)messagesContainer.replaceChildren()
            const items=[...batch.reverse()]
            if(!prepend) {
                const ids=new Set(items.map(m=>String(m.id)))
                for(const [id,m] of state.pending)if(!ids.has(id))items.push(m)
                items.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at))
            }
            for(const msg of items){
                if(has(msg))continue
                if(msg.kind==='voice')displayVoiceMessage(msg);else displayMessage(msg)
                if(prepend && first)messagesContainer.insertBefore(messagesContainer.lastElementChild,first)
            }
            if(!prepend && !items.length){const empty=document.createElement('p');empty.className='chat-empty';empty.textContent='هنوز پیامی نیست.';messagesContainer.append(empty)}
            older.hidden=!Object.values(state.streams).some(s=>!s.done||s.buffer?.length)
            if(prepend){messagesWrapper.scrollTop=oldTop+messagesWrapper.scrollHeight-oldHeight;state.allowScroll=false}
            else {scrollToBottom();if(state.key.startsWith('group-'))loadPolls();updateTypingIndicator()}
        }catch(e){
            if(state.generation!==loadGeneration)return
            if(!prepend){messagesContainer.textContent='دریافت پیام‌ها انجام نشد.';older.hidden=false;older.onclick=()=>{older.onclick=()=>loadOlder(true);loadMessages()}}
            else window.showToast('دریافت پیام‌های قدیمی‌تر انجام نشد.','error')
        }finally{state.busy=false;state.pending.clear();older.disabled=false}
    }
    async function setupGroupSelector(){
        const cc=document.querySelector('.chat-container');if(!cc || cc.querySelector('.chat-selector'))return
        const {data:groups,error}=await supabase.from('chat_groups').select('*').order('created_at',{ascending:true})
        if(cc.querySelector('.chat-selector'))return
        const selector=document.createElement('div');selector.className='chat-selector'
        const list=document.createElement('div');list.id='chat-tabs';list.className='chat-tabs';selector.append(list)
        function row({key,title,avatar,open,remove,meta}){
            const button=document.createElement('button');button.type='button';button.className='chat-tab';button.dataset.conversation=key
            const [attr,value]=meta;button.dataset[attr]=value
            const image=document.createElement('span');image.className='conversation-avatar';image.innerHTML=getAvatarHTML(avatar,40)
            const copy=document.createElement('span'),label=document.createElement('strong'),preview=document.createElement('small')
            copy.className='conversation-copy';label.textContent=title;preview.textContent='هنوز پیامی نیست';copy.append(label,preview)
            button.append(image,copy);button.onclick=open
            if(remove){
                const wrap=document.createElement('div'),action=document.createElement('button');wrap.className='chat-tab-wrapper'
                action.type='button';action.className='delete-group-btn';action.setAttribute('aria-label',`حذف ${title}`);action.textContent='×';action.onclick=remove
                wrap.append(button,action);list.append(wrap)
            }else list.append(button)
        }
        for(const g of groups||[])row({key:`group-${g.id}`,title:g.name,avatar:'👥',meta:['group',g.id],open:()=>window.switchToGroup(g.id,g.name),remove:isAdmin()&&g.id!==groups[0].id?()=>window.deleteGroup(g.id,g.name):null})
        const me=getCurrentUser()
        for(const p of Object.values(USERS_DATABASE))if(p.id!==me.id)row({key:`private-${p.id}`,title:p.name,avatar:p.avatar,meta:['user',p.id],open:()=>window.switchToPrivateChat(p.id,p.name)})
        if(isAdmin()){
            const button=document.createElement('button');button.type='button';button.className='chat-tab admin-tab';button.textContent='＋ گروه جدید';button.onclick=()=>window.showCreateGroupModal();list.append(button)
        }
        if(error){const button=document.createElement('button');button.type='button';button.textContent='دریافت دوبارهٔ گروه‌ها';button.onclick=()=>window.refreshGroups();selector.prepend(button)}
        document.querySelector('.chat-header').after(selector);updateUnreadBadges();updateOnlineBadges();schedulePreviews()
    }

    window.showCreateGroupModal = () => {
        const overlay = document.createElement('div'); overlay.className = 'modal-overlay'; overlay.innerHTML = `<div class="custom-modal" style="max-width:450px;"><span class="modal-icon"><img src="assets/icons3d/group.svg" style="width:40px;height:40px;object-fit:contain;"></span><div class="modal-title">ساخت گروه جدید</div><div class="modal-message"><input type="text" id="new-group-name" class="prompt-input" placeholder="اسم گروه..." style="margin-bottom:12px;"><div style="text-align:right;max-height:200px;overflow-y:auto;"><p style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">اعضا:</p>${ALLOWED_USERS.map(name => { const info = USERS_DATABASE[name]; if (!info) return ''; return `<label style="display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;font-size:14px;"><input type="checkbox" value="${name}" class="group-member-check" checked> ${getAvatarHTML(info.avatar, 20)} ${name}</label>` }).join('')}</div></div><div class="modal-buttons"><button class="modal-btn primary" id="create-group-btn">ایجاد</button><button class="modal-btn cancel" onclick="this.closest('.modal-overlay').remove()">لغو</button></div></div>`; document.body.appendChild(overlay)
        overlay.querySelector('#create-group-btn').addEventListener('click', async () => { const name = overlay.querySelector('#new-group-name').value.trim(); if (!name) { window.showToast('اسم گروه رو بنویس', 'warning'); return }; const checked = overlay.querySelectorAll('.group-member-check:checked'); const members = Array.from(checked).map(c => c.value); if (members.length === 0) { window.showToast('حداقل یه عضو انتخاب کن', 'warning'); return }; const cu = getCurrentUser(); const { data: group } = await supabase.from('chat_groups').insert([{ name, creator_id: cu?.id, creator_name: cu?.name }]).select(); if (!group) { window.showToast('خطا در ساخت گروه', 'error'); return }; for (const mn of members) { const info = USERS_DATABASE[mn]; await supabase.from('group_members').insert([{ group_id: group[0].id, user_id: info?.id, user_name: mn }]) }; overlay.remove(); window.showToast('گروه ساخته شد ✅', 'success'); document.querySelector('.chat-selector')?.remove(); await setupGroupSelector(); window.switchToGroup(group[0].id, name) }); overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove() })
    }

    window.refreshGroups = async () => { document.querySelector('.chat-selector')?.remove(); await setupGroupSelector() }

    function setupPresence() {
        const cu = getCurrentUser(); if (!cu || presenceChannel) return
        presenceChannel = supabase.channel('online-users', { config: { presence: { key: String(cu.id) } } })

        presenceChannel.on('presence', { event: 'sync' }, () => {
            const s = presenceChannel.presenceState(); onlineUsers = {};
            Object.values(s).forEach(e => e.forEach(p => { if (p.online) onlineUsers[p.user_id] = { name: p.user_name, avatar: p.user_avatar } }));
            updateOnlineBadges()
        })
        presenceChannel.on('presence', { event: 'join' }, ({ newPresences }) => {
            newPresences.forEach(p => { if (p.online) onlineUsers[p.user_id] = { name: p.user_name, avatar: p.user_avatar } });
            updateOnlineBadges()
        })
        presenceChannel.on('presence', { event: 'leave' }, ({ leftPresences }) => {
            leftPresences.forEach(p => delete onlineUsers[p.user_id]);
            updateOnlineBadges()
        })

        presenceChannel.subscribe(async status => {
            if (status === 'SUBSCRIBED') {
                // آنلاین کن
                await presenceChannel.track({ user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar || '👤', online: true })

                // 👈 بلافاصله badges رو آپدیت کن
                updateOnlineBadges()
                setTimeout(() => updateOnlineBadges(), 300)
                setTimeout(() => updateOnlineBadges(), 800)
                setTimeout(() => updateOnlineBadges(), 1500)
            }
        })

        // هر ۵ ثانیه چک کن
        setInterval(async () => {
            if (presenceChannel) {
                const cu = getCurrentUser();
                if (cu) {
                    await presenceChannel.track({ user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar || '👤', online: true })
                    updateOnlineBadges()
                }
            }
        }, 5000)

        // موقع خروج
        window.addEventListener('beforeunload', () => {
            if (presenceChannel) {
                const cu = getCurrentUser();
                if (cu) {
                    presenceChannel.track({ user_id: String(cu.id), user_name: cu.name, user_avatar: cu.avatar || '👤', online: false })
                    setTimeout(() => { presenceChannel?.unsubscribe(); presenceChannel = null }, 300)
                }
            }
        })
    }
}