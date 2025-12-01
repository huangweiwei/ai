
import { GoogleGenAI, Type } from "@google/genai";
import { InspectionResult, InspectionStatus, DefectType, DetectedObject, MeasurementMethod } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MODEL_NAME = 'gemini-2.5-flash'; 

export const analyzeImageAI = async (base64Image: string): Promise<Omit<InspectionResult, 'id' | 'timestamp' | 'imageUrl'>> => {
  const startTime = performance.now();

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image
            }
          },
          {
            text: `Analyze this image for industrial inspection.
            
            1. Detect ALL foreground objects (screws, bolts, nuts, washers, metal parts).
            2. IGNORE background textures like wood grain, fabric, or mats.
            3. Detect objects even if lighting is poor or they are touching.
            4. **CRITICAL: Return coordinates as NORMALIZED values (0.0 to 1.0).**
            5. For each object:
               - "box2d": [xmin, ymin, xmax, ymax] (Left, Top, Right, Bottom)
               - "polygon_points": List of {x, y} (0.0-1.0)
               - metrics: Length/Width in mm (estimate).
               - defects: List any defects found.
            
            Return a valid JSON object with an 'objects' array.`
          }
        ]
      },
      config: {
        temperature: 0.1, // Very low temp for coordinate precision
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            objects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  box2d: {
                    type: Type.ARRAY,
                    items: { type: Type.NUMBER },
                    description: "[xmin, ymin, xmax, ymax] normalized 0.0-1.0 (Left, Top, Right, Bottom)"
                  },
                  polygon_points: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        x: { type: Type.NUMBER, description: "0.0-1.0" },
                        y: { type: Type.NUMBER, description: "0.0-1.0" }
                      },
                      required: ["x", "y"]
                    }
                  },
                  metrics: {
                    type: Type.OBJECT,
                    properties: {
                      lengthMm: { type: Type.NUMBER },
                      widthMm: { type: Type.NUMBER },
                    },
                    required: ["lengthMm", "widthMm"]
                  },
                  defects: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  status: {
                    type: Type.STRING,
                    enum: ["PASS", "FAIL", "WARNING"]
                  }
                },
                required: ["name", "box2d", "metrics", "defects", "status"]
              }
            },
            confidence: { type: Type.NUMBER },
            notes: { type: Type.STRING }
          },
          required: ["objects", "confidence", "notes"]
        }
      }
    });

    const endTime = performance.now();
    let resultText = response.text;
    
    if (!resultText) {
      throw new Error("No data returned from AI analysis");
    }

    // SANITIZATION: Robust extraction of JSON object
    const jsonStart = resultText.indexOf('{');
    const jsonEnd = resultText.lastIndexOf('}');
    
    if (jsonStart !== -1 && jsonEnd !== -1) {
        resultText = resultText.substring(jsonStart, jsonEnd + 1);
    } else {
        resultText = resultText.replace(/```json|```/g, '').trim();
    }

    let data;
    try {
        data = JSON.parse(resultText);
    } catch (e) {
        console.error("Failed to parse Gemini JSON:", resultText);
        throw new Error("Invalid JSON response from AI");
    }

    const mapDefects = (rawDefects: string[]): DefectType[] => {
      const mapped = rawDefects.map((d: string) => {
        const lower = d.toLowerCase();
        if (lower.includes('rust')) return DefectType.RUST;
        if (lower.includes('crack')) return DefectType.CRACK;
        if (lower.includes('thread')) return DefectType.THREAD_DAMAGE;
        if (lower.includes('bent')) return DefectType.BENT;
        if (lower.includes('dimension')) return DefectType.DIMENSION_ERROR;
        return DefectType.SURFACE_BLEMISH;
      });
      return mapped.length === 0 ? [DefectType.NONE] : mapped;
    };

    const processedObjects: DetectedObject[] = (data.objects || []).map((s: any, index: number) => {
        // Sanitize box2d to ensure it has 4 numbers
        let box = [0.4, 0.4, 0.6, 0.6];
        if (Array.isArray(s.box2d) && s.box2d.length === 4 && s.box2d.every((n: any) => typeof n === 'number' && !isNaN(n))) {
            box = s.box2d;
        }

        return {
          id: `ai-obj-${index + 1}`,
          name: s.name || 'Object',
          box2d: box, 
          polygon: s.polygon_points || [],
          metrics: s.metrics || { lengthMm: 0, widthMm: 0 },
          defects: mapDefects(s.defects || []),
          status: s.status as InspectionStatus
        };
    });

    if (processedObjects.length === 0) {
        return {
          status: InspectionStatus.WARNING,
          metrics: { lengthMm: 0, widthMm: 0 },
          defects: [DefectType.NONE],
          objects: [],
          confidence: data.confidence || 0,
          notes: "AI analysis completed but no objects were detected. Ensure objects are in the foreground.",
          processingTimeMs: Math.round(endTime - startTime),
          method: MeasurementMethod.AI_STANDARD
        };
    }

    const overallStatus = processedObjects.some(s => s.status === InspectionStatus.FAIL) 
      ? InspectionStatus.FAIL 
      : (processedObjects.some(s => s.status === InspectionStatus.WARNING) ? InspectionStatus.WARNING : InspectionStatus.PASS);

    const allDefects = Array.from(new Set(processedObjects.flatMap(s => s.defects)));

    return {
      status: overallStatus,
      metrics: processedObjects[0].metrics, 
      defects: allDefects,
      objects: processedObjects,
      confidence: data.confidence,
      notes: data.notes || `AI Detected ${processedObjects.length} object(s).`,
      processingTimeMs: Math.round(endTime - startTime),
      method: MeasurementMethod.AI_STANDARD
    };

  } catch (error) {
    console.error("Gemini Analysis Fatal Error:", error);
    return {
      status: InspectionStatus.FAIL,
      metrics: { lengthMm: 0, widthMm: 0 },
      defects: [DefectType.NONE],
      objects: [],
      confidence: 0,
      notes: "AI Service Error: " + (error instanceof Error ? error.message : "Unknown error"),
      processingTimeMs: 0,
      method: MeasurementMethod.AI_STANDARD
    };
  }
};
