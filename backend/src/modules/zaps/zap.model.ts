import { type InferSchemaType, Schema, Types, model } from 'mongoose';

const stepConfig = { type: Schema.Types.Mixed, default: {} };

const triggerSchema = new Schema(
  { app: { type: String, required: true }, event: { type: String, required: true }, config: stepConfig },
  { _id: false, minimize: false },
);
const actionSchema = new Schema(
  { app: { type: String, required: true }, type: { type: String, required: true }, config: stepConfig },
  { _id: false, minimize: false },
);

const zapSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    enabled: { type: Boolean, default: false },
    trigger: { type: triggerSchema, required: true },
    action: { type: actionSchema, required: true },
  },
  { timestamps: true, minimize: false },
);

// Webhook routing looks Zaps up by trigger + repo.
zapSchema.index({ 'trigger.app': 1, 'trigger.event': 1, 'trigger.config.repo': 1, enabled: 1 });

export type Zap = InferSchemaType<typeof zapSchema> & { _id: Types.ObjectId };
export const ZapModel = model('Zap', zapSchema);

export interface ZapDto {
  id: string;
  name: string;
  enabled: boolean;
  trigger: { app: string; event: string; config: Record<string, string> };
  action: { app: string; type: string; config: Record<string, string> };
  createdAt: string;
  updatedAt: string;
}

export function toZapDto(zap: Zap): ZapDto {
  return {
    id: String(zap._id),
    name: zap.name,
    enabled: zap.enabled,
    trigger: { app: zap.trigger.app, event: zap.trigger.event, config: zap.trigger.config ?? {} },
    action: { app: zap.action.app, type: zap.action.type, config: zap.action.config ?? {} },
    createdAt: zap.createdAt.toISOString(),
    updatedAt: zap.updatedAt.toISOString(),
  };
}
