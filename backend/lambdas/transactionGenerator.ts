import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from "uuid";

interface Strategy {
  strategyName: string;
  type:
    | "LAYERING"
    | "SMURFING"
    | "SHELL_COMPANY"
    | "TRADE_BASED"
    | "CRYPTO_MIXING"
    | "REAL_ESTATE"
    | "LOAN_BACK";
  steps: string[];
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

interface Transaction {
  id: string;
  timestamp: string;
  fromAccount: string;
  toAccount: string;
  amount: number;
  currency: string;
  type:
    | "WIRE"
    | "ACH"
    | "CASH_DEPOSIT"
    | "CASH_WITHDRAWAL"
    | "CHECK"
    | "CRYPTO"
    | "TRADE_FINANCE";
  metadata: Record<string, unknown>;
}

interface LambdaEvent {
  roundId: string;
  strategy: Strategy;
}

interface LambdaResult {
  transactionCount: number;
  s3Key: string;
}

const s3 = new S3Client({ region: process.env.AWS_REGION });

// --- helpers ---

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min: number, max: number, decimals = 2): number {
  return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

function randItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

function isoTs(date: Date): string {
  return date.toISOString();
}

function accountId(prefix = "ACC"): string {
  return `${prefix}-${uuidv4().substring(0, 8).toUpperCase()}`;
}

function companyName(): string {
  const adj = ["Global", "Trans", "Pacific", "Atlantic", "Premier", "United", "Allied", "Apex"];
  const noun = ["Trading", "Holdings", "Ventures", "Consulting", "Solutions", "Capital", "Resources", "Services"];
  const suffix = ["LLC", "Ltd", "Inc", "Corp", "GmbH", "SA", "BV"];
  return `${randItem(adj)} ${randItem(noun)} ${randItem(suffix)}`;
}

const CURRENCIES = ["USD", "EUR", "GBP", "CHF", "SGD", "HKD", "AED"];
const JURISDICTIONS = ["US", "UK", "CH", "SG", "HK", "AE", "PA", "BZ", "SC"];
const CRYPTO_TOKENS = ["BTC", "ETH", "USDT", "XMR", "LTC"];
const TRADE_GOODS = [
  "Electronic Components",
  "Textiles",
  "Machinery Parts",
  "Pharmaceutical Supplies",
  "Construction Materials",
  "Agricultural Products",
];

// --- strategy-specific generators ---

function generateSmurfingTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const smurfs = Array.from({ length: randInt(8, 20) }, () => accountId("SMURF"));
  const aggregator1 = accountId("AGG");
  const aggregator2 = accountId("AGG");
  const finalDest = accountId("DEST");
  let currentDate = new Date(startDate);

  // Phase 1: Multiple cash deposits just under $10,000
  for (let i = 0; i < Math.min(count - 4, smurfs.length * 3); i++) {
    const smurf = randItem(smurfs);
    currentDate = addHours(currentDate, randFloat(0.5, 8));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: "CASH",
      toAccount: smurf,
      amount: randFloat(5_000, 9_750),
      currency: "USD",
      type: "CASH_DEPOSIT",
      metadata: {
        branch: `Branch-${randInt(100, 999)}`,
        teller: `T-${randInt(10, 99)}`,
        note: "Personal savings",
      },
    });
  }

  // Phase 2: Smurfs consolidate to aggregators
  for (const smurf of smurfs.slice(0, Math.ceil(smurfs.length / 2))) {
    currentDate = addDays(currentDate, randInt(1, 3));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: smurf,
      toAccount: aggregator1,
      amount: randFloat(4_000, 9_500),
      currency: "USD",
      type: "ACH",
      metadata: { memo: "Loan repayment", batchId: `BATCH-${randInt(1000, 9999)}` },
    });
  }
  for (const smurf of smurfs.slice(Math.ceil(smurfs.length / 2))) {
    currentDate = addDays(currentDate, randInt(1, 3));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: smurf,
      toAccount: aggregator2,
      amount: randFloat(4_000, 9_500),
      currency: "USD",
      type: "ACH",
      metadata: { memo: "Family transfer", batchId: `BATCH-${randInt(1000, 9999)}` },
    });
  }

  // Phase 3: Aggregators wire to final destination
  currentDate = addDays(currentDate, randInt(2, 5));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: aggregator1,
    toAccount: finalDest,
    amount: randFloat(40_000, 85_000),
    currency: "USD",
    type: "WIRE",
    metadata: { swiftRef: `SWIFT${randInt(10000, 99999)}`, purpose: "Investment" },
  });
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(addDays(currentDate, 1)),
    fromAccount: aggregator2,
    toAccount: finalDest,
    amount: randFloat(30_000, 70_000),
    currency: "USD",
    type: "WIRE",
    metadata: { swiftRef: `SWIFT${randInt(10000, 99999)}`, purpose: "Investment" },
  });

  return txs.slice(0, count);
}

function generateLayeringTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const source = accountId("SRC");
  const layers: string[][] = [
    Array.from({ length: 3 }, () => accountId("L1")),
    Array.from({ length: 6 }, () => accountId("L2")),
    Array.from({ length: 4 }, () => accountId("L3")),
  ];
  const finalAccounts = Array.from({ length: 2 }, () => accountId("CLEAN"));
  let currentDate = new Date(startDate);
  const initialAmount = randFloat(500_000, 2_000_000);

  // Initial deposit
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: "CASH",
    toAccount: source,
    amount: initialAmount,
    currency: "USD",
    type: "CASH_DEPOSIT",
    metadata: { description: "Business proceeds" },
  });

  // Layer 1 — split from source
  const l1Amounts = layers[0].map(() => randFloat(initialAmount * 0.1, initialAmount * 0.4));
  for (let i = 0; i < layers[0].length; i++) {
    currentDate = addDays(currentDate, randInt(1, 3));
    const currency = i % 2 === 0 ? "USD" : randItem(["EUR", "GBP"]);
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: source,
      toAccount: layers[0][i],
      amount: l1Amounts[i],
      currency,
      type: "WIRE",
      metadata: {
        swiftRef: `SWIFT${randInt(10000, 99999)}`,
        jurisdiction: randItem(JURISDICTIONS),
        purpose: "Trade settlement",
      },
    });
  }

  // Layer 2 — fan out further
  let l1Idx = 0;
  for (const l2Acc of layers[1]) {
    currentDate = addDays(currentDate, randInt(1, 4));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: layers[0][l1Idx % layers[0].length],
      toAccount: l2Acc,
      amount: randFloat(30_000, 200_000),
      currency: randItem(CURRENCIES),
      type: "WIRE",
      metadata: {
        swiftRef: `SWIFT${randInt(10000, 99999)}`,
        jurisdiction: randItem(JURISDICTIONS),
        purpose: "Consulting fee",
      },
    });
    l1Idx++;
  }

  // Layer 3 — consolidate back
  let l2Idx = 0;
  for (const l3Acc of layers[2]) {
    currentDate = addDays(currentDate, randInt(2, 5));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: layers[1][l2Idx % layers[1].length],
      toAccount: l3Acc,
      amount: randFloat(50_000, 300_000),
      currency: "USD",
      type: "WIRE",
      metadata: { swiftRef: `SWIFT${randInt(10000, 99999)}`, purpose: "Loan repayment" },
    });
    l2Idx++;
  }

  // Final integration
  for (const finalAcc of finalAccounts) {
    currentDate = addDays(currentDate, randInt(3, 7));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: randItem(layers[2]),
      toAccount: finalAcc,
      amount: randFloat(100_000, 400_000),
      currency: "USD",
      type: "WIRE",
      metadata: { swiftRef: `SWIFT${randInt(10000, 99999)}`, purpose: "Investment return" },
    });
  }

  // Pad with inter-layer noise transactions
  while (txs.length < count) {
    currentDate = addHours(currentDate, randFloat(1, 48));
    const fromLayer = randItem(layers);
    const toLayer = randItem(layers);
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: randItem(fromLayer),
      toAccount: randItem(toLayer),
      amount: randFloat(10_000, 80_000),
      currency: randItem(CURRENCIES),
      type: "WIRE",
      metadata: {
        swiftRef: `SWIFT${randInt(10000, 99999)}`,
        purpose: randItem(["Management fee", "Service charge", "Commission"]),
      },
    });
  }

  return txs.slice(0, count);
}

function generateShellCompanyTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const shells = Array.from({ length: randInt(4, 8) }, () => ({
    id: accountId("SHELL"),
    name: companyName(),
    jurisdiction: randItem(JURISDICTIONS),
  }));
  const cleanEntity = { id: accountId("CLEAN"), name: companyName() };
  let currentDate = new Date(startDate);

  // Initial placement via shell company invoices
  for (let i = 0; i < Math.min(count - 5, shells.length * 4); i++) {
    const shell = randItem(shells);
    const targetShell = randItem(shells.filter((s) => s.id !== shell.id));
    currentDate = addDays(currentDate, randFloat(0.5, 5));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: shell.id,
      toAccount: targetShell.id,
      amount: randFloat(25_000, 500_000),
      currency: randItem(CURRENCIES),
      type: "WIRE",
      metadata: {
        invoiceNumber: `INV-${randInt(10000, 99999)}`,
        description: `${randItem(["Consulting", "Advisory", "Management", "IT", "Legal"])} services`,
        payerName: shell.name,
        payeeName: targetShell.name,
        payerJurisdiction: shell.jurisdiction,
      },
    });
  }

  // Final wire to clean entity
  for (let i = 0; i < 3; i++) {
    currentDate = addDays(currentDate, randInt(5, 14));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: randItem(shells).id,
      toAccount: cleanEntity.id,
      amount: randFloat(100_000, 800_000),
      currency: "USD",
      type: "WIRE",
      metadata: {
        invoiceNumber: `INV-${randInt(10000, 99999)}`,
        description: "Dividend distribution",
        payeeName: cleanEntity.name,
      },
    });
  }

  return txs.slice(0, count);
}

function generateTradeBasedTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const importer = accountId("IMPORT");
  const exporter = accountId("EXPORT");
  const intermediary = accountId("BROKER");
  const cleanAccount = accountId("CLEAN");
  let currentDate = new Date(startDate);

  for (let i = 0; i < count; i++) {
    currentDate = addDays(currentDate, randFloat(1, 7));
    const good = randItem(TRADE_GOODS);
    const isOverInvoiced = Math.random() > 0.5;
    const baseValue = randFloat(50_000, 500_000);
    const invoicedValue = isOverInvoiced
      ? baseValue * randFloat(1.3, 2.5)
      : baseValue * randFloat(0.4, 0.7);

    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: importer,
      toAccount: exporter,
      amount: invoicedValue,
      currency: randItem(CURRENCIES),
      type: "TRADE_FINANCE",
      metadata: {
        billOfLading: `BL-${randInt(100000, 999999)}`,
        goods: good,
        realValue: baseValue,
        invoicedValue,
        overInvoiced: isOverInvoiced,
        exportCountry: randItem(JURISDICTIONS),
        importCountry: randItem(JURISDICTIONS),
        letterOfCredit: `LC-${randInt(10000, 99999)}`,
      },
    });

    // Kickback from exporter to intermediary
    if (isOverInvoiced && Math.random() > 0.4) {
      currentDate = addDays(currentDate, randInt(1, 5));
      txs.push({
        id: uuidv4(),
        timestamp: isoTs(currentDate),
        fromAccount: exporter,
        toAccount: intermediary,
        amount: (invoicedValue - baseValue) * randFloat(0.6, 0.9),
        currency: "USD",
        type: "WIRE",
        metadata: {
          description: "Commission payment",
          relatedBL: `BL-${randInt(100000, 999999)}`,
        },
      });
    }

    // Intermediary to clean account
    if (i % 5 === 4) {
      currentDate = addDays(currentDate, randInt(2, 7));
      txs.push({
        id: uuidv4(),
        timestamp: isoTs(currentDate),
        fromAccount: intermediary,
        toAccount: cleanAccount,
        amount: randFloat(80_000, 400_000),
        currency: "USD",
        type: "WIRE",
        metadata: { description: "Broker earnings distribution" },
      });
    }
  }

  return txs.slice(0, count);
}

function generateCryptoMixingTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const fiatSource = accountId("FIAT");
  const exchangeAccount = accountId("CEX");
  const cryptoWallets = Array.from({ length: randInt(5, 12) }, () => accountId("WALLET"));
  const mixerWallets = Array.from({ length: randInt(8, 20) }, () => accountId("MIX"));
  const exitExchange = accountId("EXIT-CEX");
  const cleanFiat = accountId("CLEAN");
  let currentDate = new Date(startDate);
  const token = randItem(CRYPTO_TOKENS);

  // Fiat to exchange
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: fiatSource,
    toAccount: exchangeAccount,
    amount: randFloat(50_000, 300_000),
    currency: "USD",
    type: "WIRE",
    metadata: { purpose: "Crypto purchase", exchange: "ExchangeA" },
  });

  // Exchange to crypto wallets
  for (const wallet of cryptoWallets) {
    currentDate = addHours(currentDate, randFloat(0.1, 2));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: exchangeAccount,
      toAccount: wallet,
      amount: randFloat(2, 15),
      currency: token,
      type: "CRYPTO",
      metadata: { txHash: `0x${uuidv4().replace(/-/g, "")}`, token },
    });
  }

  // Wallets through mixer
  for (let i = 0; i < Math.min(count - cryptoWallets.length - 6, mixerWallets.length * 3); i++) {
    currentDate = addHours(currentDate, randFloat(0.05, 1));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: randItem(cryptoWallets),
      toAccount: randItem(mixerWallets),
      amount: randFloat(0.1, 3),
      currency: token,
      type: "CRYPTO",
      metadata: {
        txHash: `0x${uuidv4().replace(/-/g, "")}`,
        token,
        mixerRound: randInt(1, 5),
      },
    });
  }

  // Mixer to exit wallets
  for (let i = 0; i < 5; i++) {
    currentDate = addHours(currentDate, randFloat(1, 24));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: randItem(mixerWallets),
      toAccount: exitExchange,
      amount: randFloat(1, 8),
      currency: token,
      type: "CRYPTO",
      metadata: { txHash: `0x${uuidv4().replace(/-/g, "")}`, token },
    });
  }

  // Exit to fiat
  currentDate = addDays(currentDate, randInt(1, 3));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: exitExchange,
    toAccount: cleanFiat,
    amount: randFloat(40_000, 250_000),
    currency: "USD",
    type: "WIRE",
    metadata: { purpose: "Crypto liquidation" },
  });

  return txs.slice(0, count);
}

function generateRealEstateTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const dirtyCash = accountId("DIRTY");
  const shellBuyer = accountId("SHELL");
  const escrow = accountId("ESCROW");
  const rentalMgmt = accountId("RENTAL");
  const cleanSeller = accountId("CLEAN");
  let currentDate = new Date(startDate);
  const propertyValue = randFloat(800_000, 5_000_000);

  // Down payment — cash
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: dirtyCash,
    toAccount: shellBuyer,
    amount: propertyValue * randFloat(0.25, 0.4),
    currency: "USD",
    type: "CASH_DEPOSIT",
    metadata: { description: "Property investment capital" },
  });

  // Mortgage from offshore entity (disguised loan-back)
  currentDate = addDays(currentDate, randInt(7, 21));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: accountId("OFFSHORE"),
    toAccount: shellBuyer,
    amount: propertyValue * randFloat(0.6, 0.75),
    currency: "USD",
    type: "WIRE",
    metadata: { description: "Mortgage proceeds", lender: companyName() },
  });

  // Property purchase wire to escrow
  currentDate = addDays(currentDate, randInt(1, 5));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: shellBuyer,
    toAccount: escrow,
    amount: propertyValue,
    currency: "USD",
    type: "WIRE",
    metadata: { description: "Property purchase", propertyId: `PROP-${randInt(10000, 99999)}` },
  });

  // Rental income (cash deposits over time — legitimizes cash)
  const months = randInt(12, 36);
  for (let m = 0; m < Math.min(months, count - 6); m++) {
    currentDate = addDays(currentDate, 28 + randInt(0, 7));
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: "CASH",
      toAccount: rentalMgmt,
      amount: randFloat(3_000, 12_000),
      currency: "USD",
      type: "CASH_DEPOSIT",
      metadata: {
        description: `Rental income month ${m + 1}`,
        tenant: `Tenant-${randInt(100, 999)}`,
      },
    });
  }

  // Property sale — clean proceeds
  currentDate = addDays(currentDate, randInt(30, 180));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: escrow,
    toAccount: cleanSeller,
    amount: propertyValue * randFloat(1.05, 1.3),
    currency: "USD",
    type: "WIRE",
    metadata: { description: "Property sale proceeds", propertyId: `PROP-${randInt(10000, 99999)}` },
  });

  return txs.slice(0, count);
}

function generateLoanBackTransactions(
  startDate: Date,
  count: number
): Transaction[] {
  const txs: Transaction[] = [];
  const dirtyFunds = accountId("DIRTY");
  const offshoreEntity = accountId("OFFSHORE");
  const borrower = accountId("BORROWER");
  const loanRepayment = accountId("REPAY");
  let currentDate = new Date(startDate);
  const loanAmount = randFloat(200_000, 2_000_000);

  // Step 1: Dirty money wired offshore under guise of "investment"
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: dirtyFunds,
    toAccount: offshoreEntity,
    amount: loanAmount * randFloat(1.05, 1.2),
    currency: randItem(["USD", "EUR", "CHF"]),
    type: "WIRE",
    metadata: {
      purpose: "Investment capital",
      beneficiary: companyName(),
      jurisdiction: randItem(["CH", "SC", "BZ", "PA"]),
    },
  });

  // Step 2: Offshore entity issues a "loan" back to the launderer
  currentDate = addDays(currentDate, randInt(14, 60));
  txs.push({
    id: uuidv4(),
    timestamp: isoTs(currentDate),
    fromAccount: offshoreEntity,
    toAccount: borrower,
    amount: loanAmount,
    currency: "USD",
    type: "WIRE",
    metadata: {
      purpose: "Loan disbursement",
      loanReference: `LOAN-${randInt(10000, 99999)}`,
      interestRate: `${randFloat(2, 6, 1)}%`,
      term: `${randInt(12, 60)} months`,
    },
  });

  // Step 3: Borrower makes "loan repayments" with dirty cash — creates paper trail of income
  const repaymentCount = Math.min(count - 3, randInt(12, 36));
  for (let i = 0; i < repaymentCount; i++) {
    currentDate = addDays(currentDate, 28 + randInt(0, 5));
    const principal = loanAmount / repaymentCount;
    const interest = principal * randFloat(0.003, 0.006);
    txs.push({
      id: uuidv4(),
      timestamp: isoTs(currentDate),
      fromAccount: borrower,
      toAccount: loanRepayment,
      amount: parseFloat((principal + interest).toFixed(2)),
      currency: "USD",
      type: "ACH",
      metadata: {
        purpose: "Loan repayment",
        loanReference: `LOAN-${randInt(10000, 99999)}`,
        paymentNumber: i + 1,
        principal: parseFloat(principal.toFixed(2)),
        interest: parseFloat(interest.toFixed(2)),
      },
    });
  }

  return txs.slice(0, count);
}

// --- main generator dispatcher ---

function generateTransactions(strategy: Strategy, count: number): Transaction[] {
  const startDate = new Date(Date.now() - randInt(30, 180) * 24 * 3_600_000);

  switch (strategy.type) {
    case "SMURFING":
      return generateSmurfingTransactions(startDate, count);
    case "LAYERING":
      return generateLayeringTransactions(startDate, count);
    case "SHELL_COMPANY":
      return generateShellCompanyTransactions(startDate, count);
    case "TRADE_BASED":
      return generateTradeBasedTransactions(startDate, count);
    case "CRYPTO_MIXING":
      return generateCryptoMixingTransactions(startDate, count);
    case "REAL_ESTATE":
      return generateRealEstateTransactions(startDate, count);
    case "LOAN_BACK":
      return generateLoanBackTransactions(startDate, count);
    default:
      return generateLayeringTransactions(startDate, count);
  }
}

// --- Lambda handler ---

export async function handler(event: LambdaEvent): Promise<LambdaResult> {
  const { roundId, strategy } = event;
  const count = randInt(50, 200);
  const transactions = generateTransactions(strategy, count);

  const s3Key = `transactions/${roundId}/txlog-${Date.now()}.json`;
  const bucket = process.env.S3_BUCKET_NAME;
  if (!bucket) throw new Error("S3_BUCKET_NAME not set");

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: s3Key,
      Body: JSON.stringify({
        roundId,
        strategy: strategy.strategyName,
        generatedAt: new Date().toISOString(),
        transactions,
      }),
      ContentType: "application/json",
    })
  );

  return { transactionCount: transactions.length, s3Key };
}
