export async function streamChat(
  id: number,
  content: string,
  onDelta: (text: string) => void,
  contextHints?: string,
): Promise<any> {
  const body: { content: string; contextHints?: string } = { content };
  if (contextHints && contextHints.trim()) {
    body.contextHints = contextHints.trim().slice(0, 2000);
  }
  const response = await fetch(`/api/conversations/${id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Chat error: ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error("No response body");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let done = false;
  let finalMessage = null;

  while (!done) {
    const { value, done: readerDone } = await reader.read();
    done = readerDone;
    if (value) {
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n");
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const evt = JSON.parse(line);
          if (evt.type === "delta") {
            onDelta(evt.text);
          } else if (evt.type === "done") {
            finalMessage = evt.message;
          }
        } catch (e) {
          // ignore parse error on partial lines
        }
      }
    }
  }

  return finalMessage;
}
