const ADMIN_NAME = 'مهدی'

const USERS_DATABASE = {
    'مهدی': {
        id: 'user_001', gender: 'm',
        name: 'مهدی',
        avatar: 'assets/avatars/mehdi.png',
        role: 'admin',
        color: '#6C5CE7'
    },
    'صادق': {
        id: 'user_002', gender: 'm',
        name: 'صادق',
        avatar: 'assets/avatars/sadegh.png',
        role: 'member',
        color: '#c90c0c'
    },
    'نامیرا': {
        id: 'user_003', gender: 'f',
        name: 'نامیرا',
        avatar: 'assets/avatars/namira.png',
        role: 'member',
        color: '#0051ff'
    },
    'هلیا': {
        id: 'user_004', gender: 'f',
        name: 'هلیا',
        avatar: 'assets/avatars/helia.png',
        role: 'member',
        color: '#00f7ff'
    },
    'آراد': {
        id: 'user_005', gender: 'm',
        name: 'آراد',
        avatar: 'assets/avatars/arad.png',
        role: 'member',
        color: '#2ecc71'
    }
}

const ALLOWED_USERS = Object.keys(USERS_DATABASE)

// نام‌های قدیمی فقط برای بازیابی نشست‌ها و نمایش سابقه هستند، نه برای ورود تازه.
const RENAMED_USERS = new Map([['آرزو', 'نامیرا'], ['دنیز', 'هلیا']])
const currentUserName = name => RENAMED_USERS.get(name) ?? name

export { ALLOWED_USERS, ADMIN_NAME, USERS_DATABASE, currentUserName }