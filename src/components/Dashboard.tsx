import React from 'react';
import styles from './Dashboard.module.css';
import { 
  Bell, 
  ChevronDown, 
  Search, 
  ArrowUpRight, 
  Play, 
  Clock, 
  CheckCircle2, 
  Circle,
  AlertCircle
} from 'lucide-react';

const Dashboard = () => {
  return (
    <div className={styles.container}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1>Good morning, Admin</h1>
          <p>Monitor simulations, detection performance and system status in real time.</p>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.systemStatus}>
            <div className={styles.statusDot}></div>
            <span>System Online</span>
          </div>
          <div className={styles.iconBtn}>
            <Bell size={20} />
            <span className={styles.badge}>3</span>
          </div>
          <div className={styles.profile}>
            <div className={styles.avatar}>AD</div>
            <ChevronDown size={16} />
          </div>
        </div>
      </header>

      {/* Top Stats */}
      <div className={styles.topStats}>
        <div className={styles.statCard}>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>ACTIVE SIMULATION</p>
            <h2 className={styles.statValue}>Alpha-7</h2>
            <div className={styles.statStatus}>
              <div className={styles.statusDot}></div>
              <span>Running</span>
            </div>
          </div>
          <div className={styles.progressCircle}>
            <svg width="80" height="80">
              <circle cx="40" cy="40" r="35" className={styles.circleBg} />
              <circle cx="40" cy="40" r="35" className={styles.circleFill} strokeDasharray="220" strokeDashoffset="60" />
            </svg>
            <span className={styles.progressText}>72%</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>DETECTION RATE</p>
            <h2 className={styles.statValue}>87%</h2>
            <div className={styles.trend}>
              <ArrowUpRight size={16} color="#22c55e" />
              <span className={styles.trendValue}>8%</span>
            </div>
          </div>
          <div className={styles.progressBarWrapper}>
            <div className={styles.progressBar}>
              <div className={styles.progressFill} style={{ width: '87%' }}></div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Simulation Arena - Split into two independent cards */}
      <div className={styles.arenaGrid}>
        {/* Attacker Panel */}
        <div className={styles.attackerCard}>
          <div className={styles.panelHeader}>
            <div className={styles.attackerIcon}>
              <AlertCircle size={20} color="#ef4444" />
            </div>
            <span className={styles.panelTitle}>ATTACKER AI</span>
          </div>
          
          <div className={styles.panelContent}>
            <div className={styles.progressSection}>
              <p>Generating transactions</p>
              <span className={styles.percent}>72%</span>
              <div className={styles.progressBar}>
                <div className={styles.progressFillRed} style={{ width: '72%' }}></div>
              </div>
            </div>

            <button className={styles.actionBtn}>
              Generating edge cases...
            </button>

            <div className={styles.activityList}>
              <p className={styles.listTitle}>Recent Activity</p>
              <ul>
                <li>Using e-wallet layering</li>
                <li>Simulating mule accounts</li>
                <li>Generating high-risk patterns</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Defender Panel */}
        <div className={styles.defenderCard}>
          <div className={styles.panelHeader}>
            <div className={styles.defenderIcon}>
              <ShieldCheck size={20} color="#22c55e" />
            </div>
            <span className={styles.panelTitle}>DEFENDER AI</span>
          </div>

          <div className={styles.defenderStats}>
            <div className={styles.defStatBoxRed}>
              <p>SUSPICIOUS</p>
              <h3>12</h3>
            </div>
            <div className={styles.defStatBoxBlue}>
              <p>SAFE</p>
              <h3>88</h3>
            </div>
          </div>

          <div className={styles.confidenceSection}>
            <div className={styles.confidenceLabel}>
              <span>Confidence Score</span>
              <span className={styles.confidenceVal}>94%</span>
            </div>
            <div className={styles.progressBar}>
              <div className={styles.progressFillBlue} style={{ width: '94%' }}></div>
            </div>
          </div>

          <div className={styles.modelInfo}>
            <span>Model:</span>
            <div className={styles.modelTag}>Adaptive ML v2.4</div>
          </div>
        </div>
      </div>

      {/* Bottom Grid - Expanded Activity Log */}
      <div className={styles.fullWidthGrid}>
        {/* Live Activity Log */}
        <div className={styles.activityLog}>
          <div className={styles.logHeader}>
            <p className={styles.panelTitle}>LIVE ACTIVITY LOG</p>
            <button className={styles.viewAll}>View all</button>
          </div>
          <table className={styles.logTable}>
            <thead>
              <tr>
                <th>TIME</th>
                <th>EVENT</th>
                <th>SYSTEM</th>
              </tr>
            </thead>
            <tbody>
              <tr data-system="Defender">
                <td><div className={styles.timeCol}><Clock size={14} color="#3b82f6" /> 10:24:15 AM</div></td>
                <td>
                  <div className={styles.eventCell}>
                    <span className={`${styles.statusDot} ${styles.dotBlue}`}></span>
                    <span>Defender analysis initiated</span>
                  </div>
                </td>
                <td><span className={styles.tagBlue}>Defender</span></td>
              </tr>
              <tr data-system="Defender">
                <td><div className={styles.timeCol}><Clock size={14} color="#3b82f6" /> 10:21:42 AM</div></td>
                <td>
                  <div className={styles.eventCell}>
                    <span className={`${styles.statusDot} ${styles.dotBlue}`}></span>
                    <span>High-risk transaction flagged (ID: TX-942)</span>
                  </div>
                </td>
                <td><span className={styles.tagBlue}>Defender</span></td>
              </tr>
              <tr data-system="Core">
                <td><div className={styles.timeCol}><Clock size={14} color="#94a3b8" /> 10:18:03 AM</div></td>
                <td>
                  <div className={styles.eventCell}>
                    <span className={`${styles.statusDot} ${styles.dotGray}`}></span>
                    <span>Batch 102 logs generated</span>
                  </div>
                </td>
                <td><span className={styles.tagGray}>Core</span></td>
              </tr>
              <tr data-system="Core">
                <td><div className={styles.timeCol}><Clock size={14} color="#94a3b8" /> 10:15:50 AM</div></td>
                <td>
                  <div className={styles.eventCell}>
                    <span className={`${styles.statusDot} ${styles.dotGray}`}></span>
                    <span>Scenario Alpha started</span>
                  </div>
                </td>
                <td><span className={styles.tagGray}>Core</span></td>
              </tr>
              <tr data-system="Core">
                <td><div className={styles.timeCol}><Clock size={14} color="#94a3b8" /> 10:12:11 AM</div></td>
                <td>
                  <div className={styles.eventCell}>
                    <span className={`${styles.statusDot} ${styles.dotGray}`}></span>
                    <span>System integrity check passed</span>
                  </div>
                </td>
                <td><span className={styles.tagGray}>Core</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const ShieldCheck = ({ size, color }: { size: number, color: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export default Dashboard;
