'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Sidebar.module.css';
import {
  LayoutDashboard,
  FlaskConical,
  UserCheck,
  ShieldCheck,
  History as HistoryIcon,
} from 'lucide-react';
import { api } from '@/lib/api';

function formatTimestamp(timestamp: string | null): string {
  if (!timestamp) {
    return 'Waiting for backend';
  }

  return new Date(timestamp).toLocaleString();
}

const Sidebar = () => {
  const pathname = usePathname();
  const [statusLabel, setStatusLabel] = useState('Checking backend...');
  const [statusSubtext, setStatusSubtext] = useState('Connecting to API service');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadHealth() {
      try {
        const health = await api.health();
        if (cancelled) return;

        setStatusLabel('System Online');
        setStatusSubtext('Backend API reachable');
        setLastUpdated(health.timestamp);
      } catch {
        if (cancelled) return;

        setStatusLabel('Backend Offline');
        setStatusSubtext('Check backend or CloudFront API routing');
        setLastUpdated(null);
      }
    }

    loadHealth();
    const intervalId = window.setInterval(loadHealth, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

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
            <h1>DualMind</h1>
            <p>Compliance OS</p>
          </div>
        </div>

        <nav className={styles.nav}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navItem} ${pathname === item.href ? styles.active : ''}`}
            >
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
            <span className={styles.statusTitle}>{statusLabel}</span>
          </div>
          <p className={styles.statusSub}>{statusSubtext}</p>
          <div className={styles.statusTime}>
            <p>Last updated</p>
            <span>{formatTimestamp(lastUpdated)}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
