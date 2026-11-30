const models = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'] as const

export type WrittenAnswerModel = (typeof models)[number]

export function isWrittenAnswerModel(value: string | undefined): value is WrittenAnswerModel {
  return models.some((model) => model === value)
}

/** Called by both static page entries at build time and the API at request time. */
export function writtenAnswersEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ASSISTANT_GENERATION_ENABLED === 'true' &&
    isWrittenAnswerModel(env.ASSISTANT_MODEL) && Boolean(env.ANTHROPIC_API_KEY?.trim())
}
