'use client';

import React, { useState, useEffect, useRef } from 'react';
import styles from './History.module.css';
import {
  FileText, Calendar, Search, ArrowRight, TrendingUp, TrendingDown,
  BarChart2, Download, X, CheckCircle2, FileCheck, ArrowUpRight, ArrowDownRight, Clock, Undo2, ShieldCheck
} from 'lucide-react';

export default function History() {
  const [policies, setPolicies] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [version, setVersion] = useState<'after' | 'before'>('after');
  const [showModal, setShowModal] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem('approvedPolicies');
    if (stored) {
      const parsed = JSON.parse(stored);
      setPolicies(parsed);
      if (parsed.length > 0) {
        setSelectedId(parsed[0].id);
      }
    }
  }, []);

  const activePolicy = policies.find(p => p.id === selectedId);

  const handleDownloadPdf = async () => {
    if (!reportRef.current) return;
    const html2pdf = (await import('html2pdf.js')).default;

    const element = reportRef.current;

    const opt = {
      margin: 0.5,
      filename: `Policy_Impact_Report_${activePolicy?.id}.pdf`,
      image: {
        type: 'jpeg' as const,
        quality: 0.98
      },
      html2canvas: {
        scale: 2
      },
      jsPDF: {
        unit: 'in' as const,
        format: 'letter' as const,
        orientation: 'portrait' as const
      }
    };

    html2pdf().set(opt).from(element).save();
  };

  return (
    <div className={styles.container}>
      {/* Header */}
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Policy History & Solutions</h1>
          <p className={styles.subtitle}>Review approved policies and their business impact reports.</p>
        </div>
      </header>

      <div className={styles.contentGrid}>
        {/* Sidebar List */}
        <div className={styles.sidebarList}>
          <div className={styles.listHeader}>
            Approved Policies ({policies.length})
          </div>
          <div className={styles.listContent}>
            {policies.length === 0 ? (
              <div className={styles.emptyState}>
                <FileCheck size={48} className={styles.emptyIcon} />
                <p>No policies approved yet.</p>
                <span style={{ fontSize: 13, marginTop: 8 }}>Go to Human Review to approve policies.</span>
              </div>
            ) : (
              policies.map(p => (
                <div
                  key={p.id}
                  className={`${styles.listItem} ${selectedId === p.id ? styles.listItemSelected : ''}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <div className={styles.itemTitle}>{p.title}</div>
                  <div className={styles.itemMeta}>
                    <span>{new Date(p.approvedAt).toLocaleDateString()}</span>
                    <span style={{ color: '#10b981', fontWeight: 600 }}>{p.roi} ROI</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Details View */}
        {activePolicy ? (
          <div className={styles.detailsCard}>
            <div className={styles.detailsHeader}>
              <div>
                <span className={styles.detailsBadge}>Approved on {new Date(activePolicy.approvedAt).toLocaleDateString()}</span>
                <h2 className={styles.detailsTitle}>{activePolicy.title}</h2>
                <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                  ID: {activePolicy.id.toUpperCase()} • Risk Score: {activePolicy.riskScore}
                </div>
              </div>
              <button className={styles.revertBtn} onClick={() => {
                if (!activePolicy) return;
                const existing = JSON.parse(localStorage.getItem('approvedPolicies') || '[]');
                const updated = existing.filter((p: any) => p.id !== activePolicy.id);
                localStorage.setItem('approvedPolicies', JSON.stringify(updated));
                setPolicies(updated);
                if (updated.length > 0) {
                  setSelectedId(updated[0].id);
                } else {
                  setSelectedId(null);
                }
              }}>
                <Undo2 size={16} /> Revert Policy
              </button>
            </div>

            <div className={styles.detailsContent}>
              {/* Version Toggle */}
              <div>
                <div className={styles.versionToggle}>
                  <button
                    className={`${styles.toggleBtn} ${version === 'before' ? styles.toggleBtnActive : ''}`}
                    onClick={() => setVersion('before')}
                  >
                    Previous Version (Before)
                  </button>
                  <button
                    className={`${styles.toggleBtn} ${version === 'after' ? styles.toggleBtnActive : ''}`}
                    onClick={() => setVersion('after')}
                  >
                    New Version (After)
                  </button>
                </div>

                {/* Dynamic Stats based on version */}
                <div className={styles.statsGrid}>
                  <div className={styles.statBox}>
                    <span className={styles.statLabel}>False Positive Rate</span>
                    <span className={styles.statValue}>{activePolicy[version].fpr}</span>
                    {version === 'after' && (
                      <span className={styles.statDiffGreen}>
                        <ArrowDownRight size={14} /> Improved from {activePolicy.before.fpr}
                      </span>
                    )}
                  </div>
                  <div className={styles.statBox}>
                    <span className={styles.statLabel}>Detection Rate</span>
                    <span className={styles.statValue}>{activePolicy[version].det}</span>
                    {version === 'after' && (
                      <span className={styles.statDiffGreen}>
                        <ArrowUpRight size={14} /> Improved from {activePolicy.before.det}
                      </span>
                    )}
                  </div>
                  <div className={styles.statBox}>
                    <span className={styles.statLabel}>Operational Cost</span>
                    <span className={styles.statValue}>{activePolicy[version].cost}</span>
                    {version === 'after' && (
                      <span className={styles.statDiffGreen}>
                        <ArrowDownRight size={14} /> Reduced from {activePolicy.before.cost}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Chart */}
              <div className={styles.chartSection}>
                <div className={styles.chartHeader}>
                  <span>Performance Metric Graph ({version === 'after' ? 'Optimized' : 'Baseline'})</span>
                  <div className={styles.chartLegend}>
                    <span><span className={styles.legendDot} style={{ background: version === 'after' ? '#22c55e' : '#ef4444' }}></span> Risk Exposure</span>
                  </div>
                </div>
                <div className={styles.chartContainer}>
                  <svg width="100%" height="100%" viewBox="-5 -5 310 130" preserveAspectRatio="none" style={{ overflow: 'visible' }}>
                    <defs>
                      <linearGradient id={`grad-history`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={version === 'after' ? '#22c55e' : '#ef4444'} stopOpacity="0.2" />
                        <stop offset="100%" stopColor={version === 'after' ? '#22c55e' : '#ef4444'} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {version === 'before' ? (
                      <>
                        <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42 L300,120 L0,120 Z" fill="url(#grad-history)" />
                        <path d="M0,40 Q30,45 50,50 T100,45 T150,55 T200,50 T250,45 T300,42" fill="none" stroke="#ef4444" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      </>
                    ) : (
                      <>
                        <path d={`${activePolicy.graphData} L300,120 L0,120 Z`} fill="url(#grad-history)" />
                        <path d={activePolicy.graphData} fill="none" stroke="#22c55e" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      </>
                    )}
                  </svg>
                </div>
              </div>

              {/* Impact Card */}
              <div className={styles.impactCard} onClick={() => setShowModal(true)}>
                <div className={styles.impactInfo}>
                  <h3>Generate Business Impact Analysis</h3>
                  <p>View full comparison report, ROI projection, and export as PDF proof of policy update.</p>
                </div>
                <div className={styles.impactAction}>
                  <FileText size={18} />
                  View Report
                  <ArrowRight size={18} />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.detailsCard} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <BarChart2 size={48} style={{ opacity: 0.5, marginBottom: 16 }} />
              <p>Select a policy to view history</p>
            </div>
          </div>
        )}
      </div>

      {/* Modal Overlay */}
      {showModal && activePolicy && (
        <div className={styles.modalOverlay} onClick={() => setShowModal(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Business Impact Analysis</h2>
              <button className={styles.closeBtn} onClick={() => setShowModal(false)}><X size={24} /></button>
            </div>

            <div className={styles.modalBody}>
              {/* Report Container to be exported to PDF */}
              <div ref={reportRef} className={styles.pdfReportContainer}>
                
                {/* Brand Header */}
                <div className={styles.brandHeader}>
                  <div className={styles.brandLogo}>
                    <ShieldCheck size={32} />
                    <span>DualMind Analytics</span>
                  </div>
                  <div className={styles.brandMeta}>
                    <div className={styles.brandMetaTitle}>Policy Impact Report</div>
                    <div className={styles.brandMetaDate}>Generated: {new Date().toLocaleDateString()}</div>
                  </div>
                </div>

                <div className={styles.reportContent}>
                  <div className={styles.reportTitleBlock}>
                    <h1>{activePolicy.title}</h1>
                    <span className={styles.reportBadge}>ID: {activePolicy.id.toUpperCase()}</span>
                    <span className={styles.reportBadge}>Risk Score: {activePolicy.riskScore}</span>
                  </div>

                  <div className={styles.reportSection}>
                    <h3>Executive Summary</h3>
                    <div className={styles.summaryBox}>
                      <p>
                        The implementation of the updated <strong>"{activePolicy.title}"</strong> policy provides substantial operational improvements.
                        By shifting from the baseline logic to the optimized AI model, the system successfully reduces false positives while increasing the overall detection rate.
                        This alignment not only fortifies security but directly reduces manual review overhead, justifying the <strong className={styles.textGreen}>{activePolicy.roi}</strong> return on investment over the analyzed period.
                      </p>
                    </div>
                  </div>

                  <div className={styles.reportSection}>
                    <h3>Policy Metrics Overview</h3>
                    <div className={styles.metricsGrid}>
                      <div className={styles.metricCard}>
                        <span className={styles.metricLabel}>Approval Date</span>
                        <span className={styles.metricVal}>{new Date(activePolicy.approvedAt).toLocaleDateString()}</span>
                      </div>
                      <div className={styles.metricCard}>
                        <span className={styles.metricLabel}>Projected ROI</span>
                        <span className={styles.metricValGreen}><TrendingUp size={16}/> {activePolicy.roi}</span>
                      </div>
                      <div className={styles.metricCard}>
                        <span className={styles.metricLabel}>Risk Decrease</span>
                        <span className={styles.metricValBlue}><TrendingDown size={16}/> {activePolicy.riskDecrease}</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.reportSection}>
                    <h3>Performance Comparison</h3>
                    <table className={styles.dataTable}>
                      <thead>
                        <tr>
                          <th>Metric</th>
                          <th>Previous Version</th>
                          <th>New Version</th>
                          <th>Net Impact</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>False Positive Rate</strong></td>
                          <td>{activePolicy.before.fpr}</td>
                          <td><span className={styles.textGreen}>{activePolicy.after.fpr}</span></td>
                          <td><span className={styles.badgeSuccess}><CheckCircle2 size={14}/> Improved</span></td>
                        </tr>
                        <tr>
                          <td><strong>Detection Rate</strong></td>
                          <td>{activePolicy.before.det}</td>
                          <td><span className={styles.textGreen}>{activePolicy.after.det}</span></td>
                          <td><span className={styles.badgeSuccess}><CheckCircle2 size={14}/> Improved</span></td>
                        </tr>
                        <tr>
                          <td><strong>Operational Cost</strong></td>
                          <td>{activePolicy.before.cost}</td>
                          <td><span className={styles.textBlue}>{activePolicy.after.cost}</span></td>
                          <td><span className={styles.badgeInfo}><TrendingDown size={14}/> Reduced</span></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            </div>

            <div className={styles.modalFooter}>
              <button className={styles.cancelBtn} onClick={() => setShowModal(false)}>Close</button>
              <button className={styles.downloadBtn} onClick={handleDownloadPdf}>
                <Download size={18} />
                Download as PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
