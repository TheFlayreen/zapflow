import { type InferSchemaType, Schema, Types, model } from 'mongoose';

const runSchema = new Schema(
  {
    zapId: { type: Schema.Types.ObjectId, ref: 'Zap', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** X-GitHub-Delivery: GitHub may redeliver; (zapId, deliveryId) is unique so a Zap runs once per delivery. */
    deliveryId: { type: String, required: true },
    event: { type: String, required: true },
    status: { type: String, enum: ['running', 'success', 'error'], required: true },
    error: { type: String },
    /** What triggered it, for the run history UI. */
    trigger: {
      repo: String,
      number: Number,
      title: String,
      url: String,
    },
    /** What the action produced, e.g. the comment URL. */
    result: { url: String },
  },
  { timestamps: true },
);

runSchema.index({ zapId: 1, deliveryId: 1 }, { unique: true });
runSchema.index({ zapId: 1, createdAt: -1 });

export type ZapRun = InferSchemaType<typeof runSchema> & { _id: Types.ObjectId };
export const ZapRunModel = model('ZapRun', runSchema);

export interface ZapRunDto {
  id: string;
  status: 'running' | 'success' | 'error';
  error: string | null;
  trigger: { repo?: string; number?: number; title?: string; url?: string };
  resultUrl: string | null;
  createdAt: string;
}

export function toRunDto(run: ZapRun): ZapRunDto {
  return {
    id: String(run._id),
    status: run.status as ZapRunDto['status'],
    error: run.error ?? null,
    trigger: {
      repo: run.trigger?.repo ?? undefined,
      number: run.trigger?.number ?? undefined,
      title: run.trigger?.title ?? undefined,
      url: run.trigger?.url ?? undefined,
    },
    resultUrl: run.result?.url ?? null,
    createdAt: run.createdAt.toISOString(),
  };
}
