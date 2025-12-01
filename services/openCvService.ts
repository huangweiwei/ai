
import { InspectionResult, InspectionStatus, DetectedObject, Point, MeasurementMethod, CvConfig, CvThresholdMethod, RotatedRect, DefectType, CvBackgroundMode } from "../types";

// Declare global OpenCV variable
declare const cv: any;

export const isOpenCvReady = (): boolean => {
  return typeof cv !== 'undefined' && cv.Mat;
};

// Helper to convert CV RotatedRect points to Normalized Points
const getNormalizedRotatedRect = (minAreaRect: any, scale: number, width: number, height: number): RotatedRect => {
  return {
    cx: (minAreaRect.center.x / scale) / width,
    cy: (minAreaRect.center.y / scale) / height,
    width: (minAreaRect.size.width / scale) / width,
    height: (minAreaRect.size.height / scale) / height,
    angle: minAreaRect.angle
  };
};

export const processImageOpenCV = async (
  imgElement: HTMLImageElement,
  calibrationRatio: number, // px per mm
  config: CvConfig
): Promise<Omit<InspectionResult, 'id' | 'timestamp' | 'imageUrl'>> => {
  
  const startTime = performance.now();
  if (!isOpenCvReady()) {
    throw new Error("OpenCV is not loaded yet.");
  }

  // 1. Read Image
  const src = cv.imread(imgElement);
  const dst = new cv.Mat();
  const processingMat = new cv.Mat(); // Intermediate mat for processing
  const blurred = new cv.Mat();
  const thresh = new cv.Mat();
  const hierarchy = new cv.Mat();
  const contours = new cv.MatVector();
  
  // Cleanup helpers - keep track of mats to delete
  const cleanupList: any[] = [src, dst, processingMat, blurred, thresh, hierarchy, contours];

  try {
    // 2. Optimization: Resize if too large
    const MAX_WIDTH = 1200;
    let scale = 1.0;
    
    if (src.cols > MAX_WIDTH) {
      scale = MAX_WIDTH / src.cols;
      const dsize = new cv.Size(src.cols * scale, src.rows * scale);
      cv.resize(src, dst, dsize, 0, 0, cv.INTER_AREA);
    } else {
      src.copyTo(dst);
    }

    // 3. Convert to Grayscale or Process Color
    cv.cvtColor(dst, processingMat, cv.COLOR_RGBA2GRAY, 0);

    // 4. Background Mode Handling
    if (config.backgroundMode === CvBackgroundMode.TEXTURED) {
       // Bilateral Filter for texture smoothing: high cpu but good for wood grain
       const temp = new cv.Mat();
       cv.bilateralFilter(processingMat, temp, 9, 75, 75, cv.BORDER_DEFAULT);
       temp.copyTo(processingMat);
       temp.delete();
    } else if (config.backgroundMode === CvBackgroundMode.METAL_ON_WOOD) {
        // Use HSV saturation channel if color image (dst is RGBA)
        const hsv = new cv.Mat();
        // dst is RGBA
        cv.cvtColor(dst, hsv, cv.COLOR_RGBA2RGB); 
        cv.cvtColor(hsv, hsv, cv.COLOR_RGB2HSV);
        const planes = new cv.MatVector();
        cv.split(hsv, planes);
        // Saturation channel is index 1. Metal is low saturation (gray/silver), Wood is high saturation.
        const s = planes.get(1);
        // Invert saturation so metal (low sat) becomes bright (foreground), wood (high sat) becomes dark
        cv.bitwise_not(s, processingMat);
        
        hsv.delete(); 
        planes.delete(); 
        s.delete();
    }

    // 5. Blur
    if (config.blurSize > 0) {
        const kSize = new cv.Size(config.blurSize, config.blurSize);
        cv.GaussianBlur(processingMat, blurred, kSize, 0, 0, cv.BORDER_DEFAULT);
    } else {
        processingMat.copyTo(blurred);
    }

    // 6. Thresholding
    if (config.thresholdMethod === CvThresholdMethod.ADAPTIVE_GAUSSIAN) {
        cv.adaptiveThreshold(blurred, thresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, config.blockSize, config.adaptiveConstant);
    } else if (config.thresholdMethod === CvThresholdMethod.ADAPTIVE_MEAN) {
        cv.adaptiveThreshold(blurred, thresh, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY, config.blockSize, config.adaptiveConstant);
    } else {
        cv.threshold(blurred, thresh, config.thresholdValue, 255, cv.THRESH_BINARY);
    }

    // 7. Auto-Inversion Logic (Replaces manual toggle)
    // If the manual invert switch is removed, we must detect if the background is white
    // and invert it so contours can find the object (which needs to be white on black)
    
    // Check 4 corners to determine background color
    let cornersWhite = 0;
    const rows = thresh.rows;
    const cols = thresh.cols;
    
    // Access pixel data safely
    const checkPixel = (r: number, c: number) => {
        // Mat.data is a Uint8Array for CV_8U
        return thresh.data[r * cols + c] > 128;
    };

    if (checkPixel(0, 0)) cornersWhite++;
    if (checkPixel(0, cols - 1)) cornersWhite++;
    if (checkPixel(rows - 1, 0)) cornersWhite++;
    if (checkPixel(rows - 1, cols - 1)) cornersWhite++;

    // If 3 or more corners are white, assume white background and invert
    if (cornersWhite >= 3) {
        cv.bitwise_not(thresh, thresh);
    }

    // 8. Morphology
    // Erode (Separate objects)
    if (config.erodeSize > 0) {
        const M = cv.Mat.ones(config.erodeSize, config.erodeSize, cv.CV_8U);
        cv.erode(thresh, thresh, M, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());
        M.delete();
    }
    // Dilate (Grow objects/Fill holes)
    if (config.dilateSize > 0) {
        const M = cv.Mat.ones(config.dilateSize, config.dilateSize, cv.CV_8U);
        cv.dilate(thresh, thresh, M, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());
        M.delete();
    }
    // Close (Merge - Dilate then Erode) to join broken parts
    if (config.morphSize > 0) {
         const M = cv.Mat.ones(config.morphSize, config.morphSize, cv.CV_8U);
         cv.morphologyEx(thresh, thresh, cv.MORPH_CLOSE, M);
         M.delete();
    }

    // 9. Find Contours
    cv.findContours(thresh, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const detectedObjects: DetectedObject[] = [];

    // 10. Process Contours
    for (let i = 0; i < contours.size(); ++i) {
        const cnt = contours.get(i);
        const area = cv.contourArea(cnt);

        // Filter small noise (e.g. < 0.1% of image area)
        // lowered from 0.5% to detect smaller objects
        if (area < (src.rows * src.cols * 0.001)) { 
            continue;
        }

        // Bounding Box (Upright)
        const rect = cv.boundingRect(cnt); // x, y, width, height
        
        // Rotated Rect (MinAreaRect)
        const rotatedRect = cv.minAreaRect(cnt);
        
        // Polygon Approximation
        const epsilon = 0.01 * cv.arcLength(cnt, true); // 1% accuracy
        const approx = new cv.Mat();
        cv.approxPolyDP(cnt, approx, epsilon, true);
        
        // Convert approx to points
        const polyPoints: Point[] = [];
        for (let j = 0; j < approx.rows; ++j) {
            // approx stores points as Int32 (x, y)
            polyPoints.push({
                x: (approx.data32S[j * 2] / scale) / imgElement.naturalWidth,
                y: (approx.data32S[j * 2 + 1] / scale) / imgElement.naturalHeight
            });
        }
        approx.delete();

        // Metrics (mm)
        // Use rotated rect size for better accuracy on rotated objects
        // rotatedRect.size is {width, height} in pixels (scaled)
        const wMm = (rotatedRect.size.width / scale) / calibrationRatio;
        const hMm = (rotatedRect.size.height / scale) / calibrationRatio;

        // Standardize: Length is max dimension, Width is min dimension
        const lengthMm = Math.max(wMm, hMm);
        const widthMm = Math.min(wMm, hMm);
        const areaMm2 = (area / (scale * scale)) / (calibrationRatio * calibrationRatio);

        // Defects Logic (Simple heuristics)
        const defects: DefectType[] = [];
        
        // Check 1: Shape Irregularity via Solidity (Area / ConvexHullArea)
        const hull = new cv.Mat();
        cv.convexHull(cnt, hull, false, true);
        const hullArea = cv.contourArea(hull);
        hull.delete();
        
        const solidity = hullArea > 0 ? (area / hullArea) : 0;
        if (solidity < 0.60) { // If significantly concave (threaded screws are naturally slightly concave)
            defects.push(DefectType.SHAPE_IRREGULARITY); 
        }

        if (defects.length === 0) defects.push(DefectType.NONE);

        detectedObjects.push({
            id: `cv-obj-${i}`,
            name: `Object ${i+1}`,
            box2d: [
                (rect.y / scale) / imgElement.naturalHeight, // ymin
                (rect.x / scale) / imgElement.naturalWidth,  // xmin
                ((rect.y + rect.height) / scale) / imgElement.naturalHeight, // ymax
                ((rect.x + rect.width) / scale) / imgElement.naturalWidth // xmax
            ],
            rotatedBox: getNormalizedRotatedRect(rotatedRect, scale, imgElement.naturalWidth, imgElement.naturalHeight),
            polygon: polyPoints,
            metrics: { lengthMm, widthMm, areaMm2 },
            defects: defects,
            status: defects.includes(DefectType.NONE) ? InspectionStatus.PASS : InspectionStatus.FAIL,
            rotationAngle: rotatedRect.angle
        });
    }

    const endTime = performance.now();

    return {
        status: detectedObjects.some(o => o.status === InspectionStatus.FAIL) ? InspectionStatus.FAIL : InspectionStatus.PASS,
        metrics: detectedObjects.length > 0 ? detectedObjects[0].metrics : { lengthMm: 0, widthMm: 0 },
        defects: [...new Set(detectedObjects.flatMap(o => o.defects))],
        objects: detectedObjects,
        confidence: 1.0, // CV is deterministic, so confidence is high if algorithm runs
        notes: `OpenCV Detection: ${detectedObjects.length} objects found. Processing Time: ${Math.round(endTime - startTime)}ms`,
        processingTimeMs: Math.round(endTime - startTime),
        method: MeasurementMethod.OPENCV_ALGO
    };

  } catch (err) {
      console.error("OpenCV Processing Error:", err);
      throw err;
  } finally {
      // Cleanup
      cleanupList.forEach(mat => {
          if (mat && !mat.isDeleted()) mat.delete();
      });
  }
};
