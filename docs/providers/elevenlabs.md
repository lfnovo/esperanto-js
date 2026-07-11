# ElevenLabs

## Overview

ElevenLabs provides premium text-to-speech and speech-to-text capabilities with high-quality voice generation, voice cloning, and emotional control.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ❌ | Not available |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Multilingual speech recognition |
| Text-to-Speech | ✅ | Premium voices, voice cloning |

**Official Documentation:** https://elevenlabs.io/docs

## Prerequisites

### Account Requirements
- ElevenLabs account (sign up at https://elevenlabs.io)
- API key
- Active subscription for advanced features (voice cloning, higher limits)

### Getting API Keys
1. Visit https://elevenlabs.io/app/settings
2. Navigate to "API Key" section
3. Click "Generate new API key" or copy existing key
4. Store the key securely

## Environment Variables

```bash
# ElevenLabs API key (required)
ELEVENLABS_API_KEY="your-api-key"
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`ELEVENLABS_API_KEY`)

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Text-to-speech
const speaker = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2");

// Speech-to-text
const transcriber = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1");
```

## Capabilities

### Text-to-Speech

**Available Models:**
- **eleven_multilingual_v2** - Latest multilingual model, best quality (default)
- **eleven_multilingual_v1** - Previous multilingual version
- **eleven_monolingual_v1** - English-only, optimized
- **eleven_turbo_v2** - Fast generation with good quality
- **eleven_turbo_v2_5** - Latest turbo model

**Configuration:**

Voice settings are configured on the model instance via the `voiceSettings` config key (native ElevenLabs wire keys) and applied to every generation:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.5,           // Voice stability (0.0-1.0)
    similarity_boost: 0.75,   // Voice similarity (0.0-1.0)
    style: 0.0,               // Style exaggeration (0.0-1.0)
    use_speaker_boost: true,  // Enhance speaker clarity
  },
  timeout: 300,               // Request timeout (seconds)
});
```

**Example - Basic Speech Generation:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create text-to-speech model
const model = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2");

// Generate speech with voice ID from your account
const response = await model.generateSpeech(
  "Welcome to ElevenLabs! Experience premium voice quality.",
  "your-voice-id", // Use voice ID from your ElevenLabs account
  { outputFile: "welcome.mp3" },
);

console.log(`Generated ${response.audioData.length} bytes of high-quality audio`);
```

**Example - Voice Customization:**

```typescript
// Professional voice with high stability
const professional = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.8,           // Higher stability (less variation)
    similarity_boost: 0.9,    // Higher similarity to original voice
  },
});

await professional.generateSpeech(
  "Welcome to our professional presentation.",
  "your-professional-voice-id",
  { outputFile: "professional.mp3" },
);

// Expressive voice with more variation
const expressive = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.3,           // Lower stability (more variation)
    similarity_boost: 0.6,    // Less strict similarity
    style: 0.5,               // Some style exaggeration
  },
});

await expressive.generateSpeech(
  "This is an exciting announcement!",
  "your-expressive-voice-id",
  { outputFile: "expressive.mp3" },
);
```

**Example - Multilingual Content:**

```typescript
// Generate speech in multiple languages
const languages: Record<string, [string, string]> = {
  english: ["Hello, welcome to our global platform.", "en-voice-id"],
  spanish: ["Hola, bienvenido a nuestra plataforma global.", "es-voice-id"],
  french: ["Bonjour, bienvenue sur notre plateforme mondiale.", "fr-voice-id"],
  german: ["Hallo, willkommen auf unserer globalen Plattform.", "de-voice-id"],
};

for (const [lang, [text, voiceId]] of Object.entries(languages)) {
  await model.generateSpeech(text, voiceId, { outputFile: `greeting_${lang}.mp3` });
  console.log(`Generated ${lang} greeting`);
}
```

**Example - High-Quality Settings:**

```typescript
// Maximum quality settings for production content
const production = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.75,
    similarity_boost: 0.85,
    use_speaker_boost: true,
  },
});

await production.generateSpeech(
  "This content requires the highest audio quality.",
  "your-best-voice-id",
  { outputFile: "premium_quality.mp3" },
);
```

**Example - Fast Generation with Turbo:**

```typescript
// Use turbo model for faster generation
const turboModel = AIFactory.createTextToSpeech("elevenlabs", "eleven_turbo_v2_5");

await turboModel.generateSpeech("Quick response with good quality.", "your-voice-id", {
  outputFile: "turbo_output.mp3",
});
// Significantly faster than standard models
```

**Voice Management:**

```typescript
// Get available voices from your account
const voices = await model.getAvailableVoices();

for (const [voiceId, voiceInfo] of Object.entries(voices)) {
  console.log(`Voice: ${voiceInfo.name}`);
  console.log(`  ID: ${voiceId}`);
  console.log(`  Language: ${voiceInfo.languageCode}`);
  console.log(`  Description: ${voiceInfo.description}`);
  console.log();
}
```

### Speech-to-Text

**Available Models:**
- **speech-to-text-1** - Multilingual speech recognition

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1", {
  timeout: 300, // 5 minutes for large files (seconds)
});
```

**Example - Basic Transcription:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";
import { readFile } from "node:fs/promises";

// Create speech-to-text model
const model = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1");

// Transcribe audio from a file path
const response = await model.transcribe("audio.mp3");
console.log(response.text);

// Transcribe from raw bytes
const bytes = await readFile("audio.mp3");
const fromBytes = await model.transcribe(bytes, { filename: "audio.mp3" });
console.log(fromBytes.text);
```

**Example - Multilingual Transcription:**

```typescript
// ElevenLabs automatically detects language
const audioFiles: Record<string, string> = {
  "english.mp3": "English content",
  "spanish.mp3": "Spanish content",
  "french.mp3": "French content",
};

for (const [audioFile, description] of Object.entries(audioFiles)) {
  const response = await model.transcribe(audioFile);
  console.log(`${description}: ${response.text}`);
  console.log(`Detected language: ${response.language}\n`);
}
```

**Example - With Context:**

```typescript
// Provide context for better accuracy
const response = await model.transcribe("technical_talk.mp3", {
  prompt: "This is a technical discussion about artificial intelligence and machine learning",
});
console.log(`Transcription: ${response.text}`);
```

**Example - Batch Processing:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";
import { writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const model = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1");

// Process multiple audio files
const audioFiles = ["file1.mp3", "file2.wav", "file3.m4a"];
const transcriptions: { file: string; text: string; language: string }[] = [];

for (const filePath of audioFiles) {
  if (existsSync(filePath)) {
    const response = await model.transcribe(filePath);
    transcriptions.push({
      file: filePath,
      text: response.text,
      language: response.language,
    });
    console.log(`Transcribed ${filePath}: ${response.text.length} characters`);
  }
}

// Save all transcriptions
for (const transcript of transcriptions) {
  const outputFile = transcript.file.replace(/\.(mp3|wav|m4a)$/, ".txt");
  await writeFile(outputFile, transcript.text);
}
```

## Advanced Features

### Voice Cloning

ElevenLabs allows you to clone voices (requires appropriate subscription):

```typescript
// Use your cloned voice
const cloned = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: { stability: 0.75, similarity_boost: 0.85 },
});

await cloned.generateSpeech("This uses my cloned voice.", "your-cloned-voice-id", {
  outputFile: "cloned_voice.mp3",
});
```

### Emotional Control

Adjust voice characteristics for different emotions:

```typescript
// Calm and stable narration
const calm = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.9,           // High stability for calm voice
    similarity_boost: 0.8,
  },
});
await calm.generateSpeech("This is a calm, professional narration.", "your-voice-id", {
  outputFile: "calm.mp3",
});

// Excited and expressive delivery
const excited = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.4,           // Lower stability for variation
    style: 0.6,               // More style exaggeration
  },
});
await excited.generateSpeech("This is incredibly exciting news!", "your-voice-id", {
  outputFile: "excited.mp3",
});
```

### Audio Quality Control

```typescript
// Maximum quality for professional production
const model = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: {
    stability: 0.75,
    similarity_boost: 0.85,
    use_speaker_boost: true, // Enhanced clarity
  },
});

await model.generateSpeech("Professional production quality audio.", "your-voice-id", {
  outputFile: "production.mp3",
});
```

### Long-Form Content

```typescript
// Generate long-form content efficiently
const longText = `
[Your long article, chapter, or script here]
This can be several paragraphs or even pages of text.
ElevenLabs handles long-form content smoothly.
`;

await model.generateSpeech(longText, "your-voice-id", { outputFile: "long_form.mp3" });
```

### Real-Time Processing

```typescript
const transcriber = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1");

// Process audio files as they become available
const audioQueue = ["chunk1.wav", "chunk2.wav", "chunk3.wav"];

for (const audioChunk of audioQueue) {
  const response = await transcriber.transcribe(audioChunk);
  console.log(`Chunk transcription: ${response.text}`);

  // Process the transcription immediately
  if (response.text.toLowerCase().includes("action required")) {
    console.log("Action item detected!");
  }
}
```

## Voice Selection Guide

### Finding Voice IDs

1. Visit https://elevenlabs.io/app/voice-library
2. Browse or search for voices
3. Click on a voice to see its ID
4. Use the ID in your code

### Voice Categories

**Professional Voices:**
- Clear articulation
- Neutral tone
- Good for business content

**Narrative Voices:**
- Storytelling quality
- Engaging delivery
- Good for audiobooks, podcasts

**Character Voices:**
- Distinctive personalities
- Expressive delivery
- Good for entertainment content

**Cloned Voices:**
- Custom voice replicas
- Personalized delivery
- Good for brand consistency

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct and active in your ElevenLabs account.

**Quota Exceeded:**
```
Error: Character quota exceeded
```
**Solution:** Check your subscription limits and upgrade if needed.

**Voice Not Found:**
```
Error: Voice ID not found
```
**Solution:** Verify the voice ID exists in your account and is spelled correctly.

**Audio File Too Large:**
```
Error: File size exceeds limit
```
**Solution:** Split large audio files into smaller chunks for transcription.

**Invalid Voice Settings:**
```
Error: Invalid stability value
```
**Solution:** Ensure all voice parameters are in valid ranges (0.0-1.0).

### Best Practices

1. **Voice Selection:** Choose voices that match your content's tone and audience.

2. **Voice Settings:** Start with default settings and adjust based on results.

3. **Stability:** Higher stability (0.7-0.9) for professional content, lower (0.3-0.5) for expressive content.

4. **Similarity Boost:** Higher values (0.8-0.9) maintain voice consistency, lower allows more variation.

5. **Testing:** Test different voices and settings to find the best fit for your use case.

6. **Quota Management:** Monitor your usage to avoid hitting character limits.

7. **Error Handling:** Implement proper error handling for production applications.

## Use Cases

### Audiobook Production

```typescript
// Generate audiobook chapters with consistent voice
const model = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  voiceSettings: { stability: 0.7, similarity_boost: 0.8 },
});

const chapters = [
  "Chapter 1 content...",
  "Chapter 2 content...",
  "Chapter 3 content...",
];

for (const [i, chapterText] of chapters.entries()) {
  await model.generateSpeech(chapterText, "narrative-voice-id", {
    outputFile: `chapter_${i + 1}.mp3`,
  });
  console.log(`Generated chapter ${i + 1}`);
}
```

### Video Voiceovers

```typescript
// Generate voiceovers for video content
const model = AIFactory.createTextToSpeech("elevenlabs", "eleven_turbo_v2_5", {
  voiceSettings: { stability: 0.8 },
});

const voiceoverScripts: Record<string, string> = {
  intro: "Welcome to our product demonstration...",
  feature1: "Our first feature enables...",
  feature2: "The second feature provides...",
  outro: "Thank you for watching!",
};

for (const [section, script] of Object.entries(voiceoverScripts)) {
  await model.generateSpeech(script, "professional-voice-id", {
    outputFile: `voiceover_${section}.mp3`,
  });
}
```

### Meeting Transcription

```typescript
import { writeFile } from "node:fs/promises";

// Transcribe meeting recordings
const model = AIFactory.createSpeechToText("elevenlabs", "speech-to-text-1");

const meetingFiles = ["meeting_part1.mp3", "meeting_part2.mp3"];
const fullTranscript: string[] = [];

for (const meetingFile of meetingFiles) {
  const response = await model.transcribe(meetingFile);
  fullTranscript.push(response.text);
}

// Combine and save full transcript
await writeFile("meeting_transcript.txt", fullTranscript.join("\n\n"));
```

## See Also

- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [Speech-to-Text Guide](../capabilities/speech-to-text.md)
- [OpenAI Provider](./openai.md)
- [Google Provider](./google.md)
- [Groq Provider](./groq.md)
