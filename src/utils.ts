export const monthShortNames: Record<string, number> = {
  'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
  'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11,
  'ene': 0, 'abr': 3, 'ago': 7, 'dic': 11
};

export const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthYear(d: Date): string {
  return `${monthNamesEn[d.getMonth()]} (${d.getFullYear()})`;
}

export function parseMonthYear(str: string): Date {
  try {
    const clean = str.toLowerCase().trim();
    // Try Month (Year) format
    const match = clean.match(/([a-z]{3}).*?\((\d{4})\)/);
    if (match) {
      const monthPrefix = match[1];
      const month = monthShortNames[monthPrefix as keyof typeof monthShortNames] ?? 0;
      const year = parseInt(match[2]);
      return new Date(year, month, 1);
    }
    
    // Try Month Year format (Jan 26, Ene 26)
    const match2 = clean.match(/([a-z]{3}).*?(\d{2,4})/);
    if (match2) {
      const monthPrefix = match2[1];
      const month = monthShortNames[monthPrefix as keyof typeof monthShortNames] ?? 0;
      let year = parseInt(match2[2]);
      if (year < 100) year += 2000;
      return new Date(year, month, 1);
    }
  } catch (e) {
    console.error("Error parsing month-year:", str);
  }
  return new Date(0);
}

export function cleanNumber(val: any): number {
  if (!val || typeof val !== 'string' || val.trim() === "") return 0;
  let s = val.toString().trim();
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  return parseFloat(s) || 0;
}

export function formatKg(n: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(n);
}

export function getSortedMonths(months: Set<string> | string[]): string[] {
  return Array.from(months).sort((a, b) => 
    parseMonthYear(a).getTime() - parseMonthYear(b).getTime()
  );
}

export function getLastCompleteMonthLabel(): string {
  const d = new Date();
  // Get last month
  d.setMonth(d.getMonth() - 1);
  return formatMonthYear(d);
}
