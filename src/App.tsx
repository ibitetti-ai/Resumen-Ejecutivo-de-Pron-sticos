/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, ChangeEvent, useEffect } from 'react';
import Papa from 'papaparse';
import { Upload, BarChart, Info, FileText, Download, Link, X, RefreshCw } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { motion, AnimatePresence } from 'motion/react';
import { ProcessedFile, ComparisonRow, ProductData } from './types';
import { 
  parseMonthYear, 
  cleanNumber, 
  formatKg,
  formatMonthYear,
  getLastCompleteMonthLabel
} from './utils';
import TrendChart from './components/TrendChart';
import ComparisonTable from './components/ComparisonTable';
import { DeviationChart } from './components/DeviationChart';
import TableSummary from './components/TableSummary';

export default function App() {
  const [filesData, setFilesData] = useState<Record<string, ProcessedFile>>({});
  const [availableMonths, setAvailableMonths] = useState<Set<string>>(new Set());
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [deviationChartSector, setDeviationChartSector] = useState<string>('ALL');
  const [variationFilter, setVariationFilter] = useState<'none' | 'low' | 'mid' | 'high' | null>(null);
  const [actualsData, setActualsData] = useState<Record<string, Record<string, number>>>({}); // code -> month -> value
  const [isLoading, setIsLoading] = useState(false);
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [sheetUrl, setSheetUrl] = useState('');
  const [googleApiKey, setGoogleApiKey] = useState('');
  const [savedUrls, setSavedUrls] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncInfo, setShowSyncInfo] = useState(false);

  // Set default selected month when data is loaded
  useEffect(() => {
    if (!selectedMonth && availableMonths.size > 0) {
      const sorted = Array.from(availableMonths);
      const defaultLabel = getLastCompleteMonthLabel();
      if (sorted.includes(defaultLabel)) {
        setSelectedMonth(defaultLabel);
      } else {
        setSelectedMonth(sorted[0]);
      }
    }
  }, [availableMonths, selectedMonth]);

  // Load saved configuration on mount
  useEffect(() => {
    const saved = localStorage.getItem('forecast-sheet-urls');
    const savedKey = localStorage.getItem('google-api-key');
    if (saved) {
      try {
        setSavedUrls(JSON.parse(saved));
      } catch (e) { console.error(e); }
    }
    if (savedKey) setGoogleApiKey(savedKey);
  }, []);

  const saveUrls = (urls: string[]) => {
    setSavedUrls(urls);
    localStorage.setItem('forecast-sheet-urls', JSON.stringify(urls));
  };

  const saveApiKey = (key: string) => {
    setGoogleApiKey(key);
    localStorage.setItem('google-api-key', key);
  };

  const processCsvData = (csvText: string, fileName: string) => {
    return new Promise<void>((resolve) => {
      Papa.parse(csvText, {
        header: false,
        skipEmptyLines: true,
        error: (error) => {
          console.error(`Error parseando ${fileName}:`, error);
          resolve();
        },
        complete: (results) => {
          const data = results.data as string[][];
          if (!data || data.length < 2) return resolve();

          // Handle "Venta" (Actuals) files
          if (fileName.toLowerCase().includes('venta')) {
            const headers = data[0];
            const monthIndices: { label: string; index: number }[] = [];
            
            headers.forEach((h, idx) => {
              if (idx < 2) return;
              const cleanH = h.trim();
              if (!cleanH) return;

              const date = parseMonthYear(cleanH);
              if (date.getTime() > 0) {
                monthIndices.push({ label: formatMonthYear(date), index: idx });
              }
            });

            const newActuals = { ...actualsData };
            data.slice(1).forEach(row => {
              const code = row[0]?.trim();
              if (!code) return;
              if (!newActuals[code]) newActuals[code] = {};
              
              monthIndices.forEach(mi => {
                const val = cleanNumber(row[mi.index]);
                newActuals[code][mi.label] = val;
              });
            });
            setActualsData(newActuals);
            return resolve();
          }

          const headers = data[0];
          const monthColumns: { name: string; index: number; date: Date }[] = [];

          headers.forEach((h, index) => {
            const date = parseMonthYear(h);
            if (date.getTime() > 0) {
              monthColumns.push({ name: formatMonthYear(date), index, date });
            }
          });

          monthColumns.sort((a, b) => a.date.getTime() - b.date.getTime());
          const relevantMonthsForSum = monthColumns.slice(0, 12);
          const relevantMonthNames = relevantMonthsForSum.map(m => m.name);
          
          const displayName = monthColumns.length > 0 ? monthColumns[0].name : fileName;

          const processed: ProcessedFile = {
            fileName,
            displayName,
            firstMonthDate: monthColumns.length > 0 ? monthColumns[0].date : new Date(0),
            grandTotal: 0,
            sectorTotals: {} as Record<string, number>,
            monthlyTotals: {} as Record<string, number>,
            supportedMonths: new Set(monthColumns.map(m => m.name)),
            bySector: new Set(),
            byProduct: {}
          };

          const rows = data.slice(1);
          rows.forEach(row => {
            if (!row[2]) return;
            const sector = (row[0] || 'SIN SECTOR').trim();
            const code = row[2].trim();
            const desc = row[3]?.trim() || '';

            const monthlyValues: Record<string, number> = {};
            let productSum12m = 0;

            monthColumns.forEach(m => {
              const val = cleanNumber(row[m.index]);
              monthlyValues[m.name] = val;
              processed.monthlyTotals![m.name] = (processed.monthlyTotals![m.name] || 0) + val;
              if (relevantMonthNames.includes(m.name)) {
                productSum12m += val;
              }
            });

            processed.grandTotal += productSum12m;
            processed.sectorTotals[sector] = (processed.sectorTotals[sector] || 0) + productSum12m;
            processed.bySector.add(sector);
            processed.byProduct[code] = { desc, sector, monthlyValues };
          });

          setFilesData(prev => ({ ...prev, [fileName]: processed }));
          
          const newMonthsFound = new Set(monthColumns.map(m => m.name));
          setAvailableMonths(prev => {
            const joined = new Set([...Array.from(prev as Set<string>), ...Array.from(newMonthsFound)]);
            return new Set((Array.from(joined) as string[]).sort((a: string, b: string) => 
              parseMonthYear(a).getTime() - parseMonthYear(b).getTime()
            ));
          });

          resolve();
        }
      });
    });
  };

  const handleDriveImport = async (url: string) => {
    if (!url) return;
    
    setIsLoading(true);
    console.log("Iniciando importación desde:", url);
    
    try {
      // Is it a folder?
      const folderMatch = url.match(/\/folders\/([a-zA-Z0-9-_]+)/);
      if (folderMatch) {
        const folderId = folderMatch[1];
        if (!googleApiKey) {
          alert("Para sincronizar una CARPETA completa necesitas configurar una 'Google API Key' en la sección de abajo.");
          setIsLoading(false);
          return;
        }

        console.log("Detectada carpeta ID:", folderId);
        // Query both CSVs and Google Sheets
        const q = encodeURIComponent(`'${folderId}' in parents and (mimeType='text/csv' or mimeType='application/vnd.google-apps.spreadsheet') and trashed=false`);
        const listUrl = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType)&key=${googleApiKey}`;
        
        const listResponse = await fetch(listUrl);
        if (!listResponse.ok) {
          const errData = await listResponse.json();
          throw new Error(`Error Drive API (${listResponse.status}): ${errData.error?.message || 'Permiso denegado o ID inválido'}`);
        }

        const listData = await listResponse.json();
        const files = listData.files || [];
        console.log(`Encontrados ${files.length} archivos en carpeta.`);

        if (files.length === 0) {
          alert("No se encontraron archivos CSV o Sheets en esa carpeta. Verifica que la carpeta esté compartida con 'Cualquier persona con el enlace'.");
        }

        for (const file of files) {
          try {
            console.log(`Descargando: ${file.name} (${file.mimeType})`);
            let downloadUrl = '';
            if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
              downloadUrl = `https://docs.google.com/spreadsheets/d/${file.id}/export?format=csv`;
            } else {
              downloadUrl = `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&key=${googleApiKey}`;
            }

            const res = await fetch(downloadUrl);
            if (!res.ok) {
              console.warn(`No se pudo descargar ${file.name}: ${res.status}`);
              continue;
            }
            const csvText = await res.text();
            await processCsvData(csvText, file.name);
          } catch (fileErr) {
            console.error(`Error con archivo ${file.name}:`, fileErr);
          }
        }
      } else {
        // Handle individual file/sheet (existing logic)
        console.log("Detectado archivo individual");
        let fetchUrl = url;
        if (url.includes('docs.google.com/spreadsheets')) {
          if (url.includes('/pub')) {
             if (!url.includes('output=csv')) {
               fetchUrl = url + (url.includes('?') ? '&' : '?') + 'output=csv';
             }
          } else {
            const idMatch = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
            if (idMatch) {
              const id = idMatch[1];
              const gidMatch = url.match(/gid=([0-9]+)/);
              const gid = gidMatch ? gidMatch[1] : '0';
              fetchUrl = `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
            }
          }
        } else if (url.includes('drive.google.com/file/d/')) {
          const idMatch = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
          if (idMatch) {
            fetchUrl = `https://docs.google.com/uc?export=download&id=${idMatch[1]}`;
          }
        }

        const response = await fetch(fetchUrl);
        if (!response.ok) throw new Error(`Error HTTP ${response.status}. Verifica permisos.`);
        const csvText = await response.text();
        await processCsvData(csvText, `DirectImport_${new Date().getTime()}`);
      }

      if (!savedUrls.includes(url)) saveUrls([...savedUrls, url]);
      setShowUrlModal(false);
      setSheetUrl('');
    } catch (error: any) {
      console.error("Import error detail:", error);
      alert(`Error de sincronización: ${error.message || "Verifica conexión y permisos"}`);
    } finally {
      setIsLoading(false);
    }
  };

  const syncAllSaved = async () => {
    setIsSyncing(true);
    try {
      for (const url of savedUrls) {
        await handleDriveImport(url);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const sortedKeys = useMemo(() => {
    return Object.keys(filesData).sort((a, b) => 
      filesData[a].firstMonthDate.getTime() - filesData[b].firstMonthDate.getTime()
    );
  }, [filesData]);

  const { sortedMonths, productToSector } = useMemo(() => {
    const sorted = (Array.from(availableMonths) as string[]).sort((a, b) => 
      parseMonthYear(a).getTime() - parseMonthYear(b).getTime()
    );

    const mapping: Record<string, string> = {};
    Object.values(filesData).forEach((file: ProcessedFile) => {
      Object.entries(file.byProduct).forEach(([code, data]) => {
        mapping[code] = data.sector;
      });
    });

    return { sortedMonths: sorted, productToSector: mapping };
  }, [availableMonths, filesData]);

  const deviationData = useMemo(() => {
    return sortedMonths.map(month => {
      const monthDate = parseMonthYear(month);
      
      // Calculate Total Actuals for this month, filtered by sector
      let ventaReal = 0;
      Object.entries(actualsData).forEach(([code, codes]) => {
        const sector = productToSector[code];
        if (deviationChartSector === 'ALL' || (sector && sector === deviationChartSector)) {
          ventaReal += (codes as Record<string, number>)[month] || 0;
        }
      });

      // Pronóstico Mes Correspondiente (filtered by sector)
      const currentFileKey = Object.keys(filesData).find(key => 
        filesData[key].firstMonthDate.getTime() === monthDate.getTime()
      );
      let pronosticoActual = 0;
      if (currentFileKey) {
        const file = filesData[currentFileKey];
        if (deviationChartSector === 'ALL') {
          pronosticoActual = file.monthlyTotals?.[month] || 0;
        } else {
          Object.values(file.byProduct).forEach((prod: ProductData) => {
            if (prod.sector === deviationChartSector) {
              pronosticoActual += prod.monthlyValues[month] || 0;
            }
          });
        }
      }

      // Pronóstico Mes Anterior (filtered by sector)
      const prevMonthDate = new Date(monthDate);
      prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
      const prevFileKey = Object.keys(filesData).find(key => 
        filesData[key].firstMonthDate.getTime() === prevMonthDate.getTime()
      );
      let pronosticoAnterior = 0;
      if (prevFileKey) {
        const file = filesData[prevFileKey];
        if (deviationChartSector === 'ALL') {
          pronosticoAnterior = file.monthlyTotals?.[month] || 0;
        } else {
          Object.values(file.byProduct).forEach((prod: ProductData) => {
            if (prod.sector === deviationChartSector) {
              pronosticoAnterior += prod.monthlyValues[month] || 0;
            }
          });
        }
      }

      return {
        month,
        pronosticoAnterior,
        pronosticoActual,
        ventaReal,
        gap: pronosticoActual > 0 ? ((ventaReal - pronosticoActual) / pronosticoActual) * 100 : 0
      };
    }).filter(d => d.ventaReal > 0);
  }, [filesData, sortedMonths, actualsData, deviationChartSector, productToSector]);

  const allSectors = useMemo(() => {
    const sectors = new Set<string>();
    Object.values(filesData).forEach((f: ProcessedFile) => {
      (f.bySector as Set<string>).forEach(s => sectors.add(s));
    });
    return Array.from(sectors).sort();
  }, [filesData]);

  const { allContinuous, allSpliced, filesWithSelectedMonth } = useMemo(() => {
    const continuous: ComparisonRow[] = [];
    const spliced: ComparisonRow[] = [];

    if (!selectedMonth || Object.keys(filesData).length === 0) {
      return { allContinuous: [], allSpliced: [], filesWithSelectedMonth: [] };
    }

    const allCodes = new Set<string>();
    Object.values(filesData).forEach((f: ProcessedFile) => 
      Object.keys(f.byProduct).forEach(code => allCodes.add(code))
    );

    const filesWithSelectedMonth = sortedKeys.filter(key => 
      filesData[key].supportedMonths.has(selectedMonth)
    );

    allCodes.forEach(code => {
      let pInfo: ProductData | null = null;
      const vals: Record<string, number> = {};
      let hasPositiveVal = false;
      let hasZeroValInSupportedFiles = false;
      
      sortedKeys.forEach(key => {
        const p = filesData[key].byProduct[code];
        const val = p?.monthlyValues[selectedMonth] || 0;
        vals[key] = val;
        
        if (val > 0) {
          hasPositiveVal = true;
        }

        // Only mark as "zero" (spliced) if the file actually supports this month 
        // AND the product is missing or 0 in it.
        if (filesData[key].supportedMonths.has(selectedMonth) && val <= 0) {
          hasZeroValInSupportedFiles = true;
        }

        if (!pInfo && p) pInfo = p;
      });

      if (hasPositiveVal && pInfo && (selectedCategory === "ALL" || pInfo.sector === selectedCategory)) {
        const row: ComparisonRow = { 
          code, 
          desc: pInfo.desc, 
          vals,
          actuals: actualsData[code] || {}
        };
        
        // Calculate variation category for filtering
        let maxAbsVar = 0;
        let hasTransitions = false;
        const keysForVar = filesWithSelectedMonth;

        // A product is continuous if it has no zeros in any of the files that support the selected month
        if (hasZeroValInSupportedFiles) {
          spliced.push(row);
        } else {
          continuous.push(row);
        }
      }
    });

    const sortByDesc = (a: ComparisonRow, b: ComparisonRow) => a.desc.localeCompare(b.desc);
    return {
      allContinuous: [...continuous].sort(sortByDesc),
      allSpliced: [...spliced].sort(sortByDesc),
      filesWithSelectedMonth
    };
  }, [filesData, sortedKeys, selectedMonth, selectedCategory]);

  const { continuousProducts, splicedProducts } = useMemo(() => {
    if (!variationFilter) {
      return { continuousProducts: allContinuous, splicedProducts: allSpliced };
    }

    const filterRows = (rows: ComparisonRow[]) => rows.filter(row => {
      let maxAbsVar = 0;
      let hasTransitions = false;
      const keysForVar = filesWithSelectedMonth;

      for (let i = 1; i < keysForVar.length; i++) {
        const prev = row.vals[keysForVar[i-1]];
        const cur = row.vals[keysForVar[i]];
        if (prev > 0) {
          const pct = Math.abs(Math.round(((cur - prev) / prev) * 100));
          if (pct > maxAbsVar) maxAbsVar = pct;
          hasTransitions = true;
        } else if (prev === 0 && cur > 0) {
          maxAbsVar = 100;
          hasTransitions = true;
        }
      }

      let cat: 'none' | 'low' | 'mid' | 'high' = 'none';
      if (!hasTransitions || maxAbsVar === 0) cat = 'none';
      else if (maxAbsVar <= 10) cat = 'low';
      else if (maxAbsVar <= 20) cat = 'mid';
      else cat = 'high';

      return cat === variationFilter;
    });

    return {
      continuousProducts: filterRows(allContinuous),
      splicedProducts: filterRows(allSpliced)
    };
  }, [allContinuous, allSpliced, variationFilter, filesWithSelectedMonth]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    setIsLoading(true);
    const newFilesData = { ...filesData };
    const newMonths = new Set(availableMonths);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      await new Promise<void>((resolve) => {
        Papa.parse(file, {
          header: false,
          skipEmptyLines: true,
          complete: (results) => {
            const data = results.data as string[][];
            if (data.length < 2) return resolve();

            const headers = data[0];
            const monthColumns: { name: string; index: number; date: Date }[] = [];

            headers.forEach((h, index) => {
              const date = parseMonthYear(h);
              if (date.getTime() > 0) {
                monthColumns.push({ name: formatMonthYear(date), index, date });
              }
            });

            monthColumns.sort((a, b) => a.date.getTime() - b.date.getTime());
            const relevantMonthsForSum = monthColumns.slice(0, 12);
            const relevantMonthNames = relevantMonthsForSum.map(m => m.name);
            const startMonthLabel = monthColumns.length > 0 ? monthColumns[0].name : file.name;

            monthColumns.forEach(m => {
              newMonths.add(m.name);
            });

            const rows = data.slice(1);
            const processed: ProcessedFile = {
              fileName: file.name,
              displayName: startMonthLabel,
              firstMonthDate: monthColumns.length > 0 ? monthColumns[0].date : new Date(0),
              grandTotal: 0,
              sectorTotals: {} as Record<string, number>,
              monthlyTotals: {} as Record<string, number>,
              supportedMonths: new Set(monthColumns.map(m => m.name)),
              bySector: new Set(),
              byProduct: {}
            };

            rows.forEach(row => {
              if (!row[2]) return; // Skip rows without code
              const sector = (row[0] || 'SIN SECTOR').trim();
              const code = row[2].trim();
              const desc = row[3]?.trim() || '';

              const monthlyValues: Record<string, number> = {};
              let productSum12m = 0;

              monthColumns.forEach(m => {
                const val = cleanNumber(row[m.index]);
                monthlyValues[m.name] = val;
                processed.monthlyTotals![m.name] = (processed.monthlyTotals![m.name] || 0) + val;
                if (relevantMonthNames.includes(m.name)) {
                  productSum12m += val;
                }
              });

              processed.grandTotal += productSum12m;
              processed.sectorTotals[sector] = (processed.sectorTotals[sector] || 0) + productSum12m;
              processed.bySector.add(sector);
              processed.byProduct[code] = { desc, sector, monthlyValues };
            });

            newFilesData[file.name] = processed;
            resolve();
          }
        });
      });
    }

    setFilesData(newFilesData);
    const sorted = Array.from(newMonths).sort((a: string, b: string) => 
      parseMonthYear(a).getTime() - parseMonthYear(b).getTime()
    );
    setAvailableMonths(new Set(sorted));
    
    if (!selectedMonth && sorted.length > 0) {
      const defaultLabel = getLastCompleteMonthLabel();
      if (sorted.includes(defaultLabel)) {
        setSelectedMonth(defaultLabel);
      } else {
        setSelectedMonth(sorted[0]);
      }
    }
    
    setIsLoading(false);
  };

  const generatePDF = () => {
    if (!hasData) return;

    const doc = new jsPDF({
      orientation: 'p',
      unit: 'mm',
      format: 'a4'
    });

    const targetMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
    // Filter available months to find those matching target names (usually for current year 2026/2025)
    // We'll look for any month label that contains these names
    const monthsToReport = (Array.from(availableMonths) as string[])
      .filter(m => targetMonths.some(tm => m.toLowerCase().includes(tm.toLowerCase())))
      .sort((a, b) => parseMonthYear(a).getTime() - parseMonthYear(b).getTime());

    if (monthsToReport.length === 0) {
      alert("No se encontraron meses de Enero a Mayo en los datos cargados.");
      return;
    }

    monthsToReport.forEach((month, index) => {
      if (index > 0) doc.addPage();

      const filesWithCurrentMonth = (sortedKeys as string[]).filter(key => 
        filesData[key].supportedMonths.has(month)
      );

      // Report Header
      doc.setFontSize(18);
      doc.setTextColor(40);
      doc.text(`Reporte de Variaciones Críticas - ${month}`, 14, 20);
      
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(`Generado el: ${new Date().toLocaleDateString()} - Solo variaciones > 10%`, 14, 28);

      // Filtering logic for the PDF:
      // Only show products that are "continuous" (no zeros) in files that support the month
      // And have > 10% variation between relevant files
      const allCodes = new Set<string>();
      Object.values(filesData).forEach((f: ProcessedFile) => 
        Object.keys(f.byProduct).forEach(code => allCodes.add(code))
      );

      const tableData: any[] = [];
      const columnHeaders = ['Producto', 'Código', 'Sector'];
      filesWithCurrentMonth.forEach(key => {
        columnHeaders.push(filesData[key].displayName);
        columnHeaders.push('% Var');
      });

      allCodes.forEach(code => {
        let pInfo: ProductData | null = null;
        const vals: Record<string, number> = {};
        let hasZeroValInSupportedFiles = false;
        let hasHighVar = false;
        
        filesWithCurrentMonth.forEach((key, idx) => {
          const p = filesData[key].byProduct[code];
          const val = p?.monthlyValues[month] || 0;
          vals[key] = val;
          
          if (val === 0) {
            hasZeroValInSupportedFiles = true;
          }
          
          if (!pInfo && p) pInfo = p;

          if (idx > 0) {
            const prevVal = vals[filesWithCurrentMonth[idx-1]];
            if (prevVal > 0 && val > 0) {
              const diff = Math.abs(Math.round(((val - prevVal) / prevVal) * 100));
              if (diff > 10) hasHighVar = true;
            } else if (prevVal === 0 && val > 0) {
              hasHighVar = true; // New product is variation > 10%
            } else if (prevVal > 0 && val === 0) {
              hasHighVar = true; // Discontinued is variation > 10%
            }
          }
        });

        // Filter: not spliced (no zeros in supported files) and has >10% variation
        if (!hasZeroValInSupportedFiles && hasHighVar && pInfo) {
          const row = [pInfo.desc, code, pInfo.sector];
          filesWithCurrentMonth.forEach((key, idx) => {
            const curVal = vals[key];
            row.push(formatKg(curVal));
            
            if (idx > 0) {
              const prevVal = vals[filesWithCurrentMonth[idx-1]];
              if (prevVal > 0) {
                const diff = Math.round(((curVal - prevVal) / prevVal) * 100);
                row.push(`${diff > 0 ? '+' : ''}${diff}%`);
              } else {
                row.push('-');
              }
            } else {
              row.push('Base');
            }
          });
          tableData.push(row);
        }
      });

      tableData.sort((a, b) => a[0].localeCompare(b[0]));

      autoTable(doc, {
        startY: 35,
        head: [columnHeaders],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], fontSize: 7, halign: 'center' },
        bodyStyles: { fontSize: 7 },
        columnStyles: {
          0: { cellWidth: 40 },
          1: { cellWidth: 15 },
          2: { cellWidth: 20 }
        },
        margin: { top: 35 }
      });
    });

    doc.save(`Reporte_Pronosticos_Variaciones_Mayo.pdf`);
  };

  const hasData = Object.keys(filesData).length > 0;

  return (
    <div className="bg-slate-50 min-h-screen text-slate-800 font-sans">
      <AnimatePresence>
        {showUrlModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUrlModal(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-white rounded-2xl p-8 shadow-2xl w-full max-w-lg relative z-10"
            >
              <button 
                onClick={() => setShowUrlModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
              >
                <X size={24} />
              </button>
              
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Conectar Google Drive</h2>
              <p className="text-slate-500 mb-6 text-sm">
                Puedes enlazar una <strong>Carpeta de Drive</strong> o una <strong>Hoja de Cálculo</strong> de forma directa.
              </p>
              
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-6">
                <h4 className="text-blue-900 font-bold text-[10px] uppercase tracking-wider mb-2">Cómo conectar tu carpeta:</h4>
                <ul className="text-[11px] text-blue-800 space-y-1.5 list-disc ml-4 font-medium">
                  <li>Comparte la carpeta como <strong>"Cualquier persona con el enlace"</strong>.</li>
                  <li>Copia el enlace de la carpeta y pégalo abajo.</li>
                  <li>Para leer <u>carpetas enteras</u> necesitas una <strong>Google API Key</strong>.</li>
                </ul>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5 tracking-wider">URL de Carpeta o Sheet</label>
                  <input 
                    type="text" 
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="Pega el enlace de Drive aquí..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-slate-300"
                  />
                  <p className="text-[9px] text-slate-400 mt-1 italic">Funciona con: /folders/..., /spreadsheets/..., /file/d/...</p>
                </div>

                <div className="pt-2">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5 tracking-wider flex items-center justify-between">
                    Google API Key (Opcional)
                    <a href="https://console.cloud.google.com/apis/credentials" target="_blank" className="text-blue-600 lowercase font-normal hover:underline">obtener key</a>
                  </label>
                  <input 
                    type="password" 
                    value={googleApiKey}
                    onChange={(e) => saveApiKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                
                <button 
                  onClick={() => handleDriveImport(sheetUrl)}
                  disabled={!sheetUrl || isLoading}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2"
                >
                  {isLoading ? <RefreshCw className="animate-spin" size={18} /> : <Link size={18} />}
                  Sincronizar y Guardar
                </button>

                {savedUrls.length > 0 && (
                  <div className="pt-4 mt-4 border-t border-slate-100">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase mb-2">Enlaces guardados</h4>
                    <div className="space-y-2">
                      {savedUrls.map((url, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-slate-50 p-2 rounded-lg text-xs group">
                          <span className="truncate max-w-[280px] text-slate-600 font-mono">{url}</span>
                          <button 
                            onClick={() => saveUrls(savedUrls.filter((_, i) => i !== idx))}
                            className="text-slate-300 hover:text-red-500 ml-2"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header */}
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6 sticky top-0 bg-slate-50/95 backdrop-blur-sm z-50 py-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Resumen Ejecutivo de Pronósticos</h1>
            <p className="text-slate-500 mt-1">Suma de primeros 12 meses y comparativa de variaciones inter-pronósticos.</p>
          </div>
          <div className="flex gap-3">
            {hasData && (
              <button 
                onClick={generatePDF}
                className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg cursor-pointer transition-all flex items-center gap-2 font-medium shadow-md"
              >
                <Download size={18} />
                Descargar PDF
              </button>
            )}
            
            {savedUrls.length > 0 && (
              <button 
                onClick={syncAllSaved}
                disabled={isLoading || isSyncing}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-lg cursor-pointer transition-all flex items-center gap-2 font-medium shadow-md"
              >
                <RefreshCw size={18} className={isLoading || isSyncing ? "animate-spin" : ""} />
                {isSyncing ? "Sincronizando..." : "Sincronizar Carpeta"}
              </button>
            )}

            <button 
              onClick={() => setShowUrlModal(true)}
              className="bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 px-5 py-2.5 rounded-lg cursor-pointer transition-all flex items-center gap-2 font-medium shadow-md"
            >
              <Link size={18} />
              Configurar Drive
            </button>

            <label className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg cursor-pointer transition-all flex items-center gap-2 font-medium shadow-md">
              <Upload size={18} />
              Cargar Archivos CSV
              <input 
                type="file" 
                className="hidden" 
                multiple 
                accept=".csv" 
                onChange={handleFileUpload}
              />
            </label>
          </div>
        </header>

        {isLoading && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-900 mx-auto"></div>
            <p className="mt-4 text-slate-500 font-medium">Procesando archivos...</p>
          </div>
        )}

        {!hasData && !isLoading && (
          <div className="bg-white rounded-2xl p-16 text-center border-dashed border-2 border-slate-200 mt-10 shadow-sm">
            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-300">
              <FileText size={32} />
            </div>
            <h3 className="text-xl font-bold text-slate-400">Cargue los archivos CSV para visualizar el análisis</h3>
            <p className="text-slate-400 mt-2 max-w-md mx-auto">
              La tabla unificada mostrará volumen (entero) y variación porcentual automática entre las distintas versiones cargadas.
            </p>
          </div>
        )}

        {hasData && (
          <div className="space-y-10 animate-in fade-in duration-500">
            {/* SECCIÓN 1: DASHBOARD DE TENDENCIAS */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h2 className="text-white font-bold flex items-center gap-2 text-lg">
                    <BarChart size={20} className="text-blue-400" />
                    Dashboard de Tendencias (Histórico 12 meses)
                  </h2>
                  <p className="text-slate-400 text-xs mt-1 max-w-3xl leading-relaxed">
                    Visualización estratégica de la demanda planificada. Este gráfico muestra la evolución de los kilos totales proyectados para un horizonte de 12 meses en cada versión del plan. Es la principal herramienta para identificar si la visión comercial del negocio está creciendo o ajustándose a la baja a través de los sucesivos ciclos de planificación.
                  </p>
                </div>
                <div className="flex items-center gap-4">
                   <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-blue-600"></div>
                      <span className="text-white text-[10px] font-bold uppercase tracking-wider">Volumen</span>
                   </div>
                   <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border-t-2 border-dashed border-amber-500"></div>
                      <span className="text-white text-[10px] font-bold uppercase tracking-wider">Tendencia</span>
                   </div>
                </div>
              </div>
              
              <div className="p-6">
                <div className="space-y-12">
                  {/* Gráfico Principal - Arriba a lo largo */}
                  <div className="border-b border-slate-100 pb-12">
                    <h3 className="text-sm font-bold text-slate-400 uppercase mb-6 tracking-widest flex items-center justify-between px-2">
                      <span>Evolución Total General</span>
                      <span className="text-blue-700 px-3 py-1 bg-blue-50 text-[10px] rounded-full border border-blue-100 font-bold">Resumen Global</span>
                    </h3>
                    <div className="bg-white rounded-2xl p-4 border border-slate-50 shadow-sm">
                      <TrendChart filesData={filesData} sortedKeys={sortedKeys} height="500px" />
                    </div>
                  </div>

                  {/* Nuevo Gráfico de Desvíos */}
                  <div className="grid grid-cols-1 gap-8 border-b border-slate-100 pb-12">
                    <DeviationChart 
                      data={deviationData} 
                      selectedCategory={deviationChartSector}
                      allSectors={allSectors}
                      onSectorChange={setDeviationChartSector}
                    />
                  </div>

                  {/* Grilla de Sectores - Abajo de a dos */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-400 uppercase mb-2 tracking-widest px-2">Desglose por Sector</h3>
                    <p className="text-xs text-slate-500 mb-6 px-2 leading-relaxed">
                      Evolución histórica y tendencia lineal de kilos para cada sector. Los porcentajes en las etiquetas indican la variación contra el archivo inmediato anterior.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {allSectors.map(sector => (
                        <div key={sector} className="bg-slate-50/50 rounded-2xl p-5 border border-slate-100 hover:bg-white hover:shadow-xl hover:border-slate-200 transition-all duration-300 group">
                           <h4 className="text-xs font-bold text-slate-400 uppercase mb-4 tracking-wider flex justify-between items-center px-1">
                            <span className="group-hover:text-slate-900 transition-colors uppercase font-black">{sector}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-400 font-normal">Último período:</span>
                              <span className="bg-white px-3 py-1 rounded-full border border-slate-200 font-mono text-slate-900 shadow-sm text-[11px] font-bold">
                                {formatKg(Math.round(filesData[sortedKeys[sortedKeys.length-1]]?.sectorTotals[sector] || 0))} Kg
                              </span>
                            </div>
                           </h4>
                           <div className="bg-white rounded-xl p-3 border border-slate-100 shadow-inner">
                             <TrendChart 
                              filesData={filesData} 
                              sortedKeys={sortedKeys} 
                              dataOverride={sortedKeys.map(key => Math.round(filesData[key].sectorTotals[sector] || 0))}
                              labelOverride={`Kilos ${sector}`}
                              sector={sector}
                              height="220px"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* SECCIÓN 2: ANÁLISIS COMPARATIVO (CONTINUOS) */}
            <section className="space-y-4">
              {(() => {
                const totalItemsGlobal = allContinuous.length + allSpliced.length;
                const contPct = totalItemsGlobal > 0 ? Math.round((allContinuous.length / totalItemsGlobal) * 100) : 0;
                const splPct = totalItemsGlobal > 0 ? Math.round((allSpliced.length / totalItemsGlobal) * 100) : 0;
                
                return (
                  <>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <span className="bg-blue-600 text-white w-8 h-8 rounded-lg flex items-center justify-center text-sm shadow-sm ring-4 ring-blue-50">2</span>
                      Análisis Comparativo: Kilos y Variación % <span className="text-slate-400 font-normal">(Productos Continuos: {allContinuous.length} - {contPct}%)</span>
                    </h2>
                    <p className="text-sm text-slate-500 ml-10 leading-relaxed max-w-4xl">
                      Análisis comparativo de kilos proyectados para el mes de <strong>{selectedMonth}</strong>. Compara la última versión del pronóstico contra la versión inmediata anterior. Un incremento (+) sugiere una mayor expectativa de demanda, mientras que una reducción (-) puede indicar ajustes por stock, estacionalidad o cambios en la estrategia comercial.
                    </p>
                  </>
                );
              })()}
              
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Global Summary for All products regardless of continuous/spliced */}
                <div className="bg-slate-50 border-b border-slate-200">
                   <div className="px-4 py-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-100 flex justify-between items-center">
                    <span>Resumen General de Variaciones (Productos Continuos)</span>
                    {variationFilter && (
                      <button 
                        onClick={() => setVariationFilter(null)}
                        className="text-blue-600 hover:text-blue-800 normal-case font-medium cursor-pointer"
                      >
                        Limpiar filtro
                      </button>
                    )}
                   </div>
                   <TableSummary 
                    rows={allContinuous} 
                    sortedKeys={filesWithSelectedMonth} 
                    activeFilter={variationFilter}
                    onFilterChange={setVariationFilter}
                   />
                </div>

                {/* Filters */}
                <div className="bg-slate-50/50 p-4 border-b border-slate-200 flex flex-wrap gap-6 items-end">
                  <div className="min-w-[240px]">
                    <label className="block text-[10px] font-bold text-blue-600 uppercase mb-1.5 tracking-wider">Mes de Consumo a Consultar</label>
                    <select 
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm"
                    >
                      {Array.from(availableMonths).map(month => (
                        <option key={month} value={month}>{month}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="min-w-[240px]">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5 tracking-wider">Filtrar Sector</label>
                    <select 
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm"
                    >
                      <option value="ALL">Todos los Sectores</option>
                      {allSectors.map(sector => (
                        <option key={sector} value={sector}>{sector}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-white border border-slate-200 px-4 py-2 rounded-lg shadow-sm">
                    <Info size={14} className="text-blue-500" />
                    <span>Leyenda: <strong className="text-slate-900">Kilos</strong> / <strong className="text-blue-600">Var % vs Previo</strong></span>
                  </div>
                </div>

                {/* Table */}
                <div className="max-h-[600px] overflow-y-auto custom-scrollbar">
                  <ComparisonTable 
                    filesData={filesData} 
                    sortedKeys={filesWithSelectedMonth}
                    rows={continuousProducts}
                    selectedMonth={selectedMonth}
                    emptyMessage="No hay productos continuos para esta selección."
                    showSummary={false}
                  />
                </div>
              </div>
            </section>

            {/* SECCIÓN 3: PRODUCTOS CON EMPALMES O DISCONTINUADOS */}
            <section className="space-y-4">
              {(() => {
                const totalItemsGlobal = allContinuous.length + allSpliced.length;
                const splPct = totalItemsGlobal > 0 ? Math.round((allSpliced.length / totalItemsGlobal) * 100) : 0;
                
                return (
                  <>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <span className="bg-amber-500 text-white w-8 h-8 rounded-lg flex items-center justify-center text-sm shadow-sm ring-4 ring-amber-50">3</span>
                      Productos con Empalmes o Discontinuados <span className="text-slate-400 font-normal">({allSpliced.length} items - {splPct}%)</span>
                    </h2>
                    <p className="text-sm text-slate-500 ml-10 leading-relaxed max-w-4xl">
                      Muestra los productos que presentan cambios de estado en el catálogo para el mes de <strong>{selectedMonth}</strong>. Incluye "Altas" (códigos nuevos en la última versión) y "Bajas/Empalmes" (códigos que estaban presentes anteriormente pero ya no se planifican en la versión actual).
                    </p>
                  </>
                );
              })()}
              
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-amber-50/50 p-4 border-b border-amber-100 flex items-center gap-3">
                  <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
                    <Info size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-amber-900">Validación de inconsistencias</p>
                    <p className="text-xs text-amber-600">Estos productos no tienen pronóstico en todos los archivos cargados para el mes seleccionado.</p>
                  </div>
                </div>
                
                <div className="max-h-[600px] overflow-y-auto custom-scrollbar">
                  <ComparisonTable 
                    filesData={filesData} 
                    sortedKeys={filesWithSelectedMonth}
                    rows={splicedProducts}
                    selectedMonth={selectedMonth}
                    emptyMessage="No hay productos con empalmes o discontinuados para esta selección."
                    showSummary={false}
                    compact={true}
                  />
                </div>
              </div>
            </section>

            <div className="border-t-2 border-slate-200 pt-10">
              <h2 className="text-2xl font-black text-slate-900 mb-8 flex items-center gap-3">
                <BarChart className="text-blue-600" size={28} />
                DESGLOSE POR SECTORES
              </h2>

              <div className="grid grid-cols-1 gap-12">
                {allSectors.map((sector, sIdx) => {
                  // Filter products for this specific sector for the month
                  const sectorContinuous = continuousProducts.filter(p => {
                    const firstProductInFiles = (Object.values(filesData) as ProcessedFile[]).find(f => f.byProduct[p.code]);
                    return firstProductInFiles?.byProduct[p.code]?.sector === sector;
                  });
                  const sectorSpliced = splicedProducts.filter(p => {
                    const firstProductInFiles = (Object.values(filesData) as ProcessedFile[]).find(f => f.byProduct[p.code]);
                    return firstProductInFiles?.byProduct[p.code]?.sector === sector;
                  });

                  const totalItemsGlobal = allContinuous.length + allSpliced.length;
                  const sectorTotal = sectorContinuous.length + sectorSpliced.length;
                  const sectorPercentage = totalItemsGlobal > 0 ? Math.round((sectorTotal / totalItemsGlobal) * 100) : 0;

                  return (
                    <section key={sector} className="space-y-6 pt-10 border-t border-slate-200 first:border-0 first:pt-0">
                      <div className="flex items-center justify-between">
                        <h3 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
                          <span className="bg-slate-800 text-white w-10 h-10 rounded-xl flex items-center justify-center text-lg">{sIdx + 1}</span>
                          <div className="flex flex-col">
                            <span>Sector: {sector}</span>
                            <span className="text-xs font-normal text-slate-400 mt-1">
                              {sectorTotal} items en total ({sectorPercentage}% del catálogo global)
                            </span>
                          </div>
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 gap-6">
                        <div className="space-y-4">
                          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            <div className="bg-slate-50 p-3 border-b border-slate-200 flex justify-between items-center">
                                <h4 className="text-xs font-bold text-slate-500 uppercase">Productos Continuos - {sector}</h4>
                                <span className="text-[10px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded border border-slate-100">
                                  {sectorContinuous.length} items ({sectorTotal > 0 ? Math.round((sectorContinuous.length / sectorTotal) * 100) : 0}% del sector)
                                </span>
                            </div>
                            <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                              <ComparisonTable 
                                filesData={filesData} 
                                sortedKeys={filesWithSelectedMonth}
                                rows={sectorContinuous}
                                selectedMonth={selectedMonth}
                              />
                            </div>
                          </div>

                          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            <div className="bg-amber-50/50 p-3 border-b border-amber-100 flex justify-between items-center">
                                <h4 className="text-xs font-bold text-amber-600 uppercase">Empalmes/Discontinuados - {sector}</h4>
                                <span className="text-[10px] font-bold text-amber-500 bg-white px-2 py-0.5 rounded border border-amber-100">
                                  {sectorSpliced.length} items ({sectorTotal > 0 ? Math.round((sectorSpliced.length / sectorTotal) * 100) : 0}% del sector)
                                </span>
                            </div>
                            <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                              <ComparisonTable 
                                filesData={filesData} 
                                sortedKeys={filesWithSelectedMonth}
                                rows={sectorSpliced}
                                selectedMonth={selectedMonth}
                                showSummary={false}
                                compact={true}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

