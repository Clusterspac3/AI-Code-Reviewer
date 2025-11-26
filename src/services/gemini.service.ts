import { Injectable } from '@angular/core';
import { GoogleGenAI, Type, GenerateContentResponse, Content } from '@google/genai';
import { ReviewResult, ReviewType, GroundingSource } from '../models/review-result.model';

declare const process: any;

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private readonly ai: GoogleGenAI;
  private readonly reviewSchema = {
    type: Type.OBJECT,
    properties: {
      overallVerdict: {
        type: Type.STRING,
        description: 'A single verdict: "Approved", "Needs Improvement", or "Rejected".',
      },
      summary: {
        type: Type.STRING,
        description: 'A concise summary of the code review, formatted as markdown.',
      },
      issues: {
        type: Type.ARRAY,
        description: 'A list of issues found in the code.',
        items: {
          type: Type.OBJECT,
          properties: {
            severity: {
              type: Type.STRING,
              description: 'Severity of the issue: "Critical", "Major", "Minor", or "Suggestion".'
            },
            description: {
              type: Type.STRING,
              description: 'A detailed description of the issue found.'
            },
            lineNumber: {
              type: Type.INTEGER,
              description: 'The line number in the code where the issue is located.'
            },
            originalCode: {
                type: Type.STRING,
                description: 'The original line of code that has the issue. This is optional.'
            },
            suggestedCode: {
              type: Type.STRING,
              description: 'The suggested code replacement to fix the issue.'
            }
          },
           required: ['severity', 'description', 'lineNumber', 'suggestedCode'],
        }
      }
    },
    required: ['overallVerdict', 'summary', 'issues'],
  };

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async performReview(code: string, reviewType: ReviewType): Promise<ReviewResult> {
    if (!code.trim()) {
      throw new Error('Cannot review empty code.');
    }

    const { model, config, systemInstruction, userPrompt } = this.getReviewParams(code, reviewType);

    try {
      const response = await this.ai.models.generateContent({
        model,
        contents: userPrompt,
        systemInstruction,
        config,
      });

      if (reviewType === 'BestPractices') {
        return this.parseSearchGroundedResponse(response);
      } else {
        return this.parseJsonResponse(response.text);
      }
    } catch (error) {
      console.error(`Error during ${reviewType} review:`, error);
      if (error instanceof Error) {
        throw new Error(`Failed to get a response from the AI: ${error.message}`);
      }
      throw new Error('An unknown error occurred while communicating with the AI.');
    }
  }

  private parseJsonResponse(responseText: string): ReviewResult {
    try {
      const cleanJson = responseText.replace(/^```json\s*|```$/g, '').trim();
      return JSON.parse(cleanJson) as ReviewResult;
    } catch (error) {
      console.error('Failed to parse JSON response:', responseText);
      throw new Error('The AI returned a response in an unexpected format.');
    }
  }

  private parseSearchGroundedResponse(response: GenerateContentResponse): ReviewResult {
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: GroundingSource[] = groundingChunks
      .map((chunk: any) => ({
        uri: chunk.web?.uri,
        title: chunk.web?.title,
      }))
      .filter((source: any): source is GroundingSource => source.uri && source.title);

    return {
      overallVerdict: 'Info',
      summary: response.text,
      issues: [],
      sources: sources,
    };
  }

  private getReviewParams(code: string, reviewType: ReviewType) {
    const systemInstruction = { parts: [{ text: "You are an expert software engineer and DevOps specialist performing a code review. Be concise, accurate, and provide actionable feedback. For each issue, you MUST provide the line number, a description, the severity, and the exact code suggestion. When providing JSON, ensure it is perfectly formed." }] };
    let model = 'gemini-2.5-flash';
    let config: any = {};
    let userPrompt: Content = { role: 'user', parts: [{ text: '' }] };
    const promptBoilerplate = `For each issue, provide:
1.  'lineNumber': The line number of the code with the issue.
2.  'originalCode': The exact original line of code that needs to be changed.
3.  'suggestedCode': The new line of code to replace the original.
4.  'description': A clear explanation of the issue.
5.  'severity': The issue's severity rating.

Here is the code to review:\n\n\`\`\`\n${code}\n\`\`\``;


    switch (reviewType) {
      case 'QuickScan':
        config = { 
          thinkingConfig: { thinkingBudget: 0 },
          responseMimeType: 'application/json',
          responseSchema: this.reviewSchema
        };
        userPrompt.parts[0].text = `Perform a quick, high-level scan of this code. Identify only the most obvious, critical issues. ${promptBoilerplate}`;
        break;
      
      case 'Standard':
        config = {
          responseMimeType: 'application/json',
          responseSchema: this.reviewSchema
        };
        userPrompt.parts[0].text = `Review the following code, identifying common issues and potential bugs. ${promptBoilerplate}`;
        break;

      case 'DeepDive':
        config = {
          responseMimeType: 'application/json',
          responseSchema: this.reviewSchema
        };
        userPrompt.parts[0].text = `Perform an in-depth, comprehensive review of the following code. Analyze its logic, performance, scalability, security, and adherence to best practices. Be extremely thorough. ${promptBoilerplate}`;
        break;

      case 'BestPractices':
        model = 'gemini-2.5-flash';
        config = { tools: [{googleSearch: {}}] };
        userPrompt.parts[0].text = `Using Google Search to access the latest information, analyze the following code for use of deprecated libraries, outdated coding patterns, or recently discovered security vulnerabilities. Summarize your findings and list potential issues. Here is the code:\n\n\`\`\`\n${code}\n\`\`\``;
        break;
    }
    return { model, config, systemInstruction, userPrompt };
  }
}