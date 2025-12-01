import { ProductionOrder, InspectionResult, MesSyncLog } from '../types';

// Mock Data for Simulation
const MOCK_ORDERS: ProductionOrder[] = [
  {
    orderId: "PO-2024-001",
    productName: "M5x45 Hex Stainless",
    batchNumber: "BATCH-A99",
    targetQuantity: 5000,
    completedQuantity: 1245,
    specifications: { targetLength: 45.00, tolerance: 0.05, material: "SS304" },
    status: 'ACTIVE',
    startDate: "2024-05-20T08:00:00Z"
  },
  {
    orderId: "PO-2024-002",
    productName: "M3x10 Phillips Zinc",
    batchNumber: "BATCH-B02",
    targetQuantity: 10000,
    completedQuantity: 0,
    specifications: { targetLength: 10.00, tolerance: 0.02, material: "Zinc Plated" },
    status: 'PENDING',
    startDate: "2024-05-21T09:00:00Z"
  }
];

class MesService {
  private config = {
    enabled: false,
    endpointUrl: 'http://localhost:8080/api/mes/v1',
    apiKey: '',
    autoSync: true
  };

  constructor() {
    // Load config from localStorage if available
    const savedConfig = localStorage.getItem('mes_config');
    if (savedConfig) {
      this.config = JSON.parse(savedConfig);
    }
  }

  getConfig() {
    return this.config;
  }

  updateConfig(newConfig: typeof this.config) {
    this.config = newConfig;
    localStorage.setItem('mes_config', JSON.stringify(newConfig));
  }

  async checkConnection(): Promise<boolean> {
    if (!this.config.enabled) return false;
    // Simulate network latency
    await new Promise(resolve => setTimeout(resolve, 800));
    
    // In a real app, this would ping the endpointUrl
    // return fetch(`${this.config.endpointUrl}/health`).then(r => r.ok);
    return true; 
  }

  async fetchOrders(): Promise<ProductionOrder[]> {
    if (!this.config.enabled) return [];
    
    // Simulate API Call
    await new Promise(resolve => setTimeout(resolve, 600));
    return [...MOCK_ORDERS];
  }

  async uploadResult(result: InspectionResult, orderId: string): Promise<void> {
    if (!this.config.enabled || !this.config.autoSync) return;

    const payload = {
      orderId,
      timestamp: new Date().toISOString(),
      inspectionId: result.id,
      result: result.status,
      measurements: {
        length: result.metrics.lengthMm,
        width: result.metrics.widthMm
      },
      defects: result.defects
    };

    console.log(`[MES] Uploading result to ${this.config.endpointUrl}/telemetry`, payload);

    // Simulate Network Request
    await new Promise(resolve => setTimeout(resolve, 400));
    
    // Randomly fail sometimes to simulate network issues for demo
    if (Math.random() > 0.95) {
      throw new Error("MES Endpoint Timeout");
    }
  }
}

export const mesService = new MesService();