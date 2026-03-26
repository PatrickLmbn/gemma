const DEFAULT_KEY = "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";

export const OPENROUTER_API_KEY = typeof window !== 'undefined' 
  ? (localStorage.getItem("OPENROUTER_API_KEY") || DEFAULT_KEY) 
  : DEFAULT_KEY;

const PRIMARY_MODEL = "qwen/qwen-2.5-coder-32b-instruct";
const FALLBACK_MODEL = "google/gemini-2.0-flash-001";

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ParsedResponse {
  tasks: { id: string, label: string, status: "pending" | "progress" | "completed" }[];
  files: Record<string, string>;
}

export async function generateCode(
  messages: ChatMessage[], 
  onUpdate: (data: ParsedResponse) => void,
  customModel?: string
): Promise<ParsedResponse> {
  const tryWithModel = async (model: string): Promise<ParsedResponse> => {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: `You are an expert React developer. You generate modern web projects using React and Tailwind CSS.
            Format your response EXACTLY like this:
            [TASKS]
            1. Create components
            2. Add Tailwind styling
            3. Implement React hooks
            [/TASKS]
            [FILE: App.jsx]
            (React component code here)
            [/FILE]
            [FILE: index.html]
            (Base HTML with root div only)
            [/FILE]

            RULES:
            - Use [TASKS]...[/TASKS] for a numbered list of tasks.
            - Use [FILE: filename]...[/FILE] for each file's content.
            - DO NOT include <script> tags for your components in index.html; they are injected automatically.
            - DO NOT generate tailwind.config.js or other config files.
            - ALWAYS use Tailwind CSS utility classes for styling.
            - ALWAYS provide the full content of EVERY file if changes are made.
            - NO markdown blocks. Just the tags.`
          },
          ...messages
        ],
        stream: true
      })
    });

    if (!response.ok) throw new Error(`API error: ${response.status}`);

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let rawText = "";

    if (!reader) return { tasks: [], files: {} };

    const parseData = (text: string): ParsedResponse => {
      const tasks: ParsedResponse["tasks"] = [];
      const files: ParsedResponse["files"] = {};

      const tasksMatch = text.match(/\[TASKS\]([\s\S]*?)(\[\/TASKS\]|$)/i);
      if (tasksMatch) {
        const lines = tasksMatch[1].trim().split("\n");
        lines.forEach((line, i) => {
          const label = line.replace(/^\d+\.\s*/, "").trim();
          if (label) {
            tasks.push({ 
              id: `task-${i}`, 
              label, 
              status: i < lines.length - 1 || text.includes("[/TASKS]") ? "completed" : "progress" 
            });
          }
        });
      }

      const fileRegex = /\[FILE:\s*([\w\.-]+)\]([\s\S]*?)(?=\[\/FILE|\[FILE|$)/gi;
      let match;
      while ((match = fileRegex.exec(text)) !== null) {
        const filename = match[1];
        let content = match[2].trim();
        
        // Final safety check: remove any trailing tags if they leaked in
        content = content.replace(/\[\/?FILE:?.*?\]/gi, "").trim();

        if (filename && content) {
          files[filename] = content;
        }
      }

      return { tasks, files };
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split("\n");

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6);
          if (data === "[DONE]") continue;

          try {
            const json = JSON.parse(data);
            if (json.error) {
              throw new Error(`OpenRouter Stream Error: ${json.error.message || "Unknown error"}`);
            }

            const content = json.choices?.[0]?.delta?.content;
            if (content) {
              rawText += content;
              onUpdate(parseData(rawText));
            }
          } catch (e: any) {
            // Re-throw if it's an API error and we haven't received substantial data yet (under 200 chars)
            if (e.message?.includes("OpenRouter Stream Error") && rawText.length < 200) {
              throw e; 
            }
          }
        }
      }
    }
    return parseData(rawText);
  };

  const targetModel = customModel || PRIMARY_MODEL;
  try {
    console.log(`[Gemma] Attempting generation with: ${targetModel}`);
    return await tryWithModel(targetModel);
  } catch (err) {
    if (targetModel !== FALLBACK_MODEL) {
      console.warn(`[Gemma] ${targetModel} failed, trying fallback to ${FALLBACK_MODEL}:`, err);
      return await tryWithModel(FALLBACK_MODEL);
    }
    console.error(`[Gemma] Both primary and fallback models failed.`, err);
    throw err;
  }
}
