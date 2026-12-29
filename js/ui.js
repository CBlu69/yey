// ایموجی سه‌بعدی + جایگزین همهٔ پنجره‌های پیش‌فرض مرورگر
import list from './emoji-list.js'
const have = new Set(list)
const RE = /\p{Regional_Indicator}{2}|[#*0-9]\uFE0F\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/gu
const key = e => {
    const c = [...e].map(x => x.codePointAt(0).toString(16).padStart(4, '0')).filter(x => !/^1f3f[b-f]$/.test(x))
    const bare = c.filter(x => x !== 'fe0f')
    return [c.join('-'), bare.join('-'), bare.join('-') + '-fe0f'].find(k => have.has(k))
}
const SKIP = 'script,style,textarea,option,select,svg,.e3d,[contenteditable]'
function emojify(node) {
    if (!node.parentElement || node.parentElement.closest(SKIP)) return
    const text = node.data, frag = document.createDocumentFragment()
    let last = 0
    for (const m of text.matchAll(RE)) {
        const k = !/^[©®™]/.test(m[0]) && key(m[0])
        if (!k) continue
        const s = document.createElement('span')
        s.className = 'e3d'
        s.textContent = m[0] // متن می‌ماند تا کپی، ریپلای و ویرایش سالم باشند
        s.style.backgroundImage = `url(assets/emoji/${k}.webp)`
        frag.append(text.slice(last, m.index), s)
        last = m.index + m[0].length
    }
    if (last) { frag.append(text.slice(last)); node.replaceWith(frag) }
}

// منوی کشویی داخل برنامه
function popup(build) {
    const o = document.createElement('div')
    o.className = 'ui-pop'
    const box = document.createElement('div')
    o.append(box)
    o.onclick = e => { e.stopPropagation(); if (e.target === o) o.remove() }
    build(box, () => o.remove())
    ;(document.querySelector('dialog[open]') || document.body).append(o)
}
const btn = (text, onclick, cls = '') => Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: cls, onclick })

function fancySelect(sel) {
    if (sel.dataset.ui || sel.id === 'expense-paid-by') return // این یکی انتخابگر خودش را دارد
    sel.dataset.ui = 1
    const b = btn('', () => popup((box, close) => {
        for (const o of sel.options) box.append(btn(o.textContent, () => {
            sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); sync(); close()
        }, o.value === sel.value ? 'on' : ''))
    }), 'ui-field')
    const sync = () => b.textContent = sel.selectedOptions[0]?.textContent || 'انتخاب'
    sel.hidden = true; sel.required = false; sel.after(b); sync()
    sel.addEventListener('change', sync)
    sel.form?.addEventListener('reset', () => setTimeout(sync))
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const jDay = d => +new Intl.DateTimeFormat('en-u-ca-persian', { day: 'numeric' }).format(d).match(/\d+/)[0]
function fancyDate(input) {
    let value = input.value
    input.type = 'hidden'
    const show = () => b.textContent = value ? new Date(value + 'T12:00').toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'انتخاب تاریخ'
    const b = btn('', () => popup((box, close) => {
        let cur = new Date((value || iso(new Date())) + 'T12:00')
        const shift = n => cur.setDate(cur.getDate() + n)
        const draw = () => {
            cur.setDate(cur.getDate() - jDay(cur) + 1)
            const head = document.createElement('div'), grid = document.createElement('div')
            head.className = 'ui-head'; grid.className = 'ui-grid'
            head.append(btn('›', () => { shift(-1); draw() }), cur.toLocaleDateString('fa-IR', { month: 'long', year: 'numeric' }), btn('‹', () => { shift(32); draw() }))
            for (const w of 'ش ی د س چ پ ج'.split(' ')) grid.append(Object.assign(document.createElement('b'), { textContent: w }))
            for (let i = 0; i < (cur.getDay() + 1) % 7; i++) grid.append(document.createElement('i'))
            const d = new Date(cur)
            do {
                const v = iso(d)
                grid.append(btn(jDay(d).toLocaleString('fa-IR'), () => { value = input.value = v; show(); close() }, v === value ? 'on' : ''))
                d.setDate(d.getDate() + 1)
            } while (jDay(d) !== 1)
            box.replaceChildren(head, grid)
        }
        draw()
    }), 'ui-field')
    show(); input.after(b)
}

function fancyTime(input) {
    input.type = 'hidden'
    const two = n => String(n).padStart(2, '0')
    const make = (first, count, step) => {
        const s = document.createElement('select')
        s.add(new Option(first, ''))
        for (let i = 0; i < count; i += step) s.add(new Option(two(i), two(i)))
        return s
    }
    const h = make('ساعت', 24, 1), m = make('دقیقه', 60, 5), wrap = document.createElement('div')
    wrap.className = 'ui-time'; wrap.dir = 'ltr'; wrap.append(h, m)
    wrap.onchange = () => input.value = h.value ? `${h.value}:${m.value || '00'}` : ''
    input.after(wrap); fancySelect(h); fancySelect(m)
}

function upgrade(root) {
    if (root.nodeType === 3) return emojify(root)
    if (root.nodeType !== 1) return
    const all = s => [...(root.matches(s) ? [root] : []), ...root.querySelectorAll(s)]
    all('[title]').forEach(el => { if (!el.ariaLabel) el.ariaLabel = el.title; el.removeAttribute('title') })
    all('input[placeholder]').forEach(el => el.placeholder = el.placeholder.replace(RE, '').trim())
    all('form').forEach(f => f.noValidate = true)
    all('select').forEach(fancySelect)
    all('input[type=date]').forEach(fancyDate)
    all('input[type=time]').forEach(fancyTime)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts = []
    while (walker.nextNode()) texts.push(walker.currentNode)
    texts.forEach(emojify)
}
upgrade(document.body)
new MutationObserver(records => {
    for (const r of records) {
        if (r.type === 'characterData') emojify(r.target)
        else if (r.type === 'attributes') upgrade(r.target)
        else r.addedNodes.forEach(upgrade)
    }
}).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title'] })

// نقشه داخل خود برنامه، به جای تب کروم
window.showMapView = (lat, lng) => popup((box, close) => {
    const el = document.createElement('div')
    el.className = 'ui-map'
    box.append(el, btn('بستن', close, 'on'))
    setTimeout(() => {
        const map = window.L.map(el).setView([lat, lng], 15)
        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map)
        window.L.circleMarker([lat, lng], { radius: 10 }).addTo(map)
    })
})
document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="google.com/maps"]')
    const p = a && decodeURIComponent(a.href).match(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
    if (p) { e.preventDefault(); window.showMapView(+p[1], +p[2]) }
}, true)
