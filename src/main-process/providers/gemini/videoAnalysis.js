import path from 'node:path'
import { readFile } from 'node:fs/promises'
import {
  createVideoAnalysisPrompt,
  extractModelText,
  findStructuredCommentary,
  parseStructuredJson
} from '../videoAnalysisShared.js'

const IMAGE_CONTENT_TYPES = new Map([
  ['.apng', 'image/apng'],
  ['.avif', 'image/avif'],
  ['.gif', 'image/gif'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp']
])

export class GeminiVideoAnalysisProvider {
  constructor({ geminiClient }) {
    this.geminiClient = geminiClient
  }

  async analyzeVideo({ videoData, screenshotSheetPath, screenshotCount, userNiche, transcription, modelKey }) {
    const prompt = createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche, transcription })
    const imagePart = await createInlineImagePart(screenshotSheetPath)
    const runResponse = await this.geminiClient.generateContent({
      prompt,
      modelKey,
      parts: [imagePart],
      inputImages: [screenshotSheetPath],
      kind: 'image',
      generationConfig: {
        temperature: 0.2,
        topP: 0.9,
        maxOutputTokens: 4096
      }
    })
    const text = extractModelText(runResponse)
    const commentary = parseStructuredJson(text) ?? findStructuredCommentary(runResponse)

    if (!commentary && !text) {
      throw new Error('Gemini returned no readable video analysis.')
    }

    return {
      commentary,
      commentaryText: text,
      providerKey: modelKey ? `gemini:${modelKey}` : 'gemini',
      providerResponse: {
        transcription,
        runResponse
      }
    }
  }
}

async function createInlineImagePart(filePath) {
  const resolvedPath = path.resolve(filePath)
  const bytes = await readFile(resolvedPath)
  const mimeType = IMAGE_CONTENT_TYPES.get(path.extname(resolvedPath).toLowerCase()) ?? 'application/octet-stream'

  return {
    inline_data: {
      mime_type: mimeType,
      data: bytes.toString('base64')
    }
  }
}
