'use client';

import React, { useState, useEffect } from 'react';
import styles from './HumanReview.module.css';
import {
  Calendar,
  ChevronDown,
  Download,
  FileText,
  ShieldCheck,
  User,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  X
} from 'lucide-react';

const policies = [
  {
    id: 'pol-1',
    title: 'Velocity Threshold Adjustment for Cross-Border TX',
    decision: 'Flagged',
    riskScore: 87,
    time: '2m ago',
    timestamp: 2,
    roi: '+312%',
    riskDecrease: '-28%',
    before: { fpr: '4.2%', cost: '$165,000', det: '89.1%' },
    after: { fpr: '2.4%', cost: '$142,500', det: '94.7%' },
    graphData: 'M0,80 Q30,75 50,60 T100,50 T150,30 T200,40 T250,20 T300,10',
    color: '#22c55e'
  },
  {
    id: 'pol-2',
    title: 'New Payee Pattern Heuristics',
    decision: 'Watch',
    riskScore: 45,
    time: '5m ago',
    timestamp: 5,
    roi: '+145%',
    riskDecrease: '-15%',
    before: { fpr: '3.1%', cost: '$120,000', det: '91.0%' },
    after: { fpr: '2.8%', cost: '$110,000', det: '92.5%' },
    graphData: 'M0,60 Q30,65 50,55 T100,45 T150,50 T200,35 T250,40 T300,25',
    color: '#3b82f6'
  },
  {
    id: 'pol-3',
    title: 'Structuring Suspected Alert Tuning',
    decision: 'Flagged',
    riskScore: 76,
    time: '8m ago',
    timestamp: 8,
    roi: '+210%',
    riskDecrease: '-22%',
    before: { fpr: '5.5%', cost: '$190,000', det: '85.4%' },
    after: { fpr: '3.2%', cost: '$150,000', det: '91.2%' },
    graphData: 'M0,90 Q30,85 50,70 T100,55 T150,60 T200,40 T250,30 T300,15',
    color: '#22c55e'
  },
  {
    id: 'pol-4',
    title: 'E-wallet Layering Defense Rule',
    decision: 'Flagged',
    riskScore: 72,
    time: '12m ago',
    timestamp: 12,
    roi: '+405%',
    riskDecrease: '-35%',
    before: { fpr: '6.0%', cost: '$210,000', det: '82.0%' },
    after: { fpr: '2.1%', cost: '$135,000', det: '95.5%' },
    graphData: 'M0,100 Q30,90 50,70 T100,60 T150,40 T200,20 T250,15 T300,5',
    color: '#22c55e'
  },
  {
    id: 'pol-5',
    title: 'Mule Account Detection Upgrade',
    decision: 'Watch',
    riskScore: 38,
    time: '15m ago',
    timestamp: 15,
    roi: '+95%',
    riskDecrease: '-10%',
    before: { fpr: '2.5%', cost: '$95,000', det: '93.0%' },
    after: { fpr: '2.2%', cost: '$90,000', det: '94.1%' },
    graphData: 'M0,40 Q30,45 50,35 T100,30 T150,25 T200,30 T250,20 T300,15',
    color: '#3b82f6'
  }
];

const HumanReview = () => {
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'risk' | 'time'>('all');

  useEffect(() => {
    const existing = JSON.parse(localStorage.getItem('approvedPolicies') || '[]');
    const ids = existing.map((p: any) => p.id);
    setApprovedIds(ids);
    const pending = policies.filter(p => !ids.includes(p.id));
    if (pending.length > 0) {
      setSelectedPolicyId(pending[0].id);
    }
  }, []);

  const pendingPolicies = policies.filter(p => !approvedIds.includes(p.id));
  const activePolicy = pendingPolicies.find(p => p.id === selectedPolicyId) || null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 340;
    if (x >= 30 && x <= 330) {
      setHoverX(x);
    } else {
      setHoverX(null);
    }
  };

  const filteredPolicies = [...pendingPolicies].sort((a, b) => {
    if (filter === 'risk') return b.riskScore - a.riskScore;
    if (filter === 'time') return a.timestamp - b.timestamp;
    return 0;
  });

  const handleApprove = () => {
    if (typeof window !== 'undefined' && activePolicy) {
      const existing = JSON.parse(localStorage.getItem('approvedPolicies') || '[]');
      const isAlreadyApproved = existing.some((p: any) => p.id === activePolicy.id);

      if (!isAlreadyApproved) {
        const updated = [...existing, { ...activePolicy, approvedAt: new Date().toISOString() }];
        localStorage.setItem('approvedPolicies', JSON.stringify(updated));

        const newApprovedIds = [...approvedIds, activePolicy.id];
        setApprovedIds(newApprovedIds);

        const remaining = policies.filter(p => !newApprovedIds.includes(p.id));
        if (remaining.length > 0) {
          setSelectedPolicyId(remaining[0].id);
        } else {
          setSelectedPolicyId('');
        }
      }

      setShowToast(true);
      setIsModalOpen(false);
      setTimeout(() => setShowToast(false), 3000);
    }
  };

  return (
    <div className={styles.container}>
      {/* ... header and stats ... */}
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Human Review</h1>
          <p className={styles.subtitle}>Review and validate AI decisions with integrated business impact insights.</p>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.actionBtn}>
            <Calendar size={16} color="#64748b" />
            <span>May 10 - May 17, 2024</span>
            <ChevronDown size={16} color="#64748b" />
          </button>
          <button className={styles.actionBtn}>
            <Download size={16} color="#64748b" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Stats Row */}
      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconBlue}`}>
            <FileText size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Cases Reviewed</p>
            <h3 className={styles.statValue}>1,248</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}><ArrowUpRight size={14} /> 23.5%</span>
              <span>vs last 7 days</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconGreen}`}>
            <ShieldCheck size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>AI Detection Rate</p>
            <h3 className={styles.statValue}>94.7%</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}><ArrowUpRight size={14} /> 5.3%</span>
              <span>vs last 7 days</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconPurple}`}>
            <User size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Human Override Rate</p>
            <h3 className={styles.statValue}>8.6%</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}><ArrowDownRight size={14} /> 1.2%</span>
              <span>vs last 7 days</span>
            </div>
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={`${styles.statIconWrap} ${styles.iconOrange}`}>
            <Clock size={24} />
          </div>
          <div className={styles.statInfo}>
            <p className={styles.statLabel}>Avg Review Time</p>
            <h3 className={styles.statValue}>3m 42s</h3>
            <div className={styles.statTrend}>
              <span className={styles.trendGreen}><ArrowDownRight size={14} /> 12.4%</span>
              <span>vs last 7 days</span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Grid */}
      <div className={styles.middleGridFull}>
        {/* Left Column: Review Queue + Agreement */}
        <div className={styles.leftColumn}>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderTitle}>
                Review Queue
                <span className={styles.badgePending}>{policies.length} Pending</span>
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
                  {filteredPolicies.length === 0 ? (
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

          {/* Agreement Card */}
          <div className={styles.agreementCard}>
            <div className={styles.agreementTitle}>AI vs Human Decision Agreement</div>
            <div className={styles.agreementContent}>
              <div className={styles.donutContainer}>
                <svg viewBox="0 0 100 100" className={styles.donutSvg}>
                  <circle cx="50" cy="50" r="40" fill="none" stroke="#f1f5f9" strokeWidth="16" />
                  <circle cx="50" cy="50" r="40" fill="none" stroke="#22c55e" strokeWidth="16" strokeDasharray="251.2" strokeDashoffset={251.2 * (1 - 0.82)} />
                  <circle cx="50" cy="50" r="40" fill="none" stroke="#f97316" strokeWidth="16" strokeDasharray="251.2" strokeDashoffset={251.2 * (1 - 0.11)} transform="rotate(295 50 50)" />
                  <circle cx="50" cy="50" r="40" fill="none" stroke="#ef4444" strokeWidth="16" strokeDasharray="251.2" strokeDashoffset={251.2 * (1 - 0.07)} transform="rotate(334 50 50)" />
                </svg>
                <div className={styles.donutCenter}>
                  <div className={styles.donutNumber}>1,248</div>
                  <div className={styles.donutLabel}>Total Reviews</div>
                </div>
              </div>

              <div className={styles.legendList}>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#22c55e' }}></div>
                  <span className={styles.legendLabel}>Agree with AI</span>
                  <span className={styles.legendVal}>1,024</span>
                  <span className={styles.legendPct}>(82.1%)</span>
                </div>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#f97316' }}></div>
                  <span className={styles.legendLabel}>Override - Correct</span>
                  <span className={styles.legendVal}>135</span>
                  <span className={styles.legendPct}>(10.8%)</span>
                </div>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#ef4444' }}></div>
                  <span className={styles.legendLabel}>Override - Incorrect</span>
                  <span className={styles.legendVal}>89</span>
                  <span className={styles.legendPct}>(7.1%)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Overlay for Impact Analysis */}
      {isModalOpen && activePolicy && (
        <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div className={styles.modalTitle}>Business Impact Analysis</div>
              <button className={styles.closeBtn} onClick={() => setIsModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className={styles.impactContent}>

              <div className={styles.impactTitleBlock}>
                <h3 className={styles.activePolicyTitle}>{activePolicy.title}</h3>
                <p className={styles.impactSubtitle}>Projected impact across 30-day window</p>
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

                  {/* Axes */}
                  <line x1="30" y1="10" x2="30" y2="120" className={styles.axisLine} /> {/* Y Axis */}
                  <line x1="30" y1="120" x2="330" y2="120" className={styles.axisLine} /> {/* X Axis */}

                  {/* Y Labels */}
                  <text x="22" y="15" className={styles.axisLabel} textAnchor="end">High</text>
                  <text x="22" y="120" className={styles.axisLabel} textAnchor="end">Low</text>
                  <text x="10" y="70" className={styles.axisLabel} transform="rotate(-90, 10, 70)" textAnchor="middle">Risk</text>

                  {/* X Labels */}
                  <text x="30" y="135" className={styles.axisLabel} textAnchor="middle">Day 0</text>
                  <text x="330" y="135" className={styles.axisLabel} textAnchor="middle">Day 30</text>

                  {/* Graph Data - Transformed to fit axes (shifted x+30, scaled) */}
                  <g transform="translate(30, 10) scale(1, 0.9)">
                    {/* Before (baseline) - red area */}
                    <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42 L300,120 L0,120 Z" fill={`url(#grad-before-${activePolicy.id})`} />
                    <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="6 4" />

                    {/* After (improved) - green area */}
                    <path d={`${activePolicy.graphData} L300,120 L0,120 Z`} fill={`url(#grad-after-${activePolicy.id})`} />
                    <path d={activePolicy.graphData} fill="none" stroke="#22c55e" strokeWidth="2.5" />
                  </g>

                  {/* Hover Tooltip */}
                  {hoverX !== null && (
                    <>
                      <line x1={hoverX} y1="10" x2={hoverX} y2="120" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
                      <rect x={hoverX + 5 > 240 ? hoverX - 105 : hoverX + 5} y="20" width="100" height="45" rx="4" fill="white" stroke="#e2e8f0" strokeWidth="1" />
                      <text x={hoverX + 10 > 240 ? hoverX - 100 : hoverX + 10} y="38" fontSize="10" fontWeight="600" fill="#64748b">Before: <tspan fill="#ef4444">48.2</tspan></text>
                      <text x={hoverX + 10 > 240 ? hoverX - 100 : hoverX + 10} y="54" fontSize="10" fontWeight="600" fill="#64748b">After: <tspan fill="#22c55e">12.5</tspan></text>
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
                <button className={styles.approveBtn} onClick={handleApprove}>Approve Policy Change</button>
              </div>

            </div>
          </div>
        </div>
      )}

      {showToast && (
        <div className={styles.toast}>
          <CheckCircle2 size={20} />
          <span>Policy approved and saved to Policy History!</span>
        </div>
      )}
    </div>
  );
};

export default HumanReview;