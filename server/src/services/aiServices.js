const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

async function generateTasksFromGoal(goal) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set in environment variables');
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  
  const prompt = `You are a productivity expert assistant.
Given the user goal: "${goal}", break it down into 3 to 5 actionable, clear sub-tasks.
Return ONLY a valid JSON array of objects with the following schema:
[
  {
    "title": "Short task title",
    "description": "Brief description of what to do",
    "priority": "low" | "medium" | "high"
  }
]
Do NOT include any markdown code blocks, backticks, or extra text. Output plain JSON only.`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();
  
  // Clean markdown backticks if returned
  const cleanJson = text.replace(/^```json\s*/, '').replace(/^```\s*/, '').replace(/\s*```$/, '').trim();
  
  return JSON.parse(cleanJson);
}

module.exports = { generateTasksFromGoal };