import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.js';
import { ZapRunModel, type ZapRun, toRunDto } from '../runs/run.model.js';
import { toZapDto } from './zap.model.js';
import { ZapInput, ZapPatch } from './zap.schema.js';
import { createZap, deleteZap, getZap, listZaps, setZapEnabled, updateZap } from './zap.service.js';

export const zapsRouter = Router();

zapsRouter.use(requireAuth);

zapsRouter.get('/', async (req, res) => {
  res.json((await listZaps(req.userId!)).map(toZapDto));
});

zapsRouter.post('/', async (req, res) => {
  const zap = await createZap(req.userId!, ZapInput.parse(req.body));
  res.status(201).json(toZapDto(zap));
});

zapsRouter.get('/:id', async (req, res) => {
  res.json(toZapDto(await getZap(req.userId!, req.params.id)));
});

zapsRouter.put('/:id', async (req, res) => {
  res.json(toZapDto(await updateZap(req.userId!, req.params.id, ZapInput.parse(req.body))));
});

zapsRouter.patch('/:id', async (req, res) => {
  const { enabled } = ZapPatch.parse(req.body);
  res.json(toZapDto(await setZapEnabled(req.userId!, req.params.id, enabled)));
});

/** Latest runs of one Zap, for the run history in the editor. */
zapsRouter.get('/:id/runs', async (req, res) => {
  const zap = await getZap(req.userId!, req.params.id);
  const runs = await ZapRunModel.find({ zapId: zap._id }).sort({ createdAt: -1 }).limit(20).lean<ZapRun[]>();
  res.json(runs.map(toRunDto));
});

zapsRouter.delete('/:id', async (req, res) => {
  await deleteZap(req.userId!, req.params.id);
  res.status(204).end();
});
