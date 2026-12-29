// تعامل‌های چت، بطری سه‌بعدی، نمودار حساب، گالری و لودینگ
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const $ = s => document.querySelector(s)
const fa = n => Math.round(n).toLocaleString('fa-IR')

// ورود متحرک
if (!calm) {
    const s = document.createElement('div')
    s.className = 'splash'; s.innerHTML = '<img src="assets/logo.png" alt="">'
    document.body.append(s); setTimeout(() => s.remove(), 1400)
}

// چت: کشیدن برای ریپلای و برگشت، دو ضربه برای قلب
const msgs = $('#chat-messages')
let start = null, bubble = null, dx = 0
addEventListener('touchstart', e => {
    const t = e.touches[0]
    start = e.target.closest('.chat-container[data-view=thread]') ? { x: t.clientX, y: t.clientY, edge: t.clientX < 30 || t.clientX > innerWidth - 30 } : null
    bubble = start && !start.edge && !e.target.closest('audio,input,button,.voice-message') ? e.target.closest('.message') : null
    dx = 0
}, { passive: true })
addEventListener('touchmove', e => {
    if (!start) return
    const t = e.touches[0]
    dx = t.clientX - start.x
    if (Math.abs(t.clientY - start.y) > Math.abs(dx)) dx = 0
    if (bubble) bubble.style.translate = `${Math.max(Math.min(dx, 0), -80)}px`
}, { passive: true })
addEventListener('touchend', () => {
    if (!start) return
    if (start.edge && Math.abs(dx) > 80) $('#conversations-back')?.click()
    else if (bubble && dx < -60) {
        window.replyToMessage?.(bubble.id.slice(4), bubble.querySelector('.sender')?.textContent.trim(), bubble.querySelector('.msg-content')?.textContent)
        navigator.vibrate?.(15)
    }
    if (bubble) bubble.style.translate = ''
    start = bubble = null
})
msgs?.addEventListener('dblclick', e => {
    const m = e.target.closest('.message')
    if (!m || e.target.closest('a,img,video,audio,button')) return
    e.stopPropagation()
    window.addReaction?.(m.id.slice(4), '❤️')
    const h = document.createElement('span')
    h.className = 'heart-pop'; h.textContent = '❤️'
    h.style.left = e.clientX + 'px'; h.style.top = e.clientY + 'px'
    document.body.append(h); setTimeout(() => h.remove(), 800)
}, true)

// اسکلت بارگذاری پیام‌ها
if (msgs) new MutationObserver(() => msgs.classList.toggle('loading', !msgs.childElementCount && msgs.textContent.startsWith('در حال'))).observe(msgs, { childList: true })

// بازی‌ها: بطری با پرتاب انگشت، و برگشتن کارت‌ها
let flick = null
addEventListener('pointerdown', e => { flick = e.target.closest('.bottle-container') ? [e.clientX, e.clientY] : null })
addEventListener('pointerup', e => { if (flick && Math.hypot(e.clientX - flick[0], e.clientY - flick[1]) > 35) $('#spin-btn')?.click(); flick = null })
new MutationObserver(list => {
    if (calm) return
    for (const m of list) {
        const el = m.target.closest?.('.custom-modal')
        const node = [...m.addedNodes].find(n => n.nodeType === 1)
        if (el && node && !node.closest('.players-circle,.e3d,.player-dot')) node.animate([{ transform: 'perspective(700px) rotateY(90deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' })
    }
}).observe(document.body, { childList: true, subtree: true })

// حساب کتاب: نمودار، شمارش و کاغذرنگی
let wasSettled = null
addEventListener('yey-balance', e => queueMicrotask(() => {
    const box = $('#balance-summary'), rows = Object.entries(e.detail)
    const max = Math.max(...rows.map(([, v]) => Math.abs(v)), 1)
    const chart = document.createElement('div')
    chart.className = 'bal-chart'
    for (const [name, v] of rows) {
        const row = document.createElement('div'), label = document.createElement('span'), bar = document.createElement('i'), num = document.createElement('b')
        label.textContent = name
        bar.style.setProperty('--w', Math.abs(v) / max)
        row.className = v < -500 ? 'neg' : 'pos'
        row.append(label, bar, num); chart.append(row)
        const t0 = performance.now()
        const tick = now => {
            const p = calm ? 1 : Math.min(Math.max((now - t0) / 900, 0), 1)
            num.textContent = fa(Math.abs(v) * p)
            if (p < 1) requestAnimationFrame(tick)
        }
        tick(t0)
    }
    box?.querySelector('.bal-chart')?.remove()
    box?.prepend(chart)
    const settled = rows.every(([, v]) => Math.abs(v) <= 500)
    if (settled && wasSettled === false && !calm) for (let i = 0; i < 90; i++) {
        const c = document.createElement('i')
        c.className = 'confetti'
        c.style.cssText = `left:${Math.random() * 100}vw;background:hsl(${Math.random() * 360} 90% 62%);animation-delay:${Math.random() * .6}s`
        document.body.append(c); setTimeout(() => c.remove(), 3200)
    }
    wasSettled = settled
}))

// خاطرات: ورق زدن سه‌بعدی
const grid = $('.memories-grid')
if (grid && !calm) {
    const turn = () => {
        const mid = grid.getBoundingClientRect().left + grid.clientWidth / 2
        for (const card of grid.children) {
            const r = card.getBoundingClientRect(), d = Math.max(-1, Math.min(1, (r.left + r.width / 2 - mid) / grid.clientWidth))
            card.style.transform = `perspective(800px) rotateY(${-d * 40}deg) scale(${1 - Math.abs(d) * .15})`
        }
    }
    grid.classList.add('flow')
    grid.addEventListener('scroll', turn, { passive: true })
    new MutationObserver(turn).observe(grid, { childList: true })
    document.addEventListener('click', e => { if (e.target.closest('[data-tab=memories]')) requestAnimationFrame(turn) })
}
