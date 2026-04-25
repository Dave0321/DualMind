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
  Target,
  FileText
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
  score: number;
  delay: number;
  detected: boolean;
}

const round1Txs: BattleTx[] = [
  { id: 'TX-A1', risk: 'high',   score: 82, delay: 0.5, detected: true },
  { id: 'TX-A2', risk: 'medium', score: 46, delay: 1.5, detected: true },
  { id: 'TX-A3', risk: 'low',    score: 18, delay: 3.0, detected: true },
  { id: 'TX-A4', risk: 'high',   score: 79, delay: 4.5, detected: false },
  { id: 'TX-A5', risk: 'medium', score: 43, delay: 6.0, detected: true },
];

const round2Txs: BattleTx[] = [
  { id: 'TX-B1', risk: 'high',   score: 85, delay: 0.5, detected: true },
  { id: 'TX-B2', risk: 'high',   score: 77, delay: 1.5, detected: true },
  { id: 'TX-B3', risk: 'medium', score: 62, delay: 3.0, detected: true },
  { id: 'TX-B4', risk: 'high',   score: 88, delay: 4.5, detected: true },
  { id: 'TX-B5', risk: 'medium', score: 55, delay: 6.0, detected: true },
];

const BattleArenaUI = ({ txs, progress, isRound2 }: { txs: BattleTx[], progress: number, isRound2: boolean }) => {
  const logs: any[] = [];
  txs.forEach(tx => {
    if (progress >= tx.delay + 0.5) {
      logs.unshift({ time: `00:1${Math.floor(tx.delay + 0.5)}`, id: tx.id, text: `${tx.id} risk score ${tx.score}`, desc: tx.risk === 'high' ? 'High risk transaction detected' : (tx.risk === 'medium' ? 'Pattern match: structuring' : 'Low risk - continuing'), risk: tx.risk });
    }
    if (progress >= tx.delay + 1.5) {
       const isMissed = tx.risk === 'high' && !tx.detected;
       const res = isMissed ? 'Passed' : (tx.risk === 'high' ? 'Flagged' : (tx.risk === 'medium' ? 'Under Review' : 'Passed'));
       logs.unshift({ time: `00:1${Math.floor(tx.delay + 1.5)}`, id: tx.id, text: `${tx.id} ${res.toLowerCase()}`, desc: res === 'Flagged' ? 'Blocking by Defender AI' : (res === 'Under Review' ? 'Additional analysis running' : 'Monitoring in progress'), risk: isMissed ? 'high' : (res === 'Passed' ? 'low' : (res === 'Under Review' ? 'medium' : 'high')) });
    }
  });
  
  const sortedLogs = logs.sort((a,b) => b.time.localeCompare(a.time));

  return (
    <div className={styles.battleLayout}>
      <div className={styles.battleMain}>
        <div className={styles.battleColumns}>
          <div className={`${styles.colBg} ${styles.colAttacker}`}></div>
          <div className={`${styles.colBg} ${styles.colScoring}`}></div>
          <div className={`${styles.colBg} ${styles.colDefender}`}></div>
        </div>

        <div className={`${styles.largeShield} ${isRound2 ? styles.largeShieldSuccess : ''}`}>
           <div className={styles.shieldIconWrap}>
             <Shield size={32} />
           </div>
        </div>

        <div className={styles.bScanner}>
           <div className={styles.bScannerDot}></div>
        </div>
        <div className={styles.bScannerText}>System scanning...</div>

        <div className={styles.battleHeaders}>
          <div className={styles.bHeader}><Zap size={16} color="#ef4444" /> Attacker AI</div>
          <div className={styles.bHeader}><Activity size={16} color="#f59e0b" /> Risk Scoring</div>
          <div className={styles.bHeader}><Shield size={16} color="#2563eb" /> Defender AI</div>
        </div>

        <div className={styles.bLanes}>
          {txs.map(tx => {
            const state = progress < tx.delay ? 'waiting' : (progress < tx.delay + 1.5 ? 'scoring' : 'resolved');
            const isMissed = tx.risk === 'high' && !tx.detected;
            const resType = isMissed ? 'Passed' : (tx.risk === 'high' ? 'Flagged' : (tx.risk === 'medium' ? 'Under Review' : 'Passed'));
            const resSub = resType === 'Flagged' ? 'Blocking...' : (resType === 'Under Review' ? 'Evaluating...' : 'Monitoring');
            
            const riskColor = tx.risk === 'high' ? '#ef4444' : (tx.risk === 'medium' ? '#f59e0b' : '#22c55e');

            return (
              <div className={styles.bLane} key={tx.id}>
                <svg className={styles.bLaneSvg} preserveAspectRatio="none">
                   <line x1="0" y1="1" x2="50%" y2="1" stroke={riskColor} className={styles.bLanePath} />
                   <line x1="50%" y1="1" x2="100%" y2="1" stroke={resType === 'Flagged' ? '#ef4444' : (resType === 'Passed' ? '#22c55e' : '#f59e0b')} className={styles.bLanePath} style={{ opacity: state === 'resolved' ? 1 : 0.2 }} />
                </svg>

                {state === 'scoring' && <div className={`${styles.bDataPacket} ${styles.packet1}`} style={{ color: riskColor }}></div>}
                {state === 'resolved' && progress < tx.delay + 3.0 && <div className={`${styles.bDataPacket} ${styles.packet2}`} style={{ color: resType === 'Flagged' ? '#ef4444' : (resType === 'Passed' ? '#22c55e' : '#f59e0b') }}></div>}

                <div className={styles.bLeft}>
                   <div className={styles.bTxWrap}>
                     <div className={styles.bTxLabel}>{tx.id} <span className={styles.riskDot} style={{ background: riskColor }}></span></div>
                     <div className={`${styles.bRiskText} ${tx.risk === 'high' ? styles.textHigh : (tx.risk === 'medium' ? styles.textMedium : styles.textLow)}`}>{tx.risk} Risk</div>
                   </div>
                </div>

                <div className={styles.bMiddle}>
                   {state !== 'waiting' && (
                     <div className={styles.bScoreNode}>
                        <div className={`${styles.bScoreIcon} ${tx.risk === 'high' ? styles.bScoreHigh : (tx.risk === 'medium' ? styles.bScoreMedium : styles.bScoreLow)}`}>
                           {tx.risk === 'high' ? <Target size={18}/> : <Activity size={18}/>}
                        </div>
                        <div className={styles.bScoreText}>
                           <div className={styles.bScoreTitle}>{state === 'scoring' ? 'Scoring...' : 'Risk Score'}</div>
                           <div className={styles.bScoreVal} style={{ color: riskColor }}>{tx.score} <span>{tx.risk}</span></div>
                        </div>
                     </div>
                   )}
                </div>

                <div className={styles.bRight}>
                   {state === 'resolved' && (
                     <div className={styles.bResultNode}>
                        <div className={`${styles.bResIcon} ${resType === 'Flagged' ? styles.bResFlagged : (resType === 'Passed' ? styles.bResPassed : styles.bResReview)}`}>
                           {resType === 'Flagged' ? <Shield size={16}/> : (resType === 'Passed' ? <CheckCircle2 size={16}/> : <RotateCcw size={16}/>)}
                        </div>
                        <div className={styles.bResText}>
                           <div className={styles.bResTitle}>{resType}</div>
                           <div className={styles.bResSub} style={{ color: resType === 'Flagged' ? '#ef4444' : (resType === 'Passed' ? '#22c55e' : '#f59e0b') }}>{resSub}</div>
                        </div>
                     </div>
                   )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.battleSidebar}>
         <div className={styles.logHeader}>
           <span>Live Activity</span>
           <div className={styles.liveIndicator}>Live</div>
         </div>
         <div className={styles.logContent}>
            {sortedLogs.map((log, idx) => (
              <div className={styles.logItem} key={idx}>
                <div className={styles.logTime}>{log.time}</div>
                <div className={styles.logIcon}>
                  {log.risk === 'high' ? <Target size={14} color="#ef4444"/> : (log.risk === 'medium' ? <Activity size={14} color="#f59e0b"/> : <CheckCircle2 size={14} color="#22c55e"/>)}
                </div>
                <div className={styles.logText}>
                   <div className={styles.logTitle}>{log.text}</div>
                   <div className={styles.logDesc}>{log.desc}</div>
                </div>
              </div>
            ))}
         </div>
         <div className={styles.logFooter}>
           <button className={styles.viewLogBtn}>
              <FileText size={14}/> View Full Log
           </button>
         </div>
      </div>
    </div>
  );
};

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
  const [battle1Progress, setBattle1Progress] = useState(0);
  const [battle2Progress, setBattle2Progress] = useState(0);
  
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
  // Automatic transition removed to allow for Next button control.

  /* Globe → table */
  useEffect(() => {
    if (phase !== 'globe') return;
    const t1 = setTimeout(() => setGlobeReady(true), 500);
    const t2 = setTimeout(() => setTableVisible(true), 3500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [phase]);

  /* table → battle1 */
  // Automatic transition removed to allow for Next button control.

  /* battle1 results */
  useEffect(() => {
    if (phase !== 'battle1' || battlePhase !== 'running') return;
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      setBattle1Progress(elapsed);
      if (elapsed > 9) {
        clearInterval(interval);
        setBattlePhase('done');
      }
    }, 100);
    return () => clearInterval(interval);
  }, [phase, battlePhase]);

  /* policy → battle2 auto-start handled by button */
  
  /* battle2 results */
  useEffect(() => {
    if (phase !== 'battle2' || battlePhase !== 'running') return;
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      setBattle2Progress(elapsed);
      if (elapsed > 9) {
        clearInterval(interval);
        setBattlePhase('done');
      }
    }, 100);
    return () => clearInterval(interval);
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

        {scenarioLocked && !isPhaseActive('globe') && (
          <div style={{ marginTop: '16px' }}>
            <button className={styles.primaryBtn} onClick={() => setPhase('globe')}>
              Next: Attack Simulation <ArrowRight size={16} />
            </button>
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
                    <path d="M200,220 Q260,100 310,155" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0">
                      <animate attributeName="opacity" from="0" to="0.9" begin="1.2s" dur="0.2s" fill="freeze" />
                    </path>
                    <circle r="4" fill="#fde68a">
                      <animateMotion dur="1.2s" fill="freeze" path="M200,220 Q260,100 310,155" />
                    </circle>

                    {/* Arc 2: MY → SG */}
                    <path d="M200,220 Q170,240 175,260" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0">
                      <animate attributeName="opacity" from="0" to="0.8" begin="2.4s" dur="0.2s" fill="freeze" />
                    </path>
                    <circle r="3" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="1.4s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1s" begin="1.4s" fill="freeze" path="M200,220 Q170,240 175,260" />
                    </circle>

                    {/* Arc 3: MY → GB */}
                    <path d="M200,220 Q300,170 340,230" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0">
                      <animate attributeName="opacity" from="0" to="0.85" begin="3.9s" dur="0.2s" fill="freeze" />
                    </path>
                    <circle r="3.5" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="2.6s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1.3s" begin="2.6s" fill="freeze" path="M200,220 Q300,170 340,230" />
                    </circle>

                    {/* Arc 4: MY → JP */}
                    <path d="M200,220 Q210,270 250,310" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0">
                      <animate attributeName="opacity" from="0" to="0.8" begin="5.2s" dur="0.2s" fill="freeze" />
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

          {tableVisible && !isPhaseActive('battle1') && (
            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className={styles.primaryBtn} onClick={() => { setPhase('battle1'); setBattlePhase('running'); }}>
                Next: Defense Check (Round 1) <ArrowRight size={16} />
              </button>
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
            <BattleArenaUI txs={round1Txs} progress={battlePhase === 'running' ? battle1Progress : (battlePhase === 'done' ? 10 : 0)} isRound2={false} />

            {/* Results summary */}
            {battlePhase === 'done' && phase === 'battle1' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                <div className={styles.summaryFail}>
                  <XCircle size={18} color="#ef4444" />
                  <div>
                    <strong>Round 1 Failed</strong>
                    <p>Defender missed {round1Txs.filter(tx => tx.risk === 'high' && !tx.detected).length} of {round1Txs.length} fraudulent transactions.</p>
                  </div>
                </div>

                {!isPhaseActive('policy') && (
                  <div style={{ marginTop: '16px' }}>
                    <button className={styles.primaryBtn} onClick={() => setPhase('policy')}>
                      Next: Review Policy <ArrowRight size={16} />
                    </button>
                  </div>
                )}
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

            {!isPhaseActive('battle2') && (
              <button className={styles.retestBtn} onClick={startRetest}>
                <RotateCcw size={16} />
                Adjust Policy & Retest
                <ArrowRight size={16} />
              </button>
            )}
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
            <BattleArenaUI txs={round2Txs} progress={battlePhase === 'running' ? battle2Progress : (battlePhase === 'done' ? 10 : 0)} isRound2={true} />

            {battlePhase === 'done' && phase === 'battle2' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                <div className={styles.summarySuccess}>
                  <ShieldCheck size={18} color="#22c55e" />
                  <div>
                    <strong>Round 2 Passed</strong>
                    <p>All {round2Txs.length} fraudulent transactions detected after policy adjustment.</p>
                  </div>
                </div>

                {!isPhaseActive('success') && (
                  <div style={{ marginTop: '16px' }}>
                    <button className={styles.primaryBtn} onClick={() => setPhase('success')}>
                      Next: View Results <ArrowRight size={16} />
                    </button>
                  </div>
                )}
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
