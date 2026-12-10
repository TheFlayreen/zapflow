import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/require-auth.js';
import { draftZap } from './copilot.service.js';

export const copilotRouter = Router();

copilotRouter.use(requireAuth);

const DraftRequest = z.object({
  prompt: z.string().trim().min(3, 'Describe the Zap you want').max(1000, 'Keep it under 1000 characters'),
});

/** Returns a draft only. The user reviews it in the editor and saves (and turns it on) themselves. */
copilotRouter.post('/draft', async (req, res) => {
  const { prompt } = DraftRequest.parse(req.body);
  res.json(await draftZap(req.userId!, prompt));
});
