'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import styles from './Dashboard.module.css';
import {
  Bell,
  ChevronDown,
  ArrowUpRight,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { RoundSummary } from '@/lib/types';

const Dashboard = () => {
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await api.listRounds();
        if (!cancelled) {
          setRounds(res.rounds ?? []);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Load failed');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    const id = window.setInterval(load, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const activeRound = rounds.find((round) => round.status === 'RUNNING');
  const flaggedCount = rounds.filter((round) => round.verdict === 'FLAGGED').length;
  const bypassedCount = rounds.filter((round) => round.verdict === 'BYPASSED').length;
  const evaluatedRounds = rounds.filter((round) => round.verdict !== null);
  const evaluatedCount = evaluatedRounds.length;
  const detectionRate = evaluatedCount > 0
    ? Math.round((flaggedCount / evaluatedCount) * 100)
    : 0;
  const confidenceRounds = rounds.filter((round) => round.confidence !== null);
  const averageConfidence = confidenceRounds.length > 0
    ? Math.round(
        (confidenceRounds.reduce((sum, round) => sum + (round.confidence ?? 0), 0) /
          confidenceRounds.length) * 100
      )
    : 0;
  const activeProgress = activeRound
    ? Math.min(100, Math.round((activeRound.attempts / 3) * 100))
    : 0;
  const recentRounds = rounds.slice(0, 5);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1>Good morning, Admin</h1>
          <p>Monitor simulations, detection performance and system status in real time.</p>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.systemStatus}>
            <div className={styles.statusDot}></div>
            <span>{error ? 'Backend Offline' : loading ? 'Connecting...' : 'System Online'}</span>
          </div>
          <div className={styles.iconBtn}>
            <Bell size={20} />
            <span className={styles.badge}>{flaggedCount}</span>
          </div>
          <div className={styles.profile}>
            <div className={styles.avatar}>AD</div>
            <ChevronDown size={16} />
          </div>
        </div>
      </header>

      {error && (
        <div
          style={{
            background: '#fee2e2',
            color: '#991b1b',
            padding: '0.75rem 1rem',
            borderRadius: 8,
            marginBottom: '1rem',
            fontSize: 14,
          }}
        >
          {error}
        </div>
      )}

      <div className={styles.topStats}>
        <div className={styles.statCard}>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>ACTIVE SIMULATION</p>
            <h2 className={styles.statValue}>
              {activeRound ? activeRound.strategy?.strategyName ?? activeRound.roundId.slice(0, 8) : 'Idle'}
            </h2>
            <div className={styles.statStatus}>
              <div className={styles.statusDot}></div>
              <span>{activeRound ? `Running (attempt ${activeRound.attempts + 1})` : 'No active round'}</span>
            </div>
          </div>
          <div className={styles.progressCircle}>
            <svg width="80" height="80">
              <circle cx="40" cy="40" r="35" className={styles.circleBg} />
              <circle
                cx="40"
                cy="40"
                r="35"
                className={styles.circleFill}
                strokeDasharray="220"
                strokeDashoffset={220 - (220 * activeProgress) / 100}
              />
            </svg>
            <span className={styles.progressText}>{activeProgress}%</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>DETECTION RATE</p>
            <h2 className={styles.statValue}>{detectionRate}%</h2>
            <div className={styles.trend}>
              <ArrowUpRight size={16} color="#22c55e" />
              <span className={styles.trendValue}>{flaggedCount}/{evaluatedCount}</span>
            </div>
          </div>
          <div className={styles.progressBarWrapper}>
            <div className={styles.progressBar}>
              <div className={styles.progressFill} style={{ width: `${detectionRate}%` }}></div>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.arenaGrid}>
        <div className={styles.attackerCard}>
          <div className={styles.panelHeader}>
            <div className={styles.attackerIcon}>
              <AlertCircle size={20} color="#ef4444" />
            </div>
            <span className={styles.panelTitle}>ATTACKER AI</span>
          </div>

          <div className={styles.panelContent}>
            <div className={styles.progressSection}>
              <p>{activeRound ? `Strategy: ${activeRound.strategy?.type ?? 'N/A'}` : 'No active strategy'}</p>
              <span className={styles.percent}>{activeProgress}%</span>
              <div className={styles.progressBar}>
                <div className={styles.progressFillRed} style={{ width: `${activeProgress}%` }}></div>
              </div>
            </div>

            <button className={styles.actionBtn}>
              {activeRound ? `Risk: ${activeRound.strategy?.riskLevel ?? 'N/A'}` : 'Idle'}
            </button>

            <div className={styles.activityList}>
              <p className={styles.listTitle}>Strategy Steps</p>
              <ul>
                {(activeRound?.strategy?.steps ?? ['No active round']).slice(0, 4).map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className={styles.defenderCard}>
          <div className={styles.panelHeader}>
            <div className={styles.defenderIcon}>
              <ShieldCheck size={20} color="#22c55e" />
            </div>
            <span className={styles.panelTitle}>DEFENDER AI</span>
          </div>

          <div className={styles.defenderStats}>
            <div className={styles.defStatBoxRed}>
              <p>FLAGGED</p>
              <h3>{flaggedCount}</h3>
            </div>
            <div className={styles.defStatBoxBlue}>
              <p>BYPASSED</p>
              <h3>{bypassedCount}</h3>
            </div>
          </div>

          <div className={styles.confidenceSection}>
            <div className={styles.confidenceLabel}>
              <span>Detection Rate</span>
              <span className={styles.confidenceVal}>{detectionRate}%</span>
            </div>
            <div className={styles.progressBar}>
              <div className={styles.progressFillBlue} style={{ width: `${detectionRate}%` }}></div>
            </div>
          </div>

          <div className={styles.modelInfo}>
            <span>Model:</span>
            <div className={styles.modelTag}>
              {confidenceRounds.length > 0 ? `Avg confidence ${averageConfidence}%` : 'SageMaker LightGBM'}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.fullWidthGrid}>
        <div className={styles.activityLog}>
          <div className={styles.logHeader}>
            <p className={styles.panelTitle}>LIVE ACTIVITY LOG</p>
            <Link href="/history" className={styles.viewAll}>View all</Link>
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
              {recentRounds.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                    {loading ? 'Loading...' : 'No rounds yet. Start one in Scenario Lab.'}
                  </td>
                </tr>
              )}
              {recentRounds.map((round) => {
                const time = new Date(round.createdAt).toLocaleTimeString();
                const isDefender = round.verdict !== null;
                const dotClass = isDefender ? styles.dotBlue : styles.dotGray;
                const tagClass = isDefender ? styles.tagBlue : styles.tagGray;
                const event = round.verdict
                  ? `${round.verdict} - ${round.strategy?.type ?? 'unknown'} (${round.roundId.slice(0, 8)})`
                  : `${round.status} - ${round.strategy?.type ?? 'unknown'} (${round.roundId.slice(0, 8)})`;

                return (
                  <tr key={round.roundId} data-system={isDefender ? 'Defender' : 'Core'}>
                    <td>
                      <div className={styles.timeCol}>
                        <Clock size={14} color={isDefender ? '#3b82f6' : '#94a3b8'} /> {time}
                      </div>
                    </td>
                    <td>
                      <div className={styles.eventCell}>
                        <span className={`${styles.statusDot} ${dotClass}`}></span>
                        <span>{event}</span>
                      </div>
                    </td>
                    <td><span className={tagClass}>{isDefender ? 'Defender' : 'Core'}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const ShieldCheck = ({ size, color }: { size: number; color: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export default Dashboard;
