export async function fetchTtsBlob(text: string, voice?: string): Promise<Blob> {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  if (!response.ok) {
    throw new Error(`TTS error: ${response.statusText}`);
  }
  return response.blob();
}
