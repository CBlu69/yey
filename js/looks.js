// ظاهر کرکترها: گزینه‌ها و ذخیره (Supabase + کش محلی)
import { supabase } from './supabase.js'
import { USERS_DATABASE } from './config.js'

export const OPTIONS = {
    skin: ['پوست', ['اصلی', 0xffdbc4, 0xf3c4a0, 0xe0a878, 0xc68655, 0x9a6240, 0x6b4028]],
    hairStyle: ['چهره و مو', ['خودم', '۱', '۲', '۳']],
    hair: ['رنگ مو', ['اصلی', 0x1c1411, 0x3a2418, 0x6b2f1c, 0xb9772f, 0x241a2e, 0xf2d16b, 0xd9d9e3, 0xff5fa8, 0x3aa0ff]],
    shirt: ['لباس', ['اصلی', 0x6c5ce7, 0xc90c0c, 0x0051ff, 0x00f7ff, 0x2ecc71, 0xffb020, 0xff5fa8, 0xf4f4f8, 0x22222c]],
    pants: ['رنگ شلوار', ['اصلی', 0x2a2f4a, 0x14121a, 0x3b6ea8, 0x8a6a4a, 0x5a6b3a, 0xe8e8ee]],
    hat: ['کلاه', ['بدون', 'کپ', 'تاج', 'زمستونی', 'پاپیون']],
    glasses: ['عینک', ['بدون', 'گرد', 'آفتابی']]
}

// شوالیه‌ها: مدل اختصاصی صادق و مهدی
export const KNIGHTS = {
    user_002: { file: 'knight_artorias', h: 2.1, x: .2 },
    user_001: { file: 'forgotten_knight', h: 2.15, x: 0 },
    user_003: { file: 'queen', h: 1.85, x: 0, ry: -Math.PI / 2 },
    user_004: { file: 'priestess', h: 1.85, x: 0, ry: -Math.PI / 2 }
}
const version = id => KNIGHTS[id] ? 4 : 3

export function defaultLook(u) {
    const i = Object.values(USERS_DATABASE).filter(x => x.gender === u.gender).findIndex(x => x.id === u.id)
    return { skin: 0, hairStyle: 0, hair: 0, shirt: 0, pants: 0, hat: 0, glasses: 0 }
}
// فقط مقدارهای معتبر پذیرفته می‌شوند
export const clean = (u, look) => Object.fromEntries(Object.entries(defaultLook(u)).map(([k, d]) => [k, OPTIONS[k][1][look?.v === version(u.id) ? look[k] : -1] !== undefined ? look[k] : d]))

const KEY = 'yey-looks'
export let looks = {}
try { looks = JSON.parse(localStorage.getItem(KEY)) || {} } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(looks)) } catch {} }

export async function loadLooks() {
    const { data, error } = await supabase.from('character_looks').select('user_id,look')
    if (error || !data) return
    for (const row of data) looks[row.user_id] = row.look
    keep()
}
export async function saveLook(id, look) {
    look = { ...look, v: version(id) }; looks[id] = look; keep()
    const { error } = await supabase.from('character_looks').upsert({ user_id: id, look })
    return !error
}
