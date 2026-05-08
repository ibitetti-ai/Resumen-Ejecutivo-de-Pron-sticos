export interface ComparisonRow {
  code: string;
  desc: string;
  vals: Record<string, number>;
  actuals?: Record<string, number>; // Month -> Value
}

export interface ProductData {
  desc: string;
  sector: string;
  monthlyValues: Record<string, number>;
}

export interface ProcessedFile {
  fileName: string;
  displayName: string;
  firstMonthDate: Date;
  grandTotal: number;
  sectorTotals: Record<string, number>; // New field
  supportedMonths: Set<string>;
  monthlyTotals?: Record<string, number>; // Total for each month in this file
  bySector: Set<string>;
  byProduct: Record<string, ProductData>;
}

export interface MonthlyVariation {
  code: string;
  desc: string;
  vals: Record<string, number>;
}
