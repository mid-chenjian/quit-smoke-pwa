import { NavLink, Outlet } from 'react-router-dom'

const navigation = [
  { to: '/', label: '首页', icon: '⌂', end: true },
  { to: '/record', label: '记录', icon: '＋' },
  { to: '/achievement', label: '成就', icon: '★' },
  { to: '/health', label: '健康', icon: '♥' },
  { to: '/profile', label: '我的', icon: '⚙' },
]

export function Layout() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="brand-mark">停烟日记</p>
          <p className="brand-caption">把今天过得轻一点</p>
        </div>
        <span className="local-only-label">仅保存在本机</span>
      </header>

      <main className="page-content">
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="主导航">
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}
          >
            <span className="nav-icon" aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
