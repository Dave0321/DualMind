'use client';

import React, { useState, useEffect, useRef } from 'react';
import styles from './ScenarioLab.module.css';
import {
  CheckCircle2,
  XCircle,
  Shield,
  AlertTriangle,
  ArrowRight,
  Activity,
  Globe,
  Zap,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';

/* ─── data ─── */
const chatMessages = [
  { from: 'A', text: "I'd like to explore a strategy where an attacker uses synthetic identities to open multiple e-wallet accounts, then performs rapid micro-transfers between them to disguise the origin of funds." },
  { from: 'B', text: "That's plausible. Current KYC on e-wallets often has weak identity verification for low-tier accounts. But how would the attacker avoid velocity checks?" },
  { from: 'A', text: "By spacing transactions across 48-hour windows and rotating through 15+ mule wallets in different regions — Southeast Asia, then Europe — to exploit timezone-based monitoring gaps." },
  { from: 'B', text: "Interesting. I'd add a layer: the attacker converts to stablecoins midway through the chain, which resets the fiat-tracking logic most banks use. That makes the trail much harder to follow." },
  { from: 'A', text: "Agreed. Final strategy: Cross-region micro-layering with mid-chain crypto conversion. Let's lock this in." },
];

const transactionLog = [
  { id: 'TX-4021', from: 'Wallet-KL07', to: 'Wallet-EU22', amount: 'RM 480.00', region: 'MY → DE', risk: 'High' },
  { id: 'TX-4022', from: 'Wallet-SG03', to: 'Wallet-UK18', amount: 'RM 120.50', region: 'SG → GB', risk: 'Medium' },
  { id: 'TX-4023', from: 'Wallet-KL12', to: 'Wallet-JP05', amount: 'RM 95.00', region: 'MY → JP', risk: 'Low' },
  { id: 'TX-4024', from: 'Wallet-TH09', to: 'Wallet-EU22', amount: 'RM 310.00', region: 'TH → DE', risk: 'High' },
  { id: 'TX-4025', from: 'Wallet-KL07', to: 'Wallet-SG03', amount: 'RM 55.20', region: 'MY → SG', risk: 'Low' },
  { id: 'TX-4026', from: 'Wallet-ID14', to: 'Wallet-UK18', amount: 'RM 890.00', region: 'ID → GB', risk: 'High' },
];

/* ─── Attacker transactions for the battle arena ─── */
interface BattleTx {
  id: string;
  risk: 'low' | 'medium' | 'high';
  y: number;           // vertical lane (0-4)
  delay: number;       // animation delay in seconds
  detected: boolean;   // will the defender catch it?
}

const round1Txs: BattleTx[] = [
  { id: 'TX-A1', risk: 'high',   y: 0, delay: 0,   detected: false },
  { id: 'TX-A2', risk: 'medium', y: 1, delay: 0.4, detected: true },
  { id: 'TX-A3', risk: 'low',    y: 2, delay: 0.9, detected: true },
  { id: 'TX-A4', risk: 'high',   y: 3, delay: 1.3, detected: false },
  { id: 'TX-A5', risk: 'medium', y: 4, delay: 1.7, detected: true },
  { id: 'TX-A6', risk: 'high',   y: 1, delay: 2.2, detected: false },
  { id: 'TX-A7', risk: 'low',    y: 3, delay: 2.6, detected: true },
  { id: 'TX-A8', risk: 'high',   y: 0, delay: 3.0, detected: true },
];

const round2Txs: BattleTx[] = [
  { id: 'TX-B1', risk: 'high',   y: 0, delay: 0,   detected: true },
  { id: 'TX-B2', risk: 'high',   y: 1, delay: 0.4, detected: true },
  { id: 'TX-B3', risk: 'medium', y: 2, delay: 0.8, detected: true },
  { id: 'TX-B4', risk: 'high',   y: 3, delay: 1.2, detected: true },
  { id: 'TX-B5', risk: 'low',    y: 4, delay: 1.6, detected: true },
  { id: 'TX-B6', risk: 'high',   y: 1, delay: 2.0, detected: true },
  { id: 'TX-B7', risk: 'medium', y: 3, delay: 2.4, detected: true },
  { id: 'TX-B8', risk: 'high',   y: 0, delay: 2.8, detected: true },
];

/* ─── Typewriter Component ─── */
const Typewriter = ({ text, speed = 30, onComplete }: { text: string, speed?: number, onComplete?: () => void }) => {
  const [displayedText, setDisplayedText] = useState('');
  
  useEffect(() => {
    let index = 0;
    const interval = setInterval(() => {
      index++;
      setDisplayedText(text.substring(0, index));
      if (index >= text.length) {
        clearInterval(interval);
        if (onComplete) onComplete();
      }
    }, speed);
    return () => clearInterval(interval);
  }, [text, speed, onComplete]);

  return (
    <span>
      {displayedText}
      {displayedText.length < text.length && <span className={styles.cursor}></span>}
    </span>
  );
};

/* ─── component ─── */
export default function ScenarioLab() {
  // phase control
  const [phase, setPhase] = useState<'chat' | 'globe' | 'table' | 'battle1' | 'policy' | 'battle2' | 'success'>('chat');
  const [chatIndex, setChatIndex] = useState(0);
  const [isTyping, setIsTyping] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [scenarioLocked, setScenarioLocked] = useState(false);
  const [globeReady, setGlobeReady] = useState(false);
  const [tableVisible, setTableVisible] = useState(false);
  const [battlePhase, setBattlePhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [round1Results, setRound1Results] = useState<('pending' | 'detected' | 'missed')[]>(Array(round1Txs.length).fill('pending'));
  const [round2Results, setRound2Results] = useState<('pending' | 'detected' | 'missed')[]>(Array(round2Txs.length).fill('pending'));
  
  const containerRef = useRef<HTMLDivElement>(null);
  
  /* Phase 1: Chat auto-advance */
  useEffect(() => {
    if (phase !== 'chat') return;
    if (chatIndex >= chatMessages.length) {
      if (!isGenerating) {
        const timer = setTimeout(() => setScenarioLocked(true), 800);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (!isGenerating) {
      setIsTyping(true);
      const typingTimer = setTimeout(() => {
        setIsTyping(false);
        setIsGenerating(true);
        setChatIndex(prev => prev + 1);
      }, 1500);
      return () => clearTimeout(typingTimer);
    }
  }, [chatIndex, phase, isGenerating]);

  const handleTypewriterComplete = () => {
    setIsGenerating(false);
  };

  /* Auto-advance from chat → globe */
  useEffect(() => {
    if (!scenarioLocked) return;
    const timer = setTimeout(() => setPhase('globe'), 1500);
    return () => clearTimeout(timer);
  }, [scenarioLocked]);

  /* Globe → table */
  useEffect(() => {
    if (phase !== 'globe') return;
    const t1 = setTimeout(() => setGlobeReady(true), 500);
    const t2 = setTimeout(() => setTableVisible(true), 3500);
    const t3 = setTimeout(() => setPhase('table'), 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [phase]);

  /* table → battle1 */
  useEffect(() => {
    if (phase !== 'table') return;
    const t = setTimeout(() => {
      setPhase('battle1');
      setBattlePhase('running');
    }, 3000);
    return () => clearTimeout(t);
  }, [phase]);

  /* battle1 results */
  useEffect(() => {
    if (phase !== 'battle1' || battlePhase !== 'running') return;
    round1Txs.forEach((tx, i) => {
      setTimeout(() => {
        setRound1Results(prev => {
          const next = [...prev];
          next[i] = tx.detected ? 'detected' : 'missed';
          return next;
        });
      }, (tx.delay + 4) * 1000);
    });
    const t = setTimeout(() => {
      setBattlePhase('done');
      setTimeout(() => setPhase('policy'), 1500);
    }, 8000);
    return () => clearTimeout(t);
  }, [phase, battlePhase]);

  /* policy → battle2 auto-start handled by button */
  
  /* battle2 results */
  useEffect(() => {
    if (phase !== 'battle2' || battlePhase !== 'running') return;
    round2Txs.forEach((tx, i) => {
      setTimeout(() => {
        setRound2Results(prev => {
          const next = [...prev];
          next[i] = tx.detected ? 'detected' : 'missed';
          return next;
        });
      }, (tx.delay + 4) * 1000);
    });
    const t = setTimeout(() => {
      setBattlePhase('done');
      setTimeout(() => setPhase('success'), 1500);
    }, 8000);
    return () => clearTimeout(t);
  }, [phase, battlePhase]);

  const startRetest = () => {
    setBattlePhase('running');
    setPhase('battle2');
  };

  const chatBoxRef = useRef<HTMLDivElement>(null);

  /* Scroll chat to bottom */
  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [chatIndex, isGenerating]);

  const phaseOrder = ['chat', 'globe', 'table', 'battle1', 'policy', 'battle2', 'success'];
  const isPhaseActive = (p: string) => phaseOrder.indexOf(phase) >= phaseOrder.indexOf(p);

  return (
    <div className={styles.container} ref={containerRef}>
      <header className={styles.header}>
        <h1>Scenario Lab</h1>
        <p>Adversarial simulation workflow — watch the AI agents collaborate and compete in real time.</p>
      </header>

      {/* ────────────── STEP 1: CHAT ────────────── */}
      <section className={`${styles.section} ${styles.visible}`}>
        <div className={styles.sectionTag}>
          <span className={styles.tagNum}>1</span>
          <span>Scenario Discussion</span>
        </div>

        <div className={styles.chatBox} ref={chatBoxRef}>
          {chatMessages.slice(0, chatIndex).map((msg, i) => (
            <div key={i} className={msg.from === 'A' ? styles.msgA : styles.msgB}>
              <div className={msg.from === 'A' ? styles.avatarA : styles.avatarB}>
                {msg.from === 'A' ? 'A' : 'B'}
              </div>
              <div className={styles.msgContent}>
                <div className={msg.from === 'A' ? styles.nameA : styles.nameB}>
                  {msg.from === 'A' ? 'LLM A — Innovator' : 'LLM B — Validator'}
                </div>
                <div className={msg.from === 'A' ? styles.bubbleA : styles.bubbleB}>
                  {i === chatIndex - 1 && isGenerating ? (
                    <Typewriter text={msg.text} onComplete={handleTypewriterComplete} />
                  ) : (
                    msg.text
                  )}
                </div>
              </div>
            </div>
          ))}
          {isTyping && chatIndex < chatMessages.length && (
            <div className={chatMessages[chatIndex]?.from === 'A' ? styles.msgA : styles.msgB}>
              <div className={chatMessages[chatIndex]?.from === 'A' ? styles.avatarA : styles.avatarB}>
                {chatMessages[chatIndex]?.from === 'A' ? 'A' : 'B'}
              </div>
              <div className={chatMessages[chatIndex]?.from === 'A' ? styles.typingBubbleA : styles.typingBubbleB}>
                <span></span><span></span><span></span>
              </div>
            </div>
          )}
        </div>

        {scenarioLocked && (
          <div className={styles.confirmedChip}>
            <CheckCircle2 size={16} />
            <span>Scenario Confirmed — Cross-Region Micro-Layering with Crypto Conversion</span>
          </div>
        )}
      </section>

      {/* ────────────── STEP 2: GLOBE ────────────── */}
      {isPhaseActive('globe') && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>2</span>
            <span>Attack Simulation</span>
          </div>

          <div className={styles.globeContainer}>
            <div className={styles.globeWrapper}>
              {/* Image-based Globe */}
              <img src="/globe.png" alt="Globe" className={styles.globeImage} />
              
              {/* Overlay SVG for transactions */}
              <svg viewBox="0 0 500 500" className={styles.globeOverlaySvg}>
                <defs>
                  {/* Golden glow for arcs */}
                  <filter id="arcGlow">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                  </filter>
                  {/* City glow */}
                  <filter id="cityGlow">
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                  </filter>
                </defs>

                {/* City light clusters — positioned to work well with a standard globe image */}
                <g filter="url(#cityGlow)">
                  {/* Malaysia - origin */}
                  <circle cx="200" cy="220" r="4" fill="#fbbf24" opacity="0.9"><animate attributeName="opacity" values="0.7;1;0.7" dur="3s" repeatCount="indefinite"/></circle>
                  
                  {/* Target Regions */}
                  <circle cx="310" cy="155" r="3.5" fill="#fbbf24" opacity="0.8" />
                  <circle cx="175" cy="260" r="3" fill="#fbbf24" opacity="0.7" />
                  <circle cx="340" cy="230" r="3" fill="#fbbf24" opacity="0.7" />
                  <circle cx="250" cy="310" r="3" fill="#fbbf24" opacity="0.7" />
                </g>

                {/* Region labels */}
                <text x="200" y="208" textAnchor="middle" fontSize="9" fill="#fcd34d" fontWeight="600" opacity="0.8">MY</text>
                <text x="310" y="143" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">DE</text>
                <text x="175" y="275" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">SG</text>
                <text x="350" y="222" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">GB</text>
                <text x="250" y="330" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">JP</text>

                {/* Transaction arcs — golden yellow, one by one */}
                {globeReady && (
                  <g filter="url(#arcGlow)">
                    {/* Arc 1: MY → DE */}
                    <path d="M200,220 Q260,100 310,155" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="250" opacity="0.9">
                      <animate attributeName="stroke-dashoffset" from="250" to="0" dur="1.2s" fill="freeze" />
                    </path>
                    <circle r="4" fill="#fde68a">
                      <animateMotion dur="1.2s" fill="freeze" path="M200,220 Q260,100 310,155" />
                    </circle>

                    {/* Arc 2: MY → SG */}
                    <path d="M200,220 Q170,240 175,260" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="250" opacity="0.8">
                      <animate attributeName="stroke-dashoffset" from="250" to="0" dur="1s" begin="1.4s" fill="freeze" />
                    </path>
                    <circle r="3" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="1.4s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1s" begin="1.4s" fill="freeze" path="M200,220 Q170,240 175,260" />
                    </circle>

                    {/* Arc 3: MY → GB */}
                    <path d="M200,220 Q300,170 340,230" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="300" opacity="0.85">
                      <animate attributeName="stroke-dashoffset" from="300" to="0" dur="1.3s" begin="2.6s" fill="freeze" />
                    </path>
                    <circle r="3.5" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="2.6s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1.3s" begin="2.6s" fill="freeze" path="M200,220 Q300,170 340,230" />
                    </circle>

                    {/* Arc 4: MY → JP */}
                    <path d="M200,220 Q210,270 250,310" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="250" opacity="0.8">
                      <animate attributeName="stroke-dashoffset" from="250" to="0" dur="1.1s" begin="4.1s" fill="freeze" />
                    </path>
                    <circle r="3" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="4.1s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1.1s" begin="4.1s" fill="freeze" path="M200,220 Q210,270 250,310" />
                    </circle>
                  </g>
                )}
              </svg>
            </div>
            <p className={styles.globeCaption}>Generating cross-region transaction patterns...</p>
          </div>

          {/* Transaction Log Table */}
          {tableVisible && (
            <div className={`${styles.logTable} ${styles.fadeUp}`}>
              <p className={styles.tableTitle}>Generated Transaction Log</p>
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Amount</th>
                    <th>Route</th>
                    <th>Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {transactionLog.map((tx, i) => (
                    <tr key={tx.id} style={{ animationDelay: `${i * 0.1}s` }} className={styles.rowFade}>
                      <td className={styles.mono}>{tx.id}</td>
                      <td>{tx.from}</td>
                      <td>{tx.to}</td>
                      <td>{tx.amount}</td>
                      <td><span className={styles.routeBadge}>{tx.region}</span></td>
                      <td><span className={`${styles.riskBadge} ${styles['risk' + tx.risk]}`}>{tx.risk}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ────────────── STEP 3: BATTLE ROUND 1 ────────────── */}
      {isPhaseActive('battle1') && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>3</span>
            <span>Defense Check — Round 1</span>
          </div>

          <div className={styles.arenaWrapper}>
            {/* Labels */}
            <div className={styles.arenaLabels}>
              <div className={styles.arenaLabel}>
                <Zap size={16} color="#ef4444" />
                <span>Attacker AI</span>
              </div>
              <div className={styles.arenaLabel}>
                <Activity size={16} color="#f59e0b" />
                <span>Risk Scoring</span>
              </div>
              <div className={styles.arenaLabel}>
                <Shield size={16} color="#2563eb" />
                <span>Defender AI</span>
              </div>
            </div>

            {/* Arena */}
            <div className={styles.arena}>
              {/* Defender shield pulse */}
              <div className={styles.shieldPulse}></div>

              {/* Lanes */}
              {round1Txs.map((tx, i) => (
                <div
                  key={tx.id}
                  className={styles.lane}
                  style={{ top: `${12 + tx.y * 18}%` }}
                >
                  <div
                    className={`${styles.txChip} ${styles[`risk_${tx.risk}`]} ${battlePhase !== 'idle' ? styles.moving : ''} ${round1Results[i] === 'detected' ? styles.caught : ''} ${round1Results[i] === 'missed' ? styles.escaped : ''}`}
                    style={{ animationDelay: `${tx.delay}s` }}
                  >
                    <span className={styles.txLabel}>{tx.id}</span>
                    <span className={`${styles.riskDot} ${styles[`dot_${tx.risk}`]}`}></span>
                    {round1Results[i] === 'detected' && <CheckCircle2 size={12} className={styles.resultIcon} />}
                    {round1Results[i] === 'missed' && <XCircle size={12} className={styles.resultIconFail} />}
                  </div>
                </div>
              ))}
            </div>

            {/* Results summary */}
            {battlePhase === 'done' && phase === 'battle1' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                <div className={styles.summaryFail}>
                  <XCircle size={18} color="#ef4444" />
                  <div>
                    <strong>Round 1 Failed</strong>
                    <p>Defender missed {round1Results.filter(r => r === 'missed').length} of {round1Txs.length} fraudulent transactions.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ────────────── STEP 4: POLICY ADJUSTMENT ────────────── */}
      {isPhaseActive('policy') && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>4</span>
            <span>Policy Adjustment</span>
          </div>

          <div className={styles.policyCard}>
            <div className={styles.policyHeader}>
              <AlertTriangle size={20} color="#f59e0b" />
              <h4>Detection Gap Identified</h4>
            </div>

            <div className={styles.weaknessBox}>
              <strong>Weakness:</strong> Threshold-based detection failed to correlate micro-transactions that were split across 3+ regional gateways within a 48-hour window.
            </div>

            <div className={styles.fixesBox}>
              <p className={styles.fixTitle}>Recommended Adjustments</p>
              <ul>
                <li>
                  <CheckCircle2 size={14} color="#2563eb" />
                  <span>Enable cross-gateway graph correlation for transactions under RM 500 across SEA and EU regions.</span>
                </li>
                <li>
                  <CheckCircle2 size={14} color="#2563eb" />
                  <span>Reduce temporal analysis window from 72h to 24h for high-frequency micro-sum patterns.</span>
                </li>
              </ul>
            </div>

            <button className={styles.retestBtn} onClick={startRetest}>
              <RotateCcw size={16} />
              Adjust Policy & Retest
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* ────────────── STEP 5: BATTLE ROUND 2 ────────────── */}
      {isPhaseActive('battle2') && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>5</span>
            <span>Defense Check — Round 2 (After Adjustment)</span>
          </div>

          <div className={styles.arenaWrapper}>
            <div className={styles.arenaLabels}>
              <div className={styles.arenaLabel}>
                <Zap size={16} color="#ef4444" />
                <span>Attacker AI</span>
              </div>
              <div className={styles.arenaLabel}>
                <Activity size={16} color="#f59e0b" />
                <span>Risk Scoring</span>
              </div>
              <div className={styles.arenaLabel}>
                <Shield size={16} color="#22c55e" />
                <span>Defender AI v2</span>
              </div>
            </div>

            <div className={styles.arena}>
              <div className={`${styles.shieldPulse} ${styles.shieldSuccess}`}></div>

              {round2Txs.map((tx, i) => (
                <div
                  key={tx.id}
                  className={styles.lane}
                  style={{ top: `${12 + tx.y * 18}%` }}
                >
                  <div
                    className={`${styles.txChip} ${styles[`risk_${tx.risk}`]} ${battlePhase !== 'idle' ? styles.moving : ''} ${round2Results[i] === 'detected' ? styles.caught : ''} ${round2Results[i] === 'missed' ? styles.escaped : ''}`}
                    style={{ animationDelay: `${tx.delay}s` }}
                  >
                    <span className={styles.txLabel}>{tx.id}</span>
                    <span className={`${styles.riskDot} ${styles[`dot_${tx.risk}`]}`}></span>
                    {round2Results[i] === 'detected' && <CheckCircle2 size={12} className={styles.resultIcon} />}
                    {round2Results[i] === 'missed' && <XCircle size={12} className={styles.resultIconFail} />}
                  </div>
                </div>
              ))}
            </div>

            {battlePhase === 'done' && phase === 'battle2' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                <div className={styles.summarySuccess}>
                  <ShieldCheck size={18} color="#22c55e" />
                  <div>
                    <strong>Round 2 Passed</strong>
                    <p>All {round2Txs.length} fraudulent transactions detected after policy adjustment.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ────────────── FINAL: SUCCESS ────────────── */}
      {phase === 'success' && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.successCard}>
            <div className={styles.successIconLg}>
              <ShieldCheck size={40} color="#22c55e" />
            </div>
            <h2>Defense Strategy Validated</h2>
            <p>The adjusted policy successfully detected all attack vectors. Ready for business impact review and human approval.</p>
            <div className={styles.successActions}>
              <button className={styles.primaryBtn}>
                Proceed to Business Impact Review
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
