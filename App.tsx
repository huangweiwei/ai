
import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { InspectionStation } from './components/InspectionStation';
import { ProductionChart, DefectDistributionChart } from './components/StatsChart';
import { MesIntegration } from './components/MesIntegration';
import { InspectionResult, InspectionStatus, ProductionOrder, MesSyncLog } from './types';
import { mesService } from './services/mesService';
import { Clock, Database, AlertTriangle, CheckCircle2, Ruler } from 'lucide-react';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState('inspection');
  const [history, setHistory] = useState<InspectionResult[]>([]);
  const [activeOrder, setActiveOrder] = useState<ProductionOrder | null>(null);
  const [mesLogs, setMesLogs] = useState<MesSyncLog[]>([]);
  const [calibrationRatio, setCalibrationRatio] = useState<number>(12.5); // Default Pixels per mm
  const [isDarkMode, setIsDarkMode] = useState(true);

  // Apply dark mode class to root for global styles
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const handleNewResult = async (result: InspectionResult) => {
    setHistory(prev => [result, ...prev]);

    // MES Integration: Auto-sync if order is active
    if (activeOrder) {
      const logId = crypto.randomUUID();
      try {
        await mesService.uploadResult(result, activeOrder.orderId);
        
        const successLog: MesSyncLog = {
           id: logId,
           timestamp: new Date().toISOString(),
           action: 'UPLOAD_RESULT',
           status: 'SUCCESS',
           details: `Synced result ${result.id.slice(0,6)} for Order ${activeOrder.orderId}`,
           payload: { status: result.status, metrics: result.metrics }
        };
        setMesLogs(prev => [successLog, ...prev]);

        // Update local order stats (simulated)
        setActiveOrder(prev => prev ? {
            ...prev,
            completedQuantity: prev.completedQuantity + 1
        } : null);

      } catch (error) {
         const errorLog: MesSyncLog = {
           id: logId,
           timestamp: new Date().toISOString(),
           action: 'UPLOAD_RESULT',
           status: 'ERROR',
           details: `Failed to sync: ${error instanceof Error ? error.message : 'Unknown Error'}`,
        };
        setMesLogs(prev => [errorLog, ...prev]);
      }
    }
  };

  // Compute stats
  const totalInspected = history.length;
  const passCount = history.filter(h => h.status === InspectionStatus.PASS).length;
  const failCount = history.filter(h => h.status !== InspectionStatus.PASS).length;
  const passRate = totalInspected > 0 ? ((passCount / totalInspected) * 100).toFixed(1) : '100.0';

  return (
    <div className={`min-h-screen font-sans pl-64 transition-colors duration-300 ${isDarkMode ? 'bg-industrial-900 text-slate-200' : 'bg-slate-50 text-slate-800'}`}>
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} />

      <main className="p-8 h-screen overflow-y-auto">
        {/* Header */}
        <header className="flex justify-between items-center mb-8">
          <div>
            <h1 className={`text-3xl font-bold mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              {activeTab === 'dashboard' && '生产概览 Dashboard'}
              {activeTab === 'inspection' && '智能检测工作台 Inspection'}
              {activeTab === 'mes' && 'MES 生产执行集成 Integration'}
              {activeTab === 'history' && '历史数据记录 History'}
              {activeTab === 'settings' && '系统参数设置 Settings'}
            </h1>
            <p className="text-industrial-400 flex items-center gap-2">
              <Clock className="w-4 h-4" /> {new Date().toLocaleDateString()} | 生产线 #01-A | 操作员: Admin
            </p>
          </div>
          <div className="flex gap-4">
             <div className={`px-4 py-2 rounded-lg border text-sm flex items-center gap-2 ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200 shadow-sm'}`}>
                <div className="text-right">
                  <span className="text-industrial-400 block text-[10px] uppercase">Active Order</span>
                  <span className={`font-mono font-bold ${activeOrder ? 'text-accent' : 'text-industrial-500'}`}>
                    {activeOrder ? activeOrder.orderId : 'NONE'}
                  </span>
                </div>
             </div>
             <div className={`px-4 py-2 rounded-lg border text-sm ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200 shadow-sm'}`}>
                <span className="text-industrial-400 block text-xs">System Status</span>
                <span className="text-green-500 font-mono">ONLINE ●</span>
             </div>
          </div>
        </header>

        {activeTab === 'inspection' && (
          <InspectionStation 
            onNewResult={handleNewResult} 
            activeOrder={activeOrder} 
            calibrationRatio={calibrationRatio}
            isDarkMode={isDarkMode}
          />
        )}

        {activeTab === 'mes' && (
          <MesIntegration 
            activeOrder={activeOrder} 
            onSelectOrder={setActiveOrder} 
            logs={mesLogs}
            isDarkMode={isDarkMode}
          />
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className={`p-6 rounded-xl border shadow-lg ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-blue-500/10 rounded-lg text-blue-500">
                    <Database size={24} />
                  </div>
                  <span className="text-green-500 text-xs font-mono">+12%</span>
                </div>
                <h3 className="text-industrial-400 text-sm">今日检测总数</h3>
                <p className={`text-3xl font-bold mt-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{totalInspected + 1250}</p>
              </div>

              <div className={`p-6 rounded-xl border shadow-lg ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-green-500/10 rounded-lg text-green-500">
                    <CheckCircle2 size={24} />
                  </div>
                  <span className="text-green-500 text-xs font-mono">+0.5%</span>
                </div>
                <h3 className="text-industrial-400 text-sm">合格率 (Pass Rate)</h3>
                <p className={`text-3xl font-bold mt-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{passRate}%</p>
              </div>

              <div className={`p-6 rounded-xl border shadow-lg ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-red-500/10 rounded-lg text-red-500">
                    <AlertTriangle size={24} />
                  </div>
                  <span className="text-red-500 text-xs font-mono">-2%</span>
                </div>
                <h3 className="text-industrial-400 text-sm">缺陷检出数</h3>
                <p className={`text-3xl font-bold mt-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{failCount + 42}</p>
              </div>

               <div className={`p-6 rounded-xl border shadow-lg ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                 <div className="flex justify-between items-start mb-4">
                    <div className="text-industrial-400 text-xs font-mono">AVG: 0.005mm</div>
                 </div>
                 <h3 className="text-industrial-400 text-sm">平均测量误差</h3>
                 <p className="text-3xl font-bold text-accent mt-1">±0.004</p>
               </div>
            </div>

            {/* Charts Area */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className={`p-6 rounded-xl border ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                <h3 className={`font-semibold mb-6 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>每小时产能监控</h3>
                <ProductionChart />
              </div>
              <div className={`p-6 rounded-xl border ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
                 <h3 className={`font-semibold mb-6 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>缺陷类型分布</h3>
                 <DefectDistributionChart />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
           <div className={`rounded-xl border overflow-hidden ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
              <table className="w-full text-left border-collapse">
                <thead className={`text-xs uppercase font-semibold ${isDarkMode ? 'bg-industrial-900 text-industrial-400' : 'bg-slate-100 text-slate-500'}`}>
                  <tr>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>ID</th>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>时间</th>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>长度 (mm)</th>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>宽度 (mm)</th>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>状态</th>
                    <th className={`p-4 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>缺陷</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-industrial-700 text-sm">
                  {history.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-industrial-500">暂无历史数据</td>
                    </tr>
                  ) : (
                    history.map((item) => (
                      <tr key={item.id} className={`transition ${isDarkMode ? 'hover:bg-industrial-700/50 border-industrial-700' : 'hover:bg-slate-50 border-slate-200'}`}>
                        <td className="p-4 font-mono text-industrial-400">{item.id.slice(0, 8)}</td>
                        <td className="p-4 text-industrial-400">{item.timestamp}</td>
                        <td className={`p-4 font-mono font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{item.metrics.lengthMm.toFixed(2)}</td>
                        <td className={`p-4 font-mono ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{item.metrics.widthMm.toFixed(2)}</td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${
                            item.status === InspectionStatus.PASS ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                          }`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="p-4 text-industrial-400">
                          {item.defects.join(', ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
           </div>
        )}

        {activeTab === 'settings' && (
           <div className={`p-8 rounded-xl border max-w-2xl ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
              <h2 className={`text-xl mb-6 flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                <Ruler className="text-accent" />
                校准与参数设置 (Calibration)
              </h2>
              <div className="space-y-6">
                <div className="flex flex-col gap-2">
                  <label className="text-industrial-400 text-sm">像素/毫米 比率 (Px/mm Ratio)</label>
                  <div className="flex gap-4">
                    <input 
                      type="number" 
                      value={calibrationRatio}
                      onChange={(e) => setCalibrationRatio(Number(e.target.value))}
                      className={`border rounded p-3 w-full text-lg font-mono focus:border-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} 
                    />
                  </div>
                  <p className="text-xs text-industrial-500 mt-1">
                    使用标准量块（如10mm规）在图像中占据的像素数除以10即可获得此数值。当前设置意味着图像中每 {calibrationRatio} 个像素等于 1mm。
                  </p>
                </div>

                <div className={`p-4 rounded-lg border ${isDarkMode ? 'bg-industrial-900/50 border-industrial-700' : 'bg-blue-50 border-blue-100'}`}>
                   <h3 className={`text-sm font-semibold mb-2 ${isDarkMode ? 'text-white' : 'text-blue-900'}`}>如何校准?</h3>
                   <ol className="list-decimal list-inside text-xs text-industrial-500 space-y-2">
                     <li>将标准长度物体（例如直尺或量块）放置在相机视场中心。</li>
                     <li>拍摄图像并上传。</li>
                     <li>查看AI识别的像素长度，或手动测量像素距离。</li>
                     <li>计算公式: Ratio = 像素长度 / 真实长度(mm)。</li>
                     <li>在此处输入计算出的Ratio值。</li>
                   </ol>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-industrial-400 text-sm">测量公差 (Tolerance ±mm)</label>
                  <input type="number" defaultValue={0.01} className={`border rounded p-2 w-full ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                </div>
                 <div className="flex flex-col gap-2">
                  <label className="text-industrial-400 text-sm">AI 模型选择</label>
                  <select className={`border rounded p-2 w-full ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>
                    <option>Gemini 2.5 Flash (Balanced)</option>
                    <option>Gemini 3.0 Pro (High Precision)</option>
                  </select>
                </div>
                <button className="bg-accent text-white px-6 py-2 rounded hover:bg-sky-600 transition font-semibold shadow-lg shadow-accent/20">
                  保存所有设置
                </button>
              </div>
           </div>
        )}
      </main>
    </div>
  );
};

export default App;
