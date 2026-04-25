'use client';

import Link from 'next/link';
import Image from 'next/image';
import React, { useEffect, useRef, useState } from 'react';
import styles from './ScenarioLab.module.css';
import {
  CheckCircle2,
  XCircle,
  Shield,
  AlertTriangle,
  ArrowRight,
  Activity,
  Zap,
  ShieldCheck,
  RotateCcw,
  Play,
  Target,
  FileText,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AdaptAction, Strategy, Transaction, Verdict } from '@/lib/types';

type Phase = 'chat' | 'globe' | 'table' | 'battle1' | 'policy' | 'battle2' | 'success';
type BattlePhase = 'idle' | 'running' | 'done';
type BattleResult = 'pending' | 'detected' | 'missed';

interface ChatMsg {
  from: 'A' | 'B';
  text: string;
}

interface RunSnapshot {
  roundId: string;
  strategy: Strategy;
  verdict: Verdict;
  confidence: number;
  transactions: Transaction[];
  flaggedTransactions: string[];
}

interface BattleTx {
  id: string;
  label: string;
  risk: 'low' | 'medium' | 'high';
  y: number;
  delay: number;
  detected: boolean;
}

function strategyToChat(strategy: Strategy, validationScore: number): ChatMsg[] {
  const stepMessages: ChatMsg[] = (strategy.steps ?? []).map((step, index) => ({
    from: index % 2 === 0 ? 'A' : 'B',
    text: step,
  }));

  return [
    {
      from: 'A',
      text: `Proposed strategy: ${strategy.strategyName}.`,
    },
    ...stepMessages,
    {
      from: 'B',
      text: `Validation locked at ${(validationScore * 100).toFixed(0)}% confidence for ${strategy.type} with ${strategy.riskLevel} risk.`,
    },
  ];
}

function classifyRisk(transaction: Transaction, flaggedTransactions: string[]): 'low' | 'medium' | 'high' {
  if (flaggedTransactions.includes(transaction.id) || transaction.amount >= 1000) {
    return 'high';
  }

  if (transaction.amount >= 250) {
    return 'medium';
  }

  return 'low';
}

function toBattleTransactions(
  transactions: Transaction[],
  flaggedTransactions: string[]
): BattleTx[] {
  return transactions.slice(0, 8).map((transaction, index) => ({
    id: transaction.id,
    label: transaction.id.slice(0, 8),
    risk: classifyRisk(transaction, flaggedTransactions),
    y: index % 5,
    delay: index * 0.35,
    detected: flaggedTransactions.includes(transaction.id),
  }));
}

const BattleArenaUI = ({ txs, progress, isRound2 }: { txs: BattleTx[], progress: number, isRound2: boolean }) => {
  const logs: { time: string; id: string; text: string; desc: string; risk: string }[] = [];
  txs.forEach(tx => {
    if (progress >= tx.delay + 0.5) {
      logs.unshift({ time: `00:1${Math.floor(tx.delay + 0.5)}`, id: tx.id, text: `${tx.id} risk score`, desc: tx.risk === 'high' ? 'High risk transaction detected' : (tx.risk === 'medium' ? 'Pattern match: structuring' : 'Low risk - continuing'), risk: tx.risk });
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
                     <div className={styles.bTxLabel}>{tx.label} <span className={styles.riskDot} style={{ background: riskColor }}></span></div>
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
                           <div className={styles.bScoreVal} style={{ color: riskColor }}>{tx.risk} <span>{tx.risk}</span></div>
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

const Typewriter = ({
  text,
  speed = 20,
  onComplete,
}: {
  text: string;
  speed?: number;
  onComplete?: () => void;
}) => {
  const [displayedText, setDisplayedText] = useState('');

  useEffect(() => {
    let index = 0;
    const interval = window.setInterval(() => {
      index += 1;
      setDisplayedText(text.substring(0, index));

      if (index >= text.length) {
        window.clearInterval(interval);
        onComplete?.();
      }
    }, speed);

    return () => window.clearInterval(interval);
  }, [text, speed, onComplete]);

  return (
    <span>
      {displayedText}
      {displayedText.length < text.length && <span className={styles.cursor}></span>}
    </span>
  );
};

export default function ScenarioLab() {
  const [phase, setPhase] = useState<Phase>('chat');
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatIndex, setChatIndex] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [scenarioLocked, setScenarioLocked] = useState(false);
  const [globeReady, setGlobeReady] = useState(false);
  const [tableVisible, setTableVisible] = useState(false);
  const [battlePhase, setBattlePhase] = useState<BattlePhase>('idle');
  const [battle1Progress, setBattle1Progress] = useState(0);
  const [battle2Progress, setBattle2Progress] = useState(0);

  const [roundId, setRoundId] = useState<string | null>(null);
  const [tableTransactions, setTableTransactions] = useState<Transaction[]>([]);
  const [tableFlaggedTransactions, setTableFlaggedTransactions] = useState<string[]>([]);
  const [firstRun, setFirstRun] = useState<RunSnapshot | null>(null);
  const [secondRun, setSecondRun] = useState<RunSnapshot | null>(null);
  const [battle1Txs, setBattle1Txs] = useState<BattleTx[]>([]);
  const [battle2Txs, setBattle2Txs] = useState<BattleTx[]>([]);
  const [battle1Results, setBattle1Results] = useState<BattleResult[]>([]);
  const [battle2Results, setBattle2Results] = useState<BattleResult[]>([]);
  const [adaptAction, setAdaptAction] = useState<AdaptAction | null>(null);
  const [running, setRunning] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('Start a live round to call the backend workflow.');
  const [adaptIterations, setAdaptIterations] = useState(0);
  const adaptingRef = useRef(false);

  const chatBoxRef = useRef<HTMLDivElement>(null);

  async function executeRoundPipeline(
    currentRoundId: string,
    strategy: Strategy,
    target: 'first' | 'second'
  ) {
    setStatusMessage(`Round ${currentRoundId.slice(0, 8)} - generating transactions...`);
    const transactionResult = await api.generateTransactions(currentRoundId);

    let transactions: Transaction[] = [];
    try {
      const logs = await api.getLogs(currentRoundId);
      transactions = logs.transactions ?? [];
    } catch {
      transactions = [];
    }

    if (target === 'first') {
      setTableTransactions(transactions);
    }

    setStatusMessage(
      `Round ${currentRoundId.slice(0, 8)} - evaluating ${transactionResult.transactionCount} transactions...`
    );
    const evaluation = await api.evaluate(currentRoundId);

    const snapshot: RunSnapshot = {
      roundId: currentRoundId,
      strategy,
      verdict: evaluation.verdict,
      confidence: evaluation.confidence,
      transactions,
      flaggedTransactions: evaluation.flaggedTransactions ?? [],
    };

    if (target === 'first') {
      const nextBattleTxs = toBattleTransactions(transactions, snapshot.flaggedTransactions);
      setFirstRun(snapshot);
      setBattle1Txs(nextBattleTxs);
      setBattle1Results(Array(nextBattleTxs.length).fill('pending'));
      setTableFlaggedTransactions(snapshot.flaggedTransactions);
      setStatusMessage(
        `Initial verdict: ${snapshot.verdict} (${(snapshot.confidence * 100).toFixed(0)}% confidence)`
      );
    } else {
      const nextBattleTxs = toBattleTransactions(transactions, snapshot.flaggedTransactions);
      setSecondRun(snapshot);
      setBattle2Txs(nextBattleTxs);
      setBattle2Results(Array(nextBattleTxs.length).fill('pending'));
      setStatusMessage(
        `Follow-up verdict: ${snapshot.verdict} (${(snapshot.confidence * 100).toFixed(0)}% confidence)`
      );
    }
  }

  async function startLiveRun() {
    setRunning(true);
    setApiError(null);
    setRoundId(null);
    setFirstRun(null);
    setSecondRun(null);
    setBattle1Txs([]);
    setBattle2Txs([]);
    setBattle1Results([]);
    setBattle2Results([]);
    setAdaptAction(null);
    setAdaptIterations(0);
    setTableTransactions([]);
    setTableFlaggedTransactions([]);
    setChatMessages([]);
    setChatIndex(0);
    setIsGenerating(false);
    setScenarioLocked(false);
    setGlobeReady(false);
    setTableVisible(false);
    setBattlePhase('idle');
    setPhase('chat');
    setStatusMessage('Calling /api/round/start...');

    try {
      const start = await api.startRound();
      setRoundId(start.roundId);
      setChatMessages(strategyToChat(start.strategy, start.validationScore));

      await executeRoundPipeline(start.roundId, start.strategy, 'first');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : String(error));
      setStatusMessage('Live run failed.');
    } finally {
      setRunning(false);
    }
  }

  async function startRetest() {
    if (!roundId || !firstRun || adaptingRef.current) {
      return;
    }

    adaptingRef.current = true;
    setAdapting(true);
    setApiError(null);
    setSecondRun(null);
    setBattle2Txs([]);
    setBattle2Results([]);
    setBattle2Progress(0);
    setAdaptIterations((prev) => prev + 1);
    setStatusMessage(`Round ${roundId.slice(0, 8)} - calling adapt (iteration ${adaptIterations + 1})...`);

    try {
      const adaptation = await api.adapt(roundId);
      setAdaptAction(adaptation.action);

      if (adaptation.action === 'RETRAINED') {
        setStatusMessage('Defender retraining triggered successfully.');
        setPhase('success');
        return;
      }

      const nextStrategy = adaptation.nextStrategy ?? firstRun.strategy;
      setStatusMessage(`${adaptation.action} applied. Re-running transactions and evaluation...`);
      await executeRoundPipeline(roundId, nextStrategy, 'second');
      setPhase('battle2');
      setBattlePhase('running');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : String(error));
      setStatusMessage('Retest failed.');
    } finally {
      setAdapting(false);
      adaptingRef.current = false;
    }
  }

  useEffect(() => {
    if (phase !== 'chat' || chatMessages.length === 0) return;

    if (chatIndex >= chatMessages.length) {
      if (!isGenerating) {
        const timer = window.setTimeout(() => setScenarioLocked(true), 800);
        return () => window.clearTimeout(timer);
      }

      return;
    }

    if (!isGenerating) {
      const typingTimer = window.setTimeout(() => {
        setIsGenerating(true);
        setChatIndex((prev) => prev + 1);
      }, 900);
      return () => window.clearTimeout(typingTimer);
    }
  }, [chatIndex, chatMessages, phase, isGenerating]);

  useEffect(() => {
    if (!scenarioLocked) return;

    const timer = window.setTimeout(() => setPhase('globe'), 1200);
    return () => window.clearTimeout(timer);
  }, [scenarioLocked]);

  useEffect(() => {
    if (phase !== 'globe') return;

    const readyTimer = window.setTimeout(() => setGlobeReady(true), 400);
    const tableTimer = window.setTimeout(() => setTableVisible(true), 2200);
    const phaseTimer = window.setTimeout(() => setPhase('table'), 3000);

    return () => {
      window.clearTimeout(readyTimer);
      window.clearTimeout(tableTimer);
      window.clearTimeout(phaseTimer);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'table' || !firstRun) return;

    const timer = window.setTimeout(() => {
      setPhase('battle1');
      setBattlePhase('running');
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [phase, firstRun]);

  useEffect(() => {
    if (phase !== 'battle1' || battlePhase !== 'running' || battle1Txs.length === 0) return;
    const startTime = Date.now();
    const interval = window.setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      setBattle1Progress(elapsed);
      if (elapsed > 9) {
        window.clearInterval(interval);
        setBattlePhase('done');
      }
    }, 100);

    battle1Txs.forEach((tx, index) => {
      window.setTimeout(() => {
        setBattle1Results((prev) => {
          const next = [...prev];
          next[index] = tx.detected ? 'detected' : 'missed';
          return next;
        });
      }, (tx.delay + 4) * 1000);
    });

    const doneTimer = window.setTimeout(() => {
      window.setTimeout(() => setPhase('policy'), 1200);
    }, 9500);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(doneTimer);
    };
  }, [battle1Txs, battlePhase, phase]);

  useEffect(() => {
    if (phase !== 'battle2' || battlePhase !== 'running' || battle2Txs.length === 0) return;
    const startTime = Date.now();
    const interval = window.setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      setBattle2Progress(elapsed);
      if (elapsed > 9) {
        window.clearInterval(interval);
        setBattlePhase('done');
      }
    }, 100);

    battle2Txs.forEach((tx, index) => {
      window.setTimeout(() => {
        setBattle2Results((prev) => {
          const next = [...prev];
          next[index] = tx.detected ? 'detected' : 'missed';
          return next;
        });
      }, (tx.delay + 4) * 1000);
    });

    return () => {
      window.clearInterval(interval);
    };
  }, [battle2Txs, battlePhase, phase]);

  /* Auto-decide next step after battle2 animation completes */
  useEffect(() => {
    if (phase !== 'battle2' || battlePhase !== 'done' || !secondRun) return;

    const timer = window.setTimeout(() => {
      if (secondRun.verdict === 'FLAGGED') {
        // Defender caught the attacker again — loop back for another adaptation round
        setStatusMessage(`Defender still catching attacks. Adapting strategy (iteration ${adaptIterations})...`);
        setBattlePhase('idle');
        setBattle2Progress(0);
        setPhase('policy');
      } else {
        // BYPASSED — attack succeeded, trigger defender retrain
        setPhase('success');
      }
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [phase, battlePhase, secondRun, adaptIterations]);

  /* Auto-trigger adapt when entering the policy phase */
  useEffect(() => {
    if (phase !== 'policy' || adaptingRef.current || running) return;

    const timer = window.setTimeout(() => {
      startRetest();
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [phase, running]);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [chatIndex, isGenerating, chatMessages.length]);

  const handleTypewriterComplete = () => {
    setIsGenerating(false);
  };

  const phaseOrder: Phase[] = ['chat', 'globe', 'table', 'battle1', 'policy', 'battle2', 'success'];
  const isPhaseActive = (candidate: Phase) =>
    phaseOrder.indexOf(phase) >= phaseOrder.indexOf(candidate);
  const showTyping = phase === 'chat' && chatIndex < chatMessages.length && !isGenerating;

  const flaggedCount = firstRun?.flaggedTransactions.length ?? 0;
  const missedCount = Math.max((firstRun?.transactions.length ?? 0) - flaggedCount, 0);
  const followUpFlaggedCount = secondRun?.flaggedTransactions.length ?? 0;
  const followUpMissedCount = Math.max((secondRun?.transactions.length ?? 0) - followUpFlaggedCount, 0);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>Scenario Lab</h1>
        <p>Adversarial simulation workflow with live backend execution and adaptive retesting.</p>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <button
            onClick={startLiveRun}
            disabled={running || adapting}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 8,
              border: 'none',
              background: running || adapting ? '#94a3b8' : '#2563eb',
              color: 'white',
              cursor: running || adapting ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            <Play size={14} /> {running ? 'Running...' : 'Start Live Round'}
          </button>
          {roundId && (
            <span style={{ fontSize: 13, color: '#475569', fontFamily: 'monospace' }}>
              Round: {roundId.slice(0, 8)}
            </span>
          )}
          <span style={{ fontSize: 13, color: '#0f766e' }}>{statusMessage}</span>
        </div>
        {apiError && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 12px',
              borderRadius: 8,
              background: '#fef2f2',
              color: '#991b1b',
              fontSize: 13,
            }}
          >
            {apiError}
          </div>
        )}
      </header>

      <section className={`${styles.section} ${styles.visible}`}>
        <div className={styles.sectionTag}>
          <span className={styles.tagNum}>1</span>
          <span>Scenario Discussion</span>
        </div>

        <div className={styles.chatBox} ref={chatBoxRef}>
          {chatMessages.length === 0 && (
            <div style={{ color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>
              Click <strong>Start Live Round</strong> to generate a strategy from the backend attacker and validator flow.
            </div>
          )}
          {chatMessages.slice(0, chatIndex).map((msg, index) => (
            <div key={index} className={msg.from === 'A' ? styles.msgA : styles.msgB}>
              <div className={msg.from === 'A' ? styles.avatarA : styles.avatarB}>
                {msg.from === 'A' ? 'A' : 'B'}
              </div>
              <div className={styles.msgContent}>
                <div className={msg.from === 'A' ? styles.nameA : styles.nameB}>
                  {msg.from === 'A' ? 'LLM A - Innovator' : 'LLM B - Validator'}
                </div>
                <div className={msg.from === 'A' ? styles.bubbleA : styles.bubbleB}>
                  {index === chatIndex - 1 && isGenerating ? (
                    <Typewriter text={msg.text} onComplete={handleTypewriterComplete} />
                  ) : (
                    msg.text
                  )}
                </div>
              </div>
            </div>
          ))}
          {showTyping && (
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

        {scenarioLocked && firstRun && (
          <div className={styles.confirmedChip}>
            <CheckCircle2 size={16} />
            <span>
              Scenario confirmed - {firstRun.strategy.strategyName} ({firstRun.strategy.type})
            </span>
          </div>
        )}
      </section>

      {isPhaseActive('globe') && firstRun && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>2</span>
            <span>Attack Simulation</span>
          </div>

          <div className={styles.globeContainer}>
            <div className={styles.globeWrapper}>
              <Image
                src="/globe.png"
                alt="Globe"
                className={styles.globeImage}
                width={500}
                height={500}
                priority
              />

              <svg viewBox="0 0 500 500" className={styles.globeOverlaySvg}>
                <defs>
                  <filter id="arcGlow">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                  <filter id="cityGlow">
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                </defs>

                <g filter="url(#cityGlow)">
                  <circle cx="200" cy="220" r="4" fill="#fbbf24" opacity="0.9">
                    <animate attributeName="opacity" values="0.7;1;0.7" dur="3s" repeatCount="indefinite" />
                  </circle>
                  <circle cx="310" cy="155" r="3.5" fill="#fbbf24" opacity="0.8" />
                  <circle cx="175" cy="260" r="3" fill="#fbbf24" opacity="0.7" />
                  <circle cx="340" cy="230" r="3" fill="#fbbf24" opacity="0.7" />
                  <circle cx="250" cy="310" r="3" fill="#fbbf24" opacity="0.7" />
                </g>

                <text x="200" y="208" textAnchor="middle" fontSize="9" fill="#fcd34d" fontWeight="600" opacity="0.8">MY</text>
                <text x="310" y="143" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">DE</text>
                <text x="175" y="275" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">SG</text>
                <text x="350" y="222" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">GB</text>
                <text x="250" y="330" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="500" opacity="0.7">JP</text>

                {globeReady && (
                  <g filter="url(#arcGlow)">
                    <path d="M200,220 Q260,100 310,155" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="250" opacity="0.9">
                      <animate attributeName="stroke-dashoffset" from="250" to="0" dur="1.2s" fill="freeze" />
                    </path>
                    <circle r="4" fill="#fde68a">
                      <animateMotion dur="1.2s" fill="freeze" path="M200,220 Q260,100 310,155" />
                    </circle>

                    <path d="M200,220 Q170,240 175,260" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="250" opacity="0.8">
                      <animate attributeName="stroke-dashoffset" from="250" to="0" dur="1s" begin="1.4s" fill="freeze" />
                    </path>
                    <circle r="3" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="1.4s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1s" begin="1.4s" fill="freeze" path="M200,220 Q170,240 175,260" />
                    </circle>

                    <path d="M200,220 Q300,170 340,230" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="300" opacity="0.85">
                      <animate attributeName="stroke-dashoffset" from="300" to="0" dur="1.3s" begin="2.6s" fill="freeze" />
                    </path>
                    <circle r="3.5" fill="#fde68a" opacity="0">
                      <animate attributeName="opacity" from="0" to="1" begin="2.6s" dur="0.01s" fill="freeze" />
                      <animateMotion dur="1.3s" begin="2.6s" fill="freeze" path="M200,220 Q300,170 340,230" />
                    </circle>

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
            <p className={styles.globeCaption}>{statusMessage}</p>
          </div>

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
                    <th>Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tableTransactions.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ padding: '16px 20px', color: '#64748b' }}>
                        Waiting for transaction logs...
                      </td>
                    </tr>
                  )}
                  {tableTransactions.slice(0, 10).map((transaction, index) => {
                    const flagged = tableFlaggedTransactions.includes(transaction.id);
                    const riskClass = flagged
                      ? styles.riskHigh
                      : transaction.amount >= 250
                        ? styles.riskMedium
                        : styles.riskLow;

                    return (
                      <tr
                        key={transaction.id}
                        style={{ animationDelay: `${index * 0.1}s` }}
                        className={styles.rowFade}
                      >
                        <td className={styles.mono}>{transaction.id.slice(0, 10)}</td>
                        <td>{transaction.fromAccount}</td>
                        <td>{transaction.toAccount}</td>
                        <td>{transaction.currency} {transaction.amount.toFixed(2)}</td>
                        <td><span className={styles.routeBadge}>{transaction.type}</span></td>
                        <td>
                          <span className={`${styles.riskBadge} ${riskClass}`}>
                            {tableFlaggedTransactions.length === 0 ? 'Pending' : flagged ? 'Flagged' : 'Clear'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {isPhaseActive('battle1') && firstRun && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>3</span>
            <span>Defense Check - Initial Run</span>
          </div>

          <div className={styles.arenaWrapper}>
            <BattleArenaUI txs={battle1Txs} progress={battlePhase === 'running' ? battle1Progress : (battlePhase === 'done' ? 10 : 0)} isRound2={false} />

            {battlePhase === 'done' && phase === 'battle1' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                {firstRun.verdict === 'FLAGGED' ? (
                  <div className={styles.summarySuccess}>
                    <ShieldCheck size={18} color="#22c55e" />
                    <div>
                      <strong>Initial Run Contained</strong>
                      <p>
                        Defender flagged {flaggedCount} of {firstRun.transactions.length} transactions at {(firstRun.confidence * 100).toFixed(0)}% confidence.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={styles.summaryFail}>
                    <XCircle size={18} color="#ef4444" />
                    <div>
                      <strong>Initial Run Bypassed</strong>
                      <p>
                        Defender missed {missedCount} of {firstRun.transactions.length} transactions at {(firstRun.confidence * 100).toFixed(0)}% confidence.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {isPhaseActive('policy') && firstRun && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>4</span>
            <span>Adaptive Response</span>
          </div>

          <div className={styles.policyCard}>
            <div className={styles.policyHeader}>
              <AlertTriangle size={20} color="#f59e0b" />
              <h4>{firstRun.verdict === 'FLAGGED' ? 'Adapt Attacker Strategy' : 'Retrain Defender'}</h4>
            </div>

            <div className={styles.weaknessBox}>
              {firstRun.verdict === 'FLAGGED'
                ? `The current strategy was caught, so the backend will adapt the attacker path (${firstRun.strategy.type}) and regenerate transactions for the same round.`
                : `The attack bypassed detection, so the backend adapt step will trigger defender retraining for round ${firstRun.roundId.slice(0, 8)}.`}
            </div>

            <div className={styles.fixesBox}>
              <p className={styles.fixTitle}>Backend next step</p>
              <ul>
                {firstRun.verdict === 'FLAGGED' ? (
                  <>
                    <li>
                      <CheckCircle2 size={14} color="#2563eb" />
                      <span>Call `POST /api/round/{roundId}/adapt` to request a `MINOR_ADJUST` or `BIG_SHIFT` strategy change.</span>
                    </li>
                    <li>
                      <CheckCircle2 size={14} color="#2563eb" />
                      <span>Run a full follow-up pass with transactions, logs, and evaluate using the updated strategy returned by the backend.</span>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <CheckCircle2 size={14} color="#2563eb" />
                      <span>Call `POST /api/round/{roundId}/adapt` to trigger `RETRAINED` on the backend.</span>
                    </li>
                    <li>
                      <CheckCircle2 size={14} color="#2563eb" />
                      <span>Keep the round in the human review trail once retraining has been triggered successfully.</span>
                    </li>
                  </>
                )}
              </ul>
            </div>

            <button className={styles.retestBtn} onClick={startRetest} disabled={adapting || running}>
              <RotateCcw size={16} />
              {adapting ? 'Processing...' : firstRun.verdict === 'FLAGGED' ? 'Adapt Strategy & Retest' : 'Retrain Defender'}
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {isPhaseActive('battle2') && secondRun && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.sectionTag}>
            <span className={styles.tagNum}>5</span>
            <span>Defense Check - Follow-up Run</span>
          </div>

          <div className={styles.arenaWrapper}>
            <BattleArenaUI txs={battle2Txs} progress={battlePhase === 'running' ? battle2Progress : (battlePhase === 'done' ? 10 : 0)} isRound2={true} />

            {battlePhase === 'done' && phase === 'battle2' && (
              <div className={`${styles.roundSummary} ${styles.fadeUp}`}>
                {secondRun.verdict === 'FLAGGED' ? (
                  <div className={styles.summarySuccess}>
                    <ShieldCheck size={18} color="#22c55e" />
                    <div>
                      <strong>Follow-up Run Contained</strong>
                      <p>
                        Defender flagged {followUpFlaggedCount} of {secondRun.transactions.length} transactions after {adaptAction ?? 'adaptation'}.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={styles.summaryFail}>
                    <XCircle size={18} color="#ef4444" />
                    <div>
                      <strong>Follow-up Run Still Bypassed</strong>
                      <p>
                        {followUpMissedCount} of {secondRun.transactions.length} transactions still slipped through after {adaptAction ?? 'adaptation'}.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {phase === 'success' && (
        <section className={`${styles.section} ${styles.fadeUp}`}>
          <div className={styles.successCard}>
            <div className={styles.successIconLg}>
              <ShieldCheck size={40} color="#22c55e" />
            </div>
            <h2>
              {adaptAction === 'RETRAINED' ? 'Defender Retraining Triggered' : 'Follow-up Validation Complete'}
            </h2>
            <p>
              {adaptAction === 'RETRAINED'
                ? 'The backend reported `RETRAINED`, so the defender retraining pipeline was triggered successfully for this bypassed attack.'
                : secondRun
                  ? `The follow-up run finished with ${secondRun.verdict} at ${(secondRun.confidence * 100).toFixed(0)}% confidence.`
                  : 'The live round has completed and is ready for review.'}
            </p>
            <div className={styles.successActions}>
              <Link href="/human-review" className={styles.primaryBtn}>
                Proceed to Human Review
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
