'use client';

import React, { useEffect, useState } from 'react';
import styles from './HumanReview.module.css';
import {
  Calendar,
  ChevronDown,
  ShieldCheck,
  User,
  Clock,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  X,
  FileText,
} from 'lucide-react';
import { api } from '@/lib/api';
import { approvePolicyId, getApprovedPolicyIds } from '@/lib/approvals';
import type { RoundSummary } from '@/lib/types';

interface PolicyView {
  id: string;
  title: string;
  decision: 'Flagged' | 'Bypassed';
  riskScore: number;
  confidence: number;
  time: string;
  timestamp: number;
  roi: string;
  riskDecrease: string;
  before: { fpr: string; cost: string; det: string };
  after: { fpr: string; cost: string; det: string };
  graphData: string;
}

function relTime(iso: string): { label: string; minutes: number } {
  const ts = new Date(iso).getTime();
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));

  if (mins < 1) return { label: 'just now', minutes: 0 };
  if (mins < 60) return { label: `${mins}m ago`, minutes: mins };

  const hrs = Math.floor(mins / 60);
  return { label: `${hrs}h ago`, minutes: mins };
}

function roundToPolicy(round: RoundSummary): PolicyView {
  const confidence = round.confidence ?? 0.5;
  const relative = relTime(round.createdAt);

  return {
    id: round.roundId,
    title: round.strategy?.strategyName ?? `Round ${round.roundId.slice(0, 8)}`,
    decision: round.verdict === 'FLAGGED' ? 'Flagged' : 'Bypassed',
    riskScore: Math.round(confidence * 100),
    confidence,
    time: relative.label,
    timestamp: relative.minutes,
    roi: `+${Math.round(confidence * 300)}%`,
    riskDecrease: `-${Math.round(confidence * 35)}%`,
    before: { fpr: '4.2%', cost: '$165,000', det: '89.1%' },
    after: {
      fpr: `${(4.2 - confidence * 2).toFixed(1)}%`,
      cost: '$142,500',
      det: `${(89 + confidence * 8).toFixed(1)}%`,
    },
    graphData: 'M0,80 Q30,75 50,60 T100,50 T150,30 T200,40 T250,20 T300,10',
  };
}

function formatQueueAge(policies: PolicyView[]): string {
  if (policies.length === 0) return '0m';

  const avgMinutes = Math.round(
    policies.reduce((sum, policy) => sum + policy.timestamp, 0) / policies.length
  );

  if (avgMinutes < 60) return `${avgMinutes}m`;

  return `${Math.round(avgMinutes / 60)}h`;
}

export default function HumanReview() {
  const [policies, setPolicies] = useState<PolicyView[]>([]);
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'risk' | 'time'>('all');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await api.listRounds();
        const approved = getApprovedPolicyIds();
        const evaluatedPolicies = (res.rounds ?? [])
          .filter((round) => round.verdict !== null)
          .map(roundToPolicy);

        if (cancelled) return;

        setApprovedIds(approved);
        setPolicies(evaluatedPolicies);

        const pending = evaluatedPolicies.filter((policy) => !approved.includes(policy.id));
        setSelectedPolicyId(pending[0]?.id ?? '');
        setError(null);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    const intervalId = window.setInterval(load, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  const pendingPolicies = policies.filter((policy) => !approvedIds.includes(policy.id));
  const activePolicy = pendingPolicies.find((policy) => policy.id === selectedPolicyId) || null;

  const filteredPolicies = [...pendingPolicies].sort((a, b) => {
    if (filter === 'risk') return b.riskScore - a.riskScore;
    if (filter === 'time') return a.timestamp - b.timestamp;
    return 0;
  });

  const totalReviewed = policies.length;
  const flaggedCount = policies.filter((policy) => policy.decision === 'Flagged').length;
  const bypassedCount = policies.filter((policy) => policy.decision === 'Bypassed').length;
  const detectionRate = totalReviewed > 0 ? Math.round((flaggedCount / totalReviewed) * 100) : 0;
  const averageConfidence = totalReviewed > 0
    ? Math.round((policies.reduce((sum, policy) => sum + policy.confidence, 0) / totalReviewed) * 100)
    : 0;
  const queueAge = formatQueueAge(pendingPolicies);

  const compositionTotal = Math.max(totalReviewed, 1);
  const approvedCount = approvedIds.length;
  const approvedFraction = approvedCount / compositionTotal;
  const flaggedPendingFraction = flaggedCount > 0 ? pendingPolicies.filter((policy) => policy.decision === 'Flagged').length / compositionTotal : 0;
  const bypassedPendingFraction = bypassedCount > 0 ? pendingPolicies.filter((policy) => policy.decision === 'Bypassed').length / compositionTotal : 0;
  const circumference = 251.2;

  const handleMouseMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 340;
    setHoverX(x >= 30 && x <= 330 ? x : null);
  };

  const handleApprove = () => {
    if (!activePolicy) return;

    const updatedIds = approvePolicyId(activePolicy.id);
    setApprovedIds(updatedIds);

    const remaining = policies.filter((policy) => !updatedIds.includes(policy.id));
    setSelectedPolicyId(remaining[0]?.id ?? '');
    setShowToast(true);
    setIsModalOpen(false);
    window.setTimeout(() => setShowToast(false), 3000);
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Human Review</h1>
          <p className={styles.subtitle}>Review live backend decisions before promoting them into policy history.</p>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.actionBtn}>
            <Calendar size={16} color="#64748b" />
            <span>{loading ? 'Loading queue...' : `${totalReviewed} evaluated rounds`}</span>
            <ChevronDown size={16} color="#64748b" />
          </button>
          <button className={styles.actionBtn}>
            <Clock size={16} color="#64748b" />
            <span>Auto-refresh every 15s</span>
          </button>
        </div>
      </header>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: '#fef2f2', color: '#991b1b' }}>
          {error}
        </div>
      )}

      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconBlue}`}>
            <FileText size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Cases Reviewed</p>
            <h3 className={styles.statValue}>{totalReviewed}</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}>{pendingPolicies.length} pending</span>
              <span>live queue</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconGreen}`}>
            <ShieldCheck size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Flagged Rate</p>
            <h3 className={styles.statValue}>{detectionRate}%</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}>{flaggedCount} flagged</span>
              <span>of evaluated rounds</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconPurple}`}>
            <User size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Approved Policies</p>
            <h3 className={styles.statValue}>{approvedCount}</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}>{averageConfidence}% avg confidence</span>
              <span>saved to history</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconOrange}`}>
            <Clock size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Avg Queue Age</p>
            <h3 className={styles.statValue}>{queueAge}</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}>{pendingPolicies.length}</span>
              <span>rounds awaiting review</span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.middleGridFull}>
        <div className={styles.leftColumn}>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderTitle}>
                Review Queue
                <span className={styles.badgePending}>{pendingPolicies.length} Pending</span>
              </div>
              <div className={styles.filterGroup}>
                <button
                  className={`${styles.filterBtn} ${filter === 'risk' ? styles.filterActive : ''}`}
                  onClick={() => setFilter(filter === 'risk' ? 'all' : 'risk')}
                >
                  <TrendingUp size={14} /> Risk
                </button>
                <button
                  className={`${styles.filterBtn} ${filter === 'time' ? styles.filterActive : ''}`}
                  onClick={() => setFilter(filter === 'time' ? 'all' : 'time')}
                >
                  <Clock size={14} /> Time
                </button>
              </div>
            </div>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Policy Update</th>
                    <th>AI Decision</th>
                    <th>Risk Score</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                        Loading review queue...
                      </td>
                    </tr>
                  ) : filteredPolicies.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                        No pending policies to review.
                      </td>
                    </tr>
                  ) : (
                    filteredPolicies.map((policy) => (
                      <tr
                        key={policy.id}
                        className={`${styles.tableRow} ${selectedPolicyId === policy.id ? styles.activeRow : ''}`}
                        onClick={() => {
                          setSelectedPolicyId(policy.id);
                          setIsModalOpen(true);
                        }}
                      >
                        <td className={styles.policyTitleCell}>{policy.title}</td>
                        <td>
                          <span className={policy.decision === 'Flagged' ? styles.tagFlagged : styles.tagWatch}>
                            {policy.decision}
                          </span>
                        </td>
                        <td>
                          <span
                            className={
                              policy.riskScore >= 70
                                ? styles.scoreHigh
                                : policy.riskScore >= 40
                                  ? styles.scoreMed
                                  : styles.scoreLow
                            }
                          >
                            {policy.riskScore}
                          </span>
                        </td>
                        <td className={styles.timeText}>{policy.time}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.agreementCard}>
            <div className={styles.agreementTitle}>Review Queue Composition</div>
            <div className={styles.agreementContent}>
              <div className={styles.donutContainer}>
                <svg viewBox="0 0 100 100" className={styles.donutSvg}>
                  <circle cx="50" cy="50" r="40" fill="none" stroke="#f1f5f9" strokeWidth="16" />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="16"
                    strokeDasharray={`${circumference * approvedFraction} ${circumference}`}
                    strokeDashoffset="0"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="16"
                    strokeDasharray={`${circumference * flaggedPendingFraction} ${circumference}`}
                    strokeDashoffset={-circumference * approvedFraction}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="16"
                    strokeDasharray={`${circumference * bypassedPendingFraction} ${circumference}`}
                    strokeDashoffset={-circumference * (approvedFraction + flaggedPendingFraction)}
                  />
                </svg>
                <div className={styles.donutCenter}>
                  <div className={styles.donutNumber}>{totalReviewed}</div>
                  <div className={styles.donutLabel}>Evaluated Rounds</div>
                </div>
              </div>

              <div className={styles.legendList}>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#22c55e' }}></div>
                  <span className={styles.legendLabel}>Approved</span>
                  <span className={styles.legendVal}>{approvedCount}</span>
                  <span className={styles.legendPct}>({Math.round(approvedFraction * 100)}%)</span>
                </div>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#f97316' }}></div>
                  <span className={styles.legendLabel}>Pending Flagged</span>
                  <span className={styles.legendVal}>{pendingPolicies.filter((policy) => policy.decision === 'Flagged').length}</span>
                  <span className={styles.legendPct}>({Math.round(flaggedPendingFraction * 100)}%)</span>
                </div>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#3b82f6' }}></div>
                  <span className={styles.legendLabel}>Pending Bypassed</span>
                  <span className={styles.legendVal}>{pendingPolicies.filter((policy) => policy.decision === 'Bypassed').length}</span>
                  <span className={styles.legendPct}>({Math.round(bypassedPendingFraction * 100)}%)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isModalOpen && activePolicy && (
        <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
          <div className={styles.modalContent} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div className={styles.modalTitle}>Business Impact Analysis</div>
              <button className={styles.closeBtn} onClick={() => setIsModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className={styles.impactContent}>
              <div className={styles.impactTitleBlock}>
                <h3 className={styles.activePolicyTitle}>{activePolicy.title}</h3>
                <p className={styles.impactSubtitle}>Projected impact across a 30-day window</p>
              </div>

              <div className={styles.impactHighlights}>
                <div className={styles.highlightBox}>
                  <TrendingUp size={18} color="#22c55e" />
                  <div className={styles.highlightText}>
                    <span className={styles.highlightLabel}>Projected ROI</span>
                    <span className={styles.highlightValueGreen}>{activePolicy.roi}</span>
                  </div>
                </div>
                <div className={styles.highlightBox}>
                  <TrendingDown size={18} color="#3b82f6" />
                  <div className={styles.highlightText}>
                    <span className={styles.highlightLabel}>Risk Decrease</span>
                    <span className={styles.highlightValueBlue}>{activePolicy.riskDecrease}</span>
                  </div>
                </div>
              </div>

              <div className={styles.graphContainer}>
                <div className={styles.graphHeader}>
                  <span>Risk Exposure Curve</span>
                  <div className={styles.graphLegend}>
                    <span className={styles.legendIndicator}>
                      <span className={styles.legendLineBefore}></span> Before
                    </span>
                    <span className={styles.legendIndicator}>
                      <span className={styles.legendLineAfter}></span> After
                    </span>
                  </div>
                </div>
                <svg
                  className={styles.fullGraph}
                  viewBox="0 0 340 150"
                  preserveAspectRatio="xMidYMid meet"
                  onMouseMove={handleMouseMove}
                  onMouseLeave={() => setHoverX(null)}
                >
                  <defs>
                    <linearGradient id={`grad-after-${activePolicy.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22c55e" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id={`grad-before-${activePolicy.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  <line x1="30" y1="10" x2="30" y2="120" className={styles.axisLine} />
                  <line x1="30" y1="120" x2="330" y2="120" className={styles.axisLine} />

                  <text x="22" y="15" className={styles.axisLabel} textAnchor="end">High</text>
                  <text x="22" y="120" className={styles.axisLabel} textAnchor="end">Low</text>
                  <text x="10" y="70" className={styles.axisLabel} transform="rotate(-90, 10, 70)" textAnchor="middle">Risk</text>
                  <text x="30" y="135" className={styles.axisLabel} textAnchor="middle">Day 0</text>
                  <text x="330" y="135" className={styles.axisLabel} textAnchor="middle">Day 30</text>

                  <g transform="translate(30, 10) scale(1, 0.9)">
                    <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42 L300,120 L0,120 Z" fill={`url(#grad-before-${activePolicy.id})`} />
                    <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="6 4" />
                    <path d={`${activePolicy.graphData} L300,120 L0,120 Z`} fill={`url(#grad-after-${activePolicy.id})`} />
                    <path d={activePolicy.graphData} fill="none" stroke="#22c55e" strokeWidth="2.5" />
                  </g>

                  {hoverX !== null && (
                    <>
                      <line x1={hoverX} y1="10" x2={hoverX} y2="120" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
                      <rect x={hoverX + 5 > 240 ? hoverX - 105 : hoverX + 5} y="20" width="100" height="45" rx="4" fill="white" stroke="#e2e8f0" strokeWidth="1" />
                      <text x={hoverX + 10 > 240 ? hoverX - 100 : hoverX + 10} y="38" fontSize="10" fontWeight="600" fill="#64748b">
                        Before: <tspan fill="#ef4444">{activePolicy.before.det}</tspan>
                      </text>
                      <text x={hoverX + 10 > 240 ? hoverX - 100 : hoverX + 10} y="54" fontSize="10" fontWeight="600" fill="#64748b">
                        After: <tspan fill="#22c55e">{activePolicy.after.det}</tspan>
                      </text>
                    </>
                  )}
                </svg>
              </div>

              <div className={styles.comparisonGrid}>
                <div className={styles.compRowHeader}>
                  <span>Metric</span>
                  <span>Before</span>
                  <span>After</span>
                </div>
                <div className={styles.compRow}>
                  <span className={styles.compLabel}>False Positive Rate</span>
                  <span className={styles.compBefore}>{activePolicy.before.fpr}</span>
                  <span className={styles.compAfter}>{activePolicy.after.fpr}</span>
                </div>
                <div className={styles.compRow}>
                  <span className={styles.compLabel}>Operational Cost</span>
                  <span className={styles.compBefore}>{activePolicy.before.cost}</span>
                  <span className={styles.compAfter}>{activePolicy.after.cost}</span>
                </div>
                <div className={styles.compRow}>
                  <span className={styles.compLabel}>Detection Rate</span>
                  <span className={styles.compBefore}>{activePolicy.before.det}</span>
                  <span className={styles.compAfter}>{activePolicy.after.det}</span>
                </div>
              </div>

              <div className={styles.approvalAction}>
                <button className={styles.approveBtn} onClick={handleApprove}>
                  <CheckCircle2 size={18} />
                  Approve Policy Change
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showToast && (
        <div className={styles.toast}>
          <CheckCircle2 size={20} />
          <span>Policy approved and saved to Policy History.</span>
        </div>
      )}
    </div>
  );
}
