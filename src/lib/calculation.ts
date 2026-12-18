type CalculationResult = {
  receivingAmtINR: number;
  totalFee: number;
  effectiveRate: number;
  feesExceedAmount?: boolean;
  breakdown: {
    preFee?: {
      description: string;
      amountUSD: number;
    };
    intermediaryFee?: {
      description: string;
      amountUSD: number;
    };
    conversion?: {
      description: string;
      amount: number;
      ttBuyRate?: number;
    };
    platformFee?: {
      description: string;
      amount: number;
      amountUSD?: number;
    };
    additionalFees?: Array<{
      description: string;
      amount: number;
    }>;
  };
};

const gstRate = 0.18;
const defaultToptalWireRate = 20; // in USD
const iciciMarkupPerUSD = 0.08; // 8 paise markup on mid-market rate
const mulyaRate = 0.003; // 0.3 %

export const calcXflow = (
  amtUSD: number,
  rate: number,
  receivingAmtINR: number,
): CalculationResult => {
  const amtINR = amtUSD * rate;
  const totalFee = Number((amtINR - receivingAmtINR).toFixed(2));

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate: Number((receivingAmtINR / amtUSD).toFixed(4)),
    breakdown: {
      conversion: {
        description: "Mid-market conversion",
        amount: amtINR,
      },
      platformFee: {
        description: "Xflow fee / FX markup",
        amount: totalFee,
      },
    },
  };
};

export const calcBankCharges = (amtINRUsingTTRate: number): number => {
  const taxableValue = (() => {
    if (amtINRUsingTTRate < 100000) {
      return 0.01 * amtINRUsingTTRate > 250 ? 0.01 * amtINRUsingTTRate : 250;
    } else if (amtINRUsingTTRate < 1000000) {
      return 1000 + 0.005 * (amtINRUsingTTRate - 100000);
    } else {
      return 5500 + 0.001 * (amtINRUsingTTRate - 1000000);
    }
  })();

  const gstOnTaxableValue = gstRate * taxableValue;
  return gstOnTaxableValue;
};

export const calcMulya = (amtUSD: number, rate: number): CalculationResult => {
  const amtINR = amtUSD * rate;
  const totalFee = Number((amtINR * mulyaRate).toFixed(2));
  const rawReceivingAmt = amtINR - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));
  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    conversion: {
      description: "Mid-market conversion",
      amount: amtINR,
    },
    platformFee: {
      description: `${mulyaRate * 100}% of gross amount (Toptal member offer)`,
      amount: totalFee,
    },
    additionalFees: [],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};

export const calcInfinityApp = (
  amtUSD: number,
  rate: number,
): CalculationResult => {
  const amtINR = amtUSD * rate;

  const totalFee = Number((amtINR * 0.005).toFixed(2));
  const rawReceivingAmt = amtINR - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));

  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    conversion: {
      description: "Mid-market conversion",
      amount: amtINR,
    },
    platformFee: {
      description: "0.5% fee",
      amount: totalFee,
    },
    additionalFees: [],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};

export const calcSkydo = (amtUSD: number, rate: number): CalculationResult => {
  const amtINR = amtUSD * rate;
  const transactionFee = (() => {
    if (amtUSD < 2000) return 19 * rate;
    if (amtUSD < 10000) return 29 * rate;
    return 0.003 * amtINR;
  })();

  const gstOnTransactionFee = transactionFee * gstRate;

  const totalFee = Number((transactionFee + gstOnTransactionFee).toFixed(2));
  const rawReceivingAmt = amtINR - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));

  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    conversion: {
      description: "Mid-market conversion",
      amount: amtINR,
    },
    platformFee: {
      description: "Transaction fee",
      amount: transactionFee,
      amountUSD: transactionFee / rate,
    },
    additionalFees: [
      {
        description: "GST on transaction fee",
        amount: gstOnTransactionFee,
      },
    ],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};

export const calcRazorPay = (amtUSD: number, rate: number): CalculationResult => {
  const amtINR = amtUSD * rate;
  const platformFee = Number(Math.max(1000, amtINR * 0.01).toFixed(2));
  const gst = Number((platformFee * gstRate).toFixed(2));
  const totalFee = Number((platformFee + gst).toFixed(2));
  const receivingAmtINR = Number(Math.max(0, amtINR - totalFee).toFixed(2));

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate: Number((receivingAmtINR / amtUSD).toFixed(4)),
    feesExceedAmount: totalFee > amtINR,
    breakdown: {
      conversion: { description: "Mid-market conversion", amount: amtINR },
      platformFee: { description: "Platform fee", amount: platformFee },
      additionalFees: [{ description: "GST on platform fee (18%)", amount: gst }],
    },
  };
};

export const calcIDFC = (
  amtUSD: number,
  ttBuyRate: number,
  wireFeeUSD = defaultToptalWireRate,
): CalculationResult => {
  const netAmtUSD = Math.max(0, amtUSD - wireFeeUSD);
  const amtINRUsingTTRate = netAmtUSD * ttBuyRate;
  const gstOnTaxableValue = calcBankCharges(amtINRUsingTTRate);
  const totalFee = Number(gstOnTaxableValue.toFixed(2));
  const rawReceivingAmt = amtINRUsingTTRate - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));
  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    preFee: {
      description: "Toptal Wire Fee",
      amountUSD: wireFeeUSD,
    },
    conversion: {
      description: "Amount using TT Buy Rate",
      amount: amtINRUsingTTRate,
      ttBuyRate,
    },
    additionalFees: [
      {
        description: "Currency Conversion Tax",
        amount: gstOnTaxableValue,
      },
    ],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};

export const calcIOB = (
  amtUSD: number,
  ttBuyRate: number,
  wireFeeUSD = defaultToptalWireRate,
  intermediaryFeeUSD = 0,
): CalculationResult => {
  const netAmtUSD = Math.max(0, amtUSD - wireFeeUSD - intermediaryFeeUSD);
  const amtINRUsingTTRate = netAmtUSD * ttBuyRate;
  const gstOnTaxableValue = calcBankCharges(amtINRUsingTTRate);
  const IRCFee = 250;
  const gstOnIRC = IRCFee * gstRate;
  const IRCTotalFee = IRCFee + gstOnIRC;
  const totalFee = Number((gstOnTaxableValue + IRCTotalFee).toFixed(2));
  const rawReceivingAmt = amtINRUsingTTRate - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));
  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    preFee: {
      description: "Toptal Wire Fee",
      amountUSD: wireFeeUSD,
    },
    intermediaryFee: {
      description: "Bank intermediary fee",
      amountUSD: intermediaryFeeUSD,
    },
    conversion: {
      description: "Amount using TT Buy Rate",
      amount: amtINRUsingTTRate,
      ttBuyRate,
    },

    additionalFees: [
      {
        description: "Currency Conversion Tax",
        amount: gstOnTaxableValue,
      },
      {
        description: "IRC fee + 18% GST",
        amount: IRCTotalFee,
      },
    ],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};

export const calcICICI = (
  amtUSD: number,
  rate: number,
  wireFeeUSD = defaultToptalWireRate,
): CalculationResult => {
  const netAmtUSD = Math.max(0, amtUSD - wireFeeUSD);
  const iciciRate = rate - iciciMarkupPerUSD;
  const amtINR = netAmtUSD * iciciRate;
  const gstOnTaxableValue = calcBankCharges(amtINR);
  const IRCFee = 500;
  const gstOnIRC = IRCFee * gstRate;
  const IRCTotalFee = IRCFee + gstOnIRC;
  const totalFee = Number((gstOnTaxableValue + IRCTotalFee).toFixed(2));
  const rawReceivingAmt = amtINR - totalFee;
  const receivingAmtINR = Number(Math.max(0, rawReceivingAmt).toFixed(2));
  const effectiveRate = Number((receivingAmtINR / amtUSD).toFixed(4));

  const breakdown = {
    preFee: {
      description: "Toptal Wire Fee",
      amountUSD: wireFeeUSD,
    },
    conversion: {
      description: "ICICI rate (mid-market − 8p)",
      amount: amtINR,
      ttBuyRate: iciciRate,
    },
    additionalFees: [
      {
        description: "Currency Conversion Tax",
        amount: gstOnTaxableValue,
      },
      {
        description: "IRC fee + 18% GST",
        amount: IRCTotalFee,
      },
    ],
  };

  return {
    receivingAmtINR,
    totalFee,
    effectiveRate,
    feesExceedAmount: rawReceivingAmt < 0,
    breakdown,
  };
};
