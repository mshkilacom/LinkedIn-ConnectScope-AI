import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export interface JobMatch {
  title: string;
  relevanceReason: string;
}

export interface OutreachProfile {
  role: string;
  description: string;
}

export const analyzeJobMatches = async (cvText: string, companyName: string, rawJobText: string): Promise<JobMatch[]> => {
  const prompt = `
    You are a professional recruiting assistant. 
    Analyze the user's CV and a list of job openings at ${companyName}.
    
    CV:
    ${cvText}
    
    Job Openings:
    ${rawJobText}
    
    Identify if there are any matches. For each matching position, provide the job title and a brief reason why it's a good fit based on the CV.
    If no matches are found, return an empty array.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            relevanceReason: { type: Type.STRING }
          },
          required: ["title", "relevanceReason"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || '[]');
  } catch (e) {
    console.error("Failed to parse Gemini response", e);
    return [];
  }
};

export const identifyTargetProfiles = async (companyName: string, matchedJobs: JobMatch[]): Promise<OutreachProfile[]> => {
  const jobs = matchedJobs.map(j => j.title).join(", ");
  const prompt = `
    Based on these jobs (${jobs}) at ${companyName}, identify 3 specific types of LinkedIn profiles that would be most influential to contact for these positions.
    We are looking for department heads, hiring managers, or HR specialists who have influence over these specific domains.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            role: { type: Type.STRING },
            description: { type: Type.STRING }
          },
          required: ["role", "description"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || '[]');
  } catch (e) {
    return [];
  }
};

export const generateOutreachMessage = async (cvText: string, jobTitle: string, targetRole: string, companyName: string): Promise<string> => {
  const prompt = `
    Generate a highly personalized LinkedIn outreach message.
    User's CV Highlights: ${cvText.substring(0, 2000)}
    Target Job: ${jobTitle} at ${companyName}
    Target Person's Role: ${targetRole}
    
    The message should:
    1. Be professional but warm.
    2. Reference the specific job title.
    3. Briefly mention 1-2 key skills from the CV that make the user a great fit.
    4. Ask for a brief introduction or advice on the application process.
    5. Be under 300 characters if possible (standard LinkedIn邀约 length), or a slightly longer message for InMail.
    Focus on a direct but respectful approach.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
  });

  return response.text || "";
};
