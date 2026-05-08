import { useState, useMemo } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { ProcessedFile, ComparisonRow } from '../types';
import { formatKg } from '../utils';
import TableSummary from './TableSummary';

interface ComparisonTableProps {
  filesData: Record<string, ProcessedFile>;
  sortedKeys: string[];
  rows: ComparisonRow[];
  selectedMonth: string;
  emptyMessage?: string;
  showSummary?: boolean;
  compact?: boolean;
}

type SortConfig = {
  key: string | 'desc' | 'actual';
  direction: 'asc' | 'desc';
} | null;

export default function ComparisonTable({
  filesData,
  sortedKeys,
  rows,
  selectedMonth,
  emptyMessage = "No hay datos para esta selección.",
  showSummary = true,
  compact = false
}: ComparisonTableProps) {
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);

  const sortedRows = useMemo(() => {
    if (!sortConfig) return rows;

    return [...rows].sort((a, b) => {
      let aVal: any;
      let bVal: any;

      if (sortConfig.key === 'desc') {
        aVal = a.desc;
        bVal = b.desc;
      } else if (sortConfig.key === 'actual') {
        aVal = a.actuals?.[selectedMonth] || 0;
        bVal = b.actuals?.[selectedMonth] || 0;
      } else {
        aVal = a.vals[sortConfig.key] || 0;
        bVal = b.vals[sortConfig.key] || 0;
      }

      if (aVal < bVal) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (aVal > bVal) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  }, [rows, sortConfig, selectedMonth]);

  if (rows.length === 0) {
    return (
      <div className="p-12 text-center text-slate-400 italic">
        {emptyMessage}
      </div>
    );
  }

  const handleSort = (key: string | 'desc' | 'actual') => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: string | 'desc' | 'actual') => {
    if (!sortConfig || sortConfig.key !== key) return <ChevronsUpDown size={12} className="text-slate-300" />;
    return sortConfig.direction === 'asc' ? <ChevronUp size={12} className="text-blue-600" /> : <ChevronDown size={12} className="text-blue-600" />;
  };

  const tdClass = compact ? "px-4 py-2" : "px-6 py-4";
  const thClass = compact ? "px-4 py-2" : "px-6 py-4";
  const fontSize = compact ? "text-xs" : "text-sm";

  return (
    <div className="flex flex-col">
      {showSummary && <TableSummary rows={rows} sortedKeys={sortedKeys} />}
      <div className="overflow-x-auto">
        <table className={`w-full ${fontSize} text-left`}>
        <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
          <tr>
            <th 
              className={`${thClass} min-w-[250px] cursor-pointer hover:bg-slate-200 transition-colors group`}
              onClick={() => handleSort('desc')}
            >
              <div className="flex items-center gap-1">
                Producto
                {getSortIcon('desc')}
              </div>
            </th>
            {sortedKeys.map(key => (
              <th 
                key={key} 
                className={`${thClass} text-right border-l border-slate-200 bg-slate-50/50 min-w-[120px] cursor-pointer hover:bg-slate-200 transition-colors group`}
                onClick={() => handleSort(key)}
              >
                <div className="flex flex-col items-end">
                  <div className="flex items-center gap-1">
                    Pronóstico en:
                    {getSortIcon(key)}
                  </div>
                  <span className="text-[10px] font-bold text-blue-800 uppercase">
                    {filesData[key].displayName}
                  </span>
                </div>
              </th>
            ))}
            <th 
              className={`${thClass} text-right border-l-2 border-slate-300 bg-emerald-50 text-emerald-900 min-w-[120px] cursor-pointer hover:bg-emerald-100 transition-colors group`}
              onClick={() => handleSort('actual')}
            >
              <div className="flex items-center justify-end gap-1">
                Venta Real
                {getSortIcon('actual')}
              </div>
            </th>
            <th className={`${thClass} text-right border-l border-slate-200 bg-slate-50 text-slate-900 min-w-[100px]`}>
              Gap % vs Últ.
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {sortedRows.map(item => {
            const actualVal = item.actuals?.[selectedMonth] || 0;
            const latestForecastKey = sortedKeys[sortedKeys.length - 1];
            const latestForecastVal = latestForecastKey ? (item.vals[latestForecastKey] || 0) : 0;
            
            let gapContent = null;
            if (actualVal > 0 && latestForecastVal > 0) {
               const gap = ((actualVal - latestForecastVal) / latestForecastVal) * 100;
               const roundedGap = Math.round(gap);
               const colorClass = roundedGap > 0 ? 'text-green-600' : (roundedGap < 0 ? 'text-red-600' : 'text-slate-400');
               gapContent = (
                 <span className={`${colorClass} font-bold`}>
                   {roundedGap > 0 ? '+' : ''}{roundedGap}%
                 </span>
               );
            }

            return (
              <tr key={item.code} className="hover:bg-slate-50 transition-colors">
                <td className={tdClass}>
                  <div className={`font-medium text-slate-900 leading-tight ${compact ? 'text-xs' : ''}`}>{item.desc}</div>
                  <div className="text-[9px] text-slate-400 font-mono mt-0.5">{item.code}</div>
                </td>

                {sortedKeys.map((key, idx) => {
                  const curVal = item.vals[key] || 0;
                  const baseVal = item.vals[sortedKeys[0]] || 0;
                  let varContent = null;
                  let acumContent = null;
                  
                  if (idx > 0) {
                    const prevVal = item.vals[sortedKeys[idx-1]] || 0;
                    
                    if (prevVal > 0 && curVal > 0) {
                      const pct = ((curVal - prevVal) / prevVal) * 100;
                      const roundedPct = Math.round(pct);
                      const colorClass = roundedPct > 0 ? 'text-green-600' : (roundedPct < 0 ? 'text-red-600' : 'text-slate-400');
                      varContent = (
                        <span className={`${colorClass} font-bold`}>
                          {roundedPct > 0 ? '+' : ''}{roundedPct}%
                        </span>
                      );
                    } else if (prevVal === 0 && curVal > 0) {
                      varContent = <span className="text-blue-600 font-bold text-[9px]">NUEVO</span>;
                    } else if (prevVal > 0 && curVal === 0) {
                      varContent = <span className="text-red-400 font-bold text-[9px]">-100%</span>;
                    } else {
                      varContent = <span>-</span>;
                    }

                    if (baseVal > 0 && curVal > 0 && idx > 1) {
                      const acumPct = ((curVal - baseVal) / baseVal) * 100;
                      const roundedAcumPct = Math.round(acumPct);
                      const colorClass = roundedAcumPct > 0 ? 'text-green-500' : (roundedAcumPct < 0 ? 'text-red-500' : 'text-slate-400');
                      acumContent = (
                        <span className={`${colorClass} opacity-80 font-medium text-[8px]`}>
                          ({roundedAcumPct > 0 ? '+' : ''}{roundedAcumPct}% Σ)
                        </span>
                      );
                    }
                  } else {
                    varContent = <span className="text-slate-300 text-[9px]">Base</span>;
                  }

                  return (
                    <td key={key} className={`${tdClass} text-right border-l border-slate-50`}>
                      <div className={`font-mono ${compact ? 'text-xs' : 'text-sm'} ${curVal > 0 ? 'text-slate-900 font-bold' : 'text-slate-300'}`}>
                        {curVal > 0 ? formatKg(Math.round(curVal)) : '0'}
                      </div>
                      <div className="text-[9px] mt-0.5 flex flex-col items-end leading-none gap-0.5">
                        {varContent}
                        {acumContent}
                      </div>
                    </td>
                  );
                })}

                <td className={`${tdClass} text-right border-l-2 border-emerald-100 bg-emerald-50/30`}>
                  <div className={`font-mono ${compact ? 'text-xs' : 'text-sm'} ${actualVal > 0 ? 'text-emerald-900 font-black' : 'text-slate-300'}`}>
                    {actualVal > 0 ? formatKg(Math.round(actualVal)) : '0'}
                  </div>
                </td>
                
                <td className={`${tdClass} text-right border-l border-slate-100 bg-slate-50/50`}>
                  <div className={`text-[10px] ${compact ? 'text-[9px]' : ''}`}>
                    {gapContent || <span className="text-slate-300">-</span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
  );
}
