import { USERS_DATABASE } from './config.js'
import { getCurrentUser } from './auth.js'
import { isOnline } from './presence.js'

const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n }

function person(u) {
    const p = el('span', `person ${u.gender}`), head = el('img', 'head'), body = el('span', 'torso')
    head.src = u.avatar; head.alt = ''
    p.style.setProperty('--c', u.color)
    p.append(head, body, el('span', 'legs'))
    return p
}

export function personIcon(id, name, me) {
    const u = Object.values(USERS_DATABASE).find(x => x.id === id)
    const box = el('div', `map-person${me || isOnline(id) ? ' on' : ''}${me ? ' me' : ''}`)
    const img = el('img', ''); img.src = u?.avatar || 'assets/logo.png'; img.alt = ''
    box.style.setProperty('--c', u?.color || '#7c5cff')
    box.append(img, el('b', '', me ? 'من' : name))
    return L.divIcon({ className: '', html: box, iconSize: [52, 62], iconAnchor: [26, 60], popupAnchor: [0, -56] })
}
export const pinIcon = () => L.divIcon({ className: '', html: '<div class="map-pin"><i></i></div>', iconSize: [34, 44], iconAnchor: [17, 42], popupAnchor: [0, -38] })

const room = document.getElementById('lobby-room')
let filter = 'all'
function render() {
    const me = getCurrentUser()
    if (!me || !room) return
    const all = Object.values(USERS_DATABASE)
    room.replaceChildren(...all.filter(u => filter === 'all' || u.gender === filter).map(u => {
        const self = u.id === me.id, online = self || isOnline(u.id)
        const b = el('button', `seat${online ? ' on' : ''}`)
        b.type = 'button'
        b.append(el('span', 'tag', self ? `${u.name} (من)` : u.name), person(u), el('small', '', online ? 'آنلاین' : 'آفلاین'))
        b.onclick = () => {
            if (self) return window.showToast?.('این خودتی!', 'info')
            document.querySelector('[data-tab=chat]').click()
            window.switchToPrivateChat?.(u.id, u.name)
        }
        return b
    }))
    document.getElementById('lobby-count').textContent = `${all.filter(u => u.id === me.id || isOnline(u.id)).length.toLocaleString('fa-IR')} نفر آنلاین`
}
for (const b of document.querySelectorAll('[data-gender]')) b.onclick = () => {
    filter = b.dataset.gender
    document.querySelectorAll('[data-gender]').forEach(x => x.classList.toggle('on', x === b))
    render()
}
document.getElementById('lobby-group').onclick = () => document.querySelector('[data-tab=chat]').click()
addEventListener('presence-update', render)
setInterval(() => { if (!document.hidden) render() }, 5000)
const wait = setInterval(() => { if (getCurrentUser()) { clearInterval(wait); render() } }, 200)
