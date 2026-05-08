import { ComparisonRow } from '../types';
import { CheckCircle2, AlertCircle, TrendingUp } from 'lucide-react';

interface TableSummaryProps {
  rows: ComparisonRow[];
  sortedKeys: string[];
  activeFilter?: 'none' | 'low' | 'mid' | 'high' | null;
  onFilterChange?: (filter: 'none' | 'low' | 'mid' | 'high' | null) => void;
}

export default function TableSummary({ rows, sortedKeys, activeFilter = null, onFilterChange }: TableSummaryProps) {
  if (rows.length === 0) return null;

  // Find the selected month (the last one in sortedKeys usually represents the focus)
  const lastMonth = sortedKeys[sortedKeys.length - 1] || '---';

  let countNone = 0;
  let countLow = 0;
  let countMid = 0;
  let countHigh = 0;

  rows.forEach(row => {
    let maxAbsVar = 0;
    let hasTransitions = false;

    for (let i = 1; i < sortedKeys.length; i++) {
      const prev = row.vals[sortedKeys[i - 1]];
      const cur = row.vals[sortedKeys[i]];

      if (prev > 0) {
        const pct = Math.round(((cur - prev) / prev) * 100);
        const absVar = Math.abs(pct);
        if (absVar > maxAbsVar) maxAbsVar = absVar;
        hasTransitions = true;
      } else if (prev === 0 && cur > 0) {
        // "NEW" product transition
        maxAbsVar = 100; // Treat as high variation
        hasTransitions = true;
      }
    }

    if (!hasTransitions || maxAbsVar === 0) {
      countNone++;
    } else if (maxAbsVar <= 10) {
      countLow++;
    } else if (maxAbsVar <= 20) {
      countMid++;
    } else {
      countHigh++;
    }
  });

  const handleCardClick = (type: 'none' | 'low' | 'mid' | 'high') => {
    if (!onFilterChange) return;
    if (activeFilter === type) {
      onFilterChange(null);
    } else {
      onFilterChange(type);
    }
  };

  const total = rows.length;
  const getPercentage = (count: number) => {
    if (total === 0) return '0%';
    return `${Math.round((count / total) * 100)}%`;
  };

  return (
    <div className="flex flex-col">
      <div className="p-4 bg-slate-50/50 border-b border-slate-200">
        <p className="text-xs text-slate-500 italic leading-snug">
          <strong>Lectura:</strong> La columna "Variación %" compara los kilos del pronóstico <strong>Anterior</strong> vs <strong>Actual</strong> para el periodo seleccionado ({lastMonth}). 
          Un porcentaje positivo indica un incremento en la proyección de demanda, negativo indica una reducción.
        </p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-slate-50/80 border-b border-slate-200">
      <div 
        onClick={() => handleCardClick('none')}
        className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95 ${
          activeFilter === 'none' ? 'bg-green-50 border-green-200 ring-2 ring-green-100' : 'bg-white border-slate-200 hover:border-green-200'
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
          activeFilter === 'none' ? 'bg-green-600 text-white' : 'bg-green-50 text-green-600'
        }`}>
          <CheckCircle2 size={20} />
        </div>
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${activeFilter === 'none' ? 'text-green-700' : 'text-slate-400'}`}>0% Variación</p>
          <div className="flex items-baseline gap-2">
            <p className="text-xl font-bold text-slate-900">{countNone}</p>
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight">items ({getPercentage(countNone)})</span>
          </div>
        </div>
      </div>

      <div 
        onClick={() => handleCardClick('low')}
        className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95 ${
          activeFilter === 'low' ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-100' : 'bg-white border-slate-200 hover:border-blue-200'
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
          activeFilter === 'low' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'
        }`}>
          <TrendingUp size={20} />
        </div>
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${activeFilter === 'low' ? 'text-blue-700' : 'text-slate-400'}`}>0% - 10% Var</p>
          <div className="flex items-baseline gap-2">
            <p className="text-xl font-bold text-slate-900">{countLow}</p>
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight">items ({getPercentage(countLow)})</span>
          </div>
        </div>
      </div>

      <div 
        onClick={() => handleCardClick('mid')}
        className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95 ${
          activeFilter === 'mid' ? 'bg-orange-50 border-orange-200 ring-2 ring-orange-100' : 'bg-white border-slate-200 hover:border-orange-200'
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
          activeFilter === 'mid' ? 'bg-orange-600 text-white' : 'bg-orange-50 text-orange-600'
        }`}>
          <AlertCircle size={20} />
        </div>
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${activeFilter === 'mid' ? 'text-orange-700' : 'text-slate-400'}`}>10% - 20% Var</p>
          <div className="flex items-baseline gap-2">
            <p className="text-xl font-bold text-slate-900">{countMid}</p>
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight">items ({getPercentage(countMid)})</span>
          </div>
        </div>
      </div>

      <div 
        onClick={() => handleCardClick('high')}
        className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95 ${
          activeFilter === 'high' ? 'bg-red-50 border-red-200 ring-2 ring-red-100' : 'bg-white border-slate-200 hover:border-red-200'
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
          activeFilter === 'high' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600'
        }`}>
          <AlertCircle size={20} />
        </div>
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${activeFilter === 'high' ? 'text-red-700' : 'text-slate-400'}`}>&gt; 20% Var</p>
          <div className="flex items-baseline gap-2">
            <p className="text-xl font-bold text-slate-900">{countHigh}</p>
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-tight">items ({getPercentage(countHigh)})</span>
          </div>
        </div>
      </div>
    </div>
  </div>
);
}
