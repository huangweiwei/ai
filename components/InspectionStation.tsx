
import React, { useState, useRef, useEffect } from 'react';
import { Upload, Activity, Crosshair, Cpu, Microscope, Settings2, Sliders, Layers, Info, HelpCircle, Save, RotateCcw, BookOpen, Square, ZoomIn, ZoomOut, Maximize, MousePointer2, Move, Eye, Sun, Moon, ChevronLeft, ChevronRight, X, AlertTriangle, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import { analyzeImageAI } from '../services/geminiService';
import { processImageOpenCV, isOpenCvReady } from '../services/openCvService';
import { InspectionResult, InspectionStatus, DefectType, ProductionOrder, MeasurementMethod, CvConfig, CvThresholdMethod, DetectedObject, CvBackgroundMode } from '../types';

interface InspectionStationProps {
  onNewResult: (result: InspectionResult) => void;
  activeOrder: ProductionOrder | null;
  calibrationRatio: number; // Pixels per Millimeter
  isDarkMode: boolean;
}

interface ImageItem {
    id: string;
    url: string; // Base64 or Blob URL
    name: string;
    result: InspectionResult | null;
    status: 'PENDING' | 'ANALYZING' | 'DONE' | 'ERROR';
    dims?: { width: number, height: number };
}

const OBJ_COLORS = [
  '#00ff9d', '#ff00ff', '#00ccff', '#ffff00', '#ff4d00', '#9d00ff', '#00ff00', '#ff0099'
];

type ViewMode = 'BOX' | 'CONTOUR' | 'BOTH';

declare const cv: any; // for helper calculations

export const InspectionStation: React.FC<InspectionStationProps> = ({ onNewResult, activeOrder, calibrationRatio, isDarkMode }) => {
  // Queue Management
  const [queue, setQueue] = useState<ImageItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  
  // Display Settings
  const [showRuler, setShowRuler] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('BOTH'); 
  const [showDocs, setShowDocs] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Zoom & Pan State (For Modal)
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  // Strict Mode Separation
  const [activeMode, setActiveMode] = useState<MeasurementMethod>(MeasurementMethod.AI_STANDARD);
  
  // Standard Specs State
  const [standardSpecs, setStandardSpecs] = useState({
    targetLength: 45.00,
    targetWidth: 0, // Default 0 means DISABLED/IGNORE
    tolerance: 0.01, // Default 0.01 precision
    enabled: true
  });
  
  // CV Settings
  const [cvConfig, setCvConfig] = useState<CvConfig>({
    backgroundMode: CvBackgroundMode.UNIFORM,
    thresholdMethod: CvThresholdMethod.SIMPLE,
    thresholdValue: 128,
    invertBinary: false, 
    blockSize: 11,
    adaptiveConstant: 2,
    blurSize: 5,
    morphSize: 5, // Merge
    erodeSize: 0,  // Separate
    dilateSize: 0  // Grow
  });
  
  const [cvLoaded, setCvLoaded] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Derived Active Item
  const activeItem = activeIndex >= 0 && queue[activeIndex] ? queue[activeIndex] : null;

  useEffect(() => {
    const checkCv = setInterval(() => {
      if (isOpenCvReady()) {
        setCvLoaded(true);
        clearInterval(checkCv);
      }
    }, 500);
    return () => clearInterval(checkCv);
  }, []);

  // Force capture dims if image is loaded but no dims
  useEffect(() => {
      if (activeItem && !activeItem.dims && imgRef.current && imgRef.current.complete) {
          const { naturalWidth, naturalHeight } = imgRef.current;
          if (naturalWidth > 0) {
              setQueue(prev => prev.map((item, i) => i === activeIndex ? { ...item, dims: { width: naturalWidth, height: naturalHeight } } : item));
          }
      }
  }, [activeItem, activeIndex]);

  // Update Standard Specs from Active Order if available
  useEffect(() => {
    if (activeOrder) {
        setStandardSpecs({
            targetLength: activeOrder.specifications.targetLength,
            targetWidth: 0, // Default to 0 unless specified in order
            tolerance: activeOrder.specifications.tolerance,
            enabled: true
        });
    }
  }, [activeOrder]);

  // Trigger analysis when switching to a new item that hasn't been analyzed
  useEffect(() => {
     if (activeItem && activeItem.status === 'PENDING' && !activeItem.result) {
         triggerAnalysisForIndex(activeIndex, activeItem.url, activeMode);
     }
  }, [activeIndex, activeMode]);


  // --- Zoom / Pan Handlers (Modal Only) ---
  const handleWheel = (e: React.WheelEvent) => {
    if (!activeItem) return;
    e.stopPropagation(); 
    const delta = -Math.sign(e.deltaY) * 0.1;
    const newScale = Math.min(Math.max(0.5, scale + delta), 8);
    setScale(newScale);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!activeItem) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetZoom = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  // --- Image Loading ---
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const newItems: ImageItem[] = [];
      
      Array.from(files).forEach(file => {
          const reader = new FileReader();
          reader.onload = (e) => {
            const base64 = e.target?.result as string;
            setQueue(prev => {
                const newItem: ImageItem = {
                    id: crypto.randomUUID(),
                    url: base64,
                    name: file.name,
                    result: null,
                    status: 'PENDING'
                };
                if (prev.length === 0) setActiveIndex(0);
                return [...prev, newItem];
            });
          };
          reader.readAsDataURL(file);
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleModeSwitch = (mode: MeasurementMethod) => {
    setActiveMode(mode);
    if (activeItem) {
        triggerAnalysisForIndex(activeIndex, activeItem.url, mode);
    }
  };

  const handleCvConfigChange = (key: keyof CvConfig, val: any) => {
    const newConfig = { ...cvConfig, [key]: val };
    setCvConfig(newConfig);
    if (activeItem && activeMode === MeasurementMethod.OPENCV_ALGO) {
        triggerAnalysisForIndex(activeIndex, activeItem.url, MeasurementMethod.OPENCV_ALGO, newConfig);
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>, index: number) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    setQueue(prev => prev.map((item, i) => i === index ? { ...item, dims: { width: naturalWidth, height: naturalHeight } } : item));
  };

  // --- Analysis Logic ---
  const triggerAnalysisForIndex = async (index: number, base64Image: string, mode: MeasurementMethod, customConfig?: CvConfig) => {
    setQueue(prev => prev.map((item, i) => i === index ? { ...item, status: 'ANALYZING' } : item));

    try {
      let analysis: Omit<InspectionResult, 'id' | 'timestamp' | 'imageUrl'>;

      if (mode === MeasurementMethod.OPENCV_ALGO) {
        if (!cvLoaded) throw new Error("Computer Vision Engine loading...");
        const imgEl = document.createElement('img');
        imgEl.src = base64Image;
        await new Promise(r => imgEl.onload = r);
        
        analysis = await processImageOpenCV(imgEl, calibrationRatio, customConfig || cvConfig);
      } else {
        const base64Data = base64Image.split(',')[1];
        analysis = await analyzeImageAI(base64Data);
        
        // Enhance AI with Rotated Rect if polygon is available
        if (cvLoaded && analysis.objects.length > 0) {
            analysis.objects.forEach(obj => {
                if (obj.polygon && obj.polygon.length > 2) {
                   try {
                     // Check if polygon points are normalized or pixels
                     // Simple heuristic: if any x > 1, assume pixels
                     const isPixelScale = obj.polygon.some(p => p.x > 1.0 || p.y > 1.0);
                     const scaleFactor = 1000;
                     const cnt = cv.matFromArray(obj.polygon.length, 1, cv.CV_32SC2, 
                        obj.polygon.flatMap(p => {
                            if (!isPixelScale) {
                                return [Math.round(p.x * scaleFactor), Math.round(p.y * scaleFactor)];
                            } else {
                                return [Math.round(p.x), Math.round(p.y)];
                            }
                        })); 
                     
                     const rect = cv.minAreaRect(cnt);
                     
                     if (!isNaN(rect.center.x) && !isNaN(rect.size.width) && !isNaN(rect.angle)) {
                        obj.rotatedBox = {
                            cx: (!isPixelScale) ? (rect.center.x / scaleFactor) : rect.center.x, 
                            cy: (!isPixelScale) ? (rect.center.y / scaleFactor) : rect.center.y,
                            width: (!isPixelScale) ? (rect.size.width / scaleFactor) : rect.size.width,
                            height: (!isPixelScale) ? (rect.size.height / scaleFactor) : rect.size.height,
                            angle: rect.angle
                        };
                     }
                     cnt.delete();
                   } catch(e) { console.warn("Failed to compute rotated rect", e); }
                }
            });
        }
      }

      // Check for Error Status returned by Service
      if (analysis.status === InspectionStatus.FAIL && analysis.objects.length === 0) {
          throw new Error(analysis.notes || "Analysis failed");
      }

      // --- Dimension & Defect Validation against Standards ---
      if (standardSpecs.enabled) {
          const EPSILON = 0.000001; 
          
          analysis.objects.forEach(s => {
            const len = s.metrics.lengthMm;
            const wid = s.metrics.widthMm;
            
            let isLengthBad = false;
            let isWidthBad = false;

            if (standardSpecs.targetLength > 0 && Math.abs(len - standardSpecs.targetLength) > (standardSpecs.tolerance + EPSILON)) {
                isLengthBad = true;
            }
            if (standardSpecs.targetWidth > 0 && Math.abs(wid - standardSpecs.targetWidth) > (standardSpecs.tolerance + EPSILON)) {
                isWidthBad = true;
            }

            if (isLengthBad || isWidthBad) {
                 s.status = InspectionStatus.FAIL;
                 if (!s.defects.includes(DefectType.DIMENSION_ERROR)) {
                     s.defects.push(DefectType.DIMENSION_ERROR);
                 }
            } else {
                 const nonDimensionDefects = s.defects.filter(d => d !== DefectType.DIMENSION_ERROR && d !== DefectType.NONE);
                 if (nonDimensionDefects.length === 0) {
                     s.status = InspectionStatus.PASS;
                     s.defects = [DefectType.NONE];
                 }
            }
          });

          // Update overall status
          if (analysis.objects.length > 0) {
              analysis.status = analysis.objects.some(s => s.status === InspectionStatus.FAIL) 
                  ? InspectionStatus.FAIL 
                  : (analysis.objects.some(s => s.status === InspectionStatus.WARNING) ? InspectionStatus.WARNING : InspectionStatus.PASS);
          }
      }

      const newResult: InspectionResult = {
        id: crypto.randomUUID(),
        timestamp: new Date().toLocaleTimeString(),
        imageUrl: base64Image,
        ...analysis
      };

      onNewResult(newResult);
      setQueue(prev => prev.map((item, i) => {
          if (i !== index) return item;
          return { ...item, result: newResult, status: 'DONE' };
      }));

    } catch (e) {
      console.error("Analysis Failed:", e);
      const errorResult: InspectionResult = {
          id: crypto.randomUUID(),
          timestamp: new Date().toLocaleTimeString(),
          imageUrl: base64Image,
          status: InspectionStatus.FAIL,
          metrics: { lengthMm: 0, widthMm: 0 },
          defects: [],
          objects: [],
          confidence: 0,
          notes: e instanceof Error ? e.message : "Unknown Error",
          processingTimeMs: 0,
          method: mode
      };
      setQueue(prev => prev.map((item, i) => i === index ? { ...item, status: 'ERROR', result: errorResult } : item));
    }
  };

  const renderRuler = (width: number, height: number, ratio: number) => {
    const ticks = [];
    const stepPx = ratio; 
    const majorStepMm = 10;
    
    for (let x = 0; x < width; x += stepPx) {
      const mm = Math.round(x / ratio);
      const isMajor = mm % majorStepMm === 0;
      ticks.push(<line key={`h-${x}`} x1={x} y1={height} x2={x} y2={height - (isMajor?20:10)} stroke="#0ea5e9" strokeWidth={isMajor?2:1} />);
      if (isMajor) ticks.push(<text key={`ht-${x}`} x={x+4} y={height-25} fill="white" fontSize="12">{mm}</text>);
    }
    for (let y = 0; y < height; y += stepPx) {
       const mm = Math.round(y / ratio);
       const isMajor = mm % majorStepMm === 0;
       ticks.push(<line key={`v-${y}`} x1={0} y1={y} x2={isMajor?20:10} y2={y} stroke="#0ea5e9" strokeWidth={isMajor?2:1} />);
       if (isMajor) ticks.push(<text key={`vt-${y}`} x={25} y={y+4} fill="white" fontSize="12">{mm}</text>);
    }
    return ticks;
  };

  const renderObjectOverlay = (obj: DetectedObject, dims: {width: number, height: number}, identityColor: string) => {
      // Helper: Smart Coordinate Scaling
      // If val > 1.0, treat as absolute pixel (do not multiply). If <= 1.0, treat as normalized (multiply).
      const sX = (val: number) => (val > 1.0 ? val : val * dims.width);
      const sY = (val: number) => (val > 1.0 ? val : val * dims.height);

      const renderLabel = (x: number, y: number) => (
         <foreignObject x={Math.max(0, x)} y={Math.max(0, y - 45)} width="160" height="50" style={{overflow:'visible'}}>
            <div className={`backdrop-blur-md border px-2 py-1 rounded-lg inline-block whitespace-nowrap shadow-xl flex flex-col ${obj.status === 'FAIL' ? 'bg-red-900/80 border-red-500' : 'bg-black/60 border-white/20'}`}>
                <div className="flex items-center gap-2">
                    <span style={{color: identityColor}} className="font-bold text-xs drop-shadow-md">{obj.name}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${obj.status === 'FAIL' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>{obj.status}</span>
                </div>
                <div className="text-[10px] text-white font-mono mt-0.5 opacity-90">
                    {obj.metrics.lengthMm.toFixed(2)} x {obj.metrics.widthMm.toFixed(2)} mm
                </div>
            </div>
         </foreignObject>
      );

      const strokeColor = identityColor;
      const elements = [];
      let labelRendered = false;

      // 1. Box Rendering
      if (viewMode === 'BOX' || viewMode === 'BOTH') {
        if (obj.rotatedBox && !isNaN(obj.rotatedBox.cx) && !isNaN(obj.rotatedBox.width)) {
            // Rotated Box Logic
            const { cx, cy, width, height, angle } = obj.rotatedBox;
            const cxPx = sX(cx);
            const cyPx = sY(cy);
            const wPx = sX(width);
            const hPx = sY(height);
            const transform = `rotate(${angle}, ${cxPx}, ${cyPx})`;

            elements.push(
                <g key={`rot-${obj.id}`}>
                    <rect 
                    x={cxPx - wPx/2} y={cyPx - hPx/2} width={wPx} height={hPx} 
                    fill="none" 
                    stroke={strokeColor} strokeWidth="2" transform={transform}
                    />
                    <circle cx={cxPx} cy={cyPx} r={3} fill={strokeColor} />
                    {renderLabel(cxPx - wPx/2, cyPx - hPx/2)}
                </g>
            );
            labelRendered = true;
        } else if (obj.box2d && obj.box2d.length === 4) {
            // Standard Box Logic - UPDATED to match [xmin, ymin, xmax, ymax]
            const [xmin, ymin, xmax, ymax] = obj.box2d;
            
            const rYmin = sY(ymin);
            const rXmin = sX(xmin);
            const rYmax = sY(ymax);
            const rXmax = sX(xmax);
            
            // Calculate robustly in case of swaps
            const x = Math.min(rXmin, rXmax);
            const y = Math.min(rYmin, rYmax);
            const w = Math.abs(rXmax - rXmin);
            const h = Math.abs(rYmax - rYmin);

            // Safety check for valid rendering
            if (w > 0 && h > 0 && w < 20000 && h < 20000) {
                elements.push(
                    <g key={`box-std-${obj.id}`}>
                        <rect 
                           x={x} y={y} width={w} height={h}
                           fill="none"
                           stroke={strokeColor} strokeWidth="2"
                        />
                        {renderLabel(x, y)}
                    </g>
                );
                labelRendered = true;
            }
        }
      }
      
      // 2. Contour Rendering (Polygon)
      if ((viewMode === 'CONTOUR' || viewMode === 'BOTH') && obj.polygon && obj.polygon.length > 0) {
        const pointsStr = obj.polygon.map(p => `${sX(p.x)},${sY(p.y)}`).join(" ");
        const firstP = obj.polygon[0];
        elements.push(
            <g key={`poly-${obj.id}`}>
                <polygon 
                    points={pointsStr} 
                    fill="none" 
                    stroke={strokeColor} 
                    strokeWidth="2" 
                    strokeLinejoin="round"
                />
                {(!labelRendered || viewMode === 'CONTOUR') && renderLabel(sX(firstP.x), sY(firstP.y))}
            </g>
        );
      }
      
      // 3. Fallback Label
      if (!labelRendered && elements.length === 0 && obj.box2d) {
          const [xmin, ymin] = obj.box2d;
          elements.push(
             <g key={`lbl-${obj.id}`}>
                {renderLabel(sX(xmin), sY(ymin))}
             </g>
          );
      }

      return <g key={`grp-${obj.id}`}>{elements}</g>;
  };

  const currentResult = activeItem?.result;

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-4 gap-6 h-full overflow-hidden ${isDarkMode ? '' : 'text-slate-800'}`}>
      
      {/* --- LEFT: MAIN INTERFACE (3 Cols) --- */}
      <div className="lg:col-span-3 flex flex-col gap-4 h-full relative">
        
        {/* Top Controls Toolbar */}
        <div className={`border rounded-lg p-2 flex flex-col gap-2 shadow-sm z-20 ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
           <div className="flex items-center justify-between flex-wrap gap-2">
                <div className={`flex rounded-lg p-1 ${isDarkMode ? 'bg-industrial-900' : 'bg-slate-100'}`}>
                    <button 
                        onClick={() => handleModeSwitch(MeasurementMethod.AI_STANDARD)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-bold transition-all ${activeMode === MeasurementMethod.AI_STANDARD ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg' : 'text-industrial-500 hover:text-industrial-300'}`}
                    >
                        <Microscope size={16} /> AI 分析
                    </button>
                    <button 
                        onClick={() => handleModeSwitch(MeasurementMethod.OPENCV_ALGO)}
                        disabled={!cvLoaded}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-bold transition-all ${activeMode === MeasurementMethod.OPENCV_ALGO ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg' : 'text-industrial-500 hover:text-industrial-300'}`}
                    >
                        <Cpu size={16} /> CV 测量
                    </button>
                </div>

                {/* Quick Standard Specs */}
                <div className={`flex items-center gap-2 px-3 py-1 rounded border ${isDarkMode ? 'bg-black/20 border-industrial-600' : 'bg-slate-100 border-slate-300'}`}>
                    <span className="text-xs text-industrial-400 font-bold">STD (mm):</span>
                    <div className="flex items-center gap-1">
                        <label className="text-[10px] text-industrial-500">L</label>
                        <input type="number" step="0.01" className={`w-20 border rounded text-xs px-2 py-1 focus:ring-1 focus:ring-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} 
                            value={standardSpecs.targetLength} onChange={e => setStandardSpecs({...standardSpecs, targetLength: Number(e.target.value)})} placeholder="Length" />
                    </div>
                     <div className="flex items-center gap-1">
                        <label className="text-[10px] text-industrial-500">W</label>
                        <input type="number" step="0.01" className={`w-16 border rounded text-xs px-2 py-1 focus:ring-1 focus:ring-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} 
                            value={standardSpecs.targetWidth} onChange={e => setStandardSpecs({...standardSpecs, targetWidth: Number(e.target.value)})} placeholder="Ignore" />
                    </div>
                    <div className="flex items-center gap-1">
                        <label className="text-[10px] text-industrial-500">±</label>
                        <input type="number" step="0.01" className={`w-14 border rounded text-xs px-2 py-1 focus:ring-1 focus:ring-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} 
                            value={standardSpecs.tolerance} onChange={e => setStandardSpecs({...standardSpecs, tolerance: Number(e.target.value)})} placeholder="0.01" />
                    </div>
                </div>
                
                {/* Visual Controls */}
                <div className="flex gap-2 items-center">
                     <button onClick={() => setShowDocs(!showDocs)} className={`p-2 rounded hover:bg-industrial-700/50 ${showDocs ? 'text-accent' : 'text-industrial-500'}`} title="CV Docs"><BookOpen size={20}/></button>

                    <div className={`flex rounded p-1 gap-1 ${isDarkMode ? 'bg-industrial-900' : 'bg-slate-100'}`}>
                         <button onClick={() => setViewMode('BOX')} className={`p-1 px-2 rounded text-[10px] font-bold ${viewMode === 'BOX' ? (isDarkMode ? 'bg-industrial-700 text-white' : 'bg-white shadow text-slate-800') : 'text-industrial-500'}`}>矩形</button>
                         <button onClick={() => setViewMode('CONTOUR')} className={`p-1 px-2 rounded text-[10px] font-bold ${viewMode === 'CONTOUR' ? (isDarkMode ? 'bg-industrial-700 text-white' : 'bg-white shadow text-slate-800') : 'text-industrial-500'}`}>轮廓</button>
                         <button onClick={() => setViewMode('BOTH')} className={`p-1 px-2 rounded text-[10px] font-bold ${viewMode === 'BOTH' ? (isDarkMode ? 'bg-industrial-700 text-white' : 'bg-white shadow text-slate-800') : 'text-industrial-500'}`}>全部</button>
                    </div>
                    
                    <button onClick={() => setShowRuler(!showRuler)} className={`p-2 rounded hover:bg-industrial-700/50 ${showRuler ? 'text-accent' : 'text-industrial-500'}`} title="Ruler"><Crosshair size={20}/></button>
                    
                    <div className="flex gap-2 ml-2">
                        <button 
                            onClick={() => { if(activeItem) triggerAnalysisForIndex(activeIndex, activeItem.url, activeMode); }}
                            className={`p-2 hover:bg-industrial-600 text-white rounded flex items-center justify-center ${isDarkMode ? 'bg-industrial-700' : 'bg-slate-800'}`}
                            title="重新检测当前图片"
                        >
                            <RotateCcw size={16}/>
                        </button>
                        <button onClick={() => fileInputRef.current?.click()} className={`p-2 hover:bg-industrial-600 text-white rounded flex items-center gap-2 text-sm ${isDarkMode ? 'bg-industrial-700' : 'bg-slate-800'}`}>
                            <Upload size={16}/> 上传
                        </button>
                    </div>
                </div>
           </div>
           
           {/* Image Navigation Bar */}
           {queue.length > 1 && (
             <div className={`flex items-center justify-between px-2 py-1 text-xs border-t ${isDarkMode ? 'border-industrial-700 text-industrial-400' : 'border-slate-200 text-slate-500'}`}>
                <button 
                  onClick={() => setActiveIndex(i => Math.max(0, i - 1))}
                  disabled={activeIndex === 0}
                  className="p-1 hover:text-accent disabled:opacity-30"
                >
                   <ChevronLeft size={16} />
                </button>
                <span className="font-mono">Image {activeIndex + 1} of {queue.length}</span>
                <button 
                  onClick={() => setActiveIndex(i => Math.min(queue.length - 1, i + 1))}
                  disabled={activeIndex === queue.length - 1}
                  className="p-1 hover:text-accent disabled:opacity-30"
                >
                   <ChevronRight size={16} />
                </button>
             </div>
           )}
        </div>

        {/* Main Viewport */}
        <div 
            className={`relative flex-1 rounded-xl border-2 overflow-hidden shadow-inner flex items-center justify-center ${isDarkMode ? 'bg-black border-industrial-700' : 'bg-slate-200 border-slate-300'}`}
        >
           {activeItem ? (
            <div 
                className="relative flex items-center justify-center w-full h-full p-4 cursor-zoom-in"
                onClick={() => setShowPreviewModal(true)}
            >
               <div className="relative inline-flex max-w-full max-h-full">
                   <img 
                      ref={imgRef}
                      src={activeItem.url} 
                      alt="Inspection Subject" 
                      className="max-w-full max-h-[70vh] object-contain shadow-2xl block"
                      onLoad={(e) => handleImageLoad(e, activeIndex)}
                    />
                    
                    {activeItem.dims && (
                      <svg 
                        className="absolute inset-0 w-full h-full pointer-events-none z-10"
                        viewBox={`0 0 ${activeItem.dims.width} ${activeItem.dims.height}`}
                      >
                        {showRuler && renderRuler(activeItem.dims.width, activeItem.dims.height, calibrationRatio)}

                        {activeItem.result?.objects.map((obj, idx) => {
                           const color = OBJ_COLORS[idx % OBJ_COLORS.length];
                           return renderObjectOverlay(obj, activeItem.dims!, color);
                        })}
                      </svg>
                    )}
                </div>
            </div>
           ) : (
            <div className="text-center text-industrial-500 pointer-events-none">
               <Layers size={48} className="mx-auto mb-4 opacity-50" />
               <p>拖拽上传或点击上传按钮 (支持多选)</p>
            </div>
           )}

           {activeItem?.status === 'ANALYZING' && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-50 backdrop-blur-sm">
                  <Activity className="w-12 h-12 text-accent animate-spin mb-4" />
                  <div className="text-white font-mono text-lg animate-pulse">
                      Processing Image {activeIndex + 1}...
                  </div>
              </div>
           )}
           
           {/* ERROR OVERLAY */}
           {activeItem?.status === 'ERROR' && (
              <div className="absolute inset-0 bg-red-900/40 flex flex-col items-center justify-center z-50 backdrop-blur-sm">
                  <AlertTriangle className="w-16 h-16 text-red-500 mb-4" />
                  <div className="text-white font-bold text-lg mb-2">Analysis Failed</div>
                  <p className="text-white/70 text-sm mb-4 max-w-xs text-center">{activeItem.result?.notes || "An unknown error occurred during processing."}</p>
                  <button 
                      onClick={() => triggerAnalysisForIndex(activeIndex, activeItem.url, activeMode)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded shadow-lg flex items-center gap-2"
                  >
                      <RotateCcw size={16}/> Retry
                  </button>
              </div>
           )}

           <input type="file" ref={fileInputRef} className="hidden" accept="image/*" multiple onChange={handleFileUpload} />
        </div>

        {/* FULLSCREEN MODAL (Zoom/Pan) */}
        {showPreviewModal && activeItem && (
            <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col">
                <div className="flex justify-between items-center p-4 border-b border-white/20 text-white bg-black/50 backdrop-blur">
                    <h3 className="font-bold flex items-center gap-2"><Maximize size={18}/> 详细预览 Mode: {activeIndex + 1}/{queue.length}</h3>
                    <div className="flex items-center gap-4">
                        <div className="flex gap-2">
                             <button onClick={() => setScale(s => Math.min(s + 0.5, 8))} className="p-2 bg-white/10 hover:bg-white/20 rounded"><ZoomIn size={20}/></button>
                             <button onClick={resetZoom} className="p-2 bg-white/10 hover:bg-white/20 rounded"><Maximize size={20}/></button>
                             <button onClick={() => setScale(s => Math.max(0.5, s - 0.5))} className="p-2 bg-white/10 hover:bg-white/20 rounded"><ZoomOut size={20}/></button>
                        </div>
                        <button onClick={() => { setShowPreviewModal(false); resetZoom(); }} className="p-2 bg-red-500 hover:bg-red-600 rounded text-white"><X size={20}/></button>
                    </div>
                </div>
                
                <div 
                    className="flex-1 overflow-hidden relative cursor-move flex items-center justify-center"
                    onWheel={handleWheel}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                >
                    <div 
                        className="relative inline-flex transition-transform duration-75 ease-out origin-center"
                        style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${scale})` }}
                    >
                         <img src={activeItem.url} className="max-w-none shadow-2xl block" alt="Full Preview" />
                         {activeItem.dims && (
                            <svg 
                                className="absolute inset-0 w-full h-full pointer-events-none z-10"
                                viewBox={`0 0 ${activeItem.dims.width} ${activeItem.dims.height}`}
                            >
                                {showRuler && renderRuler(activeItem.dims.width, activeItem.dims.height, calibrationRatio)}
                                {activeItem.result?.objects.map((obj, idx) => {
                                   const color = OBJ_COLORS[idx % OBJ_COLORS.length];
                                   return renderObjectOverlay(obj, activeItem.dims!, color);
                                })}
                            </svg>
                         )}
                    </div>
                </div>
            </div>
        )}
      </div>

      {/* --- RIGHT: DATA & SETTINGS (1 Col) --- */}
      <div className={`border-l flex flex-col h-full overflow-hidden ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
         
         {/* SECTION 1: RESULTS LIST */}
         <div className="flex-1 overflow-y-auto flex flex-col">
             {/* Header */}
             <div className={`p-3 border-b flex justify-between items-center sticky top-0 z-10 ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-slate-50 border-slate-200'}`}>
                 <h2 className={`font-bold text-sm flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>
                     <Activity size={16} className="text-accent"/> 检测结果 Results
                 </h2>
                 {currentResult && (
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${currentResult.status === 'PASS' ? 'border-green-500 text-green-500 bg-green-500/10' : (currentResult.status === 'WARNING' ? 'border-yellow-500 text-yellow-500 bg-yellow-500/10' : 'border-red-500 text-red-500 bg-red-500/10')}`}>
                       {currentResult.status}
                    </span>
                 )}
             </div>

             {/* List Content */}
             <div className="p-4 space-y-4">
                 {currentResult ? (
                    currentResult.objects.length === 0 ? (
                        <div className="flex flex-col items-center justify-center p-8 border border-dashed rounded-lg opacity-60">
                            <AlertTriangle size={32} className="text-yellow-500 mb-2"/>
                            <p className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>No Objects Detected</p>
                            <p className="text-xs text-center mt-1 text-industrial-500">
                                AI completed analysis but found no distinct objects. <br/>
                                Try adjusting the lighting or background contrast.
                            </p>
                        </div>
                    ) : (
                    <div className="space-y-4">
                       <div className={`rounded-lg p-3 border ${isDarkMode ? 'bg-industrial-900/50 border-industrial-700' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="grid grid-cols-2 gap-4">
                             <div>
                                <p className="text-industrial-500 text-[10px]">Target (mm)</p>
                                <p className={`font-mono text-sm ${isDarkMode?'text-white':'text-slate-800'}`}>{standardSpecs.targetLength} ±{standardSpecs.tolerance}</p>
                             </div>
                             <div>
                                <p className="text-industrial-500 text-[10px]">Processing</p>
                                <p className={`font-mono text-sm ${isDarkMode?'text-white':'text-slate-800'}`}>{currentResult.processingTimeMs}ms</p>
                             </div>
                          </div>
                       </div>

                       <div className="space-y-2">
                          <h3 className="text-[10px] font-bold text-industrial-400 uppercase tracking-wider">Objects ({currentResult.objects.length})</h3>
                          {currentResult.objects.map((obj, i) => (
                             <div key={i} className={`p-3 rounded border hover:border-accent/50 transition ${isDarkMode ? 'bg-industrial-700/30 border-industrial-600' : 'bg-white border-slate-200 shadow-sm'}`}>
                                <div className="flex justify-between items-start mb-2">
                                   <span className={`text-sm font-bold flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>
                                      <span className="w-2 h-2 rounded-full" style={{background: OBJ_COLORS[i % OBJ_COLORS.length]}}></span>
                                      {obj.name}
                                   </span>
                                   <span className={`text-[9px] px-1 rounded ${obj.status === 'FAIL' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>{obj.status}</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs font-mono text-industrial-400">
                                   <div className={(standardSpecs.targetLength > 0 && Math.abs(obj.metrics.lengthMm - standardSpecs.targetLength) > (standardSpecs.tolerance + 0.000001)) ? 'text-red-500 font-bold' : 'text-green-500'}>
                                      L: <span className={isDarkMode?'text-white':'text-slate-900'}>{obj.metrics.lengthMm.toFixed(3)}</span>
                                   </div>
                                   <div>W: <span className={isDarkMode?'text-white':'text-slate-900'}>{obj.metrics.widthMm.toFixed(3)}</span></div>
                                </div>
                                {obj.defects.length > 0 && obj.defects[0] !== DefectType.NONE && (
                                    <div className="mt-2 text-[10px] text-red-400 border-t border-dashed border-red-900/30 pt-1">
                                        Defects: {obj.defects.join(', ')}
                                    </div>
                                )}
                             </div>
                          ))}
                       </div>
                    </div>
                 )) : (
                    <div className="flex flex-col items-center justify-center h-40 text-industrial-500">
                       <Info size={32} strokeWidth={1}/>
                       <p className="mt-2 text-xs">Waiting for analysis...</p>
                    </div>
                 )}
             </div>
         </div>

         {/* SECTION 2: TUNING PANEL */}
         {activeMode === MeasurementMethod.OPENCV_ALGO && (
             <div className={`h-[50%] border-t flex flex-col ${isDarkMode ? 'bg-industrial-900/40 border-industrial-700' : 'bg-slate-50 border-slate-200'}`}>
                 <div className={`p-3 border-b flex justify-between items-center ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>
                     <h2 className={`font-bold text-sm flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>
                         <Sliders size={16} className="text-accent"/> 参数调优 Tuning
                     </h2>
                 </div>
                 
                 <div className="p-4 flex-1 overflow-y-auto">
                    {showDocs && (
                         <div className="bg-accent/10 p-3 rounded border border-accent/20 text-xs text-accent mb-4">
                            <p className="flex items-center gap-2 font-bold mb-1"><Settings2 size={14}/> CV 参数说明</p>
                            <p className="mb-1"><strong>模式:</strong> 针对不同背景选择算法。木纹/纹理建议使用"Textured"。</p>
                            <p className="mb-1"><strong>Metal on Wood:</strong> 专用于木头背景上的银色金属件。</p>
                            <p className="mb-1"><strong>C (Constant):</strong> 微调阈值敏感度。</p>
                            <p className="mb-1"><strong>分离 (Erode):</strong> 断开粘连物体。</p>
                         </div>
                    )}

                     <div className="space-y-6">
                        
                        {/* Background Mode Group */}
                        <div className={`p-3 rounded ${isDarkMode ? 'bg-industrial-900/30' : 'bg-slate-50'}`}>
                             <label className={`text-xs font-bold mb-2 block ${isDarkMode?'text-white':'text-slate-800'}`}>背景/材质模式 (Background Mode)</label>
                             <select 
                                value={cvConfig.backgroundMode}
                                onChange={(e) => handleCvConfigChange('backgroundMode', e.target.value)}
                                className={`w-full text-xs rounded p-2 border ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-white border-slate-300'}`}
                             >
                                <option value={CvBackgroundMode.UNIFORM}>标准模式 (Uniform/Clean)</option>
                                <option value={CvBackgroundMode.TEXTURED}>纹理过滤 (Textured/Grain)</option>
                                <option value={CvBackgroundMode.METAL_ON_WOOD}>金属在木头上 (Metal on Wood)</option>
                             </select>
                        </div>

                        {/* Threshold Group */}
                        <div className={`p-3 rounded ${isDarkMode ? 'bg-industrial-900/30' : 'bg-slate-50'}`}>
                                <label className={`text-xs font-bold mb-2 block ${isDarkMode?'text-white':'text-slate-800'}`}>二值化控制 (Binarization)</label>

                                {/* Threshold Method Selector */}
                                <div className="mb-3">
                                   <select 
                                      value={cvConfig.thresholdMethod}
                                      onChange={(e) => handleCvConfigChange('thresholdMethod', e.target.value)}
                                      className={`w-full text-xs rounded p-2 border ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-white border-slate-300'}`}
                                   >
                                      <option value={CvThresholdMethod.SIMPLE}>手动阈值 (Manual Fixed)</option>
                                      <option value={CvThresholdMethod.ADAPTIVE_GAUSSIAN}>自适应高斯 (Adaptive Gaussian)</option>
                                      <option value={CvThresholdMethod.ADAPTIVE_MEAN}>自适应均值 (Adaptive Mean)</option>
                                   </select>
                                </div>

                                {cvConfig.thresholdMethod === CvThresholdMethod.SIMPLE ? (
                                    <div className="mb-3">
                                        <div className="flex justify-between mb-1">
                                            <span className="text-[10px] text-industrial-500">Threshold Value (Fixed)</span>
                                            <span className="text-[10px] font-mono text-emerald-500">{cvConfig.thresholdValue}</span>
                                        </div>
                                        <input type="range" min="0" max="255" value={cvConfig.thresholdValue} onChange={(e) => handleCvConfigChange('thresholdValue', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                                    </div>
                                ) : (
                                    <div>
                                        <div className="flex justify-between mb-1">
                                            <span className="text-[10px] text-industrial-500">Adaptive Constant (C)</span>
                                            <span className="text-[10px] font-mono text-emerald-500">{cvConfig.adaptiveConstant}</span>
                                        </div>
                                        <input type="range" min="0" max="20" step="1" value={cvConfig.adaptiveConstant} onChange={(e) => handleCvConfigChange('adaptiveConstant', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                                        <p className="text-[9px] text-industrial-500 mt-1">* Auto-compensates for uneven lighting.</p>
                                    </div>
                                )}
                            </div>


                            {/* Morphology Group */}
                            <div className={`p-3 rounded ${isDarkMode ? 'bg-industrial-900/30' : 'bg-slate-50'}`}>
                                 <label className={`text-xs font-bold mb-2 block ${isDarkMode?'text-white':'text-slate-800'}`}>形态学操作 (Morphology)</label>

                                {/* Separation (Erode) */}
                                <div className="mb-3">
                                    <div className="flex justify-between mb-1">
                                        <label className="text-[10px] text-industrial-500 flex items-center gap-1">分离力度 (Erode) <MousePointer2 size={10}/></label>
                                        <span className="text-[10px] font-mono text-emerald-500">{cvConfig.erodeSize}</span>
                                    </div>
                                    <input type="range" min="0" max="15" value={cvConfig.erodeSize} onChange={(e) => handleCvConfigChange('erodeSize', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                                </div>

                                 {/* Growth (Dilate) */}
                                <div className="mb-3">
                                    <div className="flex justify-between mb-1">
                                        <label className="text-[10px] text-industrial-500 flex items-center gap-1">回补膨胀 (Dilate)</label>
                                        <span className="text-[10px] font-mono text-emerald-500">{cvConfig.dilateSize}</span>
                                    </div>
                                    <input type="range" min="0" max="15" value={cvConfig.dilateSize} onChange={(e) => handleCvConfigChange('dilateSize', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                                </div>

                                {/* Merge (Close) */}
                                <div>
                                    <div className="flex justify-between mb-1">
                                        <label className="text-[10px] text-industrial-500">内部缝合 (Merge/Close)</label>
                                        <span className="text-[10px] font-mono text-emerald-500">{cvConfig.morphSize}</span>
                                    </div>
                                    <input type="range" min="0" max="20" value={cvConfig.morphSize} onChange={(e) => handleCvConfigChange('morphSize', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                                </div>
                            </div>

                             {/* Blur */}
                             <div className={`p-3 rounded ${isDarkMode ? 'bg-industrial-900/30' : 'bg-slate-50'}`}>
                                <div className="flex justify-between mb-1">
                                    <label className={`text-xs font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>降噪模糊 (Blur)</label>
                                    <span className="text-[10px] font-mono text-emerald-500">{cvConfig.blurSize}</span>
                                </div>
                                <input type="range" min="1" max="21" step="2" value={cvConfig.blurSize} onChange={(e) => handleCvConfigChange('blurSize', Number(e.target.value))} className="w-full accent-emerald-500 h-1 mb-1"/>
                            </div>

                             <div className="pt-2">
                                 <button onClick={() => { if(activeItem) triggerAnalysisForIndex(activeIndex, activeItem.url, MeasurementMethod.OPENCV_ALGO)}} className="w-full py-2 bg-accent hover:bg-sky-600 rounded text-xs font-bold text-white flex items-center justify-center gap-2">
                                     <RotateCcw size={14}/> 重新计算 (Re-Run)
                                 </button>
                             </div>
                        </div>
                     </div>
                 </div>
         )}
      </div>
    </div>
  );
};
