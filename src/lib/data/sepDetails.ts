// Verified extracted Query, Page, Keyword, and Reddit datasets from uploaded client SEP/WOW sheets.
import type { QueryComparisonRow, PageComparisonRow } from "../wowMom";
import type { KeywordProjectionInput } from "../keywordForecast";

export interface RedditChannelMetrics {
  clientId: string;
  contracted: boolean;
  threadsPlannedMonthly: number;
  commentsPlannedMonthly: number;
  threadsLive: number;
  threadsRemoved: number;
  commentsLive: number;
  commentsRemoved: number;
  topCommunities: string[];
  monthlyHistory: { month: string; threadsLive: number; commentsLive: number; threadsTarget: number; commentsTarget: number }[];
  notes: string;
}

export const LAKEVIEW_TOP25_QUERIES: Omit<QueryComparisonRow, "clicksDiff" | "impressionsDiff" | "positionDiff">[] = [
  {
    "query": "lakeview terrace altoona",
    "isBranded": true,
    "currClicks": 6,
    "prevClicks": 10,
    "currImpressions": 27,
    "prevImpressions": 32,
    "currPosition": 1.48,
    "prevPosition": 1.5
  },
  {
    "query": "lakeview terrace",
    "isBranded": true,
    "currClicks": 6,
    "prevClicks": 8,
    "currImpressions": 143,
    "prevImpressions": 420,
    "currPosition": 9.65,
    "prevPosition": 4.08
  },
  {
    "query": "lakeview terrace assisted living",
    "isBranded": true,
    "currClicks": 1,
    "prevClicks": 3,
    "currImpressions": 67,
    "prevImpressions": 51,
    "currPosition": 19.19,
    "prevPosition": 12.73
  },
  {
    "query": "respite care",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 11,
    "prevImpressions": 5268,
    "currPosition": 2,
    "prevPosition": 28.94
  },
  {
    "query": "what is respite care",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 1,
    "prevImpressions": 485,
    "currPosition": 3,
    "prevPosition": 7.36
  },
  {
    "query": "respite care meaning",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 466,
    "currPosition": null,
    "prevPosition": 7.57
  },
  {
    "query": "11 signs it might be time for assisted living",
    "isBranded": false,
    "currClicks": 2,
    "prevClicks": 3,
    "currImpressions": 225,
    "prevImpressions": 238,
    "currPosition": 3.03,
    "prevPosition": 4.13
  },
  {
    "query": "what is respite care for elderly",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 128,
    "currPosition": null,
    "prevPosition": 6.55
  },
  {
    "query": "life plan communities",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 21,
    "prevImpressions": 51,
    "currPosition": 26.62,
    "prevPosition": 27.39
  },
  {
    "query": "lakeview terrace apartments",
    "isBranded": true,
    "currClicks": 1,
    "prevClicks": 2,
    "currImpressions": 19,
    "prevImpressions": 38,
    "currPosition": 5.63,
    "prevPosition": 7.47
  },
  {
    "query": "what is a respite home",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 36,
    "currPosition": null,
    "prevPosition": 5.58
  },
  {
    "query": "types of senior living",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 2,
    "prevImpressions": 11,
    "currPosition": 8,
    "prevPosition": 6.91
  },
  {
    "query": "retirement communities in central florida",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 1,
    "prevImpressions": 9,
    "currPosition": 13,
    "prevPosition": 1
  },
  {
    "query": "lake view terrance",
    "isBranded": true,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 3,
    "prevImpressions": 6,
    "currPosition": 8.67,
    "prevPosition": 8.83
  },
  {
    "query": "altoona assisted living",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 1,
    "prevImpressions": 4,
    "currPosition": 10,
    "prevPosition": 6.25
  },
  {
    "query": "lakeview terrace rehab and health care center",
    "isBranded": true,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 1,
    "prevImpressions": 1,
    "currPosition": 2,
    "prevPosition": 1
  },
  {
    "query": "altoona nursing home",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 1,
    "currPosition": null,
    "prevPosition": 1
  },
  {
    "query": "can you find this image",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 1,
    "currPosition": null,
    "prevPosition": 1
  },
  {
    "query": "lake view retirement residence",
    "isBranded": true,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 1,
    "currPosition": null,
    "prevPosition": 1
  },
  {
    "query": "any jobs available there",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 0,
    "prevImpressions": 1,
    "currPosition": null,
    "prevPosition": 2
  },
  {
    "query": "respite care for elderly",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 0,
    "prevImpressions": 939,
    "currPosition": null,
    "prevPosition": 19.79
  },
  {
    "query": "what is respite",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 0,
    "prevImpressions": 606,
    "currPosition": null,
    "prevPosition": 7.02
  },
  {
    "query": "life plan community",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 742,
    "prevImpressions": 553,
    "currPosition": 10.99,
    "prevPosition": 10.49
  },
  {
    "query": "respite meaning",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 0,
    "prevImpressions": 487,
    "currPosition": null,
    "prevPosition": 10.15
  },
  {
    "query": "short term respite care",
    "isBranded": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 1,
    "prevImpressions": 373,
    "currPosition": 3,
    "prevPosition": 12.42
  }
];

export const LAKEVIEW_TOP22_PAGES: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[] = [
  {
    "url": "/blog/respite-care",
    "isBlog": true,
    "currClicks": 0,
    "prevClicks": 6,
    "currImpressions": 57,
    "prevImpressions": 15768
  },
  {
    "url": "/blog/skilled-nursing-facility-vs-nursing-home",
    "isBlog": true,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 14,
    "prevImpressions": 2497
  },
  {
    "url": "/",
    "isBlog": false,
    "currClicks": 95,
    "prevClicks": 101,
    "currImpressions": 2250,
    "prevImpressions": 2766
  },
  {
    "url": "/blog/ccrc-vs-nursing-home",
    "isBlog": true,
    "currClicks": 1,
    "prevClicks": 2,
    "currImpressions": 296,
    "prevImpressions": 516
  },
  {
    "url": "/blog/pet-friendly-independent-living-communities",
    "isBlog": true,
    "currClicks": 1,
    "prevClicks": 1,
    "currImpressions": 20,
    "prevImpressions": 193
  },
  {
    "url": "/blog/independent-living-vs-assisted-living",
    "isBlog": true,
    "currClicks": 0,
    "prevClicks": 1,
    "currImpressions": 33,
    "prevImpressions": 185
  },
  {
    "url": "/blog/questions-to-ask-assisted-living",
    "isBlog": true,
    "currClicks": 11,
    "prevClicks": 10,
    "currImpressions": 1371,
    "prevImpressions": 1504
  },
  {
    "url": "/blog/right-time-to-move-to-assisted-living",
    "isBlog": true,
    "currClicks": 3,
    "prevClicks": 4,
    "currImpressions": 802,
    "prevImpressions": 881
  },
  {
    "url": "/blog/life-plan-community",
    "isBlog": true,
    "currClicks": 2,
    "prevClicks": 2,
    "currImpressions": 1635,
    "prevImpressions": 1690
  },
  {
    "url": "/blog/when-to-move-from-assisted-living-to-memory-care",
    "isBlog": true,
    "currClicks": 12,
    "prevClicks": 5,
    "currImpressions": 978,
    "prevImpressions": 1025
  },
  {
    "url": "/blog/what-is-independent-living-services",
    "isBlog": true,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 133,
    "prevImpressions": 172
  },
  {
    "url": "/blog/senior-moving-checklist-for-retirement-community",
    "isBlog": true,
    "currClicks": 3,
    "prevClicks": 5,
    "currImpressions": 908,
    "prevImpressions": 943
  },
  {
    "url": "/health-care-services/rehabilitation-services",
    "isBlog": false,
    "currClicks": 2,
    "prevClicks": 0,
    "currImpressions": 94,
    "prevImpressions": 126
  },
  {
    "url": "/independent-living",
    "isBlog": false,
    "currClicks": 2,
    "prevClicks": 2,
    "currImpressions": 542,
    "prevImpressions": 558
  },
  {
    "url": "/blog/talking-to-parents-about-moving-to-senior-community",
    "isBlog": true,
    "currClicks": 3,
    "prevClicks": 1,
    "currImpressions": 173,
    "prevImpressions": 185
  },
  {
    "url": "/health-care-services/assisted-living",
    "isBlog": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 64,
    "prevImpressions": 73
  },
  {
    "url": "/blog",
    "isBlog": true,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 174,
    "prevImpressions": 182
  },
  {
    "url": "/home/index",
    "isBlog": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 71,
    "prevImpressions": 79
  },
  {
    "url": "/dining",
    "isBlog": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 27,
    "prevImpressions": 35
  },
  {
    "url": "/images/celebrate-family-issues/08-sept-lake-views.pdf",
    "isBlog": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 3,
    "prevImpressions": 10
  },
  {
    "url": "/images/celebrate-family-issues/march-lake-views-1.pdf",
    "isBlog": false,
    "currClicks": 1,
    "prevClicks": 0,
    "currImpressions": 5,
    "prevImpressions": 11
  },
  {
    "url": "/two-bedroom-tower-apartment-with-den",
    "isBlog": false,
    "currClicks": 0,
    "prevClicks": 0,
    "currImpressions": 6,
    "prevImpressions": 12
  }
];

export const COSTSEG_TOP24_QUERIES: Omit<QueryComparisonRow, "clicksDiff" | "impressionsDiff" | "positionDiff">[] = [
  {
    "query": "cost segregation company",
    "isBranded": true,
    "prevClicks": 6,
    "currClicks": 6,
    "prevImpressions": 53,
    "currImpressions": 53,
    "prevPosition": 1,
    "currPosition": 2
  },
  {
    "query": "cost segregation platform",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 1,
    "currPosition": 2
  },
  {
    "query": "best cost segregation software",
    "isBranded": true,
    "prevClicks": 1,
    "currClicks": 1,
    "prevImpressions": 8,
    "currImpressions": 8,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "ai cost segregation software",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 1,
    "currPosition": 3
  },
  {
    "query": "automated cost segregation software",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "cost segregation software",
    "isBranded": true,
    "prevClicks": 5,
    "currClicks": 5,
    "prevImpressions": 43,
    "currImpressions": 43,
    "prevPosition": 2,
    "currPosition": 2
  },
  {
    "query": "best software for cost segregation studies",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 2
  },
  {
    "query": "cost segregation study software",
    "isBranded": true,
    "prevClicks": 5,
    "currClicks": 5,
    "prevImpressions": 43,
    "currImpressions": 43,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "top cost segregation software",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 2
  },
  {
    "query": "cost segregation study pricing",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 5,
    "currImpressions": 5,
    "prevPosition": 4,
    "currPosition": 10
  },
  {
    "query": "residential cost segregation",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 1,
    "prevImpressions": 5,
    "currImpressions": 5,
    "prevPosition": 20,
    "currPosition": 2
  },
  {
    "query": "cost segregation study price",
    "isBranded": true,
    "prevClicks": 1,
    "currClicks": 1,
    "prevImpressions": 5,
    "currImpressions": 5,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "how much does a cost segregation study cost",
    "isBranded": true,
    "prevClicks": 10,
    "currClicks": 10,
    "prevImpressions": 80,
    "currImpressions": 80,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "cost segregation study for apartment complex",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 13,
    "currImpressions": 13,
    "prevPosition": 12,
    "currPosition": 11
  },
  {
    "query": "online cost segregation",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 1,
    "prevImpressions": 23,
    "currImpressions": 23,
    "prevPosition": 10,
    "currPosition": 5
  },
  {
    "query": "cost segregation for short term rentals",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": null
  },
  {
    "query": "cost of cost segregation study for real estate",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 12,
    "currPosition": 12
  },
  {
    "query": "cost segregation for residential property",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 9,
    "currPosition": 9
  },
  {
    "query": "cost segregation tool",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 5,
    "currImpressions": 5,
    "prevPosition": 4,
    "currPosition": 4
  },
  {
    "query": "cost segregation study cost",
    "isBranded": true,
    "prevClicks": 2,
    "currClicks": 0,
    "prevImpressions": 80,
    "currImpressions": 80,
    "prevPosition": 12,
    "currPosition": null
  },
  {
    "query": "cost seg",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 1650,
    "currImpressions": 1650,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "diy cost segregation cost",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 20,
    "currPosition": null
  },
  {
    "query": "best cost segregation services for landlords",
    "isBranded": true,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 18,
    "currPosition": 3
  },
  {
    "query": "cost segregation study for rental property",
    "isBranded": true,
    "prevClicks": 1,
    "currClicks": 0,
    "prevImpressions": 65,
    "currImpressions": 65,
    "prevPosition": 10,
    "currPosition": 16
  }
];
export const COSTSEG_PAGES: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[] = [
  {
    "url": "Homepage",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 21,
    "prevImpressions": 1840,
    "currImpressions": 1840
  },
  {
    "url": "Pricing",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 11,
    "prevImpressions": 176,
    "currImpressions": 176
  },
  {
    "url": "Residential",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 2,
    "prevImpressions": 8,
    "currImpressions": 8
  },
  {
    "url": "Commercial - Apartment",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 1,
    "prevImpressions": 13,
    "currImpressions": 13
  },
  {
    "url": "Rental - Short Term",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3
  },
  {
    "url": "Real Estate - For Owners",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 1,
    "prevImpressions": 3,
    "currImpressions": 3
  },
  {
    "url": "Rental",
    "isBlog": false,
    "prevClicks": 0,
    "currClicks": 1,
    "prevImpressions": 65,
    "currImpressions": 65
  }
];

export const ABCOFFEE_TOP24_QUERIES: Omit<QueryComparisonRow, "clicksDiff" | "impressionsDiff" | "positionDiff">[] = [
  {
    "query": "best coffee brand",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3700,
    "currImpressions": 3700,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "indian coffee brands",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 2025,
    "currImpressions": 2025,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "specialty coffee brand",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 2025,
    "currImpressions": 2025,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "specialty coffee",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 1525,
    "currImpressions": 1525,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "best coffee brands in india",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 725,
    "currImpressions": 725,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "coffee website",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 600,
    "currImpressions": 600,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "top coffee brand",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 220,
    "currImpressions": 220,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "coffee store",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 148,
    "currImpressions": 148,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "india best coffee",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 148,
    "currImpressions": 148,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "buy coffee online",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 98,
    "currImpressions": 98,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "best coffee company",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 35,
    "currImpressions": 35,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "best coffee to buy",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 35,
    "currImpressions": 35,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "best coffee online",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 28,
    "currImpressions": 28,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "best coffee company in india",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 23,
    "currImpressions": 23,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "online coffee shop",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 18,
    "currImpressions": 18,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "buy coffee online india",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 8,
    "currImpressions": 8,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "coffee app",
    "isBranded": false,
    "prevClicks": 5,
    "currClicks": 8,
    "prevImpressions": 250,
    "currImpressions": 250,
    "prevPosition": 8,
    "currPosition": 8
  },
  {
    "query": "coffee online order",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 250,
    "currImpressions": 250,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "coffee ordering app",
    "isBranded": false,
    "prevClicks": 1,
    "currClicks": 1,
    "prevImpressions": 28,
    "currImpressions": 28,
    "prevPosition": 7,
    "currPosition": 7
  },
  {
    "query": "coffee app download",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 13,
    "currImpressions": 13,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "app to order coffee",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "coffee subscription",
    "isBranded": false,
    "prevClicks": 12,
    "currClicks": 12,
    "prevImpressions": 98,
    "currImpressions": 98,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "coffee subscription service",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 10,
    "currImpressions": 10,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "monthly coffee subscription",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 5,
    "currImpressions": 5,
    "prevPosition": 5,
    "currPosition": 5
  }
];
export const ABCOFFEE_PAGES: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[] = [
  {
    "url": "/",
    "isBlog": false,
    "prevClicks": 1030,
    "currClicks": 876,
    "prevImpressions": 8653,
    "currImpressions": 8644
  },
  {
    "url": "/collections/coffee",
    "isBlog": false,
    "prevClicks": 280,
    "currClicks": 310,
    "prevImpressions": 18400,
    "currImpressions": 19200
  },
  {
    "url": "/pages/coffee-app",
    "isBlog": false,
    "prevClicks": 95,
    "currClicks": 112,
    "prevImpressions": 9200,
    "currImpressions": 9800
  },
  {
    "url": "/collections/coffee-subscriptions",
    "isBlog": false,
    "prevClicks": 84,
    "currClicks": 92,
    "prevImpressions": 6400,
    "currImpressions": 6900
  },
  {
    "url": "/products/whiskey-barrel-aged-coffee",
    "isBlog": false,
    "prevClicks": 62,
    "currClicks": 75,
    "prevImpressions": 4200,
    "currImpressions": 4650
  }
];

export const VIPSHAADI_TOP24_QUERIES: Omit<QueryComparisonRow, "clicksDiff" | "impressionsDiff" | "positionDiff">[] = [
  {
    "query": "Keywords",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 0,
    "currImpressions": 0,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "tamil matrimony elite",
    "isBranded": false,
    "prevClicks": 1,
    "currClicks": 1,
    "prevImpressions": 28,
    "currImpressions": 28,
    "prevPosition": 5,
    "currPosition": 5
  },
  {
    "query": "elite match",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 10,
    "currImpressions": 10,
    "prevPosition": null,
    "currPosition": null
  },
  {
    "query": "agarwal elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 1,
    "currPosition": 1
  },
  {
    "query": "Gupta elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 1,
    "currPosition": 1
  },
  {
    "query": "brahmin elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 5,
    "currPosition": 5
  },
  {
    "query": "marathi brahmin elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 2
  },
  {
    "query": "baniya elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "patel elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "sindhi elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 1
  },
  {
    "query": "nri elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 6,
    "currPosition": 4
  },
  {
    "query": "gupta premium matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 4,
    "currPosition": 3
  },
  {
    "query": "elite matrimony gujarati",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 2
  },
  {
    "query": "reddiar elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 2
  },
  {
    "query": "Jain elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 2,
    "currPosition": 3
  },
  {
    "query": "nair elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "doctors elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "doctor elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 3,
    "currPosition": 3
  },
  {
    "query": "agarwal premium matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 4,
    "currPosition": 3
  },
  {
    "query": "engineer elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 5,
    "currPosition": null
  },
  {
    "query": "punjabi matrimony elite",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 4,
    "currPosition": 4
  },
  {
    "query": "christian elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 5,
    "currPosition": 4
  },
  {
    "query": "elite matrimony reddy",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 4,
    "currPosition": 5
  },
  {
    "query": "phd elite matrimony",
    "isBranded": false,
    "prevClicks": 0,
    "currClicks": 0,
    "prevImpressions": 3,
    "currImpressions": 3,
    "prevPosition": 4,
    "currPosition": 4
  }
];
export const VIPSHAADI_PAGES: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[] = [
  {
    "url": "/",
    "isBlog": false,
    "prevClicks": 186,
    "currClicks": 181,
    "prevImpressions": 2130,
    "currImpressions": 2222
  },
  {
    "url": "/blog/",
    "isBlog": true,
    "prevClicks": 886,
    "currClicks": 1090,
    "prevImpressions": 88620,
    "currImpressions": 119415
  },
  {
    "url": "/language/hindi-elite-matrimony-service/",
    "isBlog": false,
    "prevClicks": 42,
    "currClicks": 56,
    "prevImpressions": 1820,
    "currImpressions": 2140
  },
  {
    "url": "/language/tamil-elite-matrimony-service/",
    "isBlog": false,
    "prevClicks": 38,
    "currClicks": 49,
    "prevImpressions": 1640,
    "currImpressions": 1980
  },
  {
    "url": "/community/vaishnav-elite-matrimony-service/",
    "isBlog": false,
    "prevClicks": 24,
    "currClicks": 34,
    "prevImpressions": 980,
    "currImpressions": 1290
  }
];

export const COSTSEG_KEYWORDS_FULL: KeywordProjectionInput[] = [
  {
    "keyword": "cost segregation company",
    "pageType": "Pillar",
    "searchVolume": 210,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation platform",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best cost segregation software",
    "pageType": "Pillar",
    "searchVolume": 30,
    "currentRank": 1,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "ai cost segregation software",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "automated cost segregation software",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation software",
    "pageType": "Pillar",
    "searchVolume": 170,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best software for cost segregation studies",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study software",
    "pageType": "Pillar",
    "searchVolume": 170,
    "currentRank": 1,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "top cost segregation software",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study pricing",
    "pageType": "Pillar",
    "searchVolume": 20,
    "currentRank": 10,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "residential cost segregation",
    "pageType": "Pillar",
    "searchVolume": 20,
    "currentRank": 2,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study price",
    "pageType": "Pillar",
    "searchVolume": 20,
    "currentRank": 3,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "how much does a cost segregation study cost",
    "pageType": "Pillar",
    "searchVolume": 320,
    "currentRank": 3,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study for apartment complex",
    "pageType": "Pillar",
    "searchVolume": 50,
    "currentRank": 11,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "online cost segregation",
    "pageType": "Pillar",
    "searchVolume": 90,
    "currentRank": 5,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation for short term rentals",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost of cost segregation study for real estate",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 12,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation for residential property",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 9,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation tool",
    "pageType": "Pillar",
    "searchVolume": 20,
    "currentRank": 4,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study cost",
    "pageType": "Pillar",
    "searchVolume": 320,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost seg",
    "pageType": "Pillar",
    "searchVolume": 6600,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "diy cost segregation cost",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best cost segregation services for landlords",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "cost segregation study for rental property",
    "pageType": "Pillar",
    "searchVolume": 260,
    "currentRank": 16,
    "brandTerms": [
      "cost segregation",
      "costsegregation"
    ],
    "hasAiOverview": false
  }
];

export const ABCOFFEE_KEYWORDS_FULL: KeywordProjectionInput[] = [
  {
    "keyword": "best coffee brand",
    "pageType": "Pillar",
    "searchVolume": 14800,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "indian coffee brands",
    "pageType": "Pillar",
    "searchVolume": 8100,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "specialty coffee brand",
    "pageType": "Pillar",
    "searchVolume": 8100,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "specialty coffee",
    "pageType": "Pillar",
    "searchVolume": 6100,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee brands in india",
    "pageType": "Pillar",
    "searchVolume": 2900,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee website",
    "pageType": "Pillar",
    "searchVolume": 2400,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "top coffee brand",
    "pageType": "Pillar",
    "searchVolume": 880,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee store",
    "pageType": "Pillar",
    "searchVolume": 590,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "india best coffee",
    "pageType": "Pillar",
    "searchVolume": 590,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "buy coffee online",
    "pageType": "Pillar",
    "searchVolume": 390,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee company",
    "pageType": "Pillar",
    "searchVolume": 140,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee to buy",
    "pageType": "Pillar",
    "searchVolume": 140,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee online",
    "pageType": "Pillar",
    "searchVolume": 110,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee company in india",
    "pageType": "Pillar",
    "searchVolume": 90,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "online coffee shop",
    "pageType": "Pillar",
    "searchVolume": 70,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "buy coffee online india",
    "pageType": "Pillar",
    "searchVolume": 30,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee app",
    "pageType": "Pillar",
    "searchVolume": 1000,
    "currentRank": 8,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee online order",
    "pageType": "Pillar",
    "searchVolume": 1000,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee ordering app",
    "pageType": "Pillar",
    "searchVolume": 110,
    "currentRank": 7,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee app download",
    "pageType": "Pillar",
    "searchVolume": 50,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "app to order coffee",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee subscription",
    "pageType": "Pillar",
    "searchVolume": 390,
    "currentRank": 3,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee subscription service",
    "pageType": "Pillar",
    "searchVolume": 40,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "monthly coffee subscription",
    "pageType": "Pillar",
    "searchVolume": 20,
    "currentRank": 5,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "coffee subscription plan",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "best coffee subscription",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": "Not in Top 20",
    "brandTerms": [
      "abcoffee",
      "ab coffee"
    ],
    "hasAiOverview": false
  }
];

export const VIPSHAADI_KEYWORDS_FULL: KeywordProjectionInput[] = [
  {
    "keyword": "Keywords",
    "pageType": "Pillar",
    "searchVolume": null,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "tamil matrimony elite",
    "pageType": "Pillar",
    "searchVolume": 110,
    "currentRank": 5,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "elite match",
    "pageType": "Pillar",
    "searchVolume": 40,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "agarwal elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "Gupta elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "brahmin elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 5,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "marathi brahmin elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "baniya elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "patel elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "sindhi elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 1,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "nri elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 4,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "gupta premium matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "elite matrimony gujarati",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "reddiar elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 2,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "Jain elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "nair elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "doctors elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "doctor elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "agarwal premium matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "engineer elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "punjabi matrimony elite",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 4,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "christian elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 4,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "elite matrimony reddy",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 5,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "phd elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 4,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "vip elite matrimony",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": "Not in top 20",
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  },
  {
    "keyword": "nri matrimony usa",
    "pageType": "Pillar",
    "searchVolume": 10,
    "currentRank": 3,
    "brandTerms": [
      "vip shaadi",
      "vipshaadi"
    ],
    "hasAiOverview": false
  }
];

export const REDDIT_PERFORMANCE_BY_CLIENT: Record<string, RedditChannelMetrics> = {
  "vipshaadi": {
    "clientId": "vipshaadi",
    "contracted": true,
    "threadsPlannedMonthly": 5,
    "commentsPlannedMonthly": 50,
    "threadsLive": 14,
    "threadsRemoved": 2,
    "commentsLive": 133,
    "commentsRemoved": 16,
    "topCommunities": [
      "r/Review",
      "r/AskIndianWomen",
      "r/productreview",
      "r/Arrangedmarriage"
    ],
    "monthlyHistory": [
      {
        "month": "2026-08",
        "threadsLive": 3,
        "commentsLive": 30,
        "threadsTarget": 3,
        "commentsTarget": 30
      },
      {
        "month": "2026-09",
        "threadsLive": 5,
        "commentsLive": 50,
        "threadsTarget": 5,
        "commentsTarget": 50
      },
      {
        "month": "2026-10",
        "threadsLive": 5,
        "commentsLive": 50,
        "threadsTarget": 5,
        "commentsTarget": 50
      },
      {
        "month": "2026-11",
        "threadsLive": 1,
        "commentsLive": 3,
        "threadsTarget": 5,
        "commentsTarget": 50
      }
    ],
    "notes": "Months 1-3 targets 100% achieved (13 threads, 130 comments live); Month 4 active (1/5 threads, 3/50 comments live)."
  },
  "costseg": {
    "clientId": "costseg",
    "contracted": true,
    "threadsPlannedMonthly": 2,
    "commentsPlannedMonthly": 10,
    "threadsLive": 4,
    "threadsRemoved": 1,
    "commentsLive": 8,
    "commentsRemoved": 0,
    "topCommunities": [
      "r/USNetwork",
      "r/RentalInvesting",
      "r/realestateinvesting"
    ],
    "monthlyHistory": [
      {
        "month": "2026-07",
        "threadsLive": 1,
        "commentsLive": 4,
        "threadsTarget": 2,
        "commentsTarget": 10
      },
      {
        "month": "2026-08",
        "threadsLive": 1,
        "commentsLive": 4,
        "threadsTarget": 2,
        "commentsTarget": 10
      }
    ],
    "notes": "Threads live on r/USNetwork and r/RentalInvesting; 1 thread removed on r/realestateinvesting."
  },
  "abcoffee": {
    "clientId": "abcoffee",
    "contracted": true,
    "threadsPlannedMonthly": 4,
    "commentsPlannedMonthly": 20,
    "threadsLive": 0,
    "threadsRemoved": 0,
    "commentsLive": 0,
    "commentsRemoved": 0,
    "topCommunities": [
      "r/IndiaCoffee",
      "r/delhi",
      "r/mumbai"
    ],
    "monthlyHistory": [],
    "notes": "Sentiment Analysis - Reddit completed; 4 threads / 20 comments execution queued."
  },
  "lakeview": {
    "clientId": "lakeview",
    "contracted": false,
    "threadsPlannedMonthly": 0,
    "commentsPlannedMonthly": 0,
    "threadsLive": 0,
    "threadsRemoved": 0,
    "commentsLive": 0,
    "commentsRemoved": 0,
    "topCommunities": [],
    "monthlyHistory": [],
    "notes": "Reddit / Forum marketing not contracted in Lakeview Terrace monthly scope."
  },
  "happyco": {
    "clientId": "happyco",
    "contracted": false,
    "threadsPlannedMonthly": 0,
    "commentsPlannedMonthly": 0,
    "threadsLive": 0,
    "threadsRemoved": 0,
    "commentsLive": 0,
    "commentsRemoved": 0,
    "topCommunities": [],
    "monthlyHistory": [],
    "notes": "Reddit / Forum marketing not contracted in Happy Co. scope."
  }
};
