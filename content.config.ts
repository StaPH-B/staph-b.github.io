import { defineContentConfig, defineCollection } from '@nuxt/content'
import {z} from 'zod'

// Each Nexus toggle has its own list:
//   Trainings            -> content/trainings/*.csv
//   Pipelines and Tools  -> content/pipelines/*.csv
//   Containers           -> app/data/containers.json (generated, see scripts/update-containers.mjs)

const optionalText = z.string().optional()
const keywordList = z.string().transform(value => value.split(',').map(k => k.trim()))

export default defineContentConfig({
  collections: {
    pipelines: defineCollection({
      type: 'data',
      source: 'pipelines/*.csv',
      schema: z.object({
        pipeline_name: z.string(),
        pipeline_url: z.url(),
        pipeline_description: z.string(),
        pipeline_language: z.string(),
        pipeline_ownership: z.string(),
        pipeline_keywords: keywordList
      }),
    }),
    trainings: defineCollection({
      type: 'data',
      source: 'trainings/*.csv',
      // Generated from Airtable by scripts/update-trainings.mjs
      schema: z.object({
        training_name: z.string(),
        training_url: z.url(),
        training_description: optionalText,
        training_topic: optionalText,
        training_subtopic: optionalText,
        training_level: optionalText,
        training_audience: optionalText,
        training_provider: optionalText,
        training_date: optionalText,
        training_tool: optionalText,
        training_pathogen: optionalText,
        training_duration: optionalText,
        training_modality: optionalText,
        training_tracks: optionalText
      }),
    })
  },
})
