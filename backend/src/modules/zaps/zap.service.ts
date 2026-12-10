import { isValidObjectId } from 'mongoose';
import { HttpError } from '../../lib/http-error.js';
import { type Zap, ZapModel } from './zap.model.js';
import { ZapInput } from './zap.schema.js';

/**
 * Every query is scoped by the owner's userId, which comes from the session,
 * never from the request body. Someone else's Zap is a 404, not a 403, so ids
 * of other users' Zaps aren't confirmed to exist.
 */

export async function listZaps(userId: string): Promise<Zap[]> {
  return ZapModel.find({ userId }).sort({ updatedAt: -1 }).lean<Zap[]>();
}

export async function getZap(userId: string, id: string): Promise<Zap> {
  if (!isValidObjectId(id)) throw new HttpError(404, 'Zap not found');
  const zap = await ZapModel.findOne({ _id: id, userId }).lean<Zap>();
  if (!zap) throw new HttpError(404, 'Zap not found');
  return zap;
}

export async function createZap(userId: string, input: ZapInput): Promise<Zap> {
  const zap = await ZapModel.create({ ...input, userId });
  return zap.toObject() as Zap;
}

export async function updateZap(userId: string, id: string, input: ZapInput): Promise<Zap> {
  await getZap(userId, id);
  const zap = await ZapModel.findOneAndReplace({ _id: id, userId }, { ...input, userId }, { returnDocument: 'after' }).lean<Zap>();
  if (!zap) throw new HttpError(404, 'Zap not found');
  return zap;
}

/** On/off toggle. Re-validates the whole Zap, so e.g. a "coming soon" app can't be switched on. */
export async function setZapEnabled(userId: string, id: string, enabled: boolean): Promise<Zap> {
  const current = await getZap(userId, id);
  const input = ZapInput.parse({
    name: current.name,
    enabled,
    trigger: current.trigger,
    action: current.action,
  });
  return updateZap(userId, id, input);
}

export async function deleteZap(userId: string, id: string): Promise<void> {
  await getZap(userId, id);
  await ZapModel.deleteOne({ _id: id, userId });
}
