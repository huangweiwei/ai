

export enum InspectionStatus {
  PASS = 'PASS',
  FAIL = 'FAIL',
  WARNING = 'WARNING',
  PENDING = 'PENDING'
}

export enum DefectType {
  NONE = '无缺陷',
  RUST = '锈蚀',
  CRACK = '裂纹',
  THREAD_DAMAGE = '螺纹损伤',
  BENT = '弯曲',
  DIMENSION_ERROR = '尺寸偏差',
  SURFACE_BLEMISH = '表面瑕疵',
  SHAPE_IRREGULARITY = '形状不规则'
}

export enum ImageProcessingMode {
  RAW = 'RAW',
  HIGH_CONTRAST = 'HIGH_CONTRAST',
  BINARIZED = 'BINARIZED'
}

export enum MeasurementMethod {
  AI_STANDARD = 'AI_STANDARD',
  OPENCV_ALGO = 'OPENCV_ALGO'
}

export enum CvThresholdMethod {
  SIMPLE = 'SIMPLE',
  ADAPTIVE_MEAN = 'ADAPTIVE_MEAN',
  ADAPTIVE_GAUSSIAN = 'ADAPTIVE_GAUSSIAN'
}

export enum CvBackgroundMode {
  UNIFORM = 'UNIFORM',        // Standard Grayscale
  TEXTURED = 'TEXTURED',      // Bilateral Filter (Wood grain, fabric)
  METAL_ON_WOOD = 'METAL_ON_WOOD' // HSV Saturation (Silver object on colored background)
}

export interface CvConfig {
  backgroundMode: CvBackgroundMode;
  thresholdMethod: CvThresholdMethod;
  thresholdValue: number;    // 0-255
  invertBinary: boolean;     // New: Allow manual inversion
  blockSize: number;         // For adaptive (3-99, odd)
  adaptiveConstant: number;  // Subtract from mean (usually 2-10)
  blurSize: number;          // 1-21 (odd)
  morphSize: number;         // 0-20 (Close/Merge)
  erodeSize: number;         // 0-20 (Erode/Separate)
  dilateSize: number;        // 0-20 (Dilate/Grow)
}

export interface ObjectMetrics {
  lengthMm: number;
  widthMm: number; 
  areaMm2?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface RotatedRect {
  cx: number; // Center X (normalized 0-1)
  cy: number; // Center Y (normalized 0-1)
  width: number; // normalized
  height: number; // normalized
  angle: number; // degrees
}

export interface DetectedObject {
  id: string;
  name: string; 
  box2d: number[]; // [ymin, xmin, ymax, xmax] - Keep for compatibility
  rotatedBox?: RotatedRect; // New precise OBB
  polygon: Point[]; 
  metrics: ObjectMetrics;
  defects: DefectType[];
  status: InspectionStatus;
  rotationAngle?: number; 
}

export interface InspectionResult {
  id: string;
  timestamp: string;
  status: InspectionStatus;
  metrics: ObjectMetrics; 
  defects: DefectType[]; 
  objects: DetectedObject[]; 
  confidence: number;
  imageUrl: string;
  notes?: string;
  processingTimeMs: number;
  method: MeasurementMethod;
}

export interface ChartDataPoint {
  name: string;
  value: number;
  fill?: string;
}

// MES Integration Types
export interface ProductionOrder {
  orderId: string;
  productName: string;
  batchNumber: string;
  targetQuantity: number;
  completedQuantity: number;
  specifications: {
    targetLength: number;
    tolerance: number;
    material: string;
  };
  status: 'ACTIVE' | 'PENDING' | 'COMPLETED' | 'PAUSED';
  startDate: string;
}

export interface MesConfig {
  enabled: boolean;
  endpointUrl: string;
  apiKey: string;
  autoSync: boolean;
}

export interface MesSyncLog {
  id: string;
  timestamp: string;
  action: 'FETCH_ORDERS' | 'UPLOAD_RESULT' | 'HEARTBEAT';
  status: 'SUCCESS' | 'ERROR' | 'PENDING';
  details: string;
  payload?: any;
}