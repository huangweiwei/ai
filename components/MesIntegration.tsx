
import React, { useState, useEffect } from 'react';
import { Network, Server, Database, RefreshCw, Save, Activity, CheckCircle, AlertTriangle, FileText, PlayCircle } from 'lucide-react';
import { mesService } from '../services/mesService';
import { ProductionOrder, MesSyncLog, MesConfig } from '../types';

interface MesIntegrationProps {
  activeOrder: ProductionOrder | null;
  onSelectOrder: (order: ProductionOrder | null) => void;
  logs: MesSyncLog[];
  isDarkMode: boolean; // Added Prop
}

export const MesIntegration: React.FC<MesIntegrationProps> = ({ activeOrder, onSelectOrder, logs, isDarkMode }) => {
  const [config, setConfig] = useState<MesConfig>(mesService.getConfig());
  const [isConnected, setIsConnected] = useState(false);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  useEffect(() => {
    checkConnection();
  }, [config.enabled]);

  const checkConnection = async () => {
    const status = await mesService.checkConnection();
    setIsConnected(status);
    if (status) {
      loadOrders();
    }
  };

  const loadOrders = async () => {
    setIsLoadingOrders(true);
    try {
      const data = await mesService.fetchOrders();
      setOrders(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const handleConfigChange = (key: keyof MesConfig, value: any) => {
    const newConfig = { ...config, [key]: value };
    setConfig(newConfig);
  };

  const saveConfig = () => {
    mesService.updateConfig(config);
    checkConnection();
  };

  return (
    <div className={`grid grid-cols-1 xl:grid-cols-3 gap-6 h-full ${isDarkMode ? '' : 'text-slate-800'}`}>
      {/* Left Column: Config & Orders */}
      <div className="xl:col-span-2 space-y-6">
        
        {/* Connection Status & Config */}
        <div className={`p-6 rounded-xl border shadow-lg ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
          <div className="flex justify-between items-center mb-6">
            <h2 className={`text-xl font-bold flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              <Server className="text-accent" />
              MES 连接配置 (Connectivity)
            </h2>
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${isConnected ? 'bg-green-500/20 text-green-500 border-green-500/50' : 'bg-red-500/20 text-red-500 border-red-500/50'}`}>
              <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
              {isConnected ? '已连接 ONLINE' : '断开 OFFLINE'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
               <div className="flex items-center gap-4">
                 <label className={`text-sm ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>启用集成</label>
                 <div 
                   onClick={() => handleConfigChange('enabled', !config.enabled)}
                   className={`w-12 h-6 rounded-full cursor-pointer p-1 transition-colors ${config.enabled ? 'bg-accent' : (isDarkMode ? 'bg-industrial-600' : 'bg-slate-300')}`}
                 >
                   <div className={`w-4 h-4 bg-white rounded-full transition-transform ${config.enabled ? 'translate-x-6' : 'translate-x-0'}`}></div>
                 </div>
               </div>
               
               <div>
                 <label className="block text-industrial-400 text-xs mb-1">MES API Endpoint (REST/OPC UA)</label>
                 <input 
                    type="text" 
                    value={config.endpointUrl}
                    onChange={(e) => handleConfigChange('endpointUrl', e.target.value)}
                    className={`w-full border rounded p-2 text-sm font-mono focus:border-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    placeholder="https://api.mes-system.com/v1"
                 />
               </div>

               <div>
                 <label className="block text-industrial-400 text-xs mb-1">API Key / Token</label>
                 <input 
                    type="password" 
                    value={config.apiKey}
                    onChange={(e) => handleConfigChange('apiKey', e.target.value)}
                    className={`w-full border rounded p-2 text-sm font-mono focus:border-accent outline-none ${isDarkMode ? 'bg-industrial-900 border-industrial-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                    placeholder="••••••••••••••••"
                 />
               </div>
            </div>

            <div className="flex flex-col justify-end">
               <div className={`p-4 rounded-lg border mb-4 ${isDarkMode ? 'bg-industrial-900/50 border-industrial-700' : 'bg-slate-50 border-slate-200'}`}>
                  <p className="text-industrial-400 text-xs mb-2">Protocol Status</p>
                  <div className="flex justify-between items-center text-sm text-industrial-300">
                    <span className={isDarkMode ? 'text-industrial-300' : 'text-slate-500'}>Protocol:</span>
                    <span className="font-mono text-accent">REST/JSON over HTTPS</span>
                  </div>
                  <div className="flex justify-between items-center text-sm text-industrial-300 mt-1">
                    <span className={isDarkMode ? 'text-industrial-300' : 'text-slate-500'}>Latency:</span>
                    <span className={`font-mono ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{isConnected ? '45ms' : '-'}</span>
                  </div>
               </div>
               <button 
                onClick={saveConfig}
                className={`w-full py-2 text-white rounded flex items-center justify-center gap-2 transition ${isDarkMode ? 'bg-industrial-700 hover:bg-industrial-600' : 'bg-slate-800 hover:bg-slate-700'}`}
               >
                 <Save size={16} /> 保存配置并重连
               </button>
            </div>
          </div>
        </div>

        {/* Production Orders List */}
        <div className={`p-6 rounded-xl border flex-1 ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
           <div className="flex justify-between items-center mb-6">
            <h2 className={`text-xl font-bold flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              <FileText className="text-accent" />
              生产工单 (Production Orders)
            </h2>
            <button 
              onClick={loadOrders} 
              disabled={!isConnected || isLoadingOrders}
              className={`p-2 rounded disabled:opacity-50 ${isDarkMode ? 'bg-industrial-700 hover:bg-industrial-600 text-industrial-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'}`}
            >
              <RefreshCw size={16} className={isLoadingOrders ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className={`text-xs uppercase ${isDarkMode ? 'bg-industrial-900 text-industrial-400' : 'bg-slate-50 text-slate-500'}`}>
                <tr>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Order ID</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Product</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Batch</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Specs</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Progress</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Status</th>
                  <th className={`p-3 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-200'}`}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-industrial-700 text-sm">
                {!isConnected ? (
                   <tr><td colSpan={7} className="p-8 text-center text-industrial-500">请先连接MES系统</td></tr>
                ) : orders.length === 0 ? (
                   <tr><td colSpan={7} className="p-8 text-center text-industrial-500">无活跃工单</td></tr>
                ) : (
                  orders.map(order => (
                    <tr key={order.orderId} className={`group transition ${activeOrder?.orderId === order.orderId ? 'bg-accent/10' : (isDarkMode ? 'hover:bg-industrial-700/50' : 'hover:bg-slate-50')} ${isDarkMode ? 'border-industrial-700' : 'border-slate-100 border-b'}`}>
                      <td className={`p-3 font-mono ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{order.orderId}</td>
                      <td className={`p-3 ${isDarkMode ? 'text-industrial-300' : 'text-slate-600'}`}>{order.productName}</td>
                      <td className="p-3 font-mono text-xs text-industrial-500">{order.batchNumber}</td>
                      <td className="p-3 text-xs">
                        <span className={`block ${isDarkMode ? 'text-industrial-300' : 'text-slate-700'}`}>L: {order.specifications.targetLength}mm</span>
                        <span className="block text-industrial-500">±{order.specifications.tolerance}</span>
                      </td>
                      <td className="p-3">
                         <div className={`w-24 h-2 rounded-full overflow-hidden ${isDarkMode ? 'bg-industrial-900' : 'bg-slate-200'}`}>
                           <div className="h-full bg-accent" style={{width: `${(order.completedQuantity / order.targetQuantity) * 100}%`}}></div>
                         </div>
                         <span className="text-xs text-industrial-500 mt-1 block">{order.completedQuantity} / {order.targetQuantity}</span>
                      </td>
                      <td className="p-3">
                         <span className={`px-2 py-1 rounded text-xs font-bold ${order.status === 'ACTIVE' ? 'bg-green-500/10 text-green-500' : 'bg-yellow-500/10 text-yellow-500'}`}>
                           {order.status}
                         </span>
                      </td>
                      <td className="p-3">
                        {activeOrder?.orderId === order.orderId ? (
                           <span className="text-green-500 text-xs font-bold flex items-center gap-1"><PlayCircle size={14}/> CURRENT</span>
                        ) : (
                          <button 
                            onClick={() => onSelectOrder(order)}
                            className={`text-xs px-3 py-1 rounded transition ${isDarkMode ? 'bg-industrial-600 hover:bg-accent text-white' : 'bg-slate-200 hover:bg-accent hover:text-white text-slate-700'}`}
                          >
                            Select
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Column: Sync Logs */}
      <div className={`rounded-xl border shadow-lg flex flex-col h-full ${isDarkMode ? 'bg-industrial-800 border-industrial-700' : 'bg-white border-slate-200'}`}>
        <div className={`p-6 border-b ${isDarkMode ? 'border-industrial-700' : 'border-slate-100'}`}>
           <h2 className={`text-xl font-bold flex items-center gap-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              <Database className="text-accent" />
              数据同步日志 (Sync Log)
           </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
           {logs.length === 0 && <p className="text-industrial-500 text-center mt-10">暂无日志记录</p>}
           {logs.map(log => (
             <div key={log.id} className={`p-3 rounded border flex gap-3 ${isDarkMode ? 'bg-industrial-900/50 border-industrial-700' : 'bg-slate-50 border-slate-200'}`}>
               <div className="mt-1">
                 {log.status === 'SUCCESS' && <CheckCircle className="text-green-500 w-4 h-4" />}
                 {log.status === 'ERROR' && <AlertTriangle className="text-red-500 w-4 h-4" />}
                 {log.status === 'PENDING' && <RefreshCw className="text-yellow-500 w-4 h-4 animate-spin" />}
               </div>
               <div className="flex-1">
                 <div className="flex justify-between mb-1">
                   <span className={`font-bold ${log.status === 'ERROR' ? 'text-red-400' : (isDarkMode ? 'text-industrial-300' : 'text-slate-700')}`}>
                     {log.action}
                   </span>
                   <span className="text-industrial-500">{log.timestamp.split('T')[1].split('.')[0]}</span>
                 </div>
                 <p className="text-industrial-400 break-all">{log.details}</p>
                 {log.payload && (
                   <div className={`mt-2 p-2 rounded overflow-hidden text-[10px] ${isDarkMode ? 'bg-black/30 text-industrial-500' : 'bg-white border text-slate-500'}`}>
                     JSON: {JSON.stringify(log.payload).slice(0, 50)}...
                   </div>
                 )}
               </div>
             </div>
           ))}
        </div>
      </div>
    </div>
  );
};
