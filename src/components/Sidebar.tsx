'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Sidebar.module.css';
import { 
  LayoutDashboard, 
  FlaskConical, 
  BarChart3, 
  UserCheck, 
  Settings, 
  LogOut, 
  ShieldCheck,
  History as HistoryIcon
} from 'lucide-react';

const Sidebar = () => {
  const pathname = usePathname();
  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', href: '/' },
    { icon: FlaskConical, label: 'Scenario Lab', href: '/scenario-lab' },
    { icon: UserCheck, label: 'Human Review', href: '/human-review' },
    { icon: HistoryIcon, label: 'Policy History', href: '/history' },
  ];

  return (
    <aside className={styles.sidebar}>
      <div className={styles.top}>
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <ShieldCheck size={24} color="#2563eb" />
          </div>
          <div className={styles.logoText}>
            <h1>AML Shield</h1>
            <p>Compliance OS</p>
          </div>
        </div>

        <nav className={styles.nav}>
          {navItems.map((item, index) => (
            <Link key={index} href={item.href} className={`${styles.navItem} ${pathname === item.href ? styles.active : ''}`}>
              <item.icon size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className={styles.bottom}>
        <div className={styles.statusCard}>
          <div className={styles.statusHeader}>
            <div className={styles.statusDot}></div>
            <span className={styles.statusTitle}>System Online</span>
          </div>
          <p className={styles.statusSub}>All systems operational</p>
          <div className={styles.statusTime}>
            <p>Last updated</p>
            <span>10:24 AM, 17 May 2024</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
