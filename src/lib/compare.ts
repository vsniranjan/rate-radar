import { unstable_cache } from "next/cache";

import { getIDFCRate } from "./rates/idfc";
import { getMarketRate } from "./rates/market";
import { fetchIOBRates } from "./rates/iob";
import { fetchMulyaRate } from "./rates/mulya";
import { fetchSkydoRate } from "./rates/skydo";
import { fetchInfinityAppRates } from "./rates/infinityApp";
import { fetchXflowRate } from "./rates/xflow";

import {
  calcIDFC,
  calcIOB,
  calcSkydo,
  calcMulya,
  calcInfinityApp,
  calcICICI,
  calcXflow,
  calcRazorPay,
} from "./calculation";

const getCachedIDFCRate = unstable_cache(getIDFCRate, ["idfc-rate"], {
  revalidate: 10,
});
const getCachedIOBRates = unstable_cache(fetchIOBRates, ["iob-rate"], {
  revalidate: 10,
});
const getCachedMulyaRate = unstable_cache(fetchMulyaRate, ["mulya-rate"], {
  revalidate: 10,
});
const getCachedSkydoRate = unstable_cache(fetchSkydoRate, ["skydo-rate"], {
  revalidate: 10,
});
const getCachedInfinityAppRates = unstable_cache(
  fetchInfinityAppRates,
  ["infinityapp-rate"],
  { revalidate: 10 },
);
const getCachedMarketRate = unstable_cache(getMarketRate, ["market-rate"], {
  revalidate: 10,
});
const getCachedXflowRate = unstable_cache(fetchXflowRate, ["xflow-rate"], {
  revalidate: 10,
});

const PROVIDERS = [
  { name: "IDFC", fetch: getCachedIDFCRate },
  { name: "IOB", fetch: getCachedIOBRates },
  { name: "Skydo", fetch: getCachedSkydoRate },
  { name: "Mulya", fetch: getCachedMulyaRate },
  { name: "Infinity App", fetch: getCachedInfinityAppRates },
  { name: "Market", fetch: getCachedMarketRate },
  { name: "Xflow", fetch: getCachedXflowRate },
];

const fetchAllRates = (amtUSD: number) =>
  Promise.allSettled([
    getCachedIDFCRate(),
    getCachedIOBRates(),
    getCachedSkydoRate(),
    getCachedMulyaRate(),
    getCachedInfinityAppRates(),
    getCachedMarketRate(),
    getCachedXflowRate(amtUSD),
  ]);

export async function compareAllRates(
  amtUSD: number,
  wireFeeUSD = 20,
  intermediaryFeeUSD = 8,
) {
  type Variant = "best" | "default" | "worst";
  const netBankAmtUSD = Math.max(0, amtUSD - intermediaryFeeUSD);
  const results = await fetchAllRates(amtUSD);

  results.forEach((r, i) => {
    if (r.status === "rejected") console.error(PROVIDERS[i].name, r.reason);
  });

  const [idfc, iob, skydo, mulya, infinityApp, market, xflow] = results;
  // const [iob, skydo, mulya, infinityApp, market] = results;

  const idfcRate = idfc.status === "fulfilled" ? idfc.value : null;
  const iobRate = iob.status === "fulfilled" ? iob.value : null;
  const mulyaDetails = mulya.status === "fulfilled" ? mulya.value : null;
  const skydoDetails = skydo.status === "fulfilled" ? skydo.value : null;
  const infinityAppDetails =
    infinityApp.status === "fulfilled" ? infinityApp.value : null;
  const marketDetails = market.status === "fulfilled" ? market.value : null;
  const xflowDetails = xflow.status === "fulfilled" ? xflow.value : null;

  const rawData = [
    marketDetails
      ? {
          ...calcRazorPay(amtUSD, marketDetails.rate),
          name: "Razorpay",
          note: "Estimate using market rate",
          status: "ok" as const,
        }
      : { name: "Razorpay", status: "error" as const },
    xflowDetails
      ? {
          ...calcXflow(
            amtUSD,
            xflowDetails.fx_rate,
            xflowDetails.receivingAmtINR,
          ),
          name: "Xflow",
          note: `${xflowDetails.plan} plan`,
          status: "ok" as const,
        }
      : { name: "Xflow", status: "error" as const },
    idfcRate
      ? {
          ...calcIDFC(netBankAmtUSD, idfcRate, wireFeeUSD),
          name: "IDFC",
          status: "ok" as const,
        }
      : { name: "IDFC", status: "error" as const },
    iobRate
      ? {
          ...calcIOB(netBankAmtUSD, iobRate, wireFeeUSD),
          name: "IOB",
          status: "ok" as const,
        }
      : { name: "IOB", status: "error" as const },
    mulyaDetails
      ? {
          ...calcMulya(amtUSD, mulyaDetails.fx_rate),
          name: "Mulya",
          status: "ok" as const,
        }
      : { name: "Mulya", status: "error" as const },
    skydoDetails
      ? {
          ...calcSkydo(amtUSD, skydoDetails.fx_rate),
          name: "Skydo",
          status: "ok" as const,
        }
      : { name: "Skydo", status: "error" as const },
    infinityAppDetails
      ? {
          ...calcInfinityApp(amtUSD, infinityAppDetails.fx_rate),
          name: "InfinityApp",
          status: "ok" as const,
        }
      : { name: "InfinityApp", status: "error" as const },
    marketDetails
      ? {
          ...calcICICI(netBankAmtUSD, marketDetails.rate, wireFeeUSD),
          name: "ICICI",
          note: "Toptal member only. Mid-market minus 8p markup",
          status: "ok" as const,
        }
      : { name: "ICICI", status: "error" as const },
  ];

  rawData.forEach((item) => {
    if (item.status !== "ok" || !["IDFC", "IOB", "ICICI"].includes(item.name)) return;
    const feeINR = intermediaryFeeUSD * (item.breakdown.conversion?.ttBuyRate ?? 0);
    item.totalFee = Number((item.totalFee + feeINR).toFixed(2));
    item.effectiveRate = Number((item.receivingAmtINR / amtUSD).toFixed(4));
    item.breakdown.intermediaryFee = {
      description: "Intermediary bank fee",
      amountUSD: intermediaryFeeUSD,
    };
  });

  const validData = rawData.filter((d) => d.status === "ok");
  const errorData = rawData.filter((d) => d.status === "error");

  const sortedData = [
    ...validData
      .sort((a, b) => b.effectiveRate - a.effectiveRate)
      .map((item, index, arr) => ({
        ...item,
        type: (index === arr.length - 1
          ? "worst"
          : index === 0
            ? "best"
            : "default") as Variant,
      })),
    ...errorData,
  ];

  return { data: sortedData, marketRate: marketDetails ?? null };
}
